import fs from "node:fs";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import ignore from "ignore";
import { db, state, save, index, mem, memory } from "./storage.mjs";
import { check } from "./projects.mjs";
export function ensure(ok, message = "Parâmetro inválido") {
  if (!ok) throw Error(message);
}
export const projectInfo = (p) => state.projects.find((v) => v.id === p);
const canonical = (f) => fs.realpathSync.native(f);
const inside = (root, f) => {
  const r = path.relative(root, f);
  return (
    r !== "" &&
    !path.isAbsolute(r) &&
    r !== ".." &&
    !r.startsWith(".." + path.sep)
  );
};
function validRoot(dir) {
  const absolute = path.resolve(dir);
  ensure(
    fs.lstatSync(absolute).isDirectory() &&
      path.relative(absolute, canonical(absolute)) === "",
    "Pasta movida ou link recusado",
  );
  return absolute;
}
function identity(dir) {
  const st = fs.statSync(dir, { bigint: true });
  return String(st.dev) + ":" + String(st.ino);
}
export function folder(p) {
  const info = projectInfo(p);
  ensure(info, "Selecione um projeto");
  const dir = validRoot(info.location || path.join("Projects", p));
  if (info.identity)
    ensure(
      info.identity === identity(dir),
      "A pasta mudou. Use Relocalizar para confirmar o novo local.",
    );
  return dir;
}
export async function picker(start = "") {
  const windows = process.platform === "win32";
  const [cmd, ...args] = windows
    ? [
        "powershell.exe",
        "-NoProfile",
        "-STA",
        "-Command",
        `Add-Type -AssemblyName System.Windows.Forms
[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false)
$d=New-Object Windows.Forms.FolderBrowserDialog
if($env:MDROID_INITIAL_FOLDER){$d.SelectedPath=$env:MDROID_INITIAL_FOLDER}
$d.Description='MDroid - escolha a pasta ou crie um projeto'
if($d.ShowDialog() -eq 'OK'){[Console]::Write($d.SelectedPath)}`,
      ]
    : process.platform === "darwin"
      ? ["osascript", "-e", "POSIX path of (choose folder)"]
      : ["zenity", "--file-selection", "--directory"];
  const { stdout } = await promisify(execFile)(cmd, args, {
    windowsHide: true,
    env: {
      ...process.env,
      MDROID_INITIAL_FOLDER: typeof start === "string" ? start : "",
    },
  });
  return stdout.trimEnd();
}
export function linkProject(source, relocate) {
  const dir = validRoot(source),
    here = canonical(".");
  ensure(
    path.relative(dir, here) && !inside(dir, here) && !inside(here, dir),
    "Escolha uma pasta externa ao Studio",
  );
  const match = state.projects.find(
    (t) => t.location && path.relative(t.location, dir) === "",
  );
  if (relocate)
    ensure(
      projectInfo(relocate)?.location && (!match || match.id === relocate),
      "Vínculo inválido",
    );
  const info = relocate
    ? projectInfo(relocate)
    : match || { id: crypto.randomUUID() };
  const previous = { ...info };
  const fresh = !info.name;
  const id = info.id;
  if (fresh) state.projects.push(info);
  Object.assign(info, {
    identity: identity(dir),
    name: path.basename(dir) || dir,
    location:
      path.parse(dir).root === path.parse(here).root
        ? path.relative(here, dir)
        : dir,
  });
  try {
    const tree = activate(id, true);
    if (fresh) {
      for (const note of memory) mem(id, note, "");
      mem(id, "PROJECT.md", info.name + " · " + tree.tech.join(", "));
    }
    state.config.project = id;
    save();
    return id;
  } catch (e) {
    if (fresh) state.projects.pop();
    else Object.assign(info, previous);
    throw e;
  }
}
const blocked =
  /^(node_modules|library|temp|build|dist|obj|bin|target|vendor|__pycache__|coverage|packages-cache|usersettings|venv|cache|out|deriveddata|pods|debug|release|con|prn|aux|nul|com\d|lpt\d)(\.|$)|^\.|password|passwd|credential|secret|token|key(store)?\b|auth\.json|local\.properties|gradle\.properties|google-services|service.account|\.pem$|\.pfx$|\.jks$/i;
const image = /\.(png|jpe?g|webp|gif)$/i;
const unity = /\.(unity|prefab|asset|meta)$/i;
function segment(part) {
  ensure(
    part && !blocked.test(part) && !/[\\:*?"<>|\x00-\x1f~]|[. ]$/.test(part),
    "Caminho protegido",
  );
}
function rules(dir) {
  const ig = ignore();
  for (const name of [".gitignore", ".mdroidignore"]) {
    const f = path.join(dir, name),
      s = fs.lstatSync(f, { throwIfNoEntry: false });
    if (s) {
      ensure(
        s.isFile() && s.nlink === 1 && s.size < 1e6,
        "Arquivo de exclusões inválido",
      );
      ig.add(fs.readFileSync(f, "utf8"));
    }
  }
  return ig;
}
export function resolveLocal(p, file, kind = "text") {
  ensure(
    typeof file === "string" &&
      file.length < 1024 &&
      file.length > 0 &&
      !path.isAbsolute(file),
    "Caminho inválido",
  );
  const parts = file.split("/");
  let current = folder(p);
  for (let i = 0; i < parts.length; i++) {
    segment(parts[i]);
    const dest = path.join(current, parts[i]),
      s = fs.lstatSync(dest, { throwIfNoEntry: false });
    const directory = i < parts.length - 1 || kind === "dir";
    ensure(
      !rules(current).ignores(
        parts.slice(i).join("/") + (kind === "dir" ? "/" : ""),
      ),
      "Arquivo ignorado",
    );
    if (s)
      ensure(
        !s.isSymbolicLink() &&
          (directory ? s.isDirectory() : s.isFile() && s.nlink === 1) &&
          path.relative(dest, canonical(dest)) === "",
        "Link ou tipo recusado",
      );
    current = dest;
  }
  if (kind === "text")
    check(
      file
        .replace(/(^|\/)logs\//gi, "$1logfiles/")
        .replace(/\.(unity|prefab|asset|meta)$/i, ".yaml"),
    );
  if (kind === "image") ensure(image.test(file));
  return current;
}
function load(file, absolute) {
  const st = fs.lstatSync(absolute, { throwIfNoEntry: false });
  if (!st) return null;
  ensure(
    st.isFile() && st.nlink === 1 && st.size <= 1e6,
    "Arquivo muito grande ou protegido",
  );
  const text = new TextDecoder("utf8", { fatal: true, ignoreBOM: true }).decode(
    fs.readFileSync(absolute),
  );
  return validateText(text);
}
export function validateText(text) {
  check("content.txt", text);
  ensure(
    !/(?:bearer\s+[\w.-]{16}|AKIA[0-9A-Z]{16}|AIza[\w-]{30}|(?:mysql|postgres):\/\/[^\s/]+:[^\s/]+@)/i.test(
      text,
    ),
    "Possível credencial",
  );
  return text;
}
export function readLocal(p, file) {
  return load(file, resolveLocal(p, file));
}
export function picture(p, file) {
  const f = resolveLocal(p, file, "image");
  ensure(fs.statSync(f).size <= 12e6, "Imagem grande demais");
  return (
    "data:image/" +
    path.extname(f).slice(1).toLowerCase().replace("jpg", "jpeg") +
    ";base64," +
    fs.readFileSync(f, "base64")
  );
}
let current;
export function closeWatch() {
  if (!current) return;
  for (const w of current.watch.values()) w.close();
  for (const timer of current.timers.values()) clearTimeout(timer);
  current = undefined;
}
export function activate(p, force = false) {
  const dir = folder(p);
  if (!force && current?.p === p && current.dir === dir) return current;
  closeWatch();
  const tree = (current = {
    p,
    dir,
    files: new Map(),
    watch: new Map(),
    timers: new Map(),
    version: Date.now(),
    changes: [],
    tech: [],
    warning: "",
  });
  let initial = true,
    bytes = 0;
  const remove = (file) => {
    for (const name of tree.files.keys())
      if (name === file || name.startsWith(file + "/")) {
        tree.files.delete(name);
        index(p, name, "");
        tree.watch.get(name)?.close();
        tree.watch.delete(name);
      }
  };
  function update(file) {
    if (current !== tree) return;
    tree.timers.delete(file);
    if (/\.meta$/i.test(file)) return;
    if (/(^|\/)\.(gitignore|mdroidignore)$/.test(file)) {
      try {
        activate(p, true);
      } catch (e) {
        tree.warning = e.message;
      }
      return;
    }
    const had = tree.files.has(file);
    try {
      const type = fs.lstatSync(path.join(dir, file), {
        throwIfNoEntry: false,
      });
      if (!type) remove(file);
      else if (type.isDirectory()) {
        if (!tree.watch.has(file)) {
          const absolute = resolveLocal(p, file, "dir");
          const parts = file.split("/");
          const parents = parts.map((_, i) => {
            const name = parts.slice(0, i).join("/");
            return {
              prefix: name ? name.length + 1 : 0,
              ig: rules(path.join(dir, name)),
            };
          });
          walk(absolute, file, parents);
        }
      } else entry(file);
    } catch {
      remove(file);
    }
    if (had || tree.files.has(file)) {
      tree.version++;
      tree.changes.unshift({
        file,
        event: !tree.files.has(file)
          ? "removido"
          : had
            ? "modificado"
            : "criado",
      });
      tree.changes.length = Math.min(60, tree.changes.length);
    }
  }
  function entry(file, absolute) {
    const img = image.test(file);
    if (!absolute) absolute = resolveLocal(p, file, img ? "image" : "text");
    if (!img) {
      check(
        file
          .replace(/(^|\/)logs\//gi, "$1logfiles/")
          .replace(/\.(unity|prefab|asset|meta)$/i, ".yaml"),
      );
      const text = load(file, absolute);
      ensure(text !== null);
      if (!/\.meta$/i.test(file)) {
        if (!initial || bytes < 80000000) {
          index(p, file, text, initial);
          bytes += text.length;
        } else tree.warning = "Índice parcial · 80 milhões de caracteres";
      }
    }
    tree.files.set(file, img ? "image" : "text");
  }
  function walk(base, rel = "", parents = []) {
    const filters = [
      ...parents,
      { prefix: rel ? rel.length + 1 : 0, ig: rules(base) },
    ];
    if (rel) tree.files.set(rel, "dir");
    try {
      const watcher = fs.watch(base, { persistent: false }, (_, name) => {
        if (!name || current !== tree || /[\\/]/.test(name)) return;
        const file = (rel ? rel + "/" : "") + name;
        clearTimeout(tree.timers.get(file));
        tree.timers.set(
          file,
          setTimeout(() => update(file), 160),
        );
      });
      watcher.on("error", () => {
        tree.warning = "Monitor indisponível em " + rel;
      });
      tree.watch.set(rel, watcher);
    } catch {
      tree.warning = "Limite de monitoramento atingido";
    }
    const priority = (n) =>
      /^(scripts|assets|app|src|ProjectSettings|Packages)$/i.test(n)
        ? 0
        : /\.meta$/i.test(n)
          ? 2
          : 1;
    for (const item of fs
      .readdirSync(base, { withFileTypes: true })
      .sort((a, b) => priority(a.name) - priority(b.name))) {
      const file = (rel ? rel + "/" : "") + item.name;
      if (tree.files.size >= 40000) {
        tree.warning = "Limite de 40 mil entradas";
        return;
      }
      try {
        segment(item.name);
        if (
          item.isSymbolicLink() ||
          filters.some(({ prefix, ig }) =>
            ig.ignores(file.slice(prefix) + (item.isDirectory() ? "/" : "")),
          )
        )
          continue;
        const f = path.join(base, item.name);
        if (item.isDirectory()) walk(f, file, filters);
        else if (item.isFile() && !/\.meta$/i.test(file)) entry(file, f);
      } catch {}
    }
  }
  db.exec("BEGIN");
  try {
    db.prepare("DELETE FROM chunks WHERE p=?").run(p);
    walk(dir);
    initial = false;
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    closeWatch();
    throw e;
  }
  const all = [...tree.files.keys()].join("\n");
  tree.tech = Object.entries({
    Unity: /ProjectSettings\/|\.unity$/m,
    Android: /AndroidManifest.xml|build.gradle/,
    Flutter: /pubspec.yaml/,
    PHP: /\.php$/m,
    SQL: /\.sql$/m,
    Python: /\.py$/m,
    "C/C++": /\.cpp$|\.c$/m,
    Swift: /\.swift$/m,
    React: /\.[jt]sx$/m,
    TypeScript: /\.ts$/m,
    JavaScript: /\.m?js$/m,
    "C#": /\.cs$/m,
    WebGL: /\.glsl$/m,
    Xcode: /\.xcodeproj\/|\.pbxproj$/m,
    Java: /\.java$/m,
    Kotlin: /\.kts?$/m,
    "Three.js": /three(\.module|\.min)?\.js$/im,
  })
    .filter(([, re]) => re.test(all))
    .map(([name]) => name);
  return tree;
}
export function writable(p, file) {
  ensure(
    !unity.test(file),
    "Use o Unity Editor para ativos serializados e .meta",
  );
  return resolveLocal(p, file);
}
export function treeView(p, version) {
  const t = activate(p);
  return t.version === version
    ? { version }
    : {
        version: t.version,
        dir: t.dir,
        tech: t.tech,
        warning: t.warning,
        changes: t.changes,
        files: [...t.files.entries()],
      };
}
