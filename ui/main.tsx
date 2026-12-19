import {Workspace} from "./workspace"
import {Studio,intent} from "./studio";
import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { marked } from "marked";
import DOMPurify from "dompurify";
import hljs from "highlight.js";
import "highlight.js/styles/atom-one-dark.css";
import {
  Plus,
  ArrowUp,
  Square,
  Paperclip,
  Menu,
  Copy,
  RotateCcw,
  Sun,
  Moon,
  Archive,
  Trash2,
  Pencil,
  FolderOpen,
  Brain,
  Boxes,
  MessageSquare,
  Power,
  CodeXml,
  FileSearch,
  Terminal,
} from "lucide-react";
import "./style.css";
import { Panel } from "./panel";
const token = location.hash.slice(1) || sessionStorage.keyMD;
sessionStorage.keyMD = token;
history.replaceState(null, "", "/");
export async function api(op: string, data: any = {}, stream = false) {
  const res = await fetch("/" + op, {
    method: "POST",
    headers: { "x-md": token },
    body: JSON.stringify(data),
  });
  if (!res.ok) throw Error(await res.text());
  return stream ? res : res.json();
}
export const explain = (e: any) => alert(e.message);
function Answer({ body }: { body: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.innerHTML = DOMPurify.sanitize(marked.parse(body, { async: false }), {
      ALLOWED_TAGS:
        "p pre code ul ol li h1 h2 h3 h4 strong em table thead th td tr tbody blockquote br hr del".split(
          " ",
        ),
      ALLOWED_ATTR: ["class"],
    });
    el.querySelectorAll<HTMLElement>("pre code").forEach((c) => {
      hljs.highlightElement(c);
      const b = document.createElement("button");
      b.innerText = "Copiar código";
      b.onclick = () => navigator.clipboard.writeText(c.innerText);
      c.parentElement!.prepend(b);
    });
  }, [body]);
  return <div ref={ref} />;
}
const initial = {
  chats: [],
  projects: [],
  models: [],
  config: {},
  files: [],
  mem: [],
  catalog: [],
  logs: [],
};
function App() {
 const [studio,setStudio]=useState("")
 const [work,setWork]=useState<string|null>(null)
  const [s, set] = useState<any>(initial),
    [id, select] = useState(""),
    [page, open] = useState(""),
    [text, type] = useState(""),
    [busy, run] = useState(false),
    [partial, show] = useState(""),
    [query, search] = useState(""),
    [arch, archive] = useState(false),
    [visible, toggle] = useState(innerWidth > 800),
    [stats, monitor] = useState<any>({}),
    [attachment, attach] = useState(""),
    [pending, send] = useState("");
  const [inspection, inspect] = useState<any>(null);
  const end = useRef<HTMLDivElement>(null),
    input = useRef<HTMLTextAreaElement>(null);
  const cfg = s.config,
    p = cfg.project || "",
    chat = s.chats.find((c: any) => c.id === id && c.p === p);
  async function act(op = "state", data: any = {}) {
    try {
      const state = await api(op, data);
      if(state)set(state);
      return state;
    } catch (e) {
      explain(e);
    }
  }
  const config = (values: any) => act("config", values);
  useEffect(() => {
    act();
    const tick = () =>
      api("stats")
        .then(monitor)
        .catch(() => monitor({ down: true }));
    tick();
    const timer = setInterval(tick, 2000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    end.current?.scrollIntoView();
  }, [id, partial, busy, page]);
  function fresh() {
    inspect(null);
    select("");
    open("");
    type("");
    attach("");
    archive(false);
    if (innerWidth <= 800) toggle(false);
    input.current?.focus();
  }
  async function ask(again = false) {
    if (busy || (!again && !text.trim())) return;
    if(!again&&p&&["Analisar","Editar","Agente"].includes(cfg.mode)&&!attachment){setWork(text);return}
    if(!again && intent(text)){setStudio(intent(text));return}
    if (!cfg.name) {
      open("Modelos");
      return;
    }
    run(true);
    open("");
    send(again ? "" : text);
    show("");
    try {
      const res = await api(
        "ask",
        { id: chat?.id, text, attachment, again },
        true,
      );
      select(res.headers.get("x-id"));
      type("");
      attach("");
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let out = "";
      while (true) {
        const r = await reader.read();
        if (r.done) break;
        out += r.value;
        show(out);
      }
    } catch (e) {
      explain(e);
    } finally {
      await act();
      run(false);
      send("");
      show("");
    }
  }
  const link = (label: string, icon: any) => (
    <button
      className={page === label ? "active" : ""}
      disabled={busy}
      onClick={() => {
        open(label);
        if (innerWidth <= 800) toggle(false);
      }}
    >
      {icon}
      {label}
    </button>
  );
  const messages = chat?.messages || [];
  return (
    <div
      className={"app " + (cfg.light ? "light " : "") + (visible ? "side" : "")}
    >
      {work!==null&&p&&<Workspace key={p} api={api} s={s} act={act} initial={work} close={()=>{setWork(null);act()}}/>}
      {studio && <Studio api={api} token={token} stats={stats} initial={studio} prompt={text} close={()=>setStudio("")}/>}
      <aside>
        <div className="brand">
          <b className="logo">M</b> MDroid <small>AI STUDIO</small>
          <button className="mobile" onClick={() => toggle(false)}>
            <Menu />
          </button>
        </div>
        <button disabled={busy} onClick={async()=>{const state=await act("openFolder");if(state?.config.project){fresh();setWork("")}}}>＋ Abrir Projeto</button>
        {p&&<><button disabled={busy} onClick={()=>setWork("")}>Espaço de trabalho</button><div className="projectpath">{s.projects.find(v=>v.id===p)?.path}</div></>}
        <button onClick={()=>setStudio("Criação")}>◈ MDroid Image Studio</button>
        <button className="primary" disabled={busy} onClick={fresh}>
          <Plus />
          Nova conversa
        </button>
        <button
          disabled={busy}
          onClick={async () => {
            if (
              await config({
                memory: false,
                projectContext: false,
                mode: "Chat",
              })
            )
              fresh();
          }}
        >
          Conversa limpa
        </button>
        {chat && !page && (
          <button
            disabled={busy}
            onClick={async () => {
              if (await act("clear", { id })) {
                attach("");
                inspect(null);
              }
            }}
          >
            Limpar contexto
          </button>
        )}
        {link("Meus Projetos", <FolderOpen />)}
        {link("Modelos", <Boxes />)}
        {link("Memória", <Brain />)}
        <select
          disabled={busy}
          value={p}
          onChange={(e) => {
            fresh();
            config({ project: e.target.value });
          }}
        >
          <option value="">Espaço pessoal</option>
          {s.projects.map((a: any) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
        <div className="row">
          <input
            placeholder="Buscar conversas"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
          <button
            title="Arquivadas"
            className={arch ? "active" : ""}
            onClick={() => archive(!arch)}
          >
            <Archive />
          </button>
        </div>
        <small>{arch ? "ARQUIVADAS" : "HISTÓRICO"}</small>
        <nav>
          {s.chats
            .filter(
              (c: any) =>
                c.p === p &&
                !!c.arch === arch &&
                JSON.stringify(c).toLowerCase().includes(query.toLowerCase()),
            )
            .map((c: any) => (
              <button
                key={c.id}
                disabled={busy}
                className={id === c.id ? "active" : ""}
                onClick={() => {
                  fresh();
                  select(c.id);
                  archive(arch);
                }}
              >
                <MessageSquare />
                <span>{c.title}</span>
              </button>
            ))}
        </nav>
        <div className="row">
          <small>MDroid Tech · v0.2</small>
          <button title="Tema" onClick={() => config({ light: !cfg.light })}>
            {cfg.light ? <Moon /> : <Sun />}
          </button>
          <button
            title="Encerrar"
            disabled={busy}
            onClick={() =>
              confirm("Encerrar o servidor local?") &&
              api("exit")
                .then(() => (document.body.innerText = "Studio encerrado."))
                .catch(explain)
            }
          >
            <Power />
          </button>
        </div>
      </aside>
      <main>
        <header>
          <button title="Menu" onClick={() => toggle(!visible)}>
            <Menu />
          </button>
          <select
            disabled={busy}
            value={cfg.name || ""}
            onChange={(e) =>
              e.target.value
                ? config({ name: e.target.value })
                : open("Modelos")
            }
          >
            <option value="">Central de modelos</option>
            {s.models.map((m: string) => (
              <option key={m}>{m}</option>
            ))}
          </select>
          <div className="spacer" />
          {chat && !page && !busy && (
            <>
              <button
                title="Renomear"
                onClick={() => {
                  let title = prompt("Título", chat.title);
                  if (title) act("chat", { id, title });
                }}
              >
                <Pencil />
              </button>
              <button
                title={arch ? "Restaurar" : "Arquivar"}
                onClick={() => {
                  act("chat", { id, arch: !chat.arch });
                  fresh();
                }}
              >
                <Archive />
              </button>
              <button
                title="Excluir"
                onClick={() => {
                  if (confirm("Excluir conversa?")) {
                    act("chat", { id, remove: true });
                    fresh();
                  }
                }}
              >
                <Trash2 />
              </button>
            </>
          )}
          <small className="badge">
            {stats.down
              ? "Desconectado"
              : stats.download
                ? "Baixando"
                : "● IA local"}
          </small>
        </header>
        <section>
          {page ? (
            <div className="wrap">
              <div className="row">
                <h2>{page}</h2>
                <button onClick={() => open("")}>Voltar ao chat</button>
              </div>
              <Panel
                {...{ page, s, act, config, stats, fresh }}
                key={page + p}
              />
            </div>
          ) : !messages.length && !busy ? (
            <div className="welcome">
              <b className="logo">M</b>
              <h1>O que vamos criar?</h1>
              <p>
                {s.projects.find((a: any) => a.id === p)?.name ||
                  "Seu espaço de desenvolvimento local"}
              </p>
              <div className="cards">
                {[
                  [
                    "Explicar código",
                    "Explique este código passo a passo:",
                    <CodeXml />,
                  ],
                  [
                    "Investigar erro",
                    "Analise este erro e indique a causa provável:",
                    <FileSearch />,
                  ],
                  [
                    "Criar testes",
                    "Crie testes para a seguinte função:",
                    <Terminal />,
                  ],
                ].map(([label, msg, icon]: any) => (
                  <button
                    key={label}
                    onClick={() => {
                      type(msg + "\n");
                      input.current?.focus();
                    }}
                  >
                    {icon}
                    {label}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="wrap">
              {chat?.boundary > 0 && (
                <small>
                  Histórico ignorado até a mensagem {chat.boundary}. A conversa
                  continua visível.
                </small>
              )}
              {messages.map((m: any, i: number) => (
                <article key={i} className={m.user ? "user" : ""}>
                  {m.user ? (
                    m.body
                  ) : (
                    <>
                      <small>MDROID · {m.name}</small>
                      <Answer body={m.body} />
                      <div className="row">
                        <button
                          title="Copiar"
                          onClick={() => navigator.clipboard.writeText(m.body)}
                        >
                          <Copy />
                        </button>
                        {i === messages.length - 1 && !busy && (
                          <button title="Regenerar" onClick={() => ask(true)}>
                            <RotateCcw />
                          </button>
                        )}
                        {m.traceId && (
                          <button
                            onClick={() =>
                              inspection?.id === m.traceId
                                ? inspect(null)
                                : api("trace", { traceId: m.traceId })
                                    .then((report) =>
                                      inspect({ id: m.traceId, report }),
                                    )
                                    .catch(explain)
                            }
                          >
                            Ver contexto
                          </button>
                        )}
                        <small>
                          {m.speed} {m.status}
                        </small>
                      </div>
                      {inspection && inspection.id === m.traceId && (
                        <pre style={{ whiteSpace: "pre-wrap" }}>
                          {inspection.report.prompt}
                          {"\n"}
                          {JSON.stringify(inspection.report, null, 2)}
                        </pre>
                      )}
                    </>
                  )}
                </article>
              ))}
              {busy && (
                <>
                  {pending && <article className="user">{pending}</article>}
                  <article className="live">
                    {partial || "Processando localmente…"}
                  </article>
                </>
              )}
              <div ref={end} />
            </div>
          )}
        </section>
        {!page && (
          <footer>
            {!cfg.memory && !cfg.projectContext && (
              <small>Memória e contexto do projeto desativados</small>
            )}
            {attachment && (
              <button onClick={() => attach("")}>{attachment} ×</button>
            )}
            <div className="composer">
              <textarea
                ref={input}
                placeholder="Envie uma mensagem ao MDroid…"
                value={text}
                onChange={(e) => type(e.target.value)}
                onKeyDown={(e) => {
                  if (
                    e.key === "Enter" &&
                    !e.shiftKey &&
                    !e.nativeEvent.isComposing
                  ) {
                    e.preventDefault();
                    ask();
                  }
                }}
              />
              <div className="row">
                <button title="Criar ou editar imagem" onClick={()=>setStudio(intent(text)||"Criação")}>◈ Imagem</button>
                <label title="Anexar documento">
                  <Paperclip />
                  <input
                    hidden
                    type="file"
                    disabled={busy}
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (f)
                        try {
                          attach(
                            await api("attach", {
                              name: f.name,
                              bytes: Array.from(
                                new Uint8Array(await f.arrayBuffer()),
                              ),
                            }),
                          );
                        } catch (e) {
                          explain(e);
                        }
                      e.target.value = "";
                    }}
                  />
                </label>
                <select
                  disabled={busy}
                  value={cfg.mode}
                  onChange={(e) => config({ mode: e.target.value })}
                >
                  <option>Chat</option>
                  <option>Analisar</option>
                  <option>Editar</option>
                  <option>Programador</option>
                  <option>Agente</option>
                </select>
                <div className="spacer" />
                <button
                  className="primary"
                  title={busy ? "Parar" : "Enviar"}
                  onClick={() => (busy ? api("stop") : ask())}
                >
                  {busy ? <Square /> : <ArrowUp />}
                </button>
              </div>
            </div>
          </footer>
        )}
        <small className="metrics">
          {stats.backend || "Em espera"} · CPU {stats.cpu}% · RAM {stats.ram}/
          {stats.total} GB{" "}
          {stats.vram?.total > 0
            ? " · VRAM " +
              (stats.vram.used / 1e9).toFixed(1) +
              "/" +
              (stats.vram.total / 1e9).toFixed(1) +
              " GB"
            : ""}{" "}
          {stats.speed}
        </small>
      </main>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
