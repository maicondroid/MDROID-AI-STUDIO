import React, { useEffect, useRef, useState } from "react";
import "./studio.css";
export function intent(text: string) {
  const s = text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  if (/remov\w* .*fundo|tir\w* .*fundo/.test(s)) return "Remover fundo";
  if (/amplie|upscale|melhor\w* .*qualidade.*(foto|imagem)/.test(s))
    return "Ampliação";
  if (/(troqu|mud|alter)\w* .*?(roupa|cenario|fundo)/.test(s)) return "Máscara";
  if (/(edit|melhor|retoc)\w* .*?(foto|imagem|iluminacao)/.test(s))
    return "Edição";
  return /(cri|ger|desenh|fac)\w* .*?(imagem|foto|icone|textura|sprite|sticker|logo|ilustracao|papel de parede|cenario|banner|botao para jogo)/.test(
    s,
  )
    ? "Criação"
    : "";
}
const assets = [
  "Livre",
  "Android icon",
  "iOS icon",
  "Promotional artwork",
  "Feature Graphic",
  "Loading screen",
  "Game button",
  "App UI",
  "Unity texture",
  "Vehicle texture",
  "Character",
  "Sprite",
  "Landscape",
  "Wallpaper",
  "Sticker",
  "Logo",
];
const defaults = {
  negative: "",
  model: "sd15.safetensors",
  width: 512,
  height: 512,
  steps: 20,
  count: 1,
  seed: -1,
  cpu: true,
  economy: true,
  strength: 0.55,
  pad: 64,
  weight: 0.8,
  faceMode: "PLUS FACE (portraits)",
  asset: "Livre",
};
async function bitmap(src) {
  const img = new Image();
  img.src = src;
  await img.decode();
  const canvas = document.createElement("canvas"),
    scale = Math.min(1, 2048 / Math.max(img.width, img.height));
  canvas.width = Math.max(8, Math.floor((img.width * scale) / 8) * 8);
  canvas.height = Math.max(8, Math.floor((img.height * scale) / 8) * 8);
  canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas;
}
function Thumbnail({ file, api }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [src, set] = useState("");
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      api("image/read", { file })
        .then(async (value) => {
          const img = new Image();
          img.src = value;
          await img.decode();
          const canvas = document.createElement("canvas");
          canvas.width = 72;
          canvas.height = 72;
          const scale = 72 / Math.max(img.width, img.height);
          const w = img.width * scale,
            h = img.height * scale;
          canvas
            .getContext("2d")
            .drawImage(img, (72 - w) / 2, (72 - h) / 2, w, h);
          set(canvas.toDataURL());
        })
        .catch(() => {});
    });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [file]);
  return (
    <span ref={ref}>
      {src && <img width={64} height={64} src={src} alt="" />}
    </span>
  );
}
export function Studio({ api, token, stats, initial, prompt, close }) {
  const [a, set] = useState<any>({ ...defaults, prompt, mode: initial }),
    [info, update] = useState<any>(),
    [photo, source] = useState(""),
    [face, portrait] = useState(""),
    [selected, select] = useState<any>(),
    [result, show] = useState(""),
    [busy, run] = useState(false),
    [job, progress] = useState<any>({}),
    [error, warn] = useState(""),
    [category, cat] = useState("Image"),
    [url, link] = useState(""),
    [brush, size] = useState(45);
  const mask = useRef<HTMLCanvasElement>(null);
  const patch = (v) => set((old) => ({ ...old, ...v }));
  const call = (op, args = {}) => api("image/" + op, args);
  async function display(item) {
    select(item);
    show(await call("read", { file: item.file }));
  }
  async function refresh(first = false) {
    const data = await call("info");
    update(data);
    if (first)
      patch({
        ...data.settings,
        economy: data.settings.economy ?? true,
        mode: initial,
        prompt: prompt || data.settings.prompt || "",
        seed: -1,
        asset: /ícone/i.test(prompt) ? assets[1] : "Livre",
      });
    if (data.history.length) await display(data.history[0]);
  }
  useEffect(() => {
    refresh(true).catch((e) => warn(e.message));
  }, []);
  async function task(fn) {
    run(true);
    warn("");
    try {
      await fn();
      await refresh();
    } catch (e) {
      warn(e.message);
    } finally {
      run(false);
      progress({});
    }
  }
  const selectField = (key, label, items) => (
    <label>
      {label}
      <select
        value={a[key] || ""}
        onChange={(e) => patch({ [key]: e.target.value })}
      >
        {items.map((v) => (
          <option key={v} value={v}>
            {v || "Nenhum"}
          </option>
        ))}
      </select>
    </label>
  );
  const number = (key, label, min, max, step = 1) => (
    <label>
      {label}
      <input
        type="number"
        value={a[key]}
        min={min}
        max={max}
        step={step}
        onChange={(e) => patch({ [key]: +e.target.value })}
      />
    </label>
  );
  function upload(label, cb) {
    return (
      <label>
        {label}
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={async (e) => {
            const file = e.target.files[0];
            if (!file) return;
            const src = URL.createObjectURL(file);
            try {
              cb((await bitmap(src)).toDataURL());
            } catch {
              warn("Imagem inválida");
            } finally {
              URL.revokeObjectURL(src);
            }
          }}
        />
      </label>
    );
  }
  async function generate() {
    const canvas = mask.current;
    let area = "";
    if (canvas) {
      const c = document.createElement("canvas");
      c.width = canvas.width;
      c.height = canvas.height;
      const ctx = c.getContext("2d");
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(canvas, 0, 0);
      if (
        !ctx
          .getImageData(0, 0, c.width, c.height)
          .data.some((n, i) => i % 4 === 0 && n)
      )
        throw Error("Pinte a área para editar");
      area = c.toDataURL();
    }
    const poll = setInterval(
      () =>
        call("status")
          .then(progress)
          .catch(() => {}),
      900,
    );
    try {
      await call("generate", {
        ...a,
        prompt: (a.asset === "Livre" ? "" : a.asset + ", ") + a.prompt,
        photo,
        mask: area,
        face,
      });
    } finally {
      clearInterval(poll);
    }
  }
  async function download(format) {
    const img = new Image();
    img.src = result;
    await img.decode();
    const c = document.createElement("canvas");
    c.width = img.width;
    c.height = img.height;
    const ctx = c.getContext("2d");
    if (format === "jpeg") {
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, c.width, c.height);
    }
    ctx.drawImage(img, 0, 0);
    const el = document.createElement("a");
    el.href = c.toDataURL("image/" + format, 0.95);
    el.download = "MDroid-" + selected.config.seed + "." + format;
    el.click();
  }
  const models = info?.models || {};
  const model = (key, label, k) =>
    selectField(key, label, ["", ...(models[k] || []).map((m) => m.name)]);
  const gb = (n) => (n / 2 ** 30).toFixed(1) + " GB";
  return (
    <div className="studio" role="dialog" aria-label="MDroid Image Studio">
      <div className="bar">
        <strong>◈ MDroid Image Studio</strong>
        <small>
          RAM {info && gb(info.ram)} · VRAM{" "}
          {info?.gpu?.total
            ? info.gpu.name + " · " + gb(info.gpu.total)
            : stats.vram?.total
              ? gb(stats.vram.total)
              : "indisponível"}
        </small>
        <button disabled={busy} onClick={close}>
          Voltar ao chat ×
        </button>
      </div>
      <div className="workspace">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            task(generate);
          }}
        >
          <fieldset disabled={busy}>
            {selectField("mode", "Ferramenta", [
              "Criação",
              "Edição",
              "Máscara",
              "Expandir",
              "Ampliação",
              "Remover fundo",
            ])}
            {selectField("asset", "Recursos para apps e jogos", assets)}
            <label>
              Prompt
              <textarea
                rows={3}
                value={a.prompt}
                onChange={(e) => patch({ prompt: e.target.value })}
              />
            </label>
            <label>
              Prompt negativo
              <textarea
                value={a.negative}
                onChange={(e) => patch({ negative: e.target.value })}
              />
            </label>
            {model("model", "Checkpoint", "Image")}
            {upload("Original ou mapa de controle", source)}
            {a.mode === "Criação" && photo && !a.control && (
              <small>
                Escolha Edição ou Máscara para usar a foto como base.
              </small>
            )}
            {photo && (
              <>
                <div className="paint">
                  <img
                    src={photo}
                    onLoad={(e) => {
                      const c = mask.current;
                      if (c) {
                        c.width = e.currentTarget.naturalWidth;
                        c.height = e.currentTarget.naturalHeight;
                      }
                    }}
                  />
                  {a.mode === "Máscara" && (
                    <canvas
                      ref={mask}
                      width={
                        document.querySelector<HTMLImageElement>(".paint img")
                          ?.naturalWidth || 512
                      }
                      height={
                        document.querySelector<HTMLImageElement>(".paint img")
                          ?.naturalHeight || 512
                      }
                      onPointerDown={(e) => {
                        e.currentTarget.setPointerCapture(e.pointerId);
                        draw(e, brush);
                      }}
                      onPointerMove={(e) => {
                        if (e.buttons) draw(e, brush);
                      }}
                    />
                  )}
                </div>
                {a.mode === "Máscara" && (
                  <>
                    <label>
                      Pinte apenas o que deseja alterar
                      <input
                        type="range"
                        min="4"
                        max="200"
                        value={brush}
                        onChange={(e) => size(+e.target.value)}
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => (mask.current.width = mask.current.width)}
                    >
                      Limpar máscara
                    </button>
                  </>
                )}
                <button type="button" onClick={() => source("")}>
                  Retirar original
                </button>
              </>
            )}
            {a.mode === "Criação" && (
              <>
                <label>
                  Proporção
                  <select
                    value={a.width + "x" + a.height}
                    onChange={(e) => {
                      if (!e.target.value) return;
                      const [width, height] = e.target.value
                        .split("x")
                        .map(Number);
                      patch({ width, height });
                    }}
                  >
                    <option value="">Personalizada</option>
                    <option value="384x384">1:1 econômico</option>
                    <option value="512x512">1:1</option>
                    <option value="768x432">16:9</option>
                    <option value="432x768">9:16</option>
                    <option value="1024x1024">1:1 SDXL</option>
                  </select>
                </label>
                {number("width", "Largura", 128, 2048, 8)}
                {number("height", "Altura", 128, 2048, 8)}
              </>
            )}
            {a.mode === "Expandir" && number("pad", "Margem", 8, 512, 8)}
            {a.mode === "Edição" &&
              number("strength", "Intensidade", 0.01, 1, 0.01)}
            {a.mode === "Ampliação"
              ? model("upscale", "Ampliação", "Upscale")
              : a.mode !== "Remover fundo" && (
                  <>
                    {number("seed", "Seed (-1 aleatória)", -1, 4294967295)}
                    {number("count", "Quantidade", 1, 4)}
                    {number("steps", "Etapas", 1, 100)}
                  </>
                )}
            <details>
              <summary>Referência facial e controles</summary>
              {model("lora", "LoRA", "LoRA")}
              {model("control", "ControlNet", "ControlNet")}
              {upload("IP-Adapter · requer extensão e pesos", portrait)}
              {face && (
                <button type="button" onClick={() => portrait("")}>
                  Retirar referência facial
                </button>
              )}
              {selectField("faceMode", "Adaptador", [
                "PLUS FACE (portraits)",
                "PLUS (high strength)",
                "STANDARD (medium strength)",
              ])}
              {number("weight", "Peso", 0, 2, 0.05)}
              <small>
                Fidelidade facial variável. Deixe o rosto fora da máscara para
                protegê-lo.
              </small>
            </details>
            {Object.entries({
              cpu: "CPU",
              economy: "Econômico · liberar modelos",
              flux: "FLUX integrado",
            }).map(([k, label]) => (
              <label key={k}>
                <input
                  type="checkbox"
                  checked={!!a[k]}
                  onChange={(e) => patch({ [k]: e.target.checked })}
                />
                {label}
              </label>
            ))}
            {!a.cpu && (
              <small>
                A instalação padrão requer CPU. GPU exige outro runtime
                compatível.
              </small>
            )}
            <button className="primary">Gerar imagem</button>
          </fieldset>
          {busy && (
            <>
              <progress max="100" value={job.percent} />
              {job.label || "Aguarde"}
              {job.busy && (
                <button type="button" onClick={() => call("cancel")}>
                  Cancelar
                </button>
              )}
            </>
          )}
          {error && <p role="alert">{error}</p>}
        </form>
        <div className="preview">
          {result ? (
            <>
              <img src={result} alt="Resultado local" />
              <div className="bar">
                <button
                  onClick={() => {
                    source(result);
                    patch({
                      ...selected.config,
                      asset: "Livre",
                      mode: "Edição",
                    });
                  }}
                >
                  Editar novamente
                </button>
                {["png", "jpeg", "webp"].map((f) => (
                  <button key={f} onClick={() => download(f)}>
                    Salvar {f.toUpperCase()}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <h2>Seu resultado aparecerá aqui</h2>
          )}
          <details open>
            <summary>Galeria local · {info?.history.length || 0}</summary>
            {info?.history.map((item) => (
              <button key={item.file} onClick={() => display(item)}>
                <Thumbnail file={item.file} api={api} />
                {item.config.mode} · {item.config.seed} ·{" "}
                {item.config.prompt.slice(0, 55)}
              </button>
            ))}
          </details>
          <details>
            <summary>Gerenciar modelos de imagem</summary>
            <select value={category} onChange={(e) => cat(e.target.value)}>
              {Object.keys(models).map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
            {models[category]?.map((m) => (
              <p key={m.name}>
                {m.name} · {gb(m.size)} ·{" "}
                {category === "Image" &&
                m.name === "sd15.safetensors" &&
                m.size === 4265146304
                  ? "SD 1.5 · CreativeML Open RAIL-M · 8 GB+ sugeridos"
                  : "Licença e memória não verificadas"}{" "}
                ·{" "}
                {info.ram > m.size * 2
                  ? "RAM possivelmente suficiente"
                  : "RAM limitada"}{" "}
                <button
                  disabled={busy}
                  onClick={() =>
                    confirm("Excluir " + m.name + "?") &&
                    task(() => call("delete", { category, name: m.name }))
                  }
                >
                  Excluir
                </button>
              </p>
            ))}
            <label>
              Importar .safetensors
              <input
                type="file"
                accept=".safetensors"
                disabled={busy}
                onChange={(e) => {
                  const file = e.target.files[0];
                  if (file)
                    task(async () => {
                      const r = await fetch(
                        "/image/import?" +
                          new URLSearchParams({ category, name: file.name }),
                        {
                          method: "POST",
                          body: file,
                          headers: { "x-md": token },
                        },
                      );
                      if (!r.ok) throw Error(await r.text());
                    });
                }}
              />
            </label>
            <input
              placeholder="https://huggingface.co/…/resolve/main/….safetensors"
              value={url}
              onChange={(e) => link(e.target.value)}
            />
            <button
              disabled={busy}
              onClick={() =>
                task(() =>
                  call("download", {
                    category,
                    url,
                    name: url.split("/").pop(),
                  }),
                )
              }
            >
              Baixar modelo
            </button>
            <button disabled={busy} onClick={() => call("cancel")}>
              Descarregar motor
            </button>
          </details>
        </div>
      </div>
    </div>
  );
}
function draw(e, brush) {
  const c = e.currentTarget,
    r = c.getBoundingClientRect(),
    ctx = c.getContext("2d");
  ctx.fillStyle = "white";
  ctx.beginPath();
  ctx.arc(
    ((e.clientX - r.left) * c.width) / r.width,
    ((e.clientY - r.top) * c.height) / r.height,
    brush / 2,
    0,
    Math.PI * 2,
  );
  ctx.fill();
}
