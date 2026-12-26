import http from 'http';import fs from 'fs';import path from 'path';import {createRequire} from 'module';import sharp from 'sharp';
const req=createRequire('file:///E:/Client%20Work/SystemsSphere/AOG-planning-and-workspace/package.json'),pw=req('@playwright/test');
const root=process.cwd(),srv=http.createServer((q,s)=>{const f=path.join(root,decodeURIComponent(q.url.split('?')[0]));fs.readFile(f,(e,b)=>{s.writeHead(e?404:200,{'content-type':f.endsWith('.js')?'text/javascript':'text/html'});s.end(b)})}).listen(4377);
const b=await pw.chromium.launch({channel:'chrome',args:['--use-angle=d3d11','--ignore-gpu-blocklist']}),p=await b.newPage({viewport:{width:1500,height:1800}});p.on('pageerror',e=>console.log(e.message));p.on('console',m=>m.type()==='error'&&console.log(m.text()));
await p.goto('http://localhost:4377/gear.html');await p.waitForFunction(()=>window.ready,null,{timeout:30000});
for(const m of (process.argv[2]||'base,attach,brake,torque,lines').split(',')){const d=await p.evaluate(m=>shot(m),m);fs.writeFileSync(`${m}.png`,Buffer.from(d.split(',')[1],'base64'))}
console.log(await p.evaluate(()=>points()));await b.close();srv.close();
const bg={create:{width:3000,height:900,channels:3,background:'#e8eee8'}};const L=[];let i=0;
for(const m of ['base','lines'])L.push({input:await sharp(`${m}.png`).resize(750,900).toBuffer(),left:750*i++,top:0});
const mix=await sharp('base.png').composite(['attach','brake','torque'].map(m=>({input:`${m}.png`}))).png().toBuffer();L.push({input:await sharp(mix).resize(750,900).toBuffer(),left:750*i++,top:0});
await sharp(bg).composite(L).png().toFile('sheet.png');
