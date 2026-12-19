import React, { useState, useEffect } from "react";
import { api, explain } from "./main";
import { Trash2, Download, Save } from "lucide-react";
function Note({ n, act }: any) {
  const [v, set] = useState(n.value);
  return (
    <details>
      <summary>{n.name}</summary>
      {n.name === "TASKS.md" && (
        <>
          <button
            onClick={() => {
              const task = prompt("Próxima tarefa");
              if (task) set(v + (v ? "\n" : "") + "- [ ] " + task);
            }}
          >
            Adicionar tarefa
          </button>
          {v.split("\n").map(
            (line: string, i: number) =>
              /^- \[[ x]\] /.test(line) && (
                <label key={i}>
                  <input
                    type="checkbox"
                    style={{ width: 18, margin: 0 }}
                    checked={line[3] === "x"}
                    onChange={() =>
                      set(
                        v
                          .split("\n")
                          .map((l: string, j: number) =>
                            j === i
                              ? "- [" + (l[3] === "x" ? " " : "x") + l.slice(4)
                              : l,
                          )
                          .join("\n"),
                      )
                    }
                  />
                  {line.slice(6)}
                </label>
              ),
          )}
        </>
      )}
      <textarea value={v} onChange={(e) => set(e.target.value)} />
      <div className="row">
        <button onClick={() => act("memory", { name: n.name, value: v })}>
          <Save />
          Salvar
        </button>
        <a
          download={n.name}
          href={"data:text/plain;charset=utf-8," + encodeURIComponent(v)}
        >
          Exportar
        </a>
        <button
          onClick={() => {
            if (confirm("Excluir memória?")) {
              set("");
              act("memory", { name: n.name, value: null });
            }
          }}
        >
          <Trash2 />
        </button>
      </div>
    </details>
  );
}
export function Panel({ page, s, act, config, stats, fresh }: any) {
  const cfg = s.config,
    d = stats.download;
  const [file, pick] = useState(""),
    [body, edit] = useState(""),
    [q, query] = useState(""),
    [hits, results] = useState<any[]>([]),
    [command, choose] = useState(""),
    [plan, preview] = useState<any>(),
    [source, set] = useState(""),
    [name, title] = useState(""),
    [working, wait] = useState(false);
  useEffect(() => {
    if (!d) act();
  }, [!!d]);
  const controls = (
    <>
      <h3>Contexto</h3>
      {[
        ["memory", "Usar memórias relevantes"],
        ["projectContext", "Usar contexto do projeto"],
      ].map(([k, label]) => (
        <label key={k} className="row">
          {label}
          <input
            style={{ width: 22 }}
            type="checkbox"
            checked={!!cfg[k]}
            onChange={(e) => config({ [k]: e.target.checked })}
          />
        </label>
      ))}
      <p>
        O código do projeto entra em Programador e Agente. Anexos explícitos
        continuam disponíveis.
      </p>
    </>
  );
  if (page === "Memória")
    return (
      <>
        <p>
          Somente linhas relacionadas de MEMORY e, em projetos, PROJECTS e TASKS
          podem entrar no contexto. DISPLAY, CHANGELOG e ROADMAP ficam fora.
        </p>
        {controls}
        {s.mem.map((n: any) => (
          <Note key={n.name} {...{ n, act }} />
        ))}
      </>
    );
  if (page === "Modelos")
    return (
      <>
        <h3>Biblioteca local</h3>
        {/[-:](0\.5|1\.5|3)b/i.test(cfg.name) && (
          <p>
            Modelo pequeno. Pode interpretar mal requisitos e gerar código
            incorreto. Para tarefas complexas, prefira 7B ou 14B se houver RAM
            suficiente.
          </p>
        )}
        {s.models.map((name: string) => (
          <div className="row" key={name}>
            <button
              className={name === cfg.name ? "active" : ""}
              onClick={() => config({ name })}
            >
              {name}
            </button>
            {!name.startsWith("Ollama · ") && (
              <button
                onClick={() =>
                  confirm("Apagar " + name + "?") && act("delete", { name })
                }
              >
                <Trash2 />
              </button>
            )}
          </div>
        ))}
        <button onClick={() => act("ollama")}>
          Conectar ao Ollama local nesta sessão
        </button>
        <div className="row">
          <label className="action">
            {working ? "Importando…" : "Importar GGUF"}
            <input
              hidden
              type="file"
              accept=".gguf"
              disabled={working}
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                wait(true);
                try {
                  const r = await fetch(
                    "/upload?name=" + encodeURIComponent(f.name),
                    {
                      method: "POST",
                      headers: { "x-md": sessionStorage.keyMD },
                      body: f,
                    },
                  );
                  if (!r.ok) throw Error(await r.text());
                  await config({ name: f.name });
                } catch (e) {
                  explain(e);
                } finally {
                  wait(false);
                }
              }}
            />
          </label>
          <button onClick={() => act("unload")}>Liberar memória</button>
        </div>
        {controls}
        <h3>Inferência por modelo</h3>
        <div className="row">
          <select
            value={String(cfg.gpu)}
            onChange={(e) => config({ gpu: e.target.value === "true" })}
          >
            <option value="false">CPU</option>
            <option value="true">GPU automática</option>
          </select>
          <button
            onClick={() => config({ gpu: false, context: 1024, tokens: 256 })}
          >
            Econômico
          </button>
        </div>
        {Object.entries({
          temp: "Temperatura",
          topP: "Top P",
          topK: "Top K",
          repeatPenalty: "Penalidade de repetição",
          context: "Contexto",
          tokens: "Limite de saída",
        }).map(([k, label]) => (
          <label key={k + cfg[k]} className="row">
            {label}
            <input
              type="number"
              min={0}
              step={["temp", "topP", "repeatPenalty"].includes(k) ? 0.01 : 1}
              defaultValue={cfg[k]}
              onBlur={async (e) => {
                const el = e.target;
                if (!(await config({ [k]: +el.value }))) el.value = cfg[k];
              }}
            />
          </label>
        ))}
        <h3>Catálogo · Qwen2.5 Coder</h3>
        <p>
          Download opcional via Hugging Face. Estimativas de RAM total para
          contexto curto.
        </p>
        {s.catalog
          .filter((c: any) => !s.models.includes(c.file))
          .map((c: any) => (
            <button
              disabled={!!d}
              key={c.file}
              onClick={() => act("download", c)}
            >
              <Download />
              {c.file} · {c.ram} GB {stats.total >= c.ram ? "✓" : ""}
            </button>
          ))}
        {d && (
          <div className="row">
            <progress value={d.done} max={d.total || d.done + 1} />
            {Math.round(d.done / 1e6)} MB
            <button onClick={() => act("pause")}>Pausar</button>
          </div>
        )}
        {stats.error}
      </>
    );
  const p = s.projects.find((x: any) => x.id === cfg.project);
  async function read(f: string) {
    try {
      const t = await api("read", { file: f });
      pick(f);
      edit(t || "");
      preview(null);
    } catch (e) {
      explain(e);
    }
  }
  async function propose(data: any) {
    try {
      preview(await api("plan", data));
    } catch (e) {
      explain(e);
    }
  }
  const agent = cfg.mode === "Agente" && !p?.location;
  const suggestions = s.chats
    .flatMap((c: any) =>
      c.messages
        .filter((m: any) => !m.user)
        .map((m: any) => {
          try {
            return JSON.parse(
              m.body.match(/\x60{3}(?:json)?\s*([\s\S]*?)\x60{3}/)?.[1] ||
                m.body,
            );
          } catch {
            return null;
          }
        }),
    )
    .filter(
      (x: any) =>
        (typeof x?.file === "string" && typeof x?.body === "string") ||
        s.commands.includes(x?.command),
    );
  return (
    <>
      <details open={!p}>
        <summary>Criar ou importar projeto</summary>
        <input
          placeholder="Nome"
          value={name}
          onChange={(e) => title(e.target.value)}
        />
        <input
          placeholder="Pasta local absoluta (vazio para criar)"
          value={source}
          onChange={(e) => set(e.target.value)}
        />
        <p>
          Importação cria uma cópia filtrada. Revise dados confidenciais antes
          de importar.
        </p>
        <button
          className="primary"
          onClick={async () => {
            if (await act("project", { source, name })) {
              set("");
              title("");
            }
          }}
        >
          {source ? "Importar cópia" : "Criar projeto"}
        </button>
      </details>
      {s.projects.map((a: any) => (
        <button
          key={a.id}
          className={a === p ? "active" : ""}
          onClick={() => config({ project: a.id })}
        >
          {a.name}
        </button>
      ))}
      {p && (
        <>
          <p>
            Projects/{p.id} · {s.files.length} arquivos
          </p>
          <div className="row">
            <input
              placeholder="Pesquisar referências"
              value={q}
              onChange={(e) => query(e.target.value)}
            />
            <button
              onClick={() => api("find", { q }).then(results).catch(explain)}
            >
              Buscar
            </button>
            <button onClick={() => act("scan")}>Reindexar</button>
          </div>
          {hits.map((h, i) => (
            <details key={i}>
              <summary>{h.file}</summary>
              <pre>{h.body}</pre>
            </details>
          ))}
          <details>
            <summary>Dependências e manifestos</summary>
            {s.files
              .filter((f: string) =>
                /package.json|requirements|pom.xml|gradle|pubspec|csproj|manifest.json|cargo.toml/i.test(
                  f,
                ),
              )
              .map((f: string) => (
                <button key={f} onClick={() => read(f)}>
                  {f}
                </button>
              ))}
          </details>
          <details>
            <summary>Explorar arquivos</summary>
            {s.files.map((f: string) => (
              <button key={f} onClick={() => read(f)}>
                {f}
              </button>
            ))}
          </details>
          <div className="row">
            <h3>Editor</h3>
            <select
              value={cfg.mode}
              onChange={(e) => {
                preview(null);
                config({ mode: e.target.value });
              }}
            >
              <option>Chat</option>
              <option>Analisar</option>
              <option>Editar</option>
              <option>Programador</option>
              <option>Agente</option>
            </select>
          </div>
          {agent &&
            suggestions.map((x: any, i: number) => (
              <button
                key={i}
                onClick={() => {
                  pick(typeof x.file === "string" ? x.file : "");
                  edit(typeof x.body === "string" ? x.body : "");
                  choose(s.commands.includes(x.command) ? x.command : "");
                  preview(null);
                }}
              >
                Abrir proposta {i + 1} · {String(x.file || x.command)}
              </button>
            ))}
          <input
            placeholder="src/exemplo.js"
            readOnly={!agent}
            value={file}
            onChange={(e) => {
              pick(e.target.value);
              preview(null);
            }}
          />
          <textarea
            readOnly={!agent}
            value={body}
            onChange={(e) => {
              edit(e.target.value);
              preview(null);
            }}
          />
          {agent && (
            <>
              <select
                value={command}
                onChange={(e) => {
                  choose(e.target.value);
                  preview(null);
                }}
              >
                <option value="">Sem comando adicional</option>
                {s.commands.map((c: string) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
              <div className="row">
                <button
                  disabled={!file}
                  onClick={() => propose({ file, body, command })}
                >
                  Revisar alteração
                </button>
                <button
                  disabled={!command}
                  onClick={() => propose({ command })}
                >
                  Revisar comando
                </button>
              </div>
              {plan && (
                <details open>
                  <summary>Plano para aprovação</summary>
                  <p>{plan.summary}</p>
                  <pre>{plan.diff}</pre>
                  <button
                    className="primary"
                    disabled={working}
                    onClick={async () => {
                      if (confirm(plan.summary + " Autorizar?")) {
                        wait(true);
                        const ok = await act("apply", plan);
                        preview(null);
                        wait(false);
                        if (ok) {
                          pick("");
                          edit("");
                          alert(ok.logs[0].result);
                        }
                      }
                    }}
                  >
                    Autorizar e executar
                  </button>
                  <button onClick={() => preview(null)}>Cancelar</button>
                </details>
              )}
            </>
          )}
          <h3>Histórico de ações</h3>
          {s.logs.map((l: any) => (
            <details key={l.id}>
              <summary>
                {l.date} · {l.file} {l.command}
              </summary>
              <pre>{l.result}</pre>
              {agent && l.file && !l.workspace && (
                <button onClick={() => propose({ undo: l.id })}>
                  Preparar restauração
                </button>
              )}
            </details>
          ))}
          <button onClick={fresh}>Conversar neste projeto</button>
        </>
      )}
    </>
  );
}
