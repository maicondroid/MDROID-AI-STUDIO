import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
const tmp = fs.mkdtempSync(path.resolve("validation/workspace-session-"));
const root = path.join(tmp, "Teste MDroid 3a2c");
fs.mkdirSync(root);
try {
  for (const f of [
    "public",
    "src",
    "Windows",
    "package.json",
    "MDROIDStart.exe",
  ])
    fs.cpSync(f, path.join(root, f), { recursive: true });
  fs.mkdirSync(path.join(root, "Models"));
  const name = fs
    .readdirSync("Models")
    .find((n) => n.includes("0.5b-") && n.endsWith(".gguf"));
  fs.linkSync(path.resolve("Models", name), path.join(root, "Models", name));
  fs.symlinkSync(
    path.resolve("node_modules"),
    path.join(root, "node_modules"),
    "junction",
  );
  const result = spawnSync(process.execPath, ["launcher/test.mjs", root], {
    stdio: "inherit",
    windowsHide: true,
    timeout: 100000,
  });
  if (result.status !== 0) throw Error("Teste de inicialização falhou");
} finally {
  if (fs.existsSync(path.join(root, "node_modules")))
    fs.unlinkSync(path.join(root, "node_modules"));
  fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5 });
}
