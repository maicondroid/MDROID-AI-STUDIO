import fs from "node:fs";
import { generate, models, unload } from "./src/engine.mjs";
import { request, defaults } from "./src/context.mjs";
const name = models().find((x) => x.includes(process.argv[2] || "1.5b"));
const questions = [
  "Olá, tudo bem?",
  "Quanto é 2 + 2?",
  "Crie um script C# de câmera orbital 360 graus para Unity.",
  "Crie uma tela de login em Flutter.",
  "Explique este erro de programação.",
  "Faz um script C# para câmera 360 graus na Unity.",
];
const notes = [
  "DISPLAY.md: Painel azul INDIGO_871",
  "CHANGELOG.md: Ajuste de margens INDIGO_872",
  "ROADMAP.md: exportação de planilhas INDIGO_873",
];
fs.mkdirSync("validation", { recursive: true });
try {
  for (const i of process.argv[3]
    ? process.argv[3].split(",").map(Number)
    : [0, 1, 4, 2, 3])
    for (const memory of [true, false]) {
      const q = questions[i],
        input = request({
          messages: [{ user: true, body: q }],
          notes: memory ? notes : [],
        });
      const data = { memory, q, seed: 42, answer: "" };
      const start = Date.now();
      data.output = await generate(
        {
          ...defaults,
          name,
          seed: data.seed,
          ...(name.includes("-0.5b-") ? { tokens: 512 } : {}),
        },
        input,
        new AbortController().signal,
        (x) => (data.answer += x),
        (t) => (data.trace = t),
      );
      data.seconds = (Date.now() - start) / 1000;
      fs.writeFileSync(
        "validation/" + name.split("-")[2] + "-" + i + "-" + memory + ".json",
        JSON.stringify(data, null, 2),
      );
      console.log(
        i,
        memory,
        data.seconds,
        data.output,
        data.answer.slice(0, 160),
      );
    }
} finally {
  await unload();
}
