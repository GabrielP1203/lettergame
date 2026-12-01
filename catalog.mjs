import {readFile} from 'node:fs/promises';
const normalize=s=>String(s??'').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().trim();
const text=v=>Array.isArray(v)?v.map(text).filter(Boolean).join(' · '):v&&typeof v==='object'?text(v.name??v.label??v.title??v.value??''):String(v??'').trim();
const get=(r,...keys)=>{for(const k of keys){const v=r[k];if(v!=null&&v!=='')return v}return ''};
export function parseCatalog(input){
 const obj=JSON.parse(input); const rows=Array.isArray(obj)?obj:obj.games??obj.data??obj.results;
 if(!Array.isArray(rows))throw Error('Formato desconhecido: esperado array JSON de jogos.');
 const map=new Map();const now=new Date();
 for(const r of rows){if(!r||typeof r!=='object')continue;
 const qid=text(get(r,'qid','QID','wikidata_id','wikidata_qid','wikidata','wikidataId','wikidata_url','id','q_id','item','game_id')).match(/(?:^|\/)Q(\d+)$/i);
 const name=text(get(r,'title','name','title_en','name_en','titleEn','label','game','gameLabel','label_en'));
 if(!qid||!name)continue;
 const id=2000000000+Number(qid[1]);if(!Number.isSafeInteger(id))continue;
 const date=text(get(r,'release_date','first_release_date','publication_date','date','released','release_year','year','first_release_year'));
 const yr=date.match(/\b(\d{4})\b/);const year=yr?Number(yr[1]):'Ano desconhecido';
 if(typeof year==='number'&&year>now.getUTCFullYear())continue;
 if(/^\d{4}-\d{2}-\d{2}/.test(date)&&new Date(date)>now)continue;
 const genre=text(get(r,'genres','genre','genre_names','genre_labels'));const platform=text(get(r,'platforms','platform','platform_names','platform_labels'));
 const studio=text(get(r,'developers','developer','studio','developer_names'));
 const classification=normalize([genre,text(get(r,'themes','theme','content_rating','age_rating','description','type'))].join(' '));
 if(/\b(adult only|adults only|pornograph\w*|hentai|erotic\w*|sex game)\b/.test(classification))continue;
 if(!map.has(id))map.set(id,{id,qid:'Q'+qid[1],name,year,genre:genre||'Não informado',platform:platform||'Não informado',studio:studio||'Não informado',desc:'Descrição não disponível na base aberta.',cover:'',hero:'',color:'#334863',source:'Wikidata (Old Games Gallery)'});
 }
 if(!map.size)throw Error('Nenhum registro com título e identificador Wikidata reconhecido. Verifique o formato do arquivo.');
 return [...map.values()];
}
export async function loadCatalog(path){try{return parseCatalog(await readFile(path,'utf8'))}catch(e){if(e.code==='ENOENT')return [];throw e}}
export function indexCatalog(rows){
 const items=rows.map(g=>({g,key:normalize([g.name,g.platform,g.genre,g.year,...(g.aliases||[])].join(' ')),name:normalize(g.name)}));
 const genres=[...new Set(rows.flatMap(g=>g.genre.split(/\s*[·;|]\s*/)).filter(x=>x&&x!=='Não informado'))].sort((a,b)=>a.localeCompare(b));
 const byId=new Map(rows.map(g=>[g.id,g]));
 return {byId,genres,search(q,genre,offset,limit=24){const terms=normalize(q).split(/\s+/).filter(Boolean);const filtered=items.filter(x=>(!genre||x.g.genre.split(/\s*[·;|]\s*/).includes(genre))&&terms.every(t=>x.key.includes(t)));if(terms.length)filtered.sort((a,b)=>Number(!a.name.includes(normalize(q)))-Number(!b.name.includes(normalize(q)))||a.name.localeCompare(b.name));else filtered.sort((a,b)=>(Number(b.g.year)||0)-(Number(a.g.year)||0)||a.name.localeCompare(b.name));return {games:filtered.slice(offset,offset+limit).map(x=>x.g),hasMore:filtered.length>offset+limit,offset,total:filtered.length}}};
}
