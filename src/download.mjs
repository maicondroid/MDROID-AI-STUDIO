import fs from "node:fs";
import { createHash } from "node:crypto";
import { models } from "./engine.mjs";
export const catalog = ["0.5", "1.5", "3", "7", "14"].map((n, i) => {
  const file = "qwen2.5-coder-" + n + "b-instruct-q4_k_m.gguf";
  return {
    file,
    ram: [3, 5, 7, 10, 18][i],
    url:
      "https://huggingface.co/Qwen/Qwen2.5-Coder-" +
      n +
      "B-Instruct-GGUF/resolve/main/" +
      file,
  };
});
export let download = null,
  error = "";
let controller;
export const pause = () => controller?.abort();
export async function start(file) {
  const spec = catalog.find((c) => c.file === file);
  if (!spec || download || models().includes(file))
    throw Error("Modelo indisponível ou transferência em curso");
  const path = "Models/" + file,
    part = path + ".part";
  controller = new AbortController();
  const signal = controller.signal;
  error = "";
  const n = fs.existsSync(part) ? fs.statSync(part).size : 0;
  download = { file, done: n };
  try {
    const res = await fetch(spec.url, {
      headers: n ? { Range: "bytes=" + n + "-" } : {},
      signal,
    });
    if (!res.ok) throw Error("HTTP " + res.status);
    if (
      res.status === 206 &&
      !res.headers.get("content-range")?.startsWith("bytes " + n + "-")
    )
      throw Error("Faixa inválida");
    if (res.status !== 206) {
      fs.writeFileSync(part, "");
      download.done = 0;
    }
    download.total = download.done + Number(res.headers.get("content-length"));
    for await (const chunk of res.body) {
      fs.appendFileSync(part, chunk);
      download.done += chunk.length;
    }
    const h = createHash("sha256");
    for await (const chunk of fs.createReadStream(part)) h.update(chunk);
    const hash = h.digest("hex");
    if (
      file === catalog[1].file &&
      hash !==
        "cc324af070c2ecbfd324a30884d2f951a7ff756aba85cb811a6ec436933bb046"
    )
      throw Error("Hash inesperado");
    if (
      file === catalog[0].file &&
      hash !==
        "1d9614638d18024d0fbb36575a15f1302a3adf044df10345688ec4f6e1c4ff32"
    )
      throw Error("Hash inesperado");
    validate(part);
    fs.renameSync(part, path);
  } catch (e) {
    if (!signal.aborted) error = e.message;
  } finally {
    download = null;
  }
}
export function validate(path) {
  const fd = fs.openSync(path, "r"),
    b = Buffer.alloc(4);
  try {
    fs.readSync(fd, b);
    if (b.toString() !== "GGUF") throw Error("Cabeçalho GGUF ausente");
  } finally {
    fs.closeSync(fd);
  }
}
