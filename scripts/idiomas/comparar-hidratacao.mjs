// Uso: node comparar-hidratacao.mjs brooklin/ oportunidades/ ... (compara a página em português e a em inglês depois do JavaScript)
// Compara a página PT e a EN depois do JavaScript: mesma estrutura (fora os trechos de língua) = hidratação sem duplicar.
import { chromium } from 'playwright-core';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const ROOT = path.resolve('../../realestate');
const T={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml','.webp':'image/webp','.jpg':'image/jpeg','.woff2':'font/woff2','.png':'image/png'};
const srv=http.createServer((q,r)=>{let rel=decodeURIComponent(new URL(q.url,'http://x').pathname).slice(1);let f=path.join(ROOT,rel);if(fs.existsSync(f)&&fs.statSync(f).isDirectory())f=path.join(f,'index.html');if(!fs.existsSync(f)&&rel.startsWith('en/')&&/\.\w+$/.test(rel)){rel=rel.slice(3);f=path.join(ROOT,rel);}if(!fs.existsSync(f))f=path.join('.cache/site',rel);if(!fs.existsSync(f)||fs.statSync(f).isDirectory()){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':T[path.extname(f)]||'application/octet-stream'});fs.createReadStream(f).pipe(r)}).listen(8766);
const b=await chromium.launch({channel:'msedge'});
async function conta(p){const pg=await b.newPage({viewport:{width:1280,height:900}});const errs=[];pg.on('pageerror',e=>errs.push(e.message));
  await pg.route('**/*',rt=>/analytics/.test(rt.request().url())?rt.abort():rt.continue());
  await pg.goto('http://127.0.0.1:8766/'+p,{waitUntil:'networkidle'});await pg.waitForTimeout(2500);
  const r=await pg.evaluate(()=>{document.querySelectorAll('.so-pt,.so-en,#resumo,.idioma-links,.lang,.seg').forEach(e=>e.remove());const o={};document.querySelectorAll('body [id]').forEach(e=>{if(e.closest('svg')&&e.tagName!=='svg')return;o['#'+e.id]=e.querySelectorAll('*').length});o._todos=document.body.querySelectorAll('*').length;return o});
  await pg.close();return [r,errs];}
for (const p of process.argv.slice(2)) {
  const [pt,e1]=await conta(p),[en,e2]=await conta('en/'+p);
  const dif=Object.keys({...pt,...en}).filter(k=>pt[k]!==en[k]&&Math.abs((pt[k]||0)-(en[k]||0))>2).map(k=>`  ${k}: pt ${pt[k]} / en ${en[k]}`);
  console.log(p, 'erros pt:',e1.length?e1:'-','erros en:',e2.length?e2:'-'); console.log(dif.join('\n')||'  mesma estrutura');
}
await b.close(); srv.close();
