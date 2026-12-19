import fs from "node:fs";
import path from "node:path";
import { spawn, execFile } from "node:child_process";
import { promisify } from "node:util";
import { once } from "node:events";
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
const tmp = fs.mkdtempSync(path.resolve("validation/workspace-session-")),
  cwd = path.join(tmp, "studio"),
  dir = path.join(tmp, "sample");
fs.mkdirSync(dir);
fs.mkdirSync(cwd);
fs.cpSync("public", cwd + "/public", { recursive: true });
const file = dir + "/demo.js";
fs.writeFileSync(file, "const demo = 1;");
const child = spawn(
  process.execPath,
  [
    "--import",
    new URL("../tests/offline.mjs", import.meta.url).href,
    path.resolve("src/server.mjs"),
    "--headless",
  ],
  { cwd, stdio: ["ignore", "pipe", "inherit"] },
);
let browser;
try {
  const url = String((await once(child.stdout, "data"))[0]).trim();
  browser = await chromium.launch({ channel: "chrome", headless: true });
  const p = await browser.newPage();
  p.setDefaultTimeout(18000);
  p.on("pageerror", console.error);
  p.on("response", (r) => {
    if (r.url().includes("openFolder")) console.log("openFolder", r.status());
  });
  p.on("dialog", async (d) => {
    console.log(d.message());
    await d.accept();
  });
  await p.route("**/*", (r) =>
    r.request().url().startsWith("http://127.0.0.1:")
      ? r.continue()
      : r.abort(),
  );
  await p.route("**/openFolder", (r) =>
    r.continue({ postData: JSON.stringify({ start: dir }) }),
  );
  await p.goto(url);
  await p.getByText("Abrir Projeto", { exact: false }).first().click();
  await promisify(execFile)(
    "powershell.exe",
    [
      "-NoProfile",
      "-ExecutionPolicy",
      "Bypass",
      "-File",
      "validation/select-test-folder.ps1",
      String(child.pid),
      dir,
    ],
    { windowsHide: true, timeout: 20000 },
  );
  console.log("Seleção enviada");
  await p.locator(".workbench").waitFor();
  assert.equal(
    await p.locator(".workbench .wbbar>span").first().innerText(),
    dir,
  );
  console.log("Seletor OK");
  await p.locator(".workbench select").first().selectOption("Agente");
  await p.waitForFunction(
    () => document.querySelector(".workbench select").value === "Agente",
  );
  await p.locator(".explore").getByText("demo.js", { exact: false }).click();
  await p.locator(".cm-content").click();
  await p.keyboard.press("Control+a");
  await p.keyboard.insertText("const demo = 2;");
  await p.getByText("Revisar edição").click();
  await p.getByText("Aprovar alteração").click();
  await p.getByText("Relatório · demo.js").waitFor();
  assert.equal(fs.readFileSync(file, "utf8"), "const demo = 2;");
  fs.writeFileSync(file, "const demo = 3;");
  await p.waitForFunction(() =>
    document.querySelector(".cm-content")?.innerText.includes("3;"),
  );
  console.log("CodeMirror + gravação + monitor OK");
} catch (e) {
  console.error(e);
  process.exitCode = 1;
} finally {
  await browser?.close();
  if (child.exitCode === null) {
    await promisify(execFile)("taskkill.exe", [
      "/PID",
      String(child.pid),
      "/T",
      "/F",
    ]).catch(() => child.kill());
  }
  await new Promise((r) => setTimeout(r, 900));
  fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 4 });
}
