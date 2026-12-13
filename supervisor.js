import {spawn} from 'node:child_process'
import {appendFileSync, mkdirSync, existsSync} from 'node:fs'
import {setTimeout as wait} from 'node:timers/promises'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
mkdirSync('data',{recursive:true})
const log=s=>appendFileSync('data/service.log',new Date().toISOString()+' '+s+'\n')
async function healthy(){
 try{const r=await fetch('http://127.0.0.1:4290/state',{signal:AbortSignal.timeout(6000),redirect:'error'});return !!(await r.json()).s.settings}catch{return false}
}
while(!existsSync('data/stop.flag')){
 if(await healthy()){await wait(15000);continue}
 log('Pornire server')
 const child=spawn(process.execPath,['--env-file-if-exists=.env','src/server.js'],{windowsHide:true,stdio:'ignore'})
 let failures=0,ended=false
 child.once('exit',code=>{ended=true;log('Oprire '+code)})
 child.once('error',()=>{ended=true;log('Eroare de lansare')})
 while(!ended){
 await wait(10000)
 if(ended)break
 if(existsSync('data/stop.flag')){child.kill();break}
 failures=await healthy()?0:failures+1
 if(failures>=3){log('Server fără răspuns');child.kill();break}
 }
 await wait(5000)
}