import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { spawn, execFile } from "node:child_process";
import { once } from "node:events";
import { pipeline } from "node:stream/promises";
import { setTimeout as wait } from "node:timers/promises";
import { graph } from "./workflow.mjs";
let gpu;
function detectGPU() {
  if (process.platform !== "win32") return null;
  return (gpu ??= new Promise((resolve) =>
    execFile(
      "powershell.exe",
      [
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        `Get-ItemProperty 'HKLM:/SYSTEM/CurrentControlSet/Control/Class/{4d36e968-e325-11ce-bfc1-08002be10318}/0*' -ErrorAction SilentlyContinue | Where-Object { $_.'HardwareInformation.qwMemorySize' } | Sort-Object 'HardwareInformation.qwMemorySize' -Descending | Select-Object -First 1 DriverDesc,'HardwareInformation.qwMemorySize' | ConvertTo-Json -Compress`,
      ],
      { windowsHide: true, timeout: 5000 },
      (_, stdout) => {
        try {
          const data = JSON.parse(stdout);
          resolve({
            name: data.DriverDesc,
            total: data["HardwareInformation.qwMemorySize"],
          });
        } catch {
          resolve(null);
        }
      },
    ),
  ));
}
const root = "Engines/Image/",
  cats = {
    Image: "checkpoints",
    Vision: "clip_vision",
    ControlNet: "controlnet",
    Upscale: "upscale_models",
    LoRA: "loras",
    Adapter: "ipadapter",
  };
for (const d of [
  root,
  "Images/Generated",
  "Images/Edited",
  "Images/References",
  "Workflows",
  ...Object.keys(cats).map((k) => "Models/" + k),
])
  fs.mkdirSync(d, { recursive: true });
const read = (p, d) => (fs.existsSync(p) ? JSON.parse(fs.readFileSync(p)) : d);
const save = (p, v) => fs.writeFileSync(p, JSON.stringify(v, null, 2));
const settings = "Config/image.json",
  history = "Images/history.json";
const py = () =>
  root +
  "runtime/" +
  fs
    .readdirSync(root + "runtime")
    .find((n) => /^cpython-3\.12\.\d+-windows-x86_64-none$/.test(n)) +
  "/python.exe";
const url = "http://127.0.0.1:18288";
let child,
  abort,
  ws,
  job = {},
  timer;
const check = (b, m) => {
  if (!b) throw Error(m);
};
export function stopImages() {
  clearTimeout(timer);
  abort?.abort();
  ws?.close();
  child?.kill();
  child = null;
}
process.on("exit", stopImages);
async function call(p, data) {
  const r = await fetch(url + p, {
    signal: AbortSignal.timeout(10000),
    ...(data
      ? {
          method: "POST",
          body: JSON.stringify(data),
          headers: { "content-type": "application/json" },
        }
      : {}),
  });
  const t = await r.text();
  check(r.ok, t.slice(0, 1500));
  return t && JSON.parse(t);
}
function run(args) {
  const log = fs.openSync("Logs/image.log", "a");
  try {
    const proc = spawn(path.resolve(py()), args, {
      windowsHide: true,
      stdio: ["ignore", log, log],
      env: {
        ...process.env,
        HF_HUB_OFFLINE: "1",
        HF_HOME: path.resolve(root + "hf"),
        U2NET_HOME: path.resolve(root),
        PYTHONNOUSERSITE: "1",
        NUMBA_CACHE_DIR: path.resolve(root + "cache"),
      },
    });
    proc.on("error", () => {});
    return proc;
  } finally {
    fs.closeSync(log);
  }
}
async function start(a, signal) {
  const flags = a.cpu ? ["--cpu"] : a.economy ? ["--lowvram", "--cpu-vae"] : [];
  if (child && child.flags !== String(flags)) {
    child.kill();
    child = null;
    await wait(800);
  }
  if (!child) {
    check(
      fs.existsSync(root + "ComfyUI/main.py") &&
        fs.existsSync(root + "runtime") &&
        fs.existsSync(py()),
      "Instale o motor conforme o README.",
    );
    if (await call("/system_stats").catch(() => false))
      throw Error("Porta 18288 ocupada");
    fs.writeFileSync(
      root + "paths.yaml",
      "mdroid:\n  base_path: " +
        JSON.stringify(path.resolve("Models")) +
        "\n" +
        Object.entries(cats)
          .map(([k, v]) => "  " + v + ": " + k)
          .join("\n"),
    );
    const proc = (child = run([
      root + "ComfyUI/main.py",
      "--port",
      "18288",
      "--listen",
      "127.0.0.1",
      "--offline",
      "--extra-model-paths-config",
      root + "paths.yaml",
      "--input-directory",
      path.resolve("Images/References"),
      "--output-directory",
      path.resolve(root + "output"),
      ...flags,
    ]));
    proc.flags = String(flags);
    proc.on("exit", () => {
      if (child === proc) child = null;
    });
  }
  for (let i = 0; i < 240; i++) {
    signal.throwIfAborted();
    if (!child || !child.pid) break;
    if (await call("/system_stats").catch(() => false)) return;
    await wait(1000);
  }
  throw Error("ComfyUI indisponível. Consulte Logs/image.log");
}
function reference(data) {
  if (!data) return;
  check(/^data:image\/png;base64,/.test(data), "Referência PNG inválida");
  const name = crypto.randomUUID() + ".png";
  fs.writeFileSync(
    "Images/References/" + name,
    Buffer.from(data.split(",")[1], "base64"),
  );
  return name;
}
async function generate(a, signal) {
  const { photo, mask, face, ...config } = a;
  const input = reference(photo),
    area = reference(mask),
    portrait = reference(face);
  if (a.mode !== "Criação") check(input, "Envie a imagem original");
  if (a.mode === "Máscara") check(area, "Pinte a área a editar");
  if (a.seed === -1) config.seed = Math.floor(Math.random() * 2147483647);
  const id = crypto.randomUUID(),
    dir = a.mode === "Criação" ? "Generated" : "Edited";
  const record = (file) =>
    save(history, [
      { file, config, input, area, portrait },
      ...read(history, []),
    ]);
  save(settings, config);
  if (a.mode === "Remover fundo") {
    check(fs.existsSync(root + "u2netp.onnx"), "Falta u2netp.onnx");
    const file = dir + "/" + id + ".png";
    child = run([
      "-c",
      'from rembg import remove,new_session;import sys;open(sys.argv[2],"wb").write(remove(open(sys.argv[1],"rb").read(),session=new_session("u2netp",providers=["CPUExecutionProvider"])))',
      "Images/References/" + input,
      "Images/" + file,
    ]);
    const [code] = await once(child, "exit");
    child = null;
    check(code === 0, "Falha na remoção. Consulte Logs/image.log");
    record(file);
    return;
  }
  if (a.mode === "Ampliação")
    check(a.upscale, "Importe e selecione um modelo de ampliação");
  else {
    check(a.model, "Selecione um checkpoint");
    check(
      Number.isInteger(a.count) &&
        a.count >= 1 &&
        a.count <= 4 &&
        Number.isInteger(a.steps) &&
        a.steps >= 1 &&
        a.steps <= 100,
      "Quantidade ou etapas inválidas",
    );
    if (a.mode === "Criação")
      check(
        [a.width, a.height].every(
          (n) => Number.isInteger(n) && n % 8 === 0 && n >= 128 && n <= 2048,
        ),
        "Resolução inválida",
      );
  }
  const prompt = graph(config, input, area, portrait);
  save("Workflows/" + id + ".json", prompt);
  await start(a, signal);
  ws = new WebSocket(url.replace("http", "ws") + "/ws?clientId=" + id);
  ws.onmessage = (e) => {
    if (typeof e.data === "string") {
      const { type, data } = JSON.parse(e.data);
      if (type === "progress") job.percent = (100 * data.value) / data.max;
    }
  };
  job.label = "Processando";
  const { prompt_id } = await call("/prompt", { prompt, client_id: id });
  for (;;) {
    signal.throwIfAborted();
    check(child, "Motor encerrado. Consulte Logs/image.log");
    const result = (await call("/history/" + prompt_id))[prompt_id];
    if (!result) {
      await wait(700);
      continue;
    }
    check(
      result.status.status_str === "success",
      JSON.stringify(result.status.messages).slice(-1200),
    );
    const files = Object.values(result.outputs).flatMap((v) => v.images || []);
    check(files.length, "Sem saída de imagem");
    for (const f of files) {
      check(/^MDroid_[\w-]+\.png$/.test(f.filename), "Saída inválida");
      const file = dir + "/" + crypto.randomUUID() + ".png";
      const output = root + "output/" + f.filename;
      if (a.mode === "Máscara") {
        const { PNG } = await import("pngjs");
        const decode = (p) => PNG.sync.read(fs.readFileSync(p));
        const original = decode("Images/References/" + input),
          selection = decode("Images/References/" + area),
          result = decode(output);
        check(
          [original, selection].every(
            (v) => v.width === result.width && v.height === result.height,
          ),
          "Máscara incompatível",
        );
        for (let i = 0; i < result.data.length; i += 4) {
          if (selection.data[i] === 0)
            result.data.writeUInt32LE(original.data.readUInt32LE(i), i);
        }
        fs.writeFileSync("Images/" + file, PNG.sync.write(result));
      } else fs.copyFileSync(output, "Images/" + file);
      record(file);
    }
    return;
  }
}
function model(k, name) {
  check(
    Object.hasOwn(cats, k) && /^[\w .()+-]+\.safetensors$/i.test(name),
    "Modelo inválido",
  );
  return "Models/" + k + "/" + name;
}
export async function images(op, a = {}, req) {
  if (op === "status") return job;
  if (op === "cancel") {
    stopImages();
    return true;
  }
  if (op === "info")
    return {
      ram: os.totalmem(),
      gpu: await detectGPU(),
      settings: read(settings, {}),
      history: read(history, []),
      models: Object.fromEntries(
        Object.keys(cats).map((k) => [
          k,
          fs
            .readdirSync("Models/" + k)
            .filter((n) => /^[\w .()+-]+\.safetensors$/i.test(n))
            .map((name) => ({ name, size: fs.statSync(model(k, name)).size })),
        ]),
      ),
    };
  if (op === "read") {
    check(
      /^(Generated|Edited|References)\/[a-f0-9-]{36}\.png$/.test(a.file),
      "Arquivo inválido",
    );
    return (
      "data:image/png;base64," + fs.readFileSync("Images/" + a.file, "base64")
    );
  }
  check(!job.busy, "Aguarde o processamento");
  if (op === "generate") {
    clearTimeout(timer);
    if (a.mode === "Remover fundo") stopImages();
    abort = new AbortController();
    job = { busy: true, label: "Iniciando motor" };
    try {
      await generate(a, abort.signal);
      return true;
    } finally {
      job = {};
      ws?.close();
      abort = null;
      timer = setTimeout(stopImages, a.economy ? 1 : 120000);
      timer.unref();
    }
  }
  const file = model(a.category, a.name);
  if (op === "delete") {
    fs.unlinkSync(file);
    return true;
  }
  check(!fs.existsSync(file), "Nome já utilizado");
  let source = req;
  if (op === "download") {
    check(
      /^https:\/\/huggingface\.co\/[\w.-]+\/[\w.-]+\/resolve\/[\w./-]+\.safetensors$/.test(
        a.url,
      ),
      "Informe o link direto do Hugging Face",
    );
    const r = await fetch(a.url);
    check(r.ok, "Download HTTP " + r.status);
    source = r.body;
  } else check(op === "import", "Operação desconhecida");
  const tmp = file + crypto.randomUUID() + ".part";
  try {
    await pipeline(source, fs.createWriteStream(tmp, { flags: "wx" }));
    const fd = fs.openSync(tmp, "r");
    try {
      const buf = Buffer.alloc(9);
      fs.readSync(fd, buf);
      check(
        buf[8] === 123 &&
          buf.readBigUInt64LE() < fs.statSync(tmp, { bigint: true }).size,
        "Cabeçalho inválido",
      );
    } finally {
      fs.closeSync(fd);
    }
    fs.renameSync(tmp, file);
  } finally {
    fs.rmSync(tmp, { force: true });
  }
  return true;
}
