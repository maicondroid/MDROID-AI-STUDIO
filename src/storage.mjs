import fs from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { models } from "./engine.mjs";
import os from "node:os";
export const dirs =
  "Models Projects Conversations Memory Database Backups Config Documents Logs Engines".split(
    " ",
  );
for (const d of dirs) fs.mkdirSync(d, { recursive: true });
export const lock = new DatabaseSync("Database/session.sqlite");
try {
  lock.exec("BEGIN EXCLUSIVE");
} catch {
  throw Error("Studio já aberto ou unidade sem suporte a bloqueio SQLite.");
}
export const db = new DatabaseSync("Database/studio.sqlite");
db.exec(
  "CREATE TABLE IF NOT EXISTS store(id PRIMARY KEY,data);CREATE VIRTUAL TABLE IF NOT EXISTS chunks USING fts5(p UNINDEXED,file,body,tokenize='unicode61 remove_diacritics 2')",
);
export const state = JSON.parse(
  db.prepare("SELECT data FROM store").get()?.data || "null",
) || {
  config: {
    name: models()[0] || "",
    mode: "Chat",
    project: "",
    temp: 0.3,
    tokens: 512,
    context: os.freemem() < 4e9 ? 2048 : 4096,
    gpu: false,
    light: false,
  },
  chats: [],
  projects: [],
  logs: [],
};
export const save = () =>
  db
    .prepare("INSERT OR REPLACE INTO store VALUES(1,?)")
    .run(JSON.stringify(state));
export const memory = "MEMORY PROJECTS TASKS CHANGELOG ROADMAP DISPLAY PROJECT"
  .split(" ")
  .map((n) => n + ".md");
if (!fs.existsSync("Memory/personal"))
  for (const name of memory) mem("", name, "");
export function mem(p, name, value) {
  if (!memory.includes(name)) throw Error("Memória inválida");
  const dir = "Memory/" + (p || "personal");
  fs.mkdirSync(dir, { recursive: true });
  const path = dir + "/" + name;
  if (value === null) fs.rmSync(path, { force: true });
  else if (typeof value === "string") fs.writeFileSync(path, value);
  return fs.existsSync(path) ? fs.readFileSync(path, "utf8") : "";
}
export function index(p, file, body, fresh = false) {
  if(!fresh)db.prepare("DELETE FROM chunks WHERE p=? AND file=?").run(p, file);
  const ins = db.prepare("INSERT INTO chunks VALUES(?,?,?)");
  for (let i = 0; i < body.length; i += 1100)
    ins.run(p, file, body.slice(i, i + 1250));
}
export function find(p, q, file = null) {
  const words = q.match(/[\p{L}\p{N}_]{2,}/gu)?.slice(0, 24) || [];
  const where = "p=? AND (? IS NULL OR file=?)";
  const hits = words.length
    ? db
        .prepare(
          "SELECT file,body FROM chunks WHERE " +
            where +
            " AND chunks MATCH ? ORDER BY rank LIMIT 6",
        )
        .all(p, file, file, words.map((w) => '"' + w + '"*').join(" OR "))
    : [];
  return hits.length || !file
    ? hits
    : db
        .prepare("SELECT file,body FROM chunks WHERE p=? AND file=? LIMIT 5")
        .all(p, file);
}
export async function document(name, bytes) {
  const b = Uint8Array.from(bytes);
  if (b.length > 12e6) throw Error("Limite de 12 MB");
  if (/\.pdf$/i.test(name)) {
    const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
    const task = getDocument({
      data: b,
      isEvalSupported: false,
      useSystemFonts: false,
    });
    try {
      let out = "";
      const doc = await task.promise;
      for (let i = 1; i <= doc.numPages && out.length < 2e6; i++)
        out +=
          (await (await doc.getPage(i)).getTextContent()).items
            .map((x) => x.str)
            .join(" ") + "\n";
      return out;
    } finally {
      await task.destroy();
    }
  }
  if (/\.docx$/i.test(name)) {
    const { unzipSync, strFromU8 } = await import("fflate");
    const xml = unzipSync(b, {
      filter: (f) => f.name === "word/document.xml" && f.originalSize < 12e6,
    })["word/document.xml"];
    return strFromU8(xml)
      .replaceAll("</w:p>", "\n")
      .replace(/<[^>]+>/g, "")
      .replaceAll("&lt;", "<")
      .replaceAll("&gt;", ">")
      .replaceAll("&amp;", "&");
  }
  if (b.includes(0)) throw Error("Formato binário sem suporte");
  return new TextDecoder("utf8", { fatal: true }).decode(b);
}
