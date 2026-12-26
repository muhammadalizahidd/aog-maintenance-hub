import http from 'http';import fs from 'fs';import path from 'path';import {createRequire} from 'module';import sharp from 'sharp';
const req=createRequire('file:///E:/Client%20Work/SystemsSphere/AOG-planning-and-workspace/package.json'),pw=req('@playwright/test');
const root=process.cwd(),srv=http.createServer((q,s)=>{const f=path.join(root,decodeURIComponent(q.url.split('?')[0]));fs.readFile(f,(e,b)=>{s.writeHead(e?404:200,{'content-type':f.endsWith('.js')?'text/javascript':'text/html'});s.end(b)})}).listen(4378);
const b=await pw.chromium.launch({channel:'chrome',args:['--use-angle=d3d11','--ignore-gpu-blocklist']});
for(const n of (process.argv[2]||'engine,propeller').split(',')){const p=await b.newPage({viewport:{width:800,height:800}});p.on('pageerror',e=>console.log(e.message));p.on('console',m=>m.type()==='error'&&console.log(m.text()));
await p.goto(`http://localhost:4378/${n}.html`);await p.waitForFunction(()=>window.ready,null,{timeout:30000});const d=await p.evaluate(()=>shot());fs.writeFileSync(`${n}.png`,Buffer.from(d.split(',')[1],'base64'));
await sharp(`${n}.png`).flatten({background:'#10352a'}).resize({height:1000}).png().toFile(`${n}-look.png`);await p.close()}
await b.close();srv.close();
