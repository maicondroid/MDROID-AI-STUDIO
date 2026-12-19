import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import "./offline.mjs";
test("Projeto original, ferramentas, conflitos e restauração offline", async () => {
  const cwd = process.cwd(),
    session = fs.mkdtempSync(path.resolve("tests/local-")),
    dir = path.join(session, "sample"),
    studio = path.join(session, "studio");
  fs.mkdirSync(studio);
  fs.mkdirSync(dir);
  const f = (name) => path.join(dir, name);
  fs.writeFileSync(f(".gitignore"), "excluded/\n");
  fs.writeFileSync(f(".mdroidignore"), "omit.js");
  fs.mkdirSync(f("excluded"));
  for (const name of [".env", "excluded/x.js", "omit.js", "password.js"])
    fs.writeFileSync(f(name), "private");
  fs.writeFileSync(f("main.js"), "function apple(){return 1}");
  fs.writeFileSync(
    f("test.js"),
    "import assert from 'node:assert'; assert.equal(2+2,4); console.log('REAL_NODE_OK')",
  );
  process.chdir(studio);
  const { linkProject, closeWatch, activate } =
    await import("../src/workspace.mjs");
  const { dispatch, execute } = await import("../src/agent.mjs");
  const { state, db, lock } = await import("../src/storage.mjs");
  try {
    const p = linkProject(dir),
      signal = new AbortController().signal;
    const tool = (tool, extra = {}) => dispatch(p, { tool, ...extra }, signal);
    const approve = (id) => tool("approve", { id });
    const file = "main.js";
    const original = await tool("read_file", { file });
    assert.match(original, /apple/);
    assert.deepEqual((await tool("list_files")).sort(), ["main.js", "test.js"]);
    for (const name of [
      "../outside.js",
      path.resolve("main.js"),
      "omit.js",
      "excluded/x.js",
      ".env",
      "password.js",
    ])
      await assert.rejects(tool("read_file", { file: name }));
    fs.symlinkSync(studio, f("escape"), "junction");
    await assert.rejects(
      tool("create_file", { file: "escape/x.js", body: "test" }),
    );
    await assert.rejects(tool("edit_file", { file, body: "x" }));
    state.config.mode = "Agente";
    const rejected = await tool("delete_file", { file });
    await tool("reject", { id: rejected.id });
    await assert.rejects(approve(rejected.id));
    assert.equal(
      await tool("read_lines", { file, start: 1, end: 1 }),
      original,
    );
    await assert.rejects(tool("read_lines", { file, start: 0, end: 1 }));
    await assert.rejects(
      tool("create_file", { file: "a.cs", body: "api_key = 'supersecret'" }),
    );
    await assert.rejects(
      tool("create_file", { file: "Test.prefab", body: "x" }),
    );
    await approve((await tool("create_directory", { file: "src" })).id);
    assert(fs.statSync(f("src")).isDirectory());
    const plan = await tool("edit_file", {
      file,
      base: original,
      body: "let x=2",
    });
    assert.equal(fs.readFileSync(f(file), "utf8"), original);
    fs.writeFileSync(f(file), "function externalEdit(){}");
    await assert.rejects(approve(plan.id), /Mudança externa/);
    await wait(600);
    assert.equal(
      (await tool("search_code", { query: "externalEdit" }))[0].file,
      file,
    );
    const edit = await tool("edit_file", { file, body: "const actual=42" });
    await approve(edit.id);
    assert.equal(fs.readFileSync(f(file), "utf8"), "const actual=42");
    assert(fs.existsSync("Backups/" + edit.id + ".workspace.json"));
    await approve((await tool("restore_backup", { id: edit.id })).id);
    assert.equal(fs.readFileSync(f(file), "utf8"), "function externalEdit(){}");
    const create = await tool("create_file", {
      file: "code/new.js",
      body: "const fruit=1",
    });
    await approve(create.id);
    assert.equal(fs.readFileSync(f("code/new.js"), "utf8"), "const fruit=1");
    await approve(
      (await tool("move_file", { file: "code/new.js", to: "moved.js" })).id,
    );
    assert(fs.existsSync(f("moved.js")));
    await approve((await tool("delete_file", { file: "moved.js" })).id);
    assert(!fs.existsSync(f("moved.js")));
    await assert.rejects(tool("run_command", { command: "delete all" }));
    const { createPatch } = await import("diff");
    const old = fs.readFileSync(f(file), "utf8");
    const patch = createPatch(file, old, "const patched=3;");
    await approve((await tool("apply_patch", { file, patch })).id);
    assert.equal(fs.readFileSync(f(file), "utf8"), "const patched=3;");
    const output = await approve(
      (await tool("run_tests", { command: "Node · testes" })).id,
    );
    assert.match(output, /Saída 0/);
    assert.match(output, /REAL_NODE_OK/);
    const checkpoint = state.logs[0].id;
    fs.writeFileSync(f(file), "const changed=4;");
    await approve(
      (await tool("restore_checkpoint", { file, id: checkpoint })).id,
    );
    assert.equal(fs.readFileSync(f(file), "utf8"), "const patched=3;");
    if (process.platform === "win32") {
      const cmd = await tool("terminal", {
        shell: "CMD",
        command: "echo MDROID_CMD_OK",
      });
      assert.match(await approve(cmd.id), /MDROID_CMD_OK/);
    }
    const controller = new AbortController();
    const task = execute(
      p,
      [process.execPath, "-e", "setTimeout(()=>{},30000)"],
      controller.signal,
    );
    setTimeout(() => controller.abort(), 250);
    assert.equal((await task).stopped, true);
    fs.renameSync(f(file), f("renamed.js"));
    await wait(500);
    assert(activate(p).files.has("renamed.js") && !activate(p).files.has(file));
    fs.unlinkSync(f("renamed.js"));
    await wait(500);
    assert(!activate(p).files.has("renamed.js"));
    const another = path.join(session, "another");
    fs.mkdirSync(another);
    const other = linkProject(another);
    assert.notEqual(other, p);
    await assert.rejects(
      dispatch(other, { tool: "restore_backup", id: edit.id }, signal),
    );
    assert.equal(linkProject(dir), p);
    console.log(
      "REAL_NODE_OK · backup, restauração, renomeação, exclusão, isolamento e cancelamento conferidos",
    );
  } finally {
    closeWatch();
    db.close();
    lock.close();
    process.chdir(cwd);
    fs.rmSync(session, { recursive: true, force: true });
  }
});
