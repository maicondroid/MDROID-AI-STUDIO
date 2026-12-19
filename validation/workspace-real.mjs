import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import "../tests/offline.mjs";
const cwd = process.cwd(),
  dirs = process.argv.slice(2).map((f) => path.resolve(f));
const temp = fs.mkdtempSync(path.resolve("validation/read-only-"));
process.chdir(temp);
const { linkProject, closeWatch, activate } =
  await import("../src/workspace.mjs");
const { dispatch } = await import("../src/agent.mjs");
const { db, lock } = await import("../src/storage.mjs");
try {
  for (const dir of dirs) {
    const p = linkProject(dir),
      t = activate(p);
    console.log(t.tech, t.files.size, t.warning);
    const unity = t.tech.includes("Unity");
    const file = [...t.files.keys()].find((f) =>
      unity
        ? /^Assets\/Scripts\/.+\.cs$/i.test(f)
        : /app\/src\/main\/AndroidManifest.xml$/i.test(f),
    );
    assert(file);
    const signal = new AbortController().signal;
    const body = await dispatch(p, { tool: "read_file", file }, signal);
    assert.equal(body, fs.readFileSync(path.join(dir, file), "utf8"));
    const hits = await dispatch(
      p,
      { tool: "search_code", query: unity ? "MonoBehaviour" : "manifest" },
      signal,
    );
    console.log(file, body.length, hits.length);
    assert(hits.length > 0);
  }
} finally {
  closeWatch();
  db.close();
  lock.close();
  process.chdir(cwd);
  fs.rmSync(temp, { recursive: true, force: true });
}
