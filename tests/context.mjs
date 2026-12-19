import test from "node:test";
import assert from "node:assert/strict";
import { defaults, parameters, fit, request } from "../src/context.mjs";
const count = (m) => JSON.stringify(m).length;
test("contexto preserva papéis e filtra notas", () => {
  const messages = [
    { user: true, body: "antiga" },
    { body: "anterior" },
    { user: true, body: "Câmera Unity" },
  ];
  const data = request({
    messages,
    notes: ["Câmera Unity com mouse", "Planejar relatório"],
  });
  const { messages: actual } = fit(data, defaults, count);
  assert.deepEqual(
    actual.map((m) => m.role),
    ["system", "user", "assistant", "user"],
  );
  assert.equal(actual.at(-1).content, "Câmera Unity");
  assert.match(actual[0].content, /com mouse/);
  assert.doesNotMatch(actual[0].content, /relatório/);
});
test("recusa excesso sem cortar o usuário e descarta histórico primeiro", () => {
  const body = "Inteiro" + "x".repeat(300);
  const opts = { ...defaults, context: 1024, tokens: 256 };
  const data = request({
    messages: [
      { user: true, body: "x".repeat(3000) },
      { body: "volta" },
      { user: true, body },
    ],
  });
  const built = fit(data, opts, count);
  assert.equal(built.messages.length, 2);
  assert.equal(built.messages[1].content, body);
  assert.throws(
    () => fit({ ...data, user: "a".repeat(5000) }, opts, count),
    /inteiro/,
  );
});
test("parâmetros fora da faixa são recusados", () => {
  for (const [k, v] of Object.entries({
    temp: 3,
    topP: 1.2,
    topK: -1,
    repeatPenalty: 0,
    context: 129,
    tokens: 8192,
  }))
    assert.throws(() => parameters({ ...defaults, [k]: v }));
});
