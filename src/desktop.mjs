import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {createHash} from "node:crypto";
export const desktop=process.argv.includes("--desktop");
export function stage(name){if(desktop)console.log("MDROID "+name)}
const id=createHash("sha256").update(process.cwd().toLowerCase()).digest("hex").slice(0,32);
const link=path.join(os.tmpdir(),"MDroid-"+id+".session");
const clients=new Map();
let deadline=0, timer,record,focus=false;
export function publish(url,stop){
 if(process.platform!=="win32")return
 record=process.pid+"\n"+url
 const staging=link+"."+crypto.randomUUID()
 fs.writeFileSync(staging,record,{flag:"wx",mode:0o600})
 fs.renameSync(staging,link)
 process.once("exit",()=>{try{if(fs.readFileSync(link,"utf8")===record)fs.unlinkSync(link)}catch{}})
 if(desktop){
 deadline=Date.now()+120000
 timer=setInterval(()=>{
 const now=Date.now()
 for(const [key,seen] of clients)if(now-seen>300000)clients.delete(key)
 if(!clients.size&&now>=deadline){clearInterval(timer);stop()}
 },1500)
 timer.unref()
 }
}
export function presence(op,client){
 const now=Date.now()
 if(op==="activate")focus=true
 if(op==="join"&&client&&client.length<80){
 clients.set(client,now);deadline=now+300000
 }
 if(op==="leave"&&clients.delete(client)&&!clients.size)deadline=now+10000
 const active=[...clients.values()].some(time=>now-time<75000)
 const activate=focus&&op==="join"
 if(activate)focus=false
 return {pid:process.pid,desktop,active,activate}
}
export function finish(){clearInterval(timer)}
export const browserScript=`(()=>{
 const token=location.hash.slice(1)||sessionStorage.keyMD;
 if(!token)return;
 const id=crypto.randomUUID();
 let here=true;
 async function send(op){
  try{
   const r=await fetch('/window/'+op+'?id='+id,{method:'POST',headers:{'x-md':token},keepalive:op==='leave'});
   if(r.ok&&(await r.json()).activate)window.focus()
  }catch{}
 }
 addEventListener('pagehide',()=>{here=false;send('leave')});
 addEventListener('pageshow',()=>{here=true;send('join')});
 addEventListener('visibilitychange',()=>{if(here)send('join')});
 setInterval(()=>{if(here)send('join')},2500);
 send('join')
})();`
