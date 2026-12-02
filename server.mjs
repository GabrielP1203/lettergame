import {classify,isExtra,identity,termsFor,matchesTax,taxonomy,norm} from './taxonomy.js';
import http from 'node:http';
import {createHash,timingSafeEqual} from 'node:crypto';
import {loadCatalog,indexCatalog} from './catalog.mjs';
import {catalog,normalizeTitle} from './games.js';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {dirname,join} from 'node:path';
const root=dirname(fileURLToPath(import.meta.url));
const client=process.env.TWITCH_CLIENT_ID, secret=process.env.TWITCH_CLIENT_SECRET;
const configured=Boolean(client&&secret);
const VERSION='0.8.1-beta';
const onRender=process.env.RENDER==='true';
const betaPassword=process.env.BETA_PASSWORD||'';
if(onRender&&betaPassword.length<20)throw Error('Configure BETA_PASSWORD com pelo menos 20 caracteres.');
const hash=s=>createHash('sha256').update(s).digest();
const expected=hash('beta:'+betaPassword);
function authorized(req){
 if(!betaPassword)return true;
 const h=req.headers.authorization||'';
 if(!h.startsWith('Basic '))return false;
 try{return timingSafeEqual(hash(Buffer.from(h.slice(6),'base64').toString('utf8')),expected);}catch{return false;}
}
let minute=Date.now(),apiCalls=0;
function allowApi(){const now=Date.now();if(now-minute>=60000){minute=now;apiCalls=0;}return ++apiCalls<=120;}
let pending=0;
let rows=[];try{rows=await loadCatalog(join(root,'data/games.json'))}catch(e){console.error('Base aberta não carregada:',e.message)}
const localReady=rows.length>0;
const importedCount=rows.length;
const key=identity;
const seeds=new Map(catalog.map(g=>[key(g),g]));
const merged=new Map(catalog.map(g=>[g.id,g]));
for(const g of rows){const seed=seeds.get(key(g));if(seed){merged.set(seed.id,{...g,...seed,qid:g.qid,source:'Cadastro local / Wikidata'});}else merged.set(g.id,g);}
const openCatalog=indexCatalog([...merged.values()]);
const byTitleYear=new Map();
for(const g of merged.values()){const k=key(g);if(!byTitleYear.has(k))byTitleYear.set(k,g);}
const enriched=new Map();
let token, expires=0, tokenTask, queue=Promise.resolve(), lastStart=0;
const cache=new Map();
const fields='id,name,first_release_date,summary,cover.image_id,artworks.image_id,screenshots.image_id,genres.name,platforms.name,involved_companies.developer,involved_companies.company.name,game_type.type,parent_game,version_parent,keywords.name,themes.name,game_modes.name,player_perspectives.name,involved_companies.publisher,similar_games,total_rating_count';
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
  if(pending>=12)throw Error('Catálogo ocupado. Tente novamente em instantes.');
  pending++;
  const task=queue.then(async()=>{
    const access=await auth();await new Promise(r=>setTimeout(r,Math.max(0,280-(Date.now()-lastStart))));lastStart=Date.now();
    const r=await fetch('https://api.igdb.com/v4/'+endpoint,{method:'POST',headers:{'Client-ID':client,Authorization:'Bearer '+access,Accept:'application/json','Content-Type':'text/plain'},body,signal:AbortSignal.timeout(12000)});
    if(!r.ok){if(r.status===401)expires=0;throw Error('IGDB indisponível (HTTP '+r.status+').');}
    const data=await r.json();if(cache.size>=300)cache.delete(cache.keys().next().value);cache.set(key,{time:Date.now(),data});return data;
  }).finally(()=>{pending--;});queue=task.catch(()=>{});return task;
}
const image=(id,size)=>/^[a-zA-Z0-9]+$/.test(id||'')?'https://images.igdb.com/igdb/image/upload/t_'+size+'/'+id+'.jpg':'';
const names=v=>[...new Set((v||[]).map(x=>x.name).filter(Boolean))];
function normalize(g){return classify({id:1000000000+g.id,igdbId:g.id,name:g.name,year:g.first_release_date?new Date(g.first_release_date*1000).getUTCFullYear():'Ano desconhecido',rawGenres:names(g.genres),themes:names(g.themes),keywords:names(g.keywords),modes:names(g.game_modes),perspectives:names(g.player_perspectives),platform:names(g.platforms).join(' · ')||'Não informado',studio:[...new Set(g.involved_companies?.filter(x=>x.developer).map(x=>x.company?.name).filter(Boolean)||[])].join(', ')||'Não informado',publisher:[...new Set(g.involved_companies?.filter(x=>x.publisher).map(x=>x.company?.name).filter(Boolean)||[])].join(', '),desc:g.summary||'Descrição não disponível.',cover:image(g.cover?.image_id,'cover_big'),hero:image(g.artworks?.[0]?.image_id||g.screenshots?.[0]?.image_id,'screenshot_big'),color:'#334863',source:'IGDB',releaseDate:g.first_release_date?new Date(g.first_release_date*1000).toISOString().slice(0,10):'',similarIds:(g.similar_games||[]).filter(Number.isSafeInteger),type:g.game_type?.type||'',parentGame:g.parent_game,versionParent:g.version_parent});}
const releasedFilter=()=>'(first_release_date <= '+Math.floor(Date.now()/1000)+' | first_release_date = null) & themes != (42)';
const quote=s=>'"'+String(s).replace(/[\x00-\x1f\x7f"\\]/g,' ').trim().slice(0,120)+'"';
function combine(local,remote){
 const g=classify({...local,...remote,id:local.id,qid:local.qid,steamId:local.steamId,aliases:local.aliases,cover:remote.cover||local.cover,hero:remote.hero||local.hero,source:'Base aberta / IGDB',rawGenres:[...new Set([...(remote.rawGenres||[]),...classify(local).rawGenres])],keywords:[...(remote.keywords||[]),...(Array.isArray(local.keywords)?local.keywords:String(local.keywords||'').split(' · ').filter(Boolean))],themes:[...(remote.themes||[]),...(Array.isArray(local.themes)?local.themes:String(local.themes||'').split(' · ').filter(Boolean))]});
 for(const field of ['platform','studio','desc'])if(!remote[field]||/^Não informado|^Descrição não disponível/.test(remote[field]))g[field]=local[field];
 enriched.set(g.id,g);return g;
}
async function enrichPage(games){
 const missing=games.filter(g=>!g.igdbId&&!enriched.has(g.id));
 if(missing.length){
  const ns=[...new Set(missing.map(g=>quote(g.name)))];
  const rs=await igdb('games',`fields ${fields}; where name = (${ns.join(',')}) & ${releasedFilter()}; limit 200;`);
  const grouped=new Map();for(const r of rs.map(normalize).filter(g=>!isExtra(g))){const k=key(r);if(!grouped.has(k))grouped.set(k,[]);grouped.get(k).push(r);}
  for(const g of missing){const hits=grouped.get(key(g))||[];if(hits.length===1)combine(g,hits[0]);}
 }
 return games.map(g=>enriched.get(g.id)||g);
}
async function primaryFilter(base=releasedFilter()){
 try{const types=await igdb('game_types','fields id,type; limit 100;');const ids=types.filter(t=>!isExtra({name:'',type:t.type})).map(t=>Number(t.id)).filter(Number.isSafeInteger);if(ids.length)return base+' & (game_type = ('+ids.join(',')+') | game_type = null)';}catch{}
 return base;
}
async function taxFilter(genre,sub){
 const terms=termsFor(genre,sub);if(!terms.length)return '';
 const values=terms.map(quote).join(',');
 const [gg,tt,kk]=await Promise.all([igdb('genres','fields id,name; limit 500;'),igdb('themes','fields id,name; limit 500;'),igdb('keywords',`fields id,name; where name = (${values}); limit 500;`)]);
 const wanted=new Set(terms.map(norm));const clauses=[];
 for(const [field,rs] of [['genres',gg],['themes',tt],['keywords',kk]]){const ids=rs.filter(x=>wanted.has(norm(x.name))).map(x=>Number(x.id)).filter(Number.isSafeInteger);if(ids.length)clauses.push(`${field} = (${ids.join(',')})`);}
 return clauses.length?'('+clauses.join(' | ')+')':null;
}
function mergeResults(remote,local,genre,sub){
 const result=new Map(),used=new Set(),ids=new Set();
 for(const r of remote.filter(g=>!isExtra(g)&&matchesTax(g,genre,sub))){const k=key(r);const l=typeof r.year==='number'?byTitleYear.get(k):null;const g=l?combine(classify(l),r):r;if(ids.has(r.igdbId)||used.has(k)&&typeof r.year==='number')continue;ids.add(r.igdbId);used.add(k);result.set(g.id,g);}
 for(const g of local){if(!used.has(key(g))&&!result.has(g.id))result.set(g.id,enriched.get(g.id)||g);}
 return [...result.values()];
}
async function hybridSearch(q,genre,offset,sub='',view='all'){
 const base=openCatalog.search(q,genre,offset,24,sub);
 if(!configured)return base;
 try{
  if(!q&&!genre&&!sub&&view==='featured'){const where=await primaryFilter();const rs=await igdb('games',`fields ${fields}; where ${where} & cover != null & total_rating_count != null; sort total_rating_count desc; limit 24; offset ${offset};`);return {games:mergeResults(rs.map(normalize),[],genre,sub),offset,hasMore:rs.length===24,notice:'Destaques por volume de avaliações na IGDB, não por notas do GameVault.'};}
  if(!q&&!genre&&!sub&&localReady)return {...base,games:await enrichPage(base.games)};
  const tf=genre||sub?await taxFilter(genre,sub):'';
  if(tf===null)return {...base,notice:'Sem correspondência na classificação IGDB; mostrando dados locais.',games:await enrichPage(base.games)};
  const where=await primaryFilter()+(tf?' & '+tf:'');
  if(!q){const rs=await igdb('games',`fields ${fields}; where ${where}; sort id asc; limit 24; offset ${offset};`);const games=mergeResults(rs.map(normalize),[],genre,sub);return {games,hasMore:rs.length===24,offset,notice:'Filtro de catálogo IGDB. Registros sem classificação podem não aparecer.'};}
  const rs=await igdb('games',`fields ${fields}; search ${quote(q)}; where ${where}; limit 150;`);
  const local=openCatalog.search(q,genre,0,Number.MAX_SAFE_INTEGER,sub).games;
  const all=mergeResults(rs.map(normalize),local,genre,sub);const page=all.slice(offset,offset+24);let games=page;try{games=await enrichPage(page)}catch{}return {games,hasMore:all.length>offset+24,offset,total:all.length,notice:rs.length===150?'Busca limitada aos 150 resultados mais relevantes da IGDB, além da base local. Refine o título se necessário.':undefined};
 }catch(e){return {...base,notice:'IGDB indisponível: '+e.message};}
}
async function upcoming(month,offset){
 if(!configured)return {games:[],hasMore:false,notice:'Calendário requer uma conexão autorizada com a IGDB.'};
 const start=new Date(month+'-01T00:00:00Z');const end=new Date(Date.UTC(start.getUTCFullYear(),start.getUTCMonth()+1,1));
 const lower=Math.max(Math.floor(start/1000),Math.floor(Date.now()/86400000)*86400);
 const upper=Math.floor(end/1000);if(lower>=upper)return {games:[],hasMore:false};
 const where=await primaryFilter(`first_release_date >= ${lower} & first_release_date < ${upper} & themes != (42)`);
 const rs=await igdb('games',`fields ${fields}; where ${where}; sort first_release_date asc; limit 24; offset ${offset};`);
 return {games:mergeResults(rs.map(normalize),[],'',''),hasMore:rs.length===24};
}
async function related(id){
 const local=enriched.get(id)||openCatalog.byId.get(id);
 if(!configured)return {games:[]};
 let source=local;
 if(local&&!local.igdbId){try{source=(await enrichPage([local]))[0]}catch{}}
 let remoteId=source?.igdbId||(!local&&id>=1000000000&&id<2000000000?id-1000000000:null);
 if(!remoteId)return {games:[]};
 let ids=source?.similarIds;
 if(!ids?.length){const rows=await igdb('games',`fields similar_games; where id = ${remoteId} & themes != (42); limit 1;`);ids=rows[0]?.similar_games||[];}
 ids=ids.filter(x=>Number.isSafeInteger(x)&&x>0&&x!==remoteId).slice(0,24);if(!ids.length)return {games:[]};
 const where=await primaryFilter();const rs=await igdb('games',`fields ${fields}; where id = (${ids.join(',')}) & ${where}; limit 24;`);
 return {games:mergeResults(rs.map(normalize),[],'','').filter(g=>g.id!==id).slice(0,6)};
}
function json(res,status,data){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(data));}
const staticFiles={'/':['index.html','text/html'],'/index.html':['index.html','text/html'],'/style.css':['style.css','text/css'],'/app.js':['app.js','text/javascript'],'/games.js':['games.js','text/javascript'],'/taxonomy.js':['taxonomy.js','text/javascript']};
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
  if(path==='/healthz')return json(res,200,{ok:true});
  if(!authorized(req)){res.setHeader('WWW-Authenticate','Basic realm="GameVault Beta", charset="UTF-8"');return json(res,401,{error:'Acesso beta restrito.'});}
  if(path.startsWith('/api/')&&!allowApi()){res.setHeader('Retry-After','60');return json(res,429,{error:'Limite temporário de consultas. Tente novamente em um minuto.'});}

  if(path==='/api/igdb-status'){if(!configured)return json(res,200,{connected:false,message:'Credenciais ausentes.'});try{await igdb('games','fields id; limit 1;');return json(res,200,{connected:true,message:'IGDB conectada.'});}catch(e){return json(res,200,{connected:false,message:e.message});}}
  if(path==='/api/version')return json(res,200,{version:VERSION,features:['calendar','similar','igdb-status','taxonomy']});
  if(path==='/api/news')return json(res,200,await getNews());
  if(path==='/api/status')return json(res,200,{version:VERSION,configured:configured||localReady,igdb:configured,localCount:localReady?openCatalog.count:0,seedCount:catalog.length,source:localReady?'Wikidata':'IGDB'});
  if(path.startsWith('/api/')){
   if(path==='/api/genres')return json(res,200,taxonomy);
   if(path==='/api/games'){const offset=Number(u.searchParams.get('offset')||0);if(!Number.isSafeInteger(offset)||offset<0||offset>1000000)return json(res,400,{error:'Página inválida.'});return json(res,200,await hybridSearch((u.searchParams.get('q')||'').trim().slice(0,120),u.searchParams.get('genre')==='0'?'':u.searchParams.get('genre')||'',offset,u.searchParams.get('subgenre')||'',u.searchParams.get('view')||'all'));}
   if(path==='/api/calendar'){const month=u.searchParams.get('month')||'',offset=Number(u.searchParams.get('offset')||0);if(!/^20\d{2}-(0[1-9]|1[0-2])$/.test(month)||!Number.isSafeInteger(offset)||offset<0||offset>100000)return json(res,400,{error:'Mês ou página inválidos.'});return json(res,200,await upcoming(month,offset));}
   if(/^\/api\/similar\/\d+$/.test(path))return json(res,200,await related(Number(path.split('/').pop())));
   if(/^\/api\/games\/\d+$/.test(path)){const id=Number(path.split('/').pop());const g=openCatalog.byId.get(id);if(g){if(configured){try{return json(res,200,(await enrichPage([g]))[0]);}catch{}}return json(res,200,g);}if(id>=2000000000)return json(res,404,{error:'Jogo não encontrado na base aberta.'});if(!configured)return json(res,503,{error:'IGDB indisponível.'});const igdbId=id>=1000000000?id-1000000000:id;const rs=await igdb('games',`fields ${fields}; where id = ${igdbId} & themes != (42); limit 1;`);return rs.length?json(res,200,normalize(rs[0])):json(res,404,{error:'Jogo não encontrado.'});}
   return json(res,404,{error:'Rota inexistente.'});
  }
  const f=staticFiles[path];if(!f)return json(res,404,{error:'Arquivo não encontrado.'});res.writeHead(200,{'Content-Type':f[1]+'; charset=utf-8','X-Content-Type-Options':'nosniff','Cache-Control':'private, no-cache'});res.end(await readFile(join(root,f[0])));
 }catch(e){json(res,502,{error:e.message||'Falha de conexão com o catálogo.'});}
});
server.listen(Number(process.env.PORT||3000),(onRender?'0.0.0.0':'127.0.0.1'),()=>console.log('GameVault V'+VERSION+': http://localhost:'+(process.env.PORT||3000)+(localReady?' — '+rows.length+' jogos da base aberta':configured?' — IGDB configurada':' — catálogo local de demonstração')));
