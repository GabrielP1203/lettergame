import {readFile,writeFile,rename,mkdir} from 'node:fs/promises';
import {parseCatalog} from './catalog.mjs';
import {fileURLToPath} from 'node:url';
const url='https://ogg.r5n.dev/archive/games.json';
const dest=new URL('./data/games.json',import.meta.url);
try{
 const path=process.argv[2];
 let input;
 if(path)input=await readFile(path,'utf8');else{console.log('Baixando dados estruturais da Old Games Gallery...');const res=await fetch(url,{signal:AbortSignal.timeout(120000)});if(!res.ok)throw Error('HTTP '+res.status);input=await res.text()}
 const rows=parseCatalog(input);await mkdir(new URL('./data/',import.meta.url),{recursive:true});
 // Store source records only after validation; the server normalizes them on startup.
 await writeFile(new URL('./data/games.tmp',import.meta.url),input);await rename(new URL('./data/games.tmp',import.meta.url),dest);
 console.log(rows.length.toLocaleString('pt-BR')+' registros válidos importados. Reinicie o servidor.');
}catch(e){console.error('Importação não concluída: '+e.message+'\nBaixe manualmente '+url+' e execute npm run catalog:import -- "caminho/para/games.json".');process.exitCode=1}
