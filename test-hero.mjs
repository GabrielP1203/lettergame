import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
const source=await readFile(new URL('./app.js',import.meta.url),'utf8');
const code=source.slice(source.indexOf('const heroSlides='),source.indexOf('render();setupCatalog();initSocial('));
let tasks=new Map(),counter=0,images=[];
function el(){return {textContent:'',style:{},attrs:{},handlers:{},classes:new Set(),setAttribute(k,v){this.attrs[k]=v},addEventListener(k,v){this.handlers[k]=v},classList:{add(){},remove(){}}}}
const dots=Array.from({length:6},el),layers=[el(),el()],controls=Object.fromEntries(['.hero-credit','.hero-pause','.hero-prev','.hero-next'].map(k=>[k,el()]));
const root={...el(),querySelectorAll:k=>k==='.hero-layer'?layers:dots,querySelector:k=>controls[k],contains:()=>false};
const doc={hidden:false,querySelector:()=>root,addEventListener(){},removeEventListener(){}};
const ctx=vm.createContext({document:doc,Image:class{constructor(){images.push(this)}},esc:String,matchMedia:()=>({matches:false}),Math:Object.assign(Object.create(Math),{random:()=>0}),setTimeout:(f,n)=>{tasks.set(++counter,{f,n});return counter},clearTimeout:k=>tasks.delete(k)});
const run=s=>vm.runInContext(s,ctx);
function tick(ms){const item=[...tasks.entries()].find(([,t])=>t.n===ms);assert.ok(item,`timer ${ms}`);tasks.delete(item[0]);item[1].f()}
run(code);run('startHero()');images.at(-1).onload();assert.match(controls['.hero-credit'].textContent,/Hades/);assert.equal(dots[0].attrs['aria-current'],'true');tick(1300);
assert.equal(layers[0].style.zIndex,'-3');assert.equal(layers[1].style.zIndex,'-2');
// Auto advance without a mouse leave or focus out.
tick(8000);images.at(-1).onload();assert.match(controls['.hero-credit'].textContent,/Elden/);tick(1300);
controls['.hero-next'].handlers.click();images.at(-1).onerror();images.at(-1).onload();assert.match(controls['.hero-credit'].textContent,/Hollow/);tick(1300);
controls['.hero-pause'].handlers.click();assert.equal(tasks.size,0);
controls['.hero-prev'].handlers.click();images.at(-1).onload();assert.match(controls['.hero-credit'].textContent,/Baldur/);tick(1300);assert.equal(tasks.size,0);
controls['.hero-pause'].handlers.click();tick(8000);images.at(-1).onload();tick(1300);assert.match(controls['.hero-credit'].textContent,/Hollow/);
controls['.hero-next'].handlers.click();images.at(-1).onload();controls['.hero-next'].handlers.click();tick(1300);images.at(-1).onload();tick(1300);assert.match(controls['.hero-credit'].textContent,/Clair Obscur/);
controls['.hero-next'].handlers.click();images.at(-1).onload();tick(1300);assert.match(controls['.hero-credit'].textContent,/Hades/);
run('stopHero()');assert.equal(tasks.size,0);console.log('OK: rotação, fade (temporização), pausa, imagens indisponíveis, cliques durante fade e limpeza.');
