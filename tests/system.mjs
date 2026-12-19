import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { once } from "node:events";
import { models } from "../src/engine.mjs";
import { zipSync, strToU8 } from "fflate";
const folder = fs.mkdtempSync("tests/session-");
let cwd = path.resolve(folder, "studio"),
  source = path.resolve(folder, "sample");
fs.mkdirSync(cwd);
fs.mkdirSync(source);
fs.mkdirSync(source + "/Library");
fs.writeFileSync(source + "/Library/b.js", "ignore");
fs.writeFileSync(source + "/.env", "secret");
fs.writeFileSync(source + "/a.js", 'const fruta = "abacate"');
const base = process.env.STUDIO_PACKAGE || ".";
const name = models()[0];
if (name) {
  fs.mkdirSync(cwd + "/Models");
  fs.copyFileSync(base + "/Models/" + name, cwd + "/Models/" + name);
}
fs.cpSync(base + "/public", cwd + "/public", { recursive: true });
let proc, url, token;
async function boot() {
  proc = spawn(
    process.execPath,
    [
      "--import",
      new URL("./offline.mjs", import.meta.url).href,
      path.resolve(base, "src/server.mjs"),
      "--headless",
    ],
    { cwd, stdio: ["ignore", "pipe", "inherit"] },
  );
  const line = (await once(proc.stdout, "data"))[0].toString().trim();
  [url, token] = line.split("#");
}
async function post(op, a = {}) {
  const r = await fetch(url + op, {
    method: "POST",
    headers: { "x-md": token },
    body: JSON.stringify(a),
  });
  const raw = await r.text();
  if (!r.ok) throw Error(raw);
  return op === "ask" ? raw : JSON.parse(raw);
}
async function end() {
  const exit = once(proc, "exit");
  await post("exit");
  await exit;
}
test("Studio em duas raízes portáteis", { timeout: 90000 }, async (t) => {
  t.after(() => {
    if (proc?.exitCode === null) proc.kill();
    if (proc?.exitCode !== null)
      fs.rmSync(folder, { recursive: true, force: true });
  });
  await boot();
  assert.equal((await fetch(url + "state", { method: "POST" })).status, 400);
  const state = await post("project", { source, name: "Exemplo" });
  assert.deepEqual(state.files, ["a.js"]);
  assert.equal((await post("find", { q: "abacate" }))[0].file, "a.js");
  await post("memory", { name: "TASKS.md", value: "Documentar" });
  const edit = { file: "a.js", body: 'const fruta = "uva"' };
  await assert.rejects(post("plan", edit));
  await post("config", { mode: "Agente", tokens: 48, temp: 0 });
  await assert.rejects(post("plan", { file: "../a.js", body: "a" }));
  await assert.rejects(post("plan", { command: "dir" }));
  const plan = await post("plan", edit);
  assert.match(plan.diff, /abacate/);
  const result = await post("apply", plan);
  assert.match(result.logs[0].result, /OK/);
  assert.equal(await post("read", edit), edit.body);
  await assert.rejects(post("apply", plan));
  await post("apply", await post("plan", { undo: result.logs[0].id }));
  assert.match(await post("read", edit), /abacate/);
  const git = await post("apply", await post("plan", { command: "Git init" }));
  assert.match(git.logs[0].result, /OK/);
  const doc = await post("attach", {
    name: "info.txt",
    bytes: [...Buffer.from("Oi")],
  });
  assert.equal(doc, "info.txt");
  const docx = zipSync({
    "word/document.xml": strToU8("<w:p><w:t>Frutas</w:t></w:p>"),
  });
  assert.equal(
    await post("attach", { name: "info.docx", bytes: [...docx] }),
    "info.docx",
  );
  await assert.rejects(post("attach", { name: ".env", bytes: [65] }));
  const create = await post("plan", {
    file: "src/sample.js",
    body: "console.log(1)",
  });
  const created = await post("apply", create);
  await post("apply", await post("plan", { undo: created.logs[0].id }));
  assert.equal(await post("read", { file: "src/sample.js" }), null);
  if (name) {
    await post("config", { mode: "Chat" });
    const reply = await post("ask", {
      text: "Quanto é 2 + 2? Responda com um número.",
    });
    console.log("Resposta HTTP", reply);
    assert.match(reply, /4/);
    const id = (await post("state")).chats[0].id;
    assert.match(await post("ask", { again: true, id }), /4/);
    await post("memory", {
      name: "DISPLAY.md",
      value: "Unity câmera: PROIBIDO_212",
    });
    await post("memory", {
      name: "MEMORY.md",
      value: "Unity câmera usa mouse. NOTA_43",
    });
    await post("config", { tokens: 10, memory: true });
    await post("ask", { id, text: "Câmera Unity" });
    const trace = async () =>
      post("trace", {
        traceId: (await post("state")).chats[0].messages.at(-1).traceId,
      });
    const report = await trace();
    assert.deepEqual(
      report.messages.map((x) => x.role),
      ["system", "user", "assistant", "user"],
    );
    assert.match(report.prompt, /NOTA_43/);
    assert.doesNotMatch(report.prompt, /PROIBIDO_212/);
    assert.ok(report.matchesTemplate);
    await post("clear", { id });
    await post("config", { memory: false, projectContext: false });
    await post("ask", { id, text: "Câmera Unity" });
    const cleared = await trace();
    assert.equal(cleared.messages.length, 2);
    assert.doesNotMatch(cleared.prompt, /NOTA_43|PROIBIDO_212/);
    await assert.rejects(post("config", { topP: 2 }));
    await post("config", { tokens: 512 });
    const r = await fetch(url + "ask", {
      method: "POST",
      headers: { "x-md": token },
      body: JSON.stringify({ text: "Escreva uma lista de 500 números." }),
    });
    await post("stop");
    await r.text();
    assert.equal(
      (await post("state")).chats[0].messages.at(-1).status,
      "Interrompido",
    );
  }
  if (process.env.BROWSER_TEST) {
    const { chromium } = await import("playwright-core");
    const browser = await chromium.launch({
      channel: "chrome",
      headless: true,
    });
    try {
      const page = await browser.newPage();
      page.setDefaultTimeout(6000);
      page.on("pageerror", (e) => console.error(e));
      page.on("dialog", (d) => {
        console.log(d.message());
        d.dismiss();
      });
      await page.goto(url + "#" + token);
      await page
        .getByText("Exemplo", { exact: true })
        .first()
        .waitFor({ state: "attached" });
      await page.getByText("Modelos", { exact: true }).click();
      await page.getByText("Biblioteca local").waitFor();
      await page.getByText("Nova conversa").click();
      await page
        .locator("textarea")
        .fill("Quanto é 2+2? Responda com um número.");
      await page.locator("textarea").press("Enter");
      await page.locator("article p").first().waitFor();
      console.log("Navegador", await page.locator("article").allTextContents());
      await page.getByText("Ver contexto", { exact: true }).click();
      await page
        .locator("article pre")
        .filter({ hasText: "matchesTemplate" })
        .waitFor();
      await page.getByText("Limpar contexto", { exact: true }).click();
      await page.getByText(/Histórico ignorado/).waitFor();
      await page.getByText("Conversa limpa", { exact: true }).click();
      await page
        .getByText("Memória e contexto do projeto desativados")
        .waitFor();
      await page.setViewportSize({ width: 390, height: 844 });
      if (await page.locator("aside .mobile").isVisible())
        await page.locator("aside .mobile").click();
      assert.ok(await page.evaluate(() => document.body.scrollWidth <= 390));
    } finally {
      await browser.close();
    }
  }
  await end();
  fs.cpSync(cwd, cwd + "2", { recursive: true });
  cwd += "2";
  await boot();
  const restored = await post("state");
  assert.equal(restored.mem[2].value, "Documentar");
  if (name) assert.match(restored.chats.at(-1).messages[1].body, /4/);
  await end();
});
