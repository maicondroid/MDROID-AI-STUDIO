import { generate, models, unload } from "../src/engine.mjs";
import assert from "node:assert/strict";
import test from "node:test";
test("inferência real CPU", { skip: !models().length }, async () => {
  let out = "";
  try {
    const n = await generate(
      { name: models()[0], tokens: 48, temp: 0, context: 1024 },
      "Quanto é 2 + 2? Responda com um número.",
      new AbortController().signal,
      (x) => (out += x),
    );
    console.log(out, n);
    assert.ok(out.trim() && n > 0);
  } finally {
    await unload();
  }
});
