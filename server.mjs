import http from 'node:http';
import {loadCatalog,indexCatalog} from './catalog.mjs';
import {catalog,normalizeTitle} from './games.js';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {dirname,join} from 'node:path';
const root=dirname(fileURLToPath(import.meta.url));
const client=process.env.TWITCH_CLIENT_ID, secret=process.env.TWITCH_CLIENT_SECRET;
const configured=Boolean(client&&secret);
let rows=[];try{rows=await loadCatalog(join(root,'data/games.json'))}catch(e){console.error('Base aberta não carregada:',e.message)}
const localReady=rows.length>0;
const importedCount=rows.length;
const key=g=>normalizeTitle(g.name).replace(/ /g,'')+'|'+g.year;
const seeds=new Map(catalog.map(g=>[key(g),g]));
const merged=new Map(catalog.map(g=>[g.id,g]));
for(const g of rows){const seed=seeds.get(key(g));if(seed){merged.set(seed.id,{...g,...seed,qid:g.qid,source:'Cadastro local / Wikidata'});}else merged.set(g.id,g);}
const openCatalog=indexCatalog([...merged.values()]);
const byTitleYear=new Map();
for(const g of merged.values()){const k=key(g);if(!byTitleYear.has(k))byTitleYear.set(k,g);}
const enriched=new Map();
let token, expires=0, tokenTask, queue=Promise.resolve(), lastStart=0;
const cache=new Map();
const fields='id,name,first_release_date,summary,cover.image_id,artworks.image_id,screenshots.image_id,genres.name,platforms.name,involved_companies.developer,involved_companies.company.name,game_type.type';
async function auth(){
  if(token&&Date.now()<expires)return token;
  if(!tokenTask)tokenTask=(async()=>{
    const r=await fetch('https://id.twitch.tv/oauth2/token',{method:'POST',body:new URLSearchParams({client_id:client,client_secret:secret,grant_type:'client_credentials'}),signal:AbortSignal.timeout(10000)});
    if(!r.ok)throw Error('Credenciais Twitch inválidas ou indisponíveis.');
    const d=await r.json(); token=d.access_token;expires=Date.now()+Math.max(0,d.expires_in-60)*1000;return token;
  })().finally(()=>{tokenTask=null});
  return tokenTask;
}
async function igdb(endpoint,body){
  const key=endpoint+'|'+body, hit=cache.get(key);if(hit&&Date.now()-hit.time<300000)return hit.data;
  const task=queue.then(async()=>{
    const access=await auth();await new Promise(r=>setTimeout(r,Math.max(0,280-(Date.now()-lastStart))));lastStart=Date.now();
    const r=await fetch('https://api.igdb.com/v4/'+endpoint,{method:'POST',headers:{'Client-ID':client,Authorization:'Bearer '+access,Accept:'application/json','Content-Type':'text/plain'},body,signal:AbortSignal.timeout(12000)});
    if(!r.ok){if(r.status===401)expires=0;throw Error('IGDB indisponível (HTTP '+r.status+').');}
    const data=await r.json();if(cache.size>=300)cache.delete(cache.keys().next().value);cache.set(key,{time:Date.now(),data});return data;
  });queue=task.catch(()=>{});return task;
}
const image=(id,size)=>/^[a-zA-Z0-9]+$/.test(id||'')?'https://images.igdb.com/igdb/image/upload/t_'+size+'/'+id+'.jpg':'';
function normalize(g){return {id:1000000000+g.id,igdbId:g.id,name:g.name,year:g.first_release_date?new Date(g.first_release_date*1000).getUTCFullYear():'Ano desconhecido',genre:g.genres?.map(x=>x.name).join(' / ')||'Não informado',platform:g.platforms?.map(x=>x.name).join(' · ')||'Não informado',studio:g.involved_companies?.filter(x=>x.developer).map(x=>x.company?.name).filter(Boolean).join(', ')||'Não informado',desc:g.summary||'Descrição não disponível.',cover:image(g.cover?.image_id,'cover_big'),hero:image(g.artworks?.[0]?.image_id||g.screenshots?.[0]?.image_id,'screenshot_big'),color:'#334863',source:'IGDB',type:g.game_type?.type||''};}
const releasedFilter=()=>'(first_release_date <= '+Math.floor(Date.now()/1000)+' | first_release_date = null) & themes != (42)';
const quote=s=>'"'+String(s).replace(/[\x00-\x1f\x7f"\\]/g,' ').trim().slice(0,120)+'"';
function combine(local,remote){
 const g={...local,igdbId:remote.igdbId,cover:local.cover||remote.cover,hero:local.hero||remote.hero,source:'Base aberta / IGDB'};
 for(const field of ['genre','platform','studio','desc'])if(!local[field]||/^Não informado|^Descrição não disponível/.test(local[field]))g[field]=remote[field];
 enriched.set(g.id,g);return g;
}
async function enrichPage(games){
 const missing=games.filter(g=>!g.igdbId&&!enriched.has(g.id)&&(!g.cover||g.genre==='Não informado'));
 if(missing.length){
  const names=[...new Set(missing.map(g=>quote(g.name)))];
  const rs=await igdb('games',`fields ${fields}; where name = (${names.join(',')}) & ${releasedFilter()}; limit 200;`);
  const grouped=new Map();for(const r of rs.map(normalize)){const k=key(r);if(!grouped.has(k))grouped.set(k,[]);grouped.get(k).push(r);}
  for(const g of missing){const hits=grouped.get(key(g))||[];if(hits.length===1)combine(g,hits[0]);}
 }
 return games.map(g=>enriched.get(g.id)||g);
}
async function hybridSearch(q,genre,offset){
 const base=openCatalog.search(q,genre,offset);
 if(!configured)return base;
 try{
  if(!q||genre)return {...base,games:await enrichPage(base.games)};
  const rs=await igdb('games',`fields ${fields}; search ${quote(q)}; where ${releasedFilter()}; limit 48;`);
  const local=openCatalog.search(q,'',0,Number.MAX_SAFE_INTEGER).games;
  const matches=new Map(),used=new Set();
  for(const remote of rs.map(normalize)){
   const g=byTitleYear.get(key(remote));
   if(g){if(!used.has(g.id)){matches.set(g.id,combine(g,remote));used.add(g.id);}}
   else if(!used.has(remote.id)){matches.set(remote.id,remote);used.add(remote.id);}
  }
  const all=[...matches.values(),...local.filter(g=>!used.has(g.id))];
  const page=all.slice(offset,offset+24);let games=page;try{games=await enrichPage(page)}catch{}return {games,hasMore:all.length>offset+24,offset,total:all.length};
 }catch(e){return {...base,notice:'IGDB indisponível: '+e.message};}
}
function json(res,status,data){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(data));}
const staticFiles={'/':['index.html','text/html'],'/index.html':['index.html','text/html'],'/style.css':['style.css','text/css'],'/app.js':['app.js','text/javascript'],'/games.js':['games.js','text/javascript']};
let newsCache=null,newsTask=null;
const newsCategory=title=>/patch|hotfix|update|atualiza|correç|maintenance/i.test(title)?'Patches':/skin|cosmetic|outfit|costume/i.test(title)?'Skins':/launch|release|lançamento|out now|available now/i.test(title)?'Lançamentos':/event|festival|season|temporada|tournament/i.test(title)?'Eventos':'Outros';
async function getNews(){
 if(newsCache&&Date.now()-newsCache.time<300000)return newsCache.data;
 if(newsTask)return newsTask;
 newsTask=(async()=>{
  const games=catalog.filter(g=>g.steamId||!g.source).slice(0,24);
  const results=[];
  for(let i=0;i<games.length;i+=6){const chunk=games.slice(i,i+6);results.push(...await Promise.allSettled(chunk.map(async g=>{
   const appid=g.steamId||g.id;
   const url=new URL('https://api.steampowered.com/ISteamNews/GetNewsForApp/v2/');url.search=new URLSearchParams({appid:String(appid),count:'3',maxlength:'1',format:'json'});
   const res=await fetch(url,{signal:AbortSignal.timeout(5000)});if(!res.ok)throw Error('Steam '+res.status);
   const data=await res.json();if(!Array.isArray(data.appnews?.newsitems))throw Error('Resposta inválida');
   return data.appnews.newsitems.filter(n=>n.title&&n.gid&&Number.isFinite(n.date)&&/^https?:\/\//i.test(n.url||'')).map(n=>({id:String(appid)+'-'+String(n.gid),gameId:g.id,gameName:g.name,title:String(n.title).slice(0,300),url:n.url,date:n.date,source:n.feedlabel||'Steam',category:newsCategory(n.title)}));
  })));}
  const ok=results.filter(x=>x.status==='fulfilled');if(!ok.length)throw Error('Fontes de notícias indisponíveis.');
  const seen=new Set();const items=ok.flatMap(x=>x.value).sort((a,b)=>b.date-a.date).filter(x=>{if(seen.has(x.url))return false;seen.add(x.url);return true});
  const data={items,partial:ok.length<results.length};newsCache={time:Date.now(),data};return data;
 })().finally(()=>{newsTask=null});return newsTask;
}
const server=http.createServer(async(req,res)=>{
 try{
  const u=new URL(req.url,'http://localhost');const path=u.pathname;
  if(req.method!=='GET')return json(res,405,{error:'Método não permitido.'});
  if(path==='/api/igdb-status'){if(!configured)return json(res,200,{connected:false,message:'Credenciais ausentes.'});try{await igdb('games','fields id; limit 1;');return json(res,200,{connected:true,message:'IGDB conectada.'});}catch(e){return json(res,200,{connected:false,message:e.message});}}
  if(path==='/api/news')return json(res,200,await getNews());
  if(path==='/api/status')return json(res,200,{configured:configured||localReady,igdb:configured,localCount:localReady?merged.size:0,seedCount:catalog.length,source:localReady?'Wikidata':'IGDB'});
  if(path.startsWith('/api/')){
   if(localReady){
    if(path==='/api/genres')return json(res,200,openCatalog.genres.map(name=>({id:name,name})));
    if(path==='/api/games'){const offset=Number(u.searchParams.get('offset')||0);if(!Number.isSafeInteger(offset)||offset<0||offset>1000000)return json(res,400,{error:'Página inválida.'});return json(res,200,await hybridSearch((u.searchParams.get('q')||'').trim().slice(0,120),u.searchParams.get('genre')==='0'?'':u.searchParams.get('genre')||'',offset));}
    if(/^\/api\/games\/\d+$/.test(path)){const id=Number(path.split('/').pop());const g=openCatalog.byId.get(id);if(g){if(configured){try{return json(res,200,(await enrichPage([g]))[0]);}catch{}}return json(res,200,g);}if(id>=2000000000)return json(res,404,{error:'Jogo não encontrado na base aberta.'});}
   }
   if(!configured)return json(res,503,{error:'Configure as credenciais da Twitch no arquivo .env.'});
   if(path==='/api/genres'){const rows=await igdb('genres','fields id,name; sort name asc; limit 500;');return json(res,200,rows);}
   const safe='(first_release_date <= '+Math.floor(Date.now()/1000)+' | first_release_date = null) & themes != (42)';
   if(path==='/api/games'){
    const q=(u.searchParams.get('q')||'').replace(/[\x00-\x1f\x7f"\\]/g,' ').trim().slice(0,120);
    const offset=Number(u.searchParams.get('offset')||0), genre=Number(u.searchParams.get('genre')||0);
    if(!Number.isSafeInteger(offset)||offset<0||offset>1000000||!Number.isSafeInteger(genre)||genre<0)return json(res,400,{error:'Filtro inválido.'});
    const filter=safe+(genre?' & genres = ('+genre+')':'');
    const rows=await igdb('games',`fields ${fields}; ${q?'search "'+q+'";':''} where ${filter}; ${q?'':'sort first_release_date desc;'} limit 25; offset ${offset};`);
    return json(res,200,{games:rows.slice(0,24).map(normalize),hasMore:rows.length>24,offset});
   }
   if(/^\/api\/games\/\d+$/.test(path)){const id=Number(path.split('/').pop());if(!Number.isSafeInteger(id)||id<=0)return json(res,400,{error:'ID inválido.'});const rows=await igdb('games',`fields ${fields}; where id = ${id} & ${safe}; limit 1;`);return rows.length?json(res,200,normalize(rows[0])):json(res,404,{error:'Jogo não encontrado.'});}
   return json(res,404,{error:'Rota inexistente.'});
  }
  const f=staticFiles[path];if(!f)return json(res,404,{error:'Arquivo não encontrado.'});res.writeHead(200,{'Content-Type':f[1]+'; charset=utf-8','X-Content-Type-Options':'nosniff'});res.end(await readFile(join(root,f[0])));
 }catch(e){json(res,502,{error:e.message||'Falha de conexão com o catálogo.'});}
});
server.listen(Number(process.env.PORT||3000),'127.0.0.1',()=>console.log('GameVault: http://localhost:'+(process.env.PORT||3000)+(localReady?' — '+rows.length+' jogos da base aberta':configured?' — IGDB configurada':' — catálogo local de demonstração')));
