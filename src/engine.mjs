import { fit, parameters, nativeHistory } from "./context.mjs";
import { getLlama, LlamaChatSession } from "node-llama-cpp";
import fs from "node:fs";
import os from "node:os";
export const models = () =>
  fs
    .readdirSync("Models", { withFileTypes: true })
    .filter((f) => f.isFile() && /\.gguf$/i.test(f.name))
    .map((f) => f.name);
let llama, model, current, backend;
const local = "http://127.0.0.1:11434/api/";
async function ollama(op, body, signal) {
  const r = await fetch(local + op, {
    method: body ? "POST" : "GET",
    body: body && JSON.stringify(body),
    redirect: "error",
    signal,
  });
  if (!r.ok) throw Error("Ollama local HTTP " + r.status);
  return r;
}
export async function listOllama() {
  const { models } = await (
    await ollama("tags", null, AbortSignal.timeout(3000))
  ).json();
  return models
    .filter((m) => !m.remote_host && !m.remote_model && !/cloud/i.test(m.name))
    .map((m) => "Ollama · " + m.name);
}
async function generateWithOllama(o, prompt, signal, write, trace) {
  const name = o.name.slice("Ollama · ".length);
  if (!(await listOllama()).includes(o.name))
    throw Error("Modelo não instalado no Ollama local");
  if (current !== o.name) await unload();
  const params = parameters(o);
  const { messages, maxTokens } = fit(prompt, params, (m) =>
    m.reduce((n, x) => n + Buffer.byteLength(x.content) + 24, 64),
  );
  trace({
    model: o.name,
    parameters: { ...params, tokens: maxTokens },
    messages,
    wrapper: "Ollama /api/chat",
  });
  const response = await ollama(
    "chat",
    {
      model: name,
      ...(o.structured?{format:"json"}:{}),
      messages,
      stream: true,
      options: {
        num_ctx: params.context,
        num_predict: maxTokens,
        top_k: params.topK,
        top_p: params.topP,
        repeat_penalty: params.repeatPenalty,
        temperature: params.temp,
        ...(!o.gpu ? { num_gpu: 0 } : {}),
      },
    },
    signal,
  );
  current = o.name;
  backend = "Ollama";
  let buffer = "",
    count = 0;
  for await (const chunk of response.body.pipeThrough(
    new TextDecoderStream(),
  )) {
    buffer += chunk;
    const lines = buffer.split("\n");
    buffer = lines.pop();
    for (const line of lines) {
      if (!line) continue;
      const data = JSON.parse(line);
      if (data.error) throw Error(data.error);
      if (data.message?.content) write(data.message.content);
      if (data.done) count = data.eval_count || 0;
    }
  }
  return count;
}
export async function unload() {
  if (backend === "Ollama")
    await ollama(
      "generate",
      { model: current.slice("Ollama · ".length), keep_alive: 0 },
      AbortSignal.timeout(3000),
    ).catch(() => {});
  await model?.dispose();
  model = current = null;
  await llama?.dispose();
  llama = backend = null;
}
export const stats = async () => ({
  current,
  backend,
  vram: await llama?.getVramState(),
});
export async function preload(o) {
  if (!models().includes(o.name)) throw Error("Escolha um GGUF disponível");
  const key = o.name + o.gpu;
  if (model?.key !== key) {
    await unload();
    for (const gpu of o.gpu ? ["auto", false] : [false]) {
      try {
        llama = await getLlama({
          gpu,
          build: "never",
          usePrebuiltBinaries: true,
        });
        model = await llama.loadModel({
          modelPath: "Models/" + o.name,
          gpuLayers: gpu ? "auto" : 0,
        });
        model.key = key;
        current = o.name;
        backend = llama.gpu || "CPU";
        break;
      } catch (e) {
        await unload();
        if (!gpu) throw e;
      }
    }
  }
}
export async function generate(o, prompt, signal, write, trace = () => {}) {
  if (o.ollama && o.name.startsWith("Ollama · "))
    return generateWithOllama(o, prompt, signal, write, trace);
  await preload(o);
  signal.throwIfAborted();

  const params = parameters(o);
  if (params.context > model.trainContextSize)
    throw Error("Contexto máximo deste GGUF: " + model.trainContextSize);
  const ctx = await model.createContext({
    contextSize: params.context,
    threads: Math.max(1, Math.min(6, Math.ceil(os.availableParallelism() / 2))),
  });
  try {
    const seq = ctx.getSequence(),
      session = new LlamaChatSession({
        contextSequence: seq,
        chatWrapper: "auto",
      });
    const wrapper = session.chatWrapper;
    const render = (messages) =>
      wrapper.generateContextState({
        chatHistory: [
          ...nativeHistory(messages),
          { type: "model", response: [] },
        ],
      });
    const { messages, maxTokens } = fit(
      prompt,
      { ...params, context: ctx.contextSize },
      (m) => render(m).contextText.tokenize(model.tokenizer).length,
    );
    const state = render(messages);
    const template = model.fileInfo.metadata.tokenizer?.chat_template;
    const expected = state.contextText.tokenize(model.tokenizer);
    const report = {
      model: o.name,
      parameters: { ...params, context: ctx.contextSize, tokens: maxTokens },
      messages,
      wrapper: wrapper.wrapperName,
      ggufTemplate: !!template,
      stop: state.stopGenerationTriggers.map(String),
      eos: model.tokens.eos,
    };
    const evaluate = seq.evaluate.bind(seq);
    seq.evaluate = (ids, ...rest) => {
      if (!report.prompt) {
        const actual = [...seq.contextTokens, ...ids];
        report.prompt = model.detokenize(actual, true);
        report.inputTokens = actual.length;
        report.matchesTemplate =
          actual.length === expected.length &&
          expected.every((x, i) => x === actual[i]);
        if (
          /qwen2\.5/i.test(o.name) &&
          (!report.prompt.endsWith("<|im_start|>assistant\n") ||
            !report.matchesTemplate)
        )
          throw Error("Template ChatML divergente");
        trace(report);
      }
      return evaluate(ids, ...rest);
    };
    session.setChatHistory(nativeHistory(messages.slice(0, -1)));
    const result = await session.promptWithMeta(messages.at(-1).content, {
      ...(o.structured?{grammar:await llama.getGrammarFor("json")}:{}),
      signal,
      maxTokens,
      temperature: params.temp,
      topP: params.topP,
      topK: params.topK,
      repeatPenalty: { penalty: params.repeatPenalty },
      seed: o.seed,
      onTextChunk: write,
    });
    report.stopReason = result.stopReason ?? result.metadata?.stopReason;
    return seq.tokenMeter.getState().usedOutputTokens;
  } finally {
    await ctx.dispose();
  }
}
