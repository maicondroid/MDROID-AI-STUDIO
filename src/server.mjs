import {activate,closeWatch,folder,linkProject,picker,projectInfo,readLocal} from "./workspace.mjs"
import {agent,dispatch,resetAgent} from "./agent.mjs"
import {images,stopImages} from "./images.mjs";
import { defaults, parameters, terms, request } from "./context.mjs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import fs from "node:fs";
import { spawn } from "node:child_process";
import { pipeline } from "node:stream/promises";
import { generate, models, unload, stats, listOllama,preload } from "./engine.mjs";
import {desktop,stage,publish,presence,finish,browserScript} from "./desktop.mjs";
import {
  state as s,
  lock,
  db,
  save,
  mem,
  memory,
  find,
  index,
  document,
} from "./storage.mjs";
import {
  catalog,
  download,
  error,
  start,
  pause,
  validate,
} from "./download.mjs";
import {
  commands,
  plan,
  apply,
  read,
  scan,
  project,
  check,
} from "./projects.mjs";
stage("CONFIG")
const cfg = s.config,
  token = crypto.randomUUID();
let external = [];
if(cfg.project&&projectInfo(cfg.project)?.location)try{activate(cfg.project)}catch(e){console.error("Projeto indisponível",e.message)}
const available = () => [...models(), ...external];
if (!models().includes(cfg.name)) cfg.name = models()[0] || "";
const reports = new Map();
if (!s.profiles) {
  s.profiles = {};
  if (cfg.name.includes("-0.5b-"))
    cfg.name = models().find((x) => x.includes("-1.5b-")) || cfg.name;
  Object.assign(cfg, defaults, { memory: true, projectContext: true });
  for (const c of s.chats) c.boundary = c.messages.length;
}
function selectModel(name) {
  Object.assign(cfg, { name }, s.profiles[name] || defaults);
}
if(desktop){
 stage("MEMORY")
 for(const name of memory)mem(cfg.project,name)
 stage("ENGINE")
 if(cfg.name) {
 try{await preload(cfg)}catch(e){console.error("GGUF:",e.message);stage("MODEL_ERROR")}
 }else stage("NO_MODEL")
 stage("BACKEND")
}
let active,
  locked = false,
  speed = "",
  origin,
  cpu = 0;
function usage() {
  return os
    .cpus()
    .reduce(
      ([t, i], c) => [
        t + Object.values(c.times).reduce((a, b) => a + b),
        i + c.times.idle,
      ],
      [0, 0],
    );
}
let prev = usage();
setInterval(() => {
  const v = usage();
  cpu = Math.round(100 * (1 - (v[1] - prev[1]) / (v[0] - prev[0] || 1)));
  prev = v;
}, 1500).unref();
const gb = (n) => +(n / 2 ** 30).toFixed(1);
function view(p = cfg.project) {
  const files = db
    .prepare("SELECT DISTINCT file FROM chunks WHERE p=? ORDER BY file")
    .all(p)
    .map((x) => x.file);
  return {
    ...s,
    projects:s.projects.map(v=>({...v,path:v.location?path.resolve(v.location):path.resolve("Projects",v.id)})),
    commands: Object.keys(commands),
    catalog,
    models: available(),
    files,
    mem: memory.map((name) => ({ name, value: mem(p, name) })),
    chats: s.chats.filter((c) => c.p === p),
    logs: s.logs.filter((l) => l.p === p),
  };
}
async function ask(a, res, p) {
  let c = s.chats.find((x) => x.id === a.id && x.p === p);
  if (!available().includes(cfg.name)) throw Error("Escolha um modelo");
  if (!c && a.again) throw Error("Conversa inexistente");
  if (!c) {
    c = {
      id: crypto.randomUUID(),
      title: a.text.slice(0, 56),
      messages: [],
      p,
    };
    s.chats.unshift(c);
  }
  const m = c.messages;
  if (a.again) {
    if (!m.at(-1)?.user) m.pop();
  } else m.push({ user: true, body: a.text, attachment: a.attachment });
  const last = m.at(-1);
  const docs = last.attachment
    ? find("doc:" + p, last.body, last.attachment)
    : [];
  if(projectInfo(p)?.location&&cfg.mode!=="Chat")activate(p)
  const keys = terms(last.body);
  const code =
    p && cfg.projectContext && cfg.mode !== "Chat" && keys.length
      ? find(p, keys.join(" ")).filter(
          (x) =>
            (!projectInfo(p)?.location||(()=>{try{return readLocal(p,x.file)?.includes(x.body)}catch{return false}})())&& !/(^|\/)(MEMORY|DISPLAY|CHANGELOG|ROADMAP|PROJECTS|TASKS)\.md$/i.test(
              x.file,
            ),
        )
      : [];
  const notes = cfg.memory
    ? [
        "MEMORY.md",
        ...(cfg.projectContext && p ? ["PROJECTS.md", "TASKS.md"] : []),
      ].map((f) => mem(p, f))
    : [];
  const instruction =
    cfg.mode === "Agente"
      ? "Para propor uma alteração, use um bloco JSON com file (caminho relativo) e body (conteúdo completo). Comandos permitidos: " +
        Object.keys(commands).join(", ")
      : "";
  const prompt = request({
    messages: m.slice(Math.min(c.boundary || 0, m.length - 1)),
    notes,
    refs: [...docs, ...code],
    instruction,
  });
  const traceId = crypto.randomUUID();
  save();
  res.writeHead(200, {
    "Content-Type": "text/plain; charset=utf-8",
    "x-id": c.id,
  });
  res.flushHeaders();
  active = new AbortController();
  res.on("close", () => {
    if (!res.writableEnded) active?.abort();
  });
  let body = "",
    status = "",
    time = Date.now();
  speed = "";
  try {
    const count = await generate(
      { ...cfg, ollama: external.includes(cfg.name) },
      prompt,
      active.signal,
      (x) => {
        body += x;
        res.write(x);
      },
      (report) => {
        reports.set(traceId, { p, report });
        if (reports.size > 12) reports.delete(reports.keys().next().value);
      },
    );
    speed = ((1000 * count) / (Date.now() - time)).toFixed(1) + " tok/s";
  } catch (e) {
    status = active.signal.aborted ? "Interrompido" : "Erro · " + e.message;
    res.write(status);
  } finally {
    m.push({ body, name: cfg.name, speed, status, traceId });
    active = null;
    save();
    res.end();
  }
}
async function route(op, a, res) {
  const p = cfg.project;
  switch (op) {
    case "state":
      break;
    case "ollama":
      external = await listOllama();
      if (!external.length)
        throw Error("Nenhum modelo local disponível no Ollama");
      selectModel(external[0]);
      break;
    case "ask":
      return ask(a, res, p);
    case "trace": {
      const entry = reports.get(a.traceId);
      if (
        !entry ||
        entry.p !== p ||
        !s.chats.some(
          (c) => c.p === p && c.messages.some((m) => m.traceId === a.traceId),
        )
      )
        throw Error(
          "Contexto expirado. Disponível nas 12 últimas gerações desta sessão.",
        );
      return entry.report;
    }
    case "clear": {
      const c = s.chats.find((c) => c.id === a.id && c.p === p);
      if (!c) throw Error("Conversa ausente");
      c.boundary = c.messages.length;
      break;
    }
    case "config": {
      for (const [k, v] of Object.entries(a)) {
        if (!Object.hasOwn(cfg, k) || typeof cfg[k] !== typeof v)
          throw Error("Opção inválida");
        if (k === "project" && v && !s.projects.some((t) => t.id === v))
          throw Error("Projeto inválido");
        if (k === "name" && !available().includes(v))
          throw Error("Modelo ausente");
        if (k === "mode" && !["Chat", "Agente", "Analisar", "Editar", "Programador"].includes(v))
          throw Error("Modo inválido");
      }
      const profile = parameters({
        ...(a.name && a.name !== cfg.name
          ? s.profiles[a.name] || defaults
          : cfg),
        ...a,
      });
      if(("project" in a&&a.project!==p)||("mode" in a&&a.mode!==cfg.mode))resetAgent()
      if("project" in a&&a.project!==p){
        if(projectInfo(a.project)?.location){try{activate(a.project)}catch(e){closeWatch();console.warn("Projeto a relocalizar",e.message)}}
        else closeWatch()
      }
      Object.assign(cfg, a, profile);
      if (cfg.name) s.profiles[cfg.name] = profile;
      break;
    }
    case "chat": {
      const c = s.chats.find((c) => c.id === a.id && c.p === p);
      if (a.remove) s.chats = s.chats.filter((t) => t !== c);
      else if (a.title) c.title = a.title;
      else c.arch = !!a.arch;
      break;
    }
    case "attach": {
      if (/\.env|password|credential|secret|token|\.pem|keystore/i.test(a.name))
        throw Error("Arquivo protegido");
      const body = await document(a.name, a.bytes);
      if (!body.trim()) throw Error("Sem texto extraível");
      for (let i = 0; i < body.length; i += 999999)
        check("doc.txt", body.slice(i, i + 999999));
      index("doc:" + p, a.name, body);
      return a.name;
    }
    case "memory":
      mem(p, a.name, a.value);
      break;
    case "openFolder": {
      if(a.relocate&&a.relocate!==p)throw Error("Projeto mudou")
      const dir=await picker(a.start)
      if(!dir)return null
      linkProject(dir,a.relocate);resetAgent()
      break
    }
    case "workspace": {
      if(!p||a.project!==p)throw Error("Projeto mudou. Reabra o espaço de trabalho.")
      const controller=active=new AbortController()
      const stream=a.tool==="agent"||a.tool==="approve"
      if(stream){
        res.writeHead(200,{"Content-Type":"application/x-ndjson"})
        res.flushHeaders()
        res.on("close",()=>{if(!res.writableEnded)controller.abort()})
      }
      const emit=v=>res.write(JSON.stringify(typeof v==="string"?{text:v}:v)+"\n")
      try{
        if(a.tool==="agent"){
          if(!available().includes(cfg.name))throw Error("Selecione o modelo local")
          await agent(p,a,controller.signal,emit,external.includes(cfg.name))
        }else{
          const result=await dispatch(p,a,controller.signal,emit)
          if(!stream)return result
          emit({result})
        }
      }catch(e){if(!stream)throw e;emit({error:e.message})}
      finally{active=null;if(stream)res.end()}
      return
    }
    case "project":
      closeWatch();resetAgent()
      project(a);
      break;
    case "scan":
      if(projectInfo(p)?.location)activate(p,true);else scan(p);
      break;
    case "find":
      return projectInfo(p)?.location?dispatch(p,{tool:"search_code",query:a.q},new AbortController().signal):find(p,a.q);
    case "read":
      return projectInfo(p)?.location?readLocal(p,a.file):read(p, a.file);
    case "plan":
      if(projectInfo(p)?.location)throw Error("Revise no Espaço de trabalho")
      return plan(p, a);
    case "apply":
      if(projectInfo(p)?.location)throw Error("Revise no Espaço de trabalho")
      await apply(p, a.id);
      break;
    case "unload":
      await unload();
      break;
    case "delete":
      if (!models().includes(a.name)) throw Error("Modelo ausente");
      await unload();
      fs.unlinkSync("Models/" + a.name);
      if (cfg.name === a.name) selectModel(models()[0] || "");
      break;
    case "download":
      if (
        !download &&
        catalog.some((c) => c.file === a.file) &&
        !models().includes(a.file)
      )
        start(a.file).catch(console.error);
      break;
    case "pause":
      pause();
      break;
    case "exit":
      if (download) throw Error("Pause o download primeiro");
      await shutdown();
      break;
    default:
      throw Error("Operação desconhecida");
  }
  if (op === "exit") return true;
  save();
  return view();
}
const server = http.createServer(async (req, res) => {
  let own = false;
  try {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
    );
    if ("http://" + req.headers.host !== origin) throw Error("Host inválido");
    if (req.method === "GET") {
      if(req.url==="/desktop.js"){
        res.setHeader("Content-Type","text/javascript; charset=utf-8")
        return res.end(browserScript)
      }
      const mime = {
        "/": "text/html",
        "/main.css": "text/css",
        "/main.js": "text/javascript",
      }[req.url];
      if (!mime) {
        res.writeHead(404);
        return res.end();
      }
      res.setHeader("Content-Type", mime + "; charset=utf-8");
      return res.end(
        req.url === "/"
          ? '<!doctype html><html lang="pt-BR"><meta charset=utf-8><meta name="viewport" content="width=device-width,initial-scale=1"><title>MDroid AI Studio</title><link rel="stylesheet" href="/main.css"><div id="root"></div><script src="/desktop.js"></script><script src="/main.js"></script></html>'
          : fs.readFileSync("public" + req.url),
      );
    }
    if (
      req.method !== "POST" ||
      req.headers["x-md"] !== token ||
      (req.headers.origin && req.headers.origin !== origin)
    )
      throw Error("Acesso negado");
    const url = new URL(req.url, origin),
      op = url.pathname.slice(1);
    if(op.startsWith("window/"))return res.end(JSON.stringify(presence(op.slice(7),url.searchParams.get("id"))))
    if(op==="terminate"){res.end("true");return stopWhenIdle()}
    if(stopping)throw Error("Encerrando")
    if (op === "stats")
      return res.end(
        JSON.stringify({
          ...(await stats()),
          cpu,
          total: gb(os.totalmem()),
          ram: gb(os.totalmem() - os.freemem()),
          speed,
          download,
          error,
        }),
      );
    if (op === "stop") {
      active?.abort();
      return res.end("true");
    }
    if(op.startsWith("image/")){
      const action=op.slice(6)
      let args=Object.fromEntries(url.searchParams)
      if(action!=="import"){
        let raw=""
        req.setEncoding("utf8")
        for await(const chunk of req){raw+=chunk;if(raw.length>50000000)throw Error("Imagem grande demais")}
        args=JSON.parse(raw||"{}")
      }
      if(action==="generate"){
        if(locked)throw Error("Processamento em andamento")
        locked=own=true
        if(args.economy)await unload()
      }
      return res.end(JSON.stringify(await images(action,args,req)))
    }
    if (locked) throw Error("Processamento em andamento");
    locked = own = true;
    if (op === "upload") {
      const name = url.searchParams.get("name");
      if (!/^[\w .()+-]+\.gguf$/i.test(name) || download)
        throw Error("Nome inválido ou transferência em curso");
      const tmp = "Models/" + crypto.randomUUID() + ".tmp";
      try {
        await pipeline(req, fs.createWriteStream(tmp, { flags: "wx" }));
        validate(tmp);
        fs.copyFileSync(tmp, "Models/" + name, fs.constants.COPYFILE_EXCL);
      } finally {
        fs.rmSync(tmp, { force: true });
      }
      return res.end("true");
    }
    let raw = "";
    req.setEncoding("utf8");
    for await (const chunk of req) {
      raw += chunk;
      if (raw.length > 50000000) throw Error("Limite excedido");
    }
    const data = await route(op, JSON.parse(raw || "{}"), res);
    if (!res.writableEnded) res.end(JSON.stringify(data));
  } catch (e) {
    if (!res.headersSent) res.writeHead(400);
    res.end(e.message);
  } finally {
    if (own) locked = false;
  }
});
let stopping=false
function stopWhenIdle(){
 if(stopping)return
 stopping=true
 stopImages()
 const wait=()=>{
 active?.abort()
 if(download)pause()
 if(locked||download)return setTimeout(wait,200)
 shutdown().catch(e=>{console.error(e);process.exitCode=1})
 }
 wait()
}
async function shutdown() {
  stopping=true
  finish()
  closeWatch();stopImages(); server.close();
  await unload();
  save();
  db.close();
  lock.close();
}
server.listen(0, "127.0.0.1", () => {
  origin = "http://127.0.0.1:" + server.address().port;
  const url = origin + "/#" + token;
  if(process.platform==="win32"){
    try{publish(url,stopWhenIdle)}catch(e){if(desktop)throw e;console.error(e.message)}
  }
  if(desktop)stage("READY")
  else console.log(url);
  if (!process.argv.includes("--headless")) {
    const [cmd, ...args] =
      process.platform === "win32"
        ? ["rundll32.exe", "url.dll,FileProtocolHandler"]
        : process.platform === "darwin"
          ? ["open"]
          : ["xdg-open"];
    spawn(cmd, [...args, url], {
      windowsHide: true,
      detached: true,
      stdio: "ignore",
    })
      .on("error", () => console.log("Abra o link acima"))
      .unref();
  }
});
