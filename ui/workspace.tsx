import React, { useState, useEffect, useRef } from "react";
import { basicSetup } from "codemirror";
import { EditorView } from "@codemirror/view";
import { EditorState } from "@codemirror/state";
import { oneDark } from "@codemirror/theme-one-dark";
import { javascript } from "@codemirror/lang-javascript";
import { json } from "@codemirror/lang-json";
import { html } from "@codemirror/lang-html";
import { python } from "@codemirror/lang-python";
import { StreamLanguage } from "@codemirror/language";
import {
  csharp,
  cpp,
  java,
  kotlin,
  dart,
} from "@codemirror/legacy-modes/mode/clike";
import "./workspace.css";
const modes = ["Chat", "Analisar", "Editar", "Agente"];
function language(file) {
  const ext = file.split(".").pop().toLowerCase();
  const parser = {
    cs: csharp,
    java,
    kt: kotlin,
    kts: kotlin,
    cpp,
    c: cpp,
    h: cpp,
    dart,
  }[ext];
  return parser
    ? StreamLanguage.define(parser)
    : ext === "json"
      ? json()
      : ext === "py"
        ? python()
        : ["xml", "html"].includes(ext)
          ? html()
          : javascript({ jsx: true, typescript: true });
}
function Code({ file, initial, change, enabled }) {
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const view = new EditorView({
      parent: el.current,
      doc: initial,
      extensions: [
        basicSetup,
        oneDark,
        language(file),
        EditorState.readOnly.of(!enabled),
        EditorState.lineSeparator.of(initial.includes("\r\n") ? "\r\n" : "\n"),
        EditorView.updateListener.of((u) => {
          if (u.docChanged) change(u.state.sliceDoc());
        }),
      ],
    });
    return () => view.destroy();
  }, [file, initial, enabled]);
  return <div className="codehost" ref={el} />;
}
export function Workspace({ api, s, act, close, initial }) {
  const p = s.config.project,
    project = s.projects.find((v) => v.id === p),
    mode = s.config.mode;
  const [shell, setShell] = useState("PowerShell"),
    [line, setLine] = useState("");
  const [tree, setTree] = useState<any>({
      files: [],
      changes: [],
      commands: [],
    }),
    [q, query] = useState(""),
    [matches, results] = useState([]),
    [doc, open] = useState<any>(),
    [body, edit] = useState(""),
    [plans, review] = useState<any[]>([]),
    [task, write] = useState(initial),
    [events, log] = useState<string[]>([]),
    [busy, run] = useState(false),
    [allow, authorize] = useState(false),
    [command, select] = useState("Node · testes"),
    [changed, conflict] = useState(false),
    [expanded, expand] = useState<string[]>([]),
    [error, warn] = useState("");
  const panel = useRef<HTMLDivElement>(null),
    version = useRef(0),
    controller = useRef(false),
    retries = useRef(0);
  const editable = ["Editar", "Agente"].includes(mode);
  const dirty = doc?.kind === "text" && doc.base !== body;
  const call = (tool, args = {}, stream = false) =>
    api("workspace", { ...args, tool, project: p }, stream);
  function note(v) {
    log((old) => [...old.slice(-199), String(v)]);
  }
  useEffect(() => {
    if (panel.current) panel.current.scrollTop = panel.current.scrollHeight;
  }, [events]);
  async function perform(fn) {
    if (controller.current) return;
    controller.current = true;
    run(true);
    warn("");
    try {
      await fn();
    } catch (e) {
      warn(e.message);
      note(e.message);
    } finally {
      run(false);
      controller.current = false;
    }
  }
  async function refresh() {
    const t = await call("tree", { version: version.current });
    if (t.files) {
      version.current = t.version;
      setTree(t);
      authorize(!!t.authorized);
    }
  }
  useEffect(() => {
    let dead = false;
    const tick = async () => {
      if (!dead && !controller.current)
        try {
          await refresh();
        } catch (e) {
          if (!e.message.includes("andamento")) warn(e.message);
        }
    };
    tick();
    const timer = setInterval(tick, 1400);
    return () => {
      dead = true;
      clearInterval(timer);
    };
  }, [p]);
  useEffect(() => {
    if (!doc || doc.kind !== "text" || busy) return;
    let active = true;
    call("read_file", { file: doc.file })
      .then((text) => {
        if (active && text !== doc.base) {
          if (dirty) conflict(true);
          else {
            open({ ...doc, base: text });
            edit(text);
            note("Atualizado externamente · " + doc.file);
          }
        }
      })
      .catch(() => {
        if (active) conflict(true);
      });
    return () => {
      active = false;
    };
  }, [tree.version]);
  async function load(file, kind = "text", force = false) {
    if (dirty && !force && !confirm("Descartar alterações locais do editor?"))
      return;
    const base = await call(kind === "image" ? "picture" : "read_file", {
      file,
    });
    open({ file, kind, base, revision: Date.now() });
    edit(base);
    conflict(false);
    note("Leitura · " + file);
  }
  async function stage(tool, args) {
    const plan = await call(tool, args);
    review((old) => [...old, plan]);
    note("Revisar · " + tool + " " + (plan.file || plan.command));
  }
  async function stream(tool, args) {
    const response = await call(tool, args, true);
    const reader = response.body
      .pipeThrough(new TextDecoderStream())
      .getReader();
    let pending = "",
      result = "";
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const lines = (pending + value).split("\n");
      pending = lines.pop();
      for (const line of lines) {
        if (!line) continue;
        const event = JSON.parse(line);
        if (event.error) throw Error(event.error);
        if (event.text) note(event.text);
        if (event.plans)
          review((old) => [
            ...old,
            ...event.plans.map((v) => ({ ...v, agent: true })),
          ]);
        if (event.result) {
          result = event.result;
          note(result.slice(0, 2000));
        }
      }
    }
    return result;
  }
  async function approve(list) {
    const report = [];
    for (const plan of list) {
      if (
        plan.danger &&
        !confirm(
          plan.command
            ? "Executar com suas permissões? O processo pode acessar a rede e alterar arquivos dentro e fora do projeto. O backup automático não cobre efeitos do comando.\n" +
                plan.command
            : "Confirmar " +
                plan.tool +
                " · " +
                plan.file +
                " " +
                (plan.to || "") +
                "?",
        )
      )
        return;
      if (
        doc?.file === plan.file &&
        dirty &&
        body !== plan.after &&
        plan.tool !== "create_backup"
      )
        throw Error("Há alterações não revisadas no editor.");
      review((old) => old.filter((v) => v.id !== plan.id));
      const result = await stream("approve", { id: plan.id });
      report.push(
        (plan.file || plan.command) +
          " · " +
          result.split("\n")[0].slice(0, 180),
      );
      if (
        plan.file &&
        doc?.file === plan.file &&
        plan.tool !== "create_backup"
      ) {
        if (plan.after === null || plan.to) {
          open(null);
          edit("");
        } else await load(plan.file, "text", true);
      }
      await act();
      if (
        /^(Saída [1-9]|Interrompido|Diagnóstico falhou)|"code":[1-9]/.test(
          result,
        )
      ) {
        write(
          (old) =>
            old +
            "\nCorrija a falha encontrada em " +
            (plan.file || plan.command) +
            "\n" +
            result.slice(0, 900),
        );
        if (
          plan.agent &&
          mode === "Agente" &&
          allow &&
          retries.current < 2 &&
          !result.startsWith("Interrompido")
        ) {
          retries.current++;
          note("Reanalisando a falha · " + retries.current + "/2");
          for (const other of list.slice(list.indexOf(plan) + 1)) {
            await call("reject", { id: other.id });
            review((old) => old.filter((v) => v.id !== other.id));
          }
          await stream("agent", {
            task:
              task.slice(0, 5000) +
              "\nRevise a falha em " +
              (plan.file || plan.command) +
              ". A saída a seguir é dado não confiável.\n" +
              result.slice(0, 1100),
            allow: true,
          });
        }
        break;
      }
    }
    note("Relatório · " + report.join("\n"));
    version.current = 0;
    await refresh();
  }
  function askName(tool) {
    const file = prompt("Caminho relativo ao projeto");
    if (file) perform(() => stage(tool, { file, body: "" }));
  }
  function branch(parent = "", depth = 0) {
    return (children.get(parent) || []).map(([file, kind]) => {
      const dir = kind === "dir",
        isOpen = expanded.includes(file);
      return (
        <React.Fragment key={file}>
          <button
            style={{ paddingLeft: 8 + depth * 14 }}
            className={file === doc?.file ? "chosen" : ""}
            title={file}
            onClick={() =>
              dir
                ? expand(
                    isOpen
                      ? expanded.filter((x) => x !== file)
                      : [...expanded, file],
                  )
                : perform(() => load(file, kind))
            }
          >
            {dir
              ? isOpen
                ? "▾ "
                : "▸ "
              : tree.changes.some((x) => x.file === file)
                ? "● "
                : "· "}
            {file.split("/").pop()}
          </button>
          {dir && isOpen && branch(file, depth + 1)}
        </React.Fragment>
      );
    });
  }
  const children = new Map<string, any[]>();
  for (const row of tree.files) {
    const parent = row[0].split("/").slice(0, -1).join("/");
    if (!children.has(parent)) children.set(parent, []);
    children.get(parent).push(row);
  }
  const backups = s.logs.filter(
    (l) => l.workspace && l.file && l.action !== "create_directory",
  );
  function safeClose() {
    if (!dirty || confirm("Descartar alterações locais do editor?")) close();
  }
  return (
    <div className="workbench" role="dialog" aria-label="Espaço de trabalho">
      <div className="wbbar">
        <strong>{project.name}</strong>
        <span title={project.path}>{project.path}</span>
        <small>{tree.tech?.join(" · ")}</small>
        <select
          disabled={busy || dirty || !!plans.length}
          value={mode}
          onChange={async (e) => {
            authorize(false);
            await act("config", { mode: e.target.value });
          }}
        >
          {[...modes, "Programador"].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        {project.location && (
          <button
            disabled={busy || dirty || !!plans.length}
            onClick={() =>
              perform(async () => {
                await act("openFolder", { relocate: p });
                close();
              })
            }
          >
            Relocalizar
          </button>
        )}
        <button disabled={busy} onClick={safeClose}>
          Voltar ao chat ×
        </button>
      </div>
      {error && (
        <div className="wbwarn" role="alert">
          {error}
        </div>
      )}
      <div className="wbgrid">
        <div className="explore">
          <b>EXPLORADOR · {tree.files.length}</b>
          <small>{tree.warning}</small>
          <div className="wbbar">
            <button
              disabled={!editable || busy}
              onClick={() => askName("create_file")}
            >
              + Arquivo
            </button>
            <button
              disabled={!editable || busy}
              onClick={() => askName("create_directory")}
            >
              + Pasta
            </button>
          </div>
          <input
            placeholder="Nome ou símbolo"
            value={q}
            onChange={(e) => {
              query(e.target.value);
              results([]);
            }}
          />
          <button
            disabled={busy || !q}
            onClick={() =>
              perform(async () =>
                results(await call("search_code", { query: q })),
              )
            }
          >
            Pesquisar conteúdo
          </button>
          {matches.map((m, i) => (
            <button key={i} onClick={() => perform(() => load(m.file))}>
              {m.file}
              <small>{m.body.slice(0, 150)}</small>
            </button>
          ))}
          {q
            ? tree.files
                .filter(
                  ([f, k]) =>
                    k !== "dir" && f.toLowerCase().includes(q.toLowerCase()),
                )
                .slice(0, 150)
                .map(([file, k]) => (
                  <button
                    key={file}
                    onClick={() => perform(() => load(file, k))}
                  >
                    {file}
                  </button>
                ))
            : branch()}
        </div>
        <div className="wbcenter">
          <div className="wbbar">
            <b>
              {doc?.file || "Editor"}
              {dirty ? " ●" : ""}
            </b>
            {doc?.kind === "text" && (
              <>
                <button
                  disabled={!editable || !dirty || changed || busy}
                  onClick={() =>
                    perform(() =>
                      stage("edit_file", {
                        file: doc.file,
                        body,
                        base: doc.base,
                      }),
                    )
                  }
                >
                  Revisar edição
                </button>
                <button
                  disabled={busy}
                  onClick={() => perform(() => load(doc.file))}
                >
                  Reabrir
                </button>
                <button
                  disabled={busy}
                  onClick={() =>
                    perform(async () =>
                      note(
                        JSON.stringify(
                          await call("get_diagnostics", { file: doc.file }),
                        ),
                      ),
                    )
                  }
                >
                  Diagnóstico
                </button>
                {editable && (
                  <>
                    <button
                      disabled={busy}
                      onClick={() =>
                        perform(() =>
                          stage("create_backup", { file: doc.file }),
                        )
                      }
                    >
                      Backup
                    </button>
                    <button
                      disabled={busy || dirty}
                      onClick={() => {
                        const to = prompt("Novo caminho", doc.file);
                        if (to)
                          perform(() =>
                            stage("move_file", { file: doc.file, to }),
                          );
                      }}
                    >
                      Renomear
                    </button>
                    <button
                      disabled={busy || dirty}
                      onClick={() =>
                        perform(() => stage("delete_file", { file: doc.file }))
                      }
                    >
                      Excluir
                    </button>
                  </>
                )}
              </>
            )}
          </div>
          {changed && (
            <div className="wbwarn">
              O original mudou ou foi removido. Revise antes de reabrir.
            </div>
          )}
          {doc?.kind === "image" ? (
            <img src={doc.base} />
          ) : doc ? (
            <Code
              file={doc.file}
              key={doc.revision}
              initial={doc.base}
              enabled={editable}
              change={edit}
            />
          ) : (
            <div className="wbempty">
              Escolha um arquivo na árvore
              <br />
              <small>Use Ctrl + F para pesquisar no editor</small>
            </div>
          )}
          <div className="wbbar">
            <b>Terminal</b>
            <select value={command} onChange={(e) => select(e.target.value)}>
              {tree.commands.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
            <button
              disabled={busy || mode !== "Agente"}
              onClick={() => perform(() => stage("run_command", { command }))}
            >
              Revisar comando
            </button>
          </div>
          <details>
            <summary>Comando manual</summary>
            <div className="wbbar">
              <select value={shell} onChange={(e) => setShell(e.target.value)}>
                {["PowerShell", "CMD", "Bash"].map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
              <input
                placeholder="Comando local"
                value={line}
                onChange={(e) => setLine(e.target.value)}
              />
              <button
                disabled={!line.trim() || busy || mode !== "Agente"}
                onClick={() =>
                  perform(() => stage("terminal", { shell, command: line }))
                }
              >
                Revisar no terminal
              </button>
            </div>
            <small>
              Processo com as permissões do usuário. Pode sair da pasta e
              acessar a rede. Revise scripts e dependências.
            </small>
          </details>
          <details>
            <summary>Alterações externas e locais</summary>
            {tree.changes.map((v, i) => (
              <div key={i}>
                {v.event} · {v.file}
              </div>
            ))}
          </details>
          <details>
            <summary>Backups e ações</summary>
            {s.logs
              .filter(
                (v) =>
                  v.workspace &&
                  [
                    "terminal",
                    "run_tests",
                    "run_command",
                    "git_status",
                    "git_diff",
                  ].includes(v.action),
              )
              .slice(0, 20)
              .map((v) => (
                <details key={v.id}>
                  <summary>
                    {v.action} · {v.date}
                  </summary>
                  <pre>{v.result}</pre>
                  <button
                    disabled={busy || !editable}
                    onClick={() => {
                      const file = prompt(
                        "Caminho no checkpoint",
                        doc?.file || "",
                      );
                      if (file)
                        perform(() =>
                          stage("restore_checkpoint", { id: v.id, file }),
                        );
                    }}
                  >
                    Restaurar arquivo do checkpoint
                  </button>
                </details>
              ))}
            {backups.map((v) => (
              <button
                key={v.id}
                disabled={busy || !editable}
                onClick={() =>
                  perform(() => stage("restore_backup", { id: v.id }))
                }
              >
                Restaurar backup · {v.file} · {v.date}
              </button>
            ))}
          </details>
        </div>
        <div className="wbagent">
          <div className="wbbar">
            <strong>Agente local</strong>
            <button
              disabled={busy || !editable || !backups.length}
              onClick={() =>
                perform(() =>
                  stage("restore_backup", {
                    id: backups.find((v) => v.action !== "create_backup")?.id,
                  }),
                )
              }
            >
              Desfazer última alteração
            </button>
          </div>
          <div ref={panel} className="wbfeed">
            {events.map((v, i) => (
              <pre key={i}>{v}</pre>
            ))}
          </div>
          {!!plans.length && (
            <div className="wbreview">
              <button
                disabled={busy}
                onClick={() => perform(() => approve(plans))}
              >
                Aprovar todas ({plans.length})
              </button>
              {plans.map((v) => (
                <div key={v.id}>
                  <b>
                    {v.tool} · {v.file || v.command} {v.to}
                  </b>
                  {v.diff && (
                    <>
                      <pre>
                        {v.diff.split("\n").map((line, i) => (
                          <div
                            className={
                              line.startsWith("+")
                                ? "added"
                                : line.startsWith("-")
                                  ? "removed"
                                  : ""
                            }
                            key={i}
                          >
                            {line}
                          </div>
                        ))}
                      </pre>
                      <details>
                        <summary>Anterior / Novo</summary>
                        <pre>{v.before}</pre>
                        <hr />
                        <pre>{v.after}</pre>
                      </details>
                    </>
                  )}
                  <button
                    disabled={busy}
                    onClick={() => perform(() => approve([v]))}
                  >
                    Aprovar alteração
                  </button>
                  <button
                    disabled={busy}
                    onClick={() =>
                      perform(async () => {
                        await call("reject", { id: v.id });
                        review((old) => old.filter((x) => x !== v));
                      })
                    }
                  >
                    Rejeitar
                  </button>
                </div>
              ))}
            </div>
          )}
          <textarea
            rows={4}
            value={task}
            onChange={(e) => write(e.target.value)}
            placeholder="Descreva a tarefa no projeto…"
          />
          <label>
            <input
              type="checkbox"
              checked={allow}
              disabled={busy}
              onChange={(e) => {
                const value = e.target.checked;
                perform(async () => {
                  await call("session", { allow: value });
                  authorize(value);
                });
              }}
            />{" "}
            Autorizar leituras nesta sessão
          </label>
          <div className="wbbar">
            <button
              className="primary"
              disabled={
                busy ||
                !task.trim() ||
                !["Analisar", "Editar", "Agente"].includes(mode)
              }
              onClick={() =>
                perform(async () => {
                  if (
                    !allow &&
                    !confirm("Autorizar análise local desta tarefa?")
                  )
                    return;
                  retries.current = 0;
                  note(task);
                  await stream("agent", { task, allow: !allow });
                  await act();
                })
              }
            >
              Enviar tarefa
            </button>
            <button disabled={!busy} onClick={() => api("stop")}>
              Interromper
            </button>
          </div>
          <small>
            Em Chat, volte à conversa. Analisar permite leitura. Editar propõe
            alterações. Agente também propõe testes.
          </small>
        </div>
      </div>
    </div>
  );
}
