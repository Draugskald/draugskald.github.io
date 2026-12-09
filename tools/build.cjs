'use strict';
const fs=require('node:fs');
const {day,render,copy}=require('../site.js');
const data=require('../catalog.json');
const root='dist';
const local=x=>x&&['cs','en'].every(l=>typeof x[l]==='string'&&x[l].length>0);
const url=x=>typeof x==='string'&&/^https:\/\//.test(x)&&!/(facebook\.com|instagram\.com|tiktok\.com|youtube\.com|linktr\.ee)/i.test(x);
function check(o,offer=false) {
  if (!o.enabled) return;
  if(!url(o.url)) throw Error('Invalid public destination: '+o.id);
  if(o.cover && (!/^assets\/[\w.-]+$/.test(o.cover)||!fs.existsSync(o.cover))) throw Error('Invalid cover: '+o.id);
  if(offer && !['title','description','label','cta'].every(k=>local(o[k]))) throw Error('Translation incomplete: '+o.id);
  if(o.window && !['advent','dates'].includes(o.window.type)) throw Error('Unknown window: '+o.id);
  if(o.window?.type==='dates'){
    const {from,through}=o.window;
    const valid=s=>!s||(/^\d{4}-\d{2}-\d{2}$/.test(s)&&new Date(s).toISOString().slice(0,10)===s);
    if((!from&&!through)||!valid(from)||!valid(through)||(from&&through&&from>through)) throw Error('Bad dates: '+o.id);
  }
}
for(const o of [...data.offers,data.evergreen]) check(o,true);
for(const o of [...data.amazon,data.merch]) check(o);
if(!url(data.subscribe)||data.listen.some(o=>!url(o.url))) throw Error('Invalid base data');
const today=day(new Date(),data.timezone);
const embedded=JSON.stringify(data).replace(/</g,'\\u003c');
const out=`<!doctype html>
<html lang="cs"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Draugskald</title><link rel="canonical" href="https://draugskald.github.io/">
<meta name="description" content="${copy.cs.description}">
<meta property="og:type" content="website"><meta property="og:title" content="Draugskald"><meta property="og:description" content="${copy.cs.description}"><meta property="og:image" content="https://draugskald.github.io/assets/portrait.webp">
<link rel="stylesheet" href="style.css"><script defer src="site.js"></script></head>
<body><main data-day="${today}">${render(data,today,'cs')}</main>
<script type="application/json" id="catalog">${embedded}</script></body></html>`;
fs.rmSync(root,{recursive:true,force:true});fs.mkdirSync(root);
for(const f of ['site.js','style.css','assets'])fs.cpSync(f,root+'/'+f,{recursive:true});
fs.writeFileSync(root+'/index.html',out);fs.writeFileSync(root+'/.nojekyll','');
console.log('Page generated for '+today);
