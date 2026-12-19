import { chromium } from "playwright-core";
import { spawn } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
const cwd = fs.mkdtempSync("validation/image-session-");
const item = JSON.parse(fs.readFileSync("Images/history.json"))[0];
fs.cpSync("public", cwd + "/public", { recursive: true });
fs.mkdirSync(cwd + "/Images/" + item.file.split("/")[0], { recursive: true });
fs.copyFileSync("Images/" + item.file, cwd + "/Images/" + item.file);
fs.writeFileSync(cwd + "/Images/history.json", JSON.stringify([item]));
const child = spawn(
  process.execPath,
  [path.resolve("src/server.mjs"), "--headless"],
  { cwd, stdio: ["ignore", "pipe", "inherit"] },
);
let browser;
try {
  const url = String((await once(child.stdout, "data"))[0]).trim();
  browser = await chromium.launch({ channel: "chrome", headless: true });
  const p = await browser.newPage();
  p.setDefaultTimeout(8000);
  p.on("pageerror", console.error);
  await p.route("**/*", (r) =>
    r.request().url().startsWith("http://127.0.0.1:")
      ? r.continue()
      : r.abort(),
  );
  await p.goto(url);
  await p
    .locator(".composer textarea")
    .fill("Crie um ícone para meu aplicativo");
  await p.locator(".composer textarea").press("Enter");
  await p.locator(".preview > img").waitFor();
  for (const [ext, header] of [
    ["PNG", "89504e47"],
    ["JPEG", "ffd8"],
    ["WEBP", "52494646"],
  ]) {
    const [d] = await Promise.all([
      p.waitForEvent("download"),
      p.getByText("Salvar " + ext).click(),
    ]);
    assert(
      fs
        .readFileSync(await d.path())
        .toString("hex")
        .startsWith(header),
    );
    console.log(ext, "OK");
  }
  await p.getByText("Editar novamente").click();
  await p.locator(".paint img").waitFor();
} finally {
  await browser?.close();
  if (child.exitCode === null) {
    child.kill();
    await once(child, "exit");
  }
  fs.rmSync(cwd, { recursive: true, force: true });
}
