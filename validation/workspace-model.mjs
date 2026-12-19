import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import "../tests/offline.mjs";
const cwd = process.cwd(),
  tmp = fs.mkdtempSync(path.resolve("validation/workspace-session-")),
  dir = tmp + "/sample";
fs.mkdirSync(dir);
fs.mkdirSync(tmp + "/studio/Models", { recursive: true });
fs.writeFileSync(dir + "/answer.js", "export const answer = 41;");
const name = fs
  .readdirSync("Models")
  .find((n) => n.includes("1.5b-") && n.endsWith(".gguf"));
fs.linkSync(path.resolve("Models", name), tmp + "/studio/Models/" + name);
process.chdir(tmp + "/studio");
const { linkProject, closeWatch } = await import("../src/workspace.mjs");
const { agent, dispatch } = await import("../src/agent.mjs");
const { unload } = await import("../src/engine.mjs");
const { db, lock, state } = await import("../src/storage.mjs");
try {
  const p = linkProject(dir),
    signal = new AbortController().signal;
  Object.assign(state.config, {
    mode: "Editar",
    name,
    context: 4096,
    tokens: 320,
    gpu: false,
  });
  let plan;
  await agent(
    p,
    {
      task: "Edite answer.js para que a constante answer seja 42. Proponha edit_file com o arquivo completo. O arquivo já foi lido.",
      allow: true,
    },
    signal,
    (v) => {
      console.log(v);
      if (v.plans) plan = v.plans[0];
    },
    false,
  );
  assert(plan && plan.file === "answer.js" && plan.tool === "edit_file");
  assert.equal(
    fs.readFileSync(dir + "/answer.js", "utf8"),
    "export const answer = 41;",
  );
  assert.match(plan.after, /^export const answer\s*=\s*42;?\s*$/);
  console.log(await dispatch(p, { tool: "approve", id: plan.id }, signal));
  assert.equal(fs.readFileSync(dir + "/answer.js", "utf8"), plan.after);
} finally {
  await unload();
  closeWatch();
  db.close();
  lock.close();
  process.chdir(cwd);
  fs.rmSync(tmp, { recursive: true, force: true });
}
