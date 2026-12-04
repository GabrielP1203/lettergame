import assert from 'node:assert/strict';
import http from 'node:http';
import {once} from 'node:events';
import {spawn} from 'node:child_process';
import {createBetaAccess} from './beta-access.mjs';

const password='codigo-ficticio-de-teste-123456789';
const gatePage=async(r)=>{assert.equal(r.status,200);assert.equal(r.headers.get('www-authenticate'),null);assert.match(await r.text(),/id="beta-form"/);};
const cookieOf=r=>r.headers.get('set-cookie').split(';')[0];
async function withGate({secure=false, enabled=true},fn){
 let timestamp=Date.now();const gate=createBetaAccess({password:enabled?password:'',secure,now:()=>timestamp});
 const server=http.createServer(async(req,res)=>{if(await gate.handle(req,res,new URL(req.url,'http://local').pathname))return;res.end('authorized');});
 server.listen(0,'127.0.0.1');await once(server,'listening');const base=`http://127.0.0.1:${server.address().port}`;const origin=secure?base.replace('http:','https:'):base;
 const get=(path='/',headers={})=>fetch(base+path,{headers});
 const login=(code=password,headers={})=>fetch(base+'/beta/login',{method:'POST',headers:{Origin:origin,...headers},body:new URLSearchParams({code})});
 try{await fn({get,login,advance:n=>timestamp+=n,gate})}finally{await new Promise(resolve=>server.close(resolve));}
}
await withGate({},async({get,login,advance,gate})=>{
 await gatePage(await get());await gatePage(await get('/index.html'));
 assert.equal((await get('/api/version')).status,401);assert.equal((await get('/app.js')).status,401);
 const source=await get('/beta-entry.js');assert.equal(source.status,200);assert.match(await source.text(),/location\.reload\(\)/);
 assert.equal((await login('errado')).status,401);assert.equal((await login(password,{Origin:'https://elsewhere.example'})).status,403);
 assert.equal((await login(password,{'Sec-Fetch-Site':'cross-site'})).status,403);
 const r=await login();assert.equal(r.status,200);const c=cookieOf(r);assert.match(r.headers.get('set-cookie'),/HttpOnly; SameSite=Lax/);assert.doesNotMatch(r.headers.get('set-cookie'),/; Secure/);
 assert.equal(await (await get('/api/version',{Cookie:c})).text(),'authorized');
 assert.equal((await get('/api/version',{Cookie:c.slice(0,-1)+(c.endsWith('0')?'1':'0')})).status,401);
 assert.equal((await get('/api/version',{Cookie:c+'; '+c})).status,401);
 assert.equal(createBetaAccess({password:'outro-codigo-ficticio'}).authorized({headers:{cookie:c}}),false);
 advance(86401000);assert.equal((await get('/api/version',{Cookie:c})).status,401);
 for(let i=0;i<40;i++)assert.equal((await login('errado')).status,401);
 assert.equal((await login()).status,429);advance(61000);assert.equal((await login()).status,200);
});
await withGate({secure:true},async({login,get})=>{const r=await login();assert.equal(r.status,200);assert.match(r.headers.get('set-cookie'),/^__Host-gv_beta=.*; Path=\/; Max-Age=86400; HttpOnly; SameSite=Lax; Secure$/);assert.equal(await(await get('/api/version',{Cookie:cookieOf(r)})).text(),'authorized');});
await withGate({enabled:false},async({get})=>assert.equal(await(await get()).text(),'authorized'));

// Integration against the actual GameVault server, using only fictional credentials.
const probe=http.createServer();probe.listen(0,'127.0.0.1');await once(probe,'listening');const port=probe.address().port;await new Promise(r=>probe.close(r));
const base=`http://127.0.0.1:${port}`;
const child=spawn(process.execPath,['server.mjs'],{cwd:new URL('.',import.meta.url),env:{...process.env,PORT:String(port),RENDER:'false',BETA_PASSWORD:password,TWITCH_CLIENT_ID:'',TWITCH_CLIENT_SECRET:'',SUPABASE_URL:'',SUPABASE_PUBLISHABLE_KEY:''},stdio:['ignore','pipe','pipe']});
let output='';child.stdout.on('data',d=>output+=d);child.stderr.on('data',d=>output+=d);
try{
 let ready=false;for(let i=0;i<100;i++){try{ready=(await fetch(base+'/healthz')).ok;if(ready)break}catch{}await new Promise(r=>setTimeout(r,50));}
 assert.ok(ready,output);
 await gatePage(await fetch(base+'/'));
 for(const path of ['/api/social-config','/api/version','/api/news','/style.css','/games.js','/social.js','/.env'])assert.equal((await fetch(base+path)).status,401);
 const r=await fetch(base+'/beta/login',{method:'POST',headers:{Origin:base},body:new URLSearchParams({code:password})});assert.equal(r.status,200);const headers={Cookie:cookieOf(r)};
 assert.match(await(await fetch(base+'/',{headers})).text(),/V0\.10\.2 · VIOLET/);
 assert.equal((await(await fetch(base+'/api/version',{headers})).json()).version,'0.10.2');
 assert.equal((await fetch(base+'/app.js?v=0102beta',{headers})).status,200);
 assert.equal((await fetch(base+'/.env',{headers})).status,404);
 assert.doesNotMatch(output,new RegExp(password));
}finally{child.kill();await once(child,'exit');}
console.log('OK: entrada própria, código incorreto, cookie assinado/expirado/adulterado, rotação de senha, origem, limite de tentativas, modo local, cookie HTTPS e proteção das rotas reais.');

// Client flow: verify the password is sent only in the body and the URL is not replaced.
const {readFile}=await import('node:fs/promises');const vm=await import('node:vm');
const elements=new Map();function element(id){if(!elements.has(id))elements.set(id,{events:{},classList:{add(){},remove(){}},value:'',type:'password',disabled:false,textContent:'',addEventListener(k,f){this.events[k]=f},setAttribute(){},focus(){}});return elements.get(id);}
let reloads=0, resultOk=false, sent;
const location={hash:'#access_token=token-ficticio&type=recovery',reload(){reloads++}};
vm.runInNewContext(await readFile(new URL('./beta-entry.js',import.meta.url),'utf8'),{document:{querySelector:element},location,URLSearchParams,fetch:async(url,options)=>{sent={url,options};return {ok:resultOk,json:async()=>resultOk?{ok:true}:{error:'Código incorreto'}}}});
element('#show-code').events.click();assert.equal(element('#code').type,'text');element('#show-code').events.click();assert.equal(element('#code').type,'password');
element('#code').value=password;await element('#beta-form').events.submit({preventDefault(){}});assert.equal(reloads,0);assert.equal(element('#status').textContent,'Código incorreto');assert.equal(element('#enter').disabled,false);
resultOk=true;await element('#beta-form').events.submit({preventDefault(){}});assert.equal(reloads,1);assert.equal(sent.url,'/beta/login');assert.equal(sent.options.body.get('code'),password);assert.equal(location.hash,'#access_token=token-ficticio&type=recovery');assert.equal(element('#code').value,'');
console.log('OK: formulário simulado, mostrar/ocultar, erro, envio por POST e preservação do fragmento de recuperação.');
