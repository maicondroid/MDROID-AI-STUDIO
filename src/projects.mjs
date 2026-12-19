import fs from "node:fs";
import path from "node:path";
import { execFile } from "node:child_process";
import { createPatch } from "diff";
import { state, save, db, index, mem, memory } from "./storage.mjs";
const ignore =
  /^(node_modules|library|temp|build|dist|obj|bin|logs|target|vendor|__pycache__|coverage|packages-cache|userSettings|\.git|\.gradle|\.idea|\.vs|\.ssh|\.aws|\.config|\.npm|\.codex|\.venv|venv|\.cache)$/i;
const sensitive =
  /^\.|password|passwd|credential|secret|token|key(store)?\b|auth\.json|local\.properties|gradle\.properties|google-services|service.account|\.pem$|\.pfx$|\.jks$/i;
const allowed =
  /\.(txt|md|log|csv|java|kt|kts|gradle|dart|cs|csproj|sln|php|sql|html?|css|scss|[cm]?[jt]sx?|py|c|h|cpp|hpp|swift|json|xml|yaml|yml|toml|rs|go|sh|vue|svelte|shader|glsl|rb|ini|properties|lock|pbxproj)$/i;
export function check(name, body = "") {
  if (
    typeof name !== "string" ||
    !allowed.test(name) ||
    name
      .split("/")
      .some(
        (x) =>
          !x ||
          ignore.test(x) ||
          sensitive.test(x) ||
          /[\\:*?"<>|\x00-\x1f]|[. ]$/.test(x) ||
          /^(con|prn|aux|nul|com\d|lpt\d)\b/i.test(x),
      )
  )
    throw Error("Caminho protegido ou formato não aceito");
  if (
    typeof body !== "string" ||
    body.length > 1e6 ||
    /\0|-----BEGIN .*PRIVATE KEY|(?:password|api[_-]?key|secret|access_token)\s*["']?\s*[:=]\s*["']?[^\s"']{5}|ghp_\w{20}|sk-[\w-]{20}/i.test(
      body,
    )
  )
    throw Error("Conteúdo sensível, binário ou grande demais");
}
export const root = (p) => {
  if (!state.projects.some((a) => a.id === p))
    throw Error("Selecione um projeto");
  return "Projects/" + p;
};
function locate(p, file) {
  check(file);
  let dst = root(p);
  for (const part of ["", ...file.split("/")]) {
    if (part) dst += "/" + part;
    const st = fs.lstatSync(dst, { throwIfNoEntry: false });
    if (st && (st.isSymbolicLink() || (st.isFile() && st.nlink > 1)))
      throw Error("Link recusado");
  }
  return dst;
}
export function read(p, file) {
  const f = locate(p, file);
  if (!fs.existsSync(f)) return null;
  const body = fs.readFileSync(f, "utf8");
  check(file, body);
  return body;
}
export function scan(p, source) {
  const dir = root(p),
    list = [];
  let bytes = 0;
  function visit(base, rel = "") {
    for (const item of fs.readdirSync(base, { withFileTypes: true })) {
      const name = item.name,
        from = path.join(base, name),
        file = rel + name;
      if (item.isSymbolicLink() || ignore.test(name) || sensitive.test(name))
        continue;
      if (item.isDirectory()) {
        visit(from, file + "/");
        continue;
      }
      if (!item.isFile() || fs.statSync(from).size > 1e6) continue;
      let body;
      try {
        check(file);
        body = new TextDecoder("utf8", { fatal: true }).decode(
          fs.readFileSync(from),
        );
        check(file, body);
      } catch {
        continue;
      }
      bytes += body.length;
      if (bytes > 50e6 || list.length >= 5000)
        throw Error("Limite de 50 milhões de caracteres ou 5.000 arquivos");
      if (source) {
        const f = locate(p, file);
        fs.mkdirSync(path.dirname(f), { recursive: true });
        fs.writeFileSync(f, body, { flag: "wx" });
      }
      index(p, file, body);
      list.push(file);
    }
  }
  db.exec("BEGIN");
  try {
    db.prepare("DELETE FROM chunks WHERE p=?").run(p);
    visit(source || dir);
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
  return list;
}
export function project({ name, source }) {
  if (!name?.trim()) throw Error("Informe o nome");
  if (source) {
    source = fs.realpathSync(source);
    const here = fs.realpathSync(".");
    if (
      [here, source].some(
        (v, i) => !path.relative(v, i ? here : source).startsWith(".."),
      )
    )
      throw Error("Escolha uma pasta externa ao Studio");
  }
  const id = crypto.randomUUID();
  fs.mkdirSync("Projects/" + id);
  state.projects.push({ id, name });
  for (const note of memory) mem(id, note, "");
  try {
    const files = scan(id, source);
    mem(
      id,
      "PROJECTS.md",
      name + "\n" + files.length + " arquivos importados.",
    );
    mem("", "PROJECTS.md", mem("", "PROJECTS.md") + "\n- " + name + " · " + id);
    state.config.project = id;
    save();
  } catch (e) {
    state.projects.pop();
    throw e;
  }
}
export const commands = {
  "Git status": ["git", "status", "--short"],
  "Git diff": ["git", "diff", "--no-ext-diff"],
  "Git init": ["git", "init"],
  "Testes Node": ["node", "--test"],
  "Testes Python": ["python", "-m", "unittest", "discover"],
  "Testes Rust": ["cargo", "test"],
};
function exec(p, args) {
  return new Promise((resolve) =>
    execFile(
      args[0] === "node" ? process.execPath : args[0],
      args.slice(1),
      { cwd: root(p), windowsHide: true, timeout: 60000, maxBuffer: 120000 },
      (e, out, err) => resolve((e ? e.message : "OK") + "\n" + out + err),
    ),
  );
}
const plans = new Map();
export function plan(p, { file, body, command, undo }) {
  if (state.config.mode !== "Agente") throw Error("Ative o modo Agente");
  const files = scan(p);
  if (undo) {
    const prev = state.logs.find((l) => l.id === undo && l.p === p && l.file);
    if (!prev) throw Error("Backup não encontrado");
    const data = JSON.parse(fs.readFileSync("Backups/" + prev.id + ".json"));
    file = prev.file;
    body = data.before;
    if (read(p, file) !== data.body)
      throw Error("Arquivo mudou após a alteração");
  }
  if (command && !Object.hasOwn(commands, command))
    throw Error("Comando não permitido");
  if (!file && !command) throw Error("Plano vazio");
  const before = file ? read(p, file) : null;
  if (file) {
    if (body !== null || !undo) check(file, body);
    if (body === undefined || body === before) throw Error("Sem diferenças");
    if (!undo && body === null) throw Error("Exclusão recusada");
  }
  const id = crypto.randomUUID();
  plans.clear();
  plans.set(id, { p, file, body, before, command, time: Date.now() });
  return {
    id,
    summary:
      files.length +
      " arquivos analisados. " +
      (file
        ? (body === null
            ? "Remover arquivo criado"
            : before === null
              ? "Criar"
              : "Editar") +
          " " +
          file +
          " com backup e verificação de leitura. "
        : "") +
      (command
        ? "Executar " +
          commands[command].join(" ") +
          " com permissões do usuário. Pode alterar arquivos fora do backup e acessar a rede."
        : "Sem comando de testes selecionado."),
    diff: file ? createPatch(file, before ?? "", body ?? "") : "",
  };
}
export async function apply(p, id) {
  const a = plans.get(id);
  plans.delete(id);
  if (
    !a ||
    a.p !== p ||
    state.config.mode !== "Agente" ||
    Date.now() - a.time > 300000
  )
    throw Error("Plano expirado");
  const { file, body, before, command } = a;
  let result = "";
  if (command) {
    const snapshot = Object.fromEntries(
      scan(p).map((name) => [name, read(p, name)]),
    );
    fs.writeFileSync(
      "Backups/" + id + ".project.json",
      JSON.stringify(snapshot),
      { flag: "wx" },
    );
  }
  if (file) {
    if (read(p, file) !== before)
      throw Error("Arquivo mudou. Revise novamente.");
    fs.writeFileSync("Backups/" + id + ".json", JSON.stringify(a), {
      flag: "wx",
    });
    const dst = locate(p, file);
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    if (body === null) fs.unlinkSync(dst);
    else {
      fs.writeFileSync(dst + "." + id, body, { flag: "wx" });
      fs.renameSync(dst + "." + id, dst);
    }
    result =
      read(p, file) === body ? "Leitura conferida." : "Falha na verificação.";
    index(p, file, body || "");
    if (body !== null && /\.json$/i.test(file))
      try {
        JSON.parse(body);
        result += " JSON válido.";
      } catch (e) {
        result += e.message;
      }
    if (body !== null && /\.[cm]?js$/i.test(file))
      result += await exec(p, ["node", "--check", "./" + file]);
  }
  if (command) result += await exec(p, commands[command]);
  const record = {
    p,
    id,
    file,
    command,
    result,
    date: new Date().toISOString(),
  };
  state.logs.unshift(record);
  save();
  fs.appendFileSync("Logs/actions.jsonl", JSON.stringify(record) + "\n");
  mem(
    p,
    "CHANGELOG.md",
    mem(p, "CHANGELOG.md") +
      "\n- " +
      record.date +
      " " +
      (file || "") +
      " " +
      (command || "") +
      " " +
      result.slice(0, 100),
  );
}
