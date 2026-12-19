import fs from "node:fs";
import path from "node:path";
const out = "dist/MDroid-AI-Studio/",
  rt = "dist/runtime/";
fs.mkdirSync(out, { recursive: true });
function copy(from, to = from, filter = () => true) {
  fs.cpSync(from, out + to, { recursive: true, filter });
}
for (const file of [
  "MDROIDStart.exe",
  "MDROIDStart.bat",
  "MDROIDImageSetup.bat",
  "MDROIDStop.bat",
  "MDROIDRepair.bat",
  "CHANGELOG.md",
  "public",
  "licenses",
  "src",
  "package.json",
  "Windows",
  "Linux",
  "macOS",
  "README.md",
])
  copy(file);
copy(
  "node_modules",
  "node_modules",
  (file) =>
    !/^node_modules\/(?:\.bin|typescript|@typescript|esbuild|@esbuild|playwright-core|lucide-react|@types|react|react-dom|highlight.js|marked|dompurify)(?:\/|$)/.test(
      file.split(path.sep).join("/"),
    ),
);
for (const group of ["@node-llama-cpp", "@napi-rs"])
  copy(rt + "node_modules/" + group, "node_modules/" + group);
copy(process.execPath, "Windows/node.exe");
for (const [target, to] of Object.entries({
  "linux-x64": "Linux/node",
  "darwin-x64": "macOS/node-x86_64",
  "darwin-arm64": "macOS/node-arm64",
})) {
  const source = rt + "node-v24.15.0-" + target;
  copy(source + "/bin/node", to);
  copy(source + "/LICENSE", "NODE-LICENSE.txt");
}
const file = "Models/qwen2.5-coder-0.5b-instruct-q4_k_m.gguf";
if (!fs.existsSync(out + file)) copy(file);
const coder = "Models/qwen2.5-coder-1.5b-instruct-q4_k_m.gguf";
if (fs.existsSync(coder) && !fs.existsSync(out + coder)) copy(coder);
for (const dir of "Projects Conversations Memory Database Backups Config Documents Logs Engines".split(
  " ",
))
  fs.mkdirSync(out + dir, { recursive: true });
console.log(path.resolve(out));
