import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {setTimeout as delay} from 'node:timers/promises'
const root=path.resolve(process.argv[2])
const usb=process.argv.includes('--usb')
const visible=process.argv.includes('--visible')
assert.ok(path.basename(root)==='Teste MDroid 3a2c')
const key=createHash('sha256').update(root.toLowerCase()).digest('hex').slice(0,32)
const link=path.join(os.tmpdir(),'MDroid-'+key+'.session')
const log=path.join(root,'Logs','MDROIDStart.log')
const app=path.join(root,'MDROIDStart.exe')
function run(...args){
 let p=spawn(app,args,{windowsHide:!visible,stdio:'ignore'})
 p.done=once(p,'exit').then(([code])=>code)
 return p
}
async function check(test,n=200){
 for(let i=0;i<n;i++){if(await test())return;await delay(250)}
 throw Error('Tempo excedido: '+test.toString())
}
let url,keyMD
async function call(op,data={}){
 const res=await fetch(url+op,{method:'POST',headers:{'x-md':keyMD},body:JSON.stringify(data)})
 if(!res.ok)throw Error(await res.text())
 return op==='ask'?res.text():res.json()
}
assert.ok(!fs.existsSync(link))
const proc=visible?run():run('--background','--quiet')
try{
 await check(()=>fs.existsSync(link)||proc.exitCode!==null)
 assert.ok(fs.existsSync(link),'Inicializador terminou antes do servidor')
 const [pid,address]=fs.readFileSync(link,'utf8').trim().split('\n')
 ;[url,keyMD]=address.split('#')
 const state=await call('state'),stats=await call('stats')
 console.log('Pronto',pid,stats.current,stats.backend)
 assert.ok(state.config.name&&state.config.name===stats.current)
 if(visible)await check(async()=> (await call('window/check')).active)
 assert.equal(await run('--background','--quiet').done,0)
 assert.equal((await call('window/check')).pid,+pid)
 if(usb){
 assert.equal(state.mem[0].value,'Memória de teste 3a2c')
 assert.ok(state.config.light)
 assert.ok(state.chats.some(c=>c.messages.some(m=>!m.user&&m.body.includes('4'))))
 console.log('Dados recuperados no USB')
 }else{
 await call('memory',{name:'MEMORY.md',value:'Memória de teste 3a2c'})
 await call('config',{light:true,temp:0,tokens:32})
 const answer=await call('ask',{text:'Quanto é 2 + 2? Responda com um número.'})
 assert.match(answer,/4/)
 console.log('Inferência',answer)
 }
 if(visible){
 assert.equal(await run('--stop','--quiet').done,0)
 }else{
 const {chromium}=await import('playwright-core')
 const browser=await chromium.launch({channel:'chrome',headless:true})
 try{
 const page=await browser.newPage()
 await page.goto(address)
 await page.getByText('Nova conversa').waitFor()
 assert.ok((await call('window/check')).active)
 await page.reload()
 await page.getByText('Nova conversa').waitFor()
 await page.close()
 }finally{await browser.close()}
 }
 await check(()=>proc.exitCode!==null)
 assert.equal(await proc.done,0)
 assert.ok(!fs.existsSync(link))
 console.log('Encerramento limpo')
 if(!visible){
 const css=path.join(root,'public/main.css'),before=fs.readFileSync(css)
 if(!fs.existsSync(css+'.saved'))fs.renameSync(css,css+'.saved')
 assert.equal(await run('--repair','--quiet').done,0)
 assert.ok(fs.readFileSync(css).equals(before))
 console.log('Reparo OK')
 }
}finally{
 if(proc.exitCode===null)await run('--stop','--quiet').done
 if(fs.existsSync(log))console.log(fs.readFileSync(log,'utf8').split('\n').slice(-12).join('\n'))
}
