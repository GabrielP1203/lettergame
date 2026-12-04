import {createHash, createHmac, randomBytes, timingSafeEqual} from 'node:crypto';
import {readFile} from 'node:fs/promises';

const ttl = 24 * 60 * 60;
const digest = value => createHash('sha256').update(value).digest();
const equal = (a,b) => a.length === b.length && timingSafeEqual(a,b);
const page = new URL('./beta-entry.html', import.meta.url);
const script = new URL('./beta-entry.js', import.meta.url);

export function createBetaAccess({password, secure=false, now=Date.now}) {
    const enabled = Boolean(password);
    const cookieName = secure ? '__Host-gv_beta' : 'gv_beta';
    const expected = digest(password);
    const signingKey = digest('gamevault-beta-session-v1\0' + password);
    const sign = value => createHmac('sha256', signingKey).update(value).digest();
    const seconds = () => Math.floor(now()/1000);
    let windowStart = now(), failures = 0;

    function authorized(req) {
        if (!enabled) return true;
        const values = (req.headers.cookie || '').split(';').map(x=>x.trim()).filter(x=>x.startsWith(cookieName+'='));
        if (values.length !== 1) return false;
        const token = values[0].slice(cookieName.length+1);
        const match = /^(\d{1,12})\.([a-f0-9]{32})\.([a-f0-9]{64})$/.exec(token);
        if (!match) return false;
        const [,expiry,nonce,mac] = match;
        const t = Number(expiry), current = seconds();
        return t > current && t <= current + ttl && equal(Buffer.from(mac,'hex'),sign(expiry+'.'+nonce));
    }
    function issue(res) {
        const value = `${seconds()+ttl}.${randomBytes(16).toString('hex')}`;
        res.setHeader('Set-Cookie', `${cookieName}=${value}.${sign(value).toString('hex')}; Path=/; Max-Age=${ttl}; HttpOnly; SameSite=Lax${secure?'; Secure':''}`);
    }
    function reply(res,status,data) {
        res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
        res.end(JSON.stringify(data));
    }
    function sameOrigin(req) {
        const site = req.headers['sec-fetch-site'];
        if (site && site !== 'same-origin' && site !== 'none') return false;
        const origin = req.headers.origin;
        if (!origin || origin==='null') return site==='same-origin';
        try {
            const url = new URL(origin);
            return url.origin===origin && url.host.toLowerCase()===String(req.headers.host||'').toLowerCase() && url.protocol===(secure?'https:':'http:');
        } catch {return false;}
    }
    async function login(req,res) {
        if (!enabled) return reply(res,404,{error:'Rota indisponível.'});
        if (!sameOrigin(req)) return reply(res,403,{error:'Abra o GameVault diretamente no navegador e tente novamente.'});
        if (!/^application\/x-www-form-urlencoded(?:;|$)/i.test(req.headers['content-type']||'')) return reply(res,415,{error:'Formato de solicitação inválido.'});
        if (now()-windowStart>=60000) {windowStart=now();failures=0;}
        if (failures>=40) {res.setHeader('Retry-After','60');return reply(res,429,{error:'Muitas tentativas. Tente novamente em um minuto.'});}
        const chunks=[];let bytes=0;
        req.setTimeout(10000,()=>req.destroy());
        try {
            for await(const chunk of req) {
                bytes+=chunk.length;
                if(bytes>2048) {req.destroy();return;}
                chunks.push(chunk);
            }
        } catch {if(!res.destroyed)reply(res,400,{error:'Solicitação interrompida.'});return;}
        finally {req.setTimeout(0);}
        const codes = new URLSearchParams(Buffer.concat(chunks).toString('utf8')).getAll('code');
        if (now()-windowStart>=60000) {windowStart=now();failures=0;}
        if (failures>=40) {res.setHeader('Retry-After','60');return reply(res,429,{error:'Muitas tentativas. Tente novamente em um minuto.'});}
        if (codes.length!==1 || !equal(digest(codes[0]),expected)) {
            failures++;
            return reply(res,401,{error:'Código de acesso incorreto. Confira e tente novamente.'});
        }
        issue(res);
        return reply(res,200,{ok:true});
    }
    async function handle(req,res,path) {
        if (path==='/beta/login' && req.method==='POST') {await login(req,res);return true;}
        if (path==='/beta-entry.js' && req.method==='GET' && enabled) {
            const source=await readFile(script);
            res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8','Cache-Control':'no-store'});res.end(source);return true;
        }
        if (authorized(req)) return false;
        if (req.method==='GET' && (path==='/' || path==='/index.html')) {
            const html=await readFile(page);
            res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'same-origin','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"});
            res.end(html);return true;
        }
        reply(res,401,{error:'Acesso beta restrito. Abra a página inicial para entrar.'});return true;
    }
    return {handle, authorized};
}
