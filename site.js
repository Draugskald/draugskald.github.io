'use strict';
(function () {
const copy = {
  cs: {
    tagline:'Temný severský a slovanský folk. Mytologické ságy vyprávěné hudbou.',
    featured:'Aktuálně', own:'Hudba napřímo', editions:'Sběratelské edice a dárky', amazon:'Vybraná alba ze ságy', picks:'Tři vstupy do ságy: říše ohně, svět lidí a příběhy bohů v angličtině.', buy:'Pořídit album na Amazonu',
    news:'Novinky e-mailem', signup:'Přihlásit se k odběru', newsdesc:'Nová hudba a sběratelské edice přímo do schránky.',
    signupnote:'Přihlášení probíhá přes Gumroad. Odběr není podmínkou pro stažení dárků.',
    store:'Oficiální merch', storecta:'Otevřít obchod', listen:'Poslechnout si celý katalog', ai:'Hudba a vizuály vznikají s využitím generativní AI pod vedením autora.',
    description:'Temný folk a mytologie. Pořiď si alba napřímo nebo se přihlas k novinkám.'
  },
  en: {
    tagline:'Dark Nordic and Slavic folk. Mythological sagas told through music.',
    featured:'Featured', own:'Own the music', editions:'Collector’s editions and gifts', amazon:'Selected albums from the saga', picks:'Three ways into the saga: the realm of fire, the world of mortals, and tales of the gods in English.', buy:'Get the album on Amazon',
    news:'Email updates', signup:'Subscribe for updates', newsdesc:'New music and collector’s editions, straight to your inbox.',
    signupnote:'Sign-up is handled by Gumroad. You don’t need to subscribe to download a gift.',
    store:'Official merch', storecta:'Visit the shop', listen:'Listen to the full catalogue', ai:'Music and artwork are created with generative AI under the artist’s direction.',
    description:'Dark folk and mythology. Get the albums directly or subscribe for updates.'
  }
};
const esc = s => String(s ?? '').replace(/[&<>"']/g, x => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[x]);
const day = (t,zone='Europe/Prague') => {
  const values=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(t).map(p=>[p.type,p.value]));
  return [values.year,values.month,values.day].join('-');
};
const adventStart = year => {
  const d=new Date(Date.UTC(year,11,24));
  d.setUTCDate(24-d.getUTCDay()-21);
  return d.toISOString().slice(0,10);
};
const language = x => /^(cs|sk)(?:-|$)/i.test(x || '') ? 'cs' : 'en';
function isLive(row, today) {
  if (!row?.enabled || !row.url) return false;
  const w=row.window;
  if (!w) return true;
  if (w.type === 'advent') {
    const y=Number(today.slice(0,4)); return today>=adventStart(y) && today<=y+'-12-24';
  }
  if (w.type === 'dates') return (!w.from || today>=w.from) && (!w.through || today<=w.through);
  return false;
}
function selection(data,today) {
  const active=data.offers.filter(o=>isLive(o,today)).sort((a,b)=>(b.priority??0)-(a.priority??0));
  const hero=active.shift() || (isLive(data.evergreen,today) ? data.evergreen : null);
  return {hero, offers:active, amazon:data.amazon.filter(o=>isLive(o,today)), merch:isLive(data.merch,today) ? data.merch : null};
}
const icon='<span aria-hidden="true">↗</span>';
function render(data,today,lang) {
  const c=copy[lang]; const items=selection(data,today);
  const local=s=>esc(typeof s==='object'?s?.[lang]:s);
  const link=(url, title,cls='button')=>'<a class="'+cls+'" href="'+esc(url)+'">'+title+icon+'</a>';
  const cover=o=>o.cover?'<img class="cover" width="480" height="480" src="'+esc(o.cover)+'" alt="">':'';
  const gift=o=>'<article class="offer '+(o.cover?'with-cover':'')+'" data-offer="'+esc(o.id)+'"><div><p class="eyebrow">'+local(o.label)+'</p><h3>'+local(o.title)+'</h3><p class="body">'+local(o.description)+'</p>'+link(o.url,local(o.cta),'button primary')+'</div>'+cover(o)+'</article>';
  const news=()=>'<article class="offer news"><div><h3>'+c.news+'</h3><p class="body">'+c.newsdesc+'</p>'+link(data.subscribe,c.signup,'button primary')+'<p class="fine">'+c.signupnote+'</p></div></article>';
  return '<header><nav class="language" aria-label="Language"><a href="?lang=cs" lang="cs" data-lang="cs" '+(lang==='cs'?'aria-current="true"':'')+'>CZ</a><a href="?lang=en" lang="en" data-lang="en" '+(lang==='en'?'aria-current="true"':'')+'>EN</a></nav><h1><img src="assets/wordmark.webp" width="270" height="62" alt="Draugskald"></h1><p>'+c.tagline+'</p></header>'+
  '<section aria-labelledby="featured"><h2 id="featured">'+c.featured+'</h2>'+(items.hero?gift(items.hero):news())+'</section>'+
  '<section aria-labelledby="own"><h2 id="own">'+c.own+'</h2>'+
  (items.offers.length?'<h3 class="subheading">'+c.editions+'</h3><div class="stack">'+items.offers.map(gift).join('')+'</div>':'')+
  (items.amazon.length?'<h3 class="subheading">'+c.amazon+'</h3><p class="album-intro">'+c.picks+'</p><div class="stack">'+items.amazon.map(o=>'<a class="purchase" href="'+esc(o.url)+'">'+cover(o)+'<span><strong>'+local(o.title)+'</strong>'+(o.description?'<small>'+local(o.description)+'</small>':'')+'<span class="album-action">'+c.buy+'</span></span>'+icon+'</a>').join('')+'</div>':'')+'</section>'+
  (items.merch?'<section aria-labelledby="merch"><h2 id="merch">'+c.store+'</h2><article class="offer"><div><h3>'+local(items.merch.title)+'</h3>'+link(items.merch.url,c.storecta,'button primary')+'</div></article></section>':'')+
  (items.hero?'<section aria-labelledby="updates"><h2 id="updates">'+c.news+'</h2>'+news()+'</section>':'')+
  '<section class="listening" aria-labelledby="listen"><h2 id="listen">'+c.listen+'</h2><div>'+data.listen.map(o=>link(o.url,esc(o.title),'quiet')).join('')+'</div></section>'+
  '<footer>'+ (data.monogram?'<img src="'+esc(data.monogram)+'" width="80" height="36" alt="DD">':'')+'<p>'+c.ai+'</p></footer>';
}
if(typeof module!=='undefined') module.exports={copy,day,adventStart,language,isLive,selection,render};
if(typeof document!=='undefined') {
  const state=JSON.parse(document.getElementById('catalog').textContent);
  const main=document.querySelector('main');
  const pref=()=>{try{return localStorage.getItem('ds-language')}catch{return null}};
  const requested=new URL(location.href).searchParams.get('lang');
  let chosen=['cs','en'].includes(requested)?requested:['cs','en'].includes(pref())?pref():language(navigator.language);
  const paint=()=>{
    document.documentElement.lang=chosen;
    document.querySelector('meta[name=description]').content=copy[chosen].description;
    main.innerHTML=render(state,day(new Date(),state.timezone),chosen);
  };
  if(chosen!=='cs' || day(new Date(),state.timezone)!==main.dataset.day) paint();
  main.addEventListener('click',e=>{
    const a=e.target.closest('a[data-lang]');
    if(!a || e.button!==0 || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault(); chosen=a.dataset.lang;
    try{localStorage.setItem('ds-language',chosen)}catch{}
    const url=new URL(location.href); url.searchParams.set('lang',chosen); history.replaceState(null,'',url);
    paint(); main.querySelector('[data-lang="'+chosen+'"]').focus();
  });
}
})();
