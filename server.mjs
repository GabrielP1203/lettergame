import {createNewsLoader} from './news.mjs';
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
const VERSION='0.10.1';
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
const fields='id,name,first_release_date,summary,cover.image_id,artworks.image_id,screenshots.image_id,genres.name,platforms.name,platforms.platform_logo.image_id,involved_companies.developer,involved_companies.company.name,game_type.type,parent_game,version_parent,keywords.name,themes.name,game_modes.name,player_perspectives.name,involved_companies.publisher,similar_games,total_rating,total_rating_count,videos.name,videos.video_id';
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
function normalize(g){return classify({id:1000000000+g.id,igdbId:g.id,name:g.name,year:g.first_release_date?new Date(g.first_release_date*1000).getUTCFullYear():'Ano desconhecido',rawGenres:names(g.genres),themes:names(g.themes),keywords:names(g.keywords),modes:names(g.game_modes),perspectives:names(g.player_perspectives),platform:names(g.platforms).join(' · ')||'Não informado',studio:[...new Set(g.involved_companies?.filter(x=>x.developer).map(x=>x.company?.name).filter(Boolean)||[])].join(', ')||'Não informado',publisher:[...new Set(g.involved_companies?.filter(x=>x.publisher).map(x=>x.company?.name).filter(Boolean)||[])].join(', '),desc:g.summary||'Descrição não disponível.',descLanguage:g.summary?'en':'pt',platformDetails:(g.platforms||[]).filter(p=>p.name).map(p=>({name:p.name,logoId:p.platform_logo?.image_id||''})),cover:image(g.cover?.image_id,'cover_big'),hero:image(g.artworks?.[0]?.image_id||g.screenshots?.[0]?.image_id,'screenshot_big'),color:'#334863',source:'IGDB',releaseDate:g.first_release_date?new Date(g.first_release_date*1000).toISOString().slice(0,10):'',igdbRating:Number.isFinite(g.total_rating)?g.total_rating:null,igdbRatingCount:g.total_rating_count||0,videos:(g.videos||[]).filter(v=>/^[A-Za-z0-9_-]{11}$/.test(v.video_id||'')).slice(0,8).map(v=>({id:v.video_id,name:v.name||'Vídeo do jogo'})),similarIds:(g.similar_games||[]).filter(Number.isSafeInteger),type:g.game_type?.type||'',parentGame:g.parent_game,versionParent:g.version_parent});}
const releasedFilter=()=>'(first_release_date <= '+Math.floor(Date.now()/1000)+' | first_release_date = null) & themes != (42)';
const quote=s=>'"'+String(s).replace(/[\x00-\x1f\x7f"\\]/g,' ').trim().slice(0,120)+'"';
function combine(local,remote){
 const g=classify({...local,...remote,id:local.id,qid:local.qid,steamId:local.steamId,aliases:local.aliases,cover:remote.cover||local.cover,hero:remote.hero||local.hero,source:'Base aberta / IGDB',rawGenres:[...new Set([...(remote.rawGenres||[]),...classify(local).rawGenres])],keywords:[...(remote.keywords||[]),...(Array.isArray(local.keywords)?local.keywords:String(local.keywords||'').split(' · ').filter(Boolean))],themes:[...(remote.themes||[]),...(Array.isArray(local.themes)?local.themes:String(local.themes||'').split(' · ').filter(Boolean))]});
 for(const field of ['platform','studio','desc'])if(!remote[field]||/^Não informado|^Descrição não disponível/.test(remote[field])){g[field]=local[field];if(field==='desc')g.descLanguage=local.descLanguage||'pt';}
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
const hasCover=g=>Boolean(g&&(g.cover||g.steamId||(!g.qid&&!g.igdbId&&!g.source&&g.id>0&&g.id<1000000000)));
const platformText={ps5:/playstation 5|\bps5\b/i,ps4:/playstation 4|\bps4\b/i,xboxseries:/xbox series/i,xboxone:/xbox one/i,switch:/nintendo switch|\bswitch\b/i,pc:/\bpc\b|windows/i};
const platformMatch=(g,p)=>!p||!!platformText[p]?.test(g.platform||'');
function localCovered(q,genre,offset,sub,platform=''){const all=openCatalog.search(q,genre,0,Number.MAX_SAFE_INTEGER,sub).games.map(g=>enriched.get(g.id)||g).filter(g=>hasCover(g)&&platformMatch(g,platform));return {games:all.slice(offset,offset+24),offset,hasMore:all.length>offset+24,total:all.length};}
async function hybridSearch(q,genre,offset,sub='',view='all',platform=''){
 const fallback=()=>localCovered(q,genre,offset,sub,platform);
 if(!configured)return {...fallback(),notice:'Mostrando registros locais com endereço de capa. Conecte a IGDB para ampliar a busca.'};
 try{
  const tf=genre||sub?await taxFilter(genre,sub):'';
  if(tf===null)return {...fallback(),notice:'Sem correspondência de classificação na IGDB.'};
  const where=await primaryFilter()+' & cover != null'+(tf?' & '+tf:'')+(platform?' & platforms = ('+rankingPlatforms[platform]+')':'');
  if(!q){const featured=view==='featured'&&!genre&&!sub;const rs=await igdb('games',`fields ${fields}; where ${where}${featured?' & total_rating_count != null':''}; sort ${featured?'total_rating_count desc':'id asc'}; limit 24; offset ${offset};`);return {games:mergeResults(rs.map(normalize),[],genre,sub).filter(hasCover),offset,hasMore:rs.length===24,notice:'Catálogo com capas disponíveis na IGDB.'};}
  const rs=await igdb('games',`fields ${fields}; search ${quote(q)}; where ${where}; limit 150;`);
  const locals=openCatalog.search(q,genre,0,Number.MAX_SAFE_INTEGER,sub).games;
  const covered=locals.map(g=>enriched.get(g.id)||g).filter(g=>hasCover(g)&&platformMatch(g,platform));
  // Preserve local identifiers and aliases. Try matching a bounded page of uncovered local records.
  const candidates=locals.filter(g=>!hasCover(enriched.get(g.id)||g)).slice(0,24);
  if(candidates.length){try{covered.push(...(await enrichPage(candidates)).filter(g=>hasCover(g)&&platformMatch(g,platform)));}catch{}}
  const all=mergeResults(rs.map(normalize),covered,genre,sub).filter(hasCover);
  return {games:all.slice(offset,offset+24),offset,hasMore:all.length>offset+24,total:all.length,notice:rs.length===150?'Até 150 resultados IGDB; refine a pesquisa.':undefined};
 }catch(e){return {...fallback(),notice:'IGDB indisponível: '+e.message};}
}
const rankingPlatforms={all:null,ps5:167,ps4:48,xboxseries:169,xboxone:49,switch:130,pc:6};
async function ranking(platform){
 if(!configured)return {games:[],notice:'Ranking requer a conexão com a IGDB.'};
 const pid=rankingPlatforms[platform];const where=await primaryFilter()+' & cover != null & total_rating != null & total_rating_count >= 20'+(pid?' & platforms = ('+pid+')':'');
 const rs=await igdb('games',`fields ${fields}; where ${where}; sort total_rating desc; limit 50;`);
 return {games:mergeResults(rs.map(normalize),[],'','').filter(hasCover),notice:'Nota combinada da IGDB (0–100); mínimo de 20 avaliações. Nota do jogo, não exclusiva da plataforma.'};
}
async function upcoming(month,offset){
 if(!configured)return {games:[],hasMore:false,notice:'Calendário requer uma conexão autorizada com a IGDB.'};
 const start=new Date(month+'-01T00:00:00Z');const end=new Date(Date.UTC(start.getUTCFullYear(),start.getUTCMonth()+1,1));
 const lower=Math.max(Math.floor(start/1000),Math.floor(Date.now()/86400000)*86400);
 const upper=Math.floor(end/1000);if(lower>=upper)return {games:[],hasMore:false};
 const where=await primaryFilter(`first_release_date >= ${lower} & first_release_date < ${upper} & themes != (42)`);
 const rs=await igdb('games',`fields ${fields}; where ${where} & cover != null; sort first_release_date asc; limit 24; offset ${offset};`);
 return {games:mergeResults(rs.map(normalize),[],'','').filter(hasCover),hasMore:rs.length===24};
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
 const where=await primaryFilter();const rs=await igdb('games',`fields ${fields}; where id = (${ids.join(',')}) & ${where} & cover != null; limit 24;`);
 return {games:mergeResults(rs.map(normalize),[],'','').filter(g=>g.id!==id&&hasCover(g)).slice(0,6)};
}
function json(res,status,data){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(data));}
const staticFiles={'/':['index.html','text/html'],'/index.html':['index.html','text/html'],'/style.css':['style.css','text/css'],'/app.js':['app.js','text/javascript'],'/games.js':['games.js','text/javascript'],'/taxonomy.js':['taxonomy.js','text/javascript'],'/social.js':['social.js','text/javascript']};
const getNews=createNewsLoader();
const server=http.createServer(async(req,res)=>{
 try{
  const u=new URL(req.url,'http://localhost');const path=u.pathname;res.setHeader('Referrer-Policy','no-referrer');res.setHeader('X-Frame-Options','DENY');res.setHeader('X-Content-Type-Options','nosniff');
  if(req.method!=='GET')return json(res,405,{error:'Método não permitido.'});
  if(path==='/healthz')return json(res,200,{ok:true});
  if(!authorized(req)){res.setHeader('WWW-Authenticate','Basic realm="GameVault Beta", charset="UTF-8"');return json(res,401,{error:'Acesso beta restrito.'});}
  if(path.startsWith('/api/')&&!allowApi()){res.setHeader('Retry-After','60');return json(res,429,{error:'Limite temporário de consultas. Tente novamente em um minuto.'});}

  if(path==='/api/social-config'){const url=process.env.SUPABASE_URL||'',key=process.env.SUPABASE_PUBLISHABLE_KEY||'';const valid=/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(url)&&/^sb_publishable_[A-Za-z0-9_-]+$/.test(key);return json(res,200,valid?{enabled:true,url:url.replace(/\/$/,''),key}:{enabled:false});}
  if(path==='/api/igdb-status'){if(!configured)return json(res,200,{connected:false,message:'Credenciais ausentes.'});try{await igdb('games','fields id; limit 1;');return json(res,200,{connected:true,message:'IGDB conectada.'});}catch(e){return json(res,200,{connected:false,message:e.message});}}
  if(path==='/api/version')return json(res,200,{version:VERSION,features:['calendar','similar','igdb-status','taxonomy','social-beta','cover-filter','ranking','videos','violet-navigation','platform-logos','summary-translation']});
  if(path==='/api/news')return json(res,200,await getNews());
  if(path==='/api/status')return json(res,200,{version:VERSION,configured:configured||localReady,igdb:configured,localCount:localReady?openCatalog.count:0,seedCount:catalog.length,source:localReady?'Wikidata':'IGDB'});
  if(path.startsWith('/api/')){
   if(path==='/api/ranking'){const platform=u.searchParams.get('platform')||'all';if(!Object.hasOwn(rankingPlatforms,platform))return json(res,400,{error:'Plataforma inválida.'});return json(res,200,await ranking(platform));}
   if(path==='/api/genres')return json(res,200,taxonomy);
   if(path==='/api/games'){const platform=u.searchParams.get('platform')||'';if(platform&&(!Object.hasOwn(rankingPlatforms,platform)||platform==='all'))return json(res,400,{error:'Plataforma inválida.'});const offset=Number(u.searchParams.get('offset')||0);if(!Number.isSafeInteger(offset)||offset<0||offset>1000000)return json(res,400,{error:'Página inválida.'});return json(res,200,await hybridSearch((u.searchParams.get('q')||'').trim().slice(0,120),u.searchParams.get('genre')==='0'?'':u.searchParams.get('genre')||'',offset,u.searchParams.get('subgenre')||'',u.searchParams.get('view')||'all',platform));}
   if(path==='/api/calendar'){const month=u.searchParams.get('month')||'',offset=Number(u.searchParams.get('offset')||0);if(!/^20\d{2}-(0[1-9]|1[0-2])$/.test(month)||!Number.isSafeInteger(offset)||offset<0||offset>100000)return json(res,400,{error:'Mês ou página inválidos.'});return json(res,200,await upcoming(month,offset));}
   if(/^\/api\/similar\/\d+$/.test(path))return json(res,200,await related(Number(path.split('/').pop())));
   if(/^\/api\/games\/\d+$/.test(path)){const id=Number(path.split('/').pop());const g=openCatalog.byId.get(id);if(g){if(configured){try{return json(res,200,(await enrichPage([g]))[0]);}catch{}}return json(res,200,g);}if(id>=2000000000)return json(res,404,{error:'Jogo não encontrado na base aberta.'});if(!configured)return json(res,503,{error:'IGDB indisponível.'});const igdbId=id>=1000000000?id-1000000000:id;const rs=await igdb('games',`fields ${fields}; where id = ${igdbId} & themes != (42); limit 1;`);return rs.length?json(res,200,normalize(rs[0])):json(res,404,{error:'Jogo não encontrado.'});}
   return json(res,404,{error:'Rota inexistente.'});
  }
  const f=staticFiles[path];if(path==='/'||path==='/index.html'){res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' https: data:; connect-src 'self' https://*.supabase.co; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");}if(!f)return json(res,404,{error:'Arquivo não encontrado.'});res.writeHead(200,{'Content-Type':f[1]+'; charset=utf-8','X-Content-Type-Options':'nosniff','Cache-Control':'private, no-cache'});res.end(await readFile(join(root,f[0])));
 }catch(e){json(res,502,{error:e.message||'Falha de conexão com o catálogo.'});}
});
server.listen(Number(process.env.PORT||3000),(onRender?'0.0.0.0':'127.0.0.1'),()=>console.log('GameVault V'+VERSION+': http://localhost:'+(process.env.PORT||3000)+(localReady?' — '+rows.length+' jogos da base aberta':configured?' — IGDB configurada':' — catálogo local de demonstração')));
