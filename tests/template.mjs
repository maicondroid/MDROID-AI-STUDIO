import {
  getLlama,
  LlamaChatSession,
  JinjaTemplateChatWrapper,
} from "node-llama-cpp";
import { models } from "../src/engine.mjs";
import test from "node:test";
import assert from "node:assert/strict";
for (const name of models().filter((n) =>
  /^qwen2\.5-coder-(0\.5|1\.5)b/i.test(n),
)) {
  test("Template GGUF " + name, async () => {
    const llama = await getLlama({ gpu: false, build: "never" });
    try {
      const model = await llama.loadModel({ modelPath: "Models/" + name });
      const ctx = await model.createContext({ contextSize: 1024 });
      const session = new LlamaChatSession({
        contextSequence: ctx.getSequence(),
      });
      const official = new JinjaTemplateChatWrapper({
        template: model.fileInfo.metadata.tokenizer.chat_template,
      });
      const chatHistory = [
        { type: "system", text: "Português" },
        { type: "user", text: "Oi" },
        { type: "model", response: ["Olá"] },
        { type: "user", text: "2+2?" },
        { type: "model", response: [] },
      ];
      const actual = session.chatWrapper.generateContextState({ chatHistory });
      const expected = official.generateContextState({ chatHistory });
      assert.equal(
        actual.contextText.toString(),
        expected.contextText.toString(),
      );
      assert.deepEqual(
        actual.contextText.tokenize(model.tokenizer),
        expected.contextText.tokenize(model.tokenizer),
      );
      assert.ok(
        actual.stopGenerationTriggers.map(String).includes("<|im_end|>"),
      );
      assert.equal(model.tokens.eos, 151645);
    } finally {
      await llama.dispose();
    }
  });
}
