'use strict';
// Logika rozcestníku sdílená buildem (Node) a prohlížečem. Obsah je jen v data/site.yaml.
(function () {
const LANGS = ['cs', 'en'];
const SOCIAL = /(^|\.)(facebook\.com|fb\.com|instagram\.com|tiktok\.com|youtube\.com|youtu\.be|linktr\.ee)(\/|$)/i;

// Jediná výjimka ze zákazu sítí: promo odkaz předplatného přesně v tomto tvaru (jen u položky `subscribe`).
const SUBSCRIBE = /^https:\/\/www\.facebook\.com\/\d+\/subscribe\/$/;

const esc = s => String(s ?? '').replace(/[&<>"']/g, x => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[x]);

// Kalendářní den (RRRR-MM-DD) v daném časovém pásmu.
const day = (t, zone = 'Europe/Prague') => {
  const v = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit'})
    .formatToParts(t).map(p => [p.type, p.value]));
  return `${v.year}-${v.month}-${v.day}`;
};

// 1. adventní neděle = čtvrtá neděle před 25. 12.
const adventStart = year => {
  const d = new Date(Date.UTC(year, 11, 25));
  d.setUTCDate(25 - (d.getUTCDay() || 7) - 21);
  return d.toISOString().slice(0, 10);
};

const language = x => /^(cs|sk)(?:-|$)/i.test(x || '') ? 'cs' : 'en';

// Zdroj návštěvy z bio odkazu (utm_source), jen malá písmena, číslice a pomlčka; jinak „primo“.
const source = x => /^[a-z0-9-]{1,60}$/.test(x || '') ? x : 'primo';

// Odchozí odkaz na Gumroad dostane UTM: odkud (rozcestník), z jaké sítě návštěva přišla a která nabídka.
// Ostatní odkazy (Spotify, Apple Music…) zůstanou beze změny.
function outbound(url, id, src) {
  let u;
  try { u = new URL(url); } catch { return url; }
  if (!/(^|\.)gumroad\.com$/i.test(u.hostname) && !SUBSCRIBE.test(url)) return url;
  u.searchParams.set('utm_source', 'rozcestnik');
  u.searchParams.set('utm_medium', source(src));
  u.searchParams.set('utm_campaign', id);
  return u.toString();
}

// Název události kliku pro počítadlo: klik-<položka>-<zdroj návštěvy>.
const clickName = (id, src) => `klik-${String(id).toLowerCase().replace(/[^a-z0-9-]+/g, '-')}-${source(src)}`;

const isTodo = v => typeof v === 'string' && /^\s*TODO\b/i.test(v);
const hasTodo = v => isTodo(v) || (v && typeof v === 'object' && Object.values(v).some(hasTodo));

// Okno platnosti položky k danému dni: {live, until} (until = poslední den, kdy se má položka ukazovat, nebo null).
function window_(item, today) {
  const year = Number(today.slice(0, 4));
  let until = null;
  if (item.active_from && today < item.active_from) return {live: false, until};
  if (item.active_until) {
    if (today > item.active_until) return {live: false, until};
    until = item.active_until;
  }
  const s = item.season;
  if (s === 'advent') {
    const end = `${year}-12-25`;
    if (today < adventStart(year) || today > end) return {live: false, until};
    until = until && until < end ? until : end;
  } else if (s && typeof s === 'object') {
    const md = today.slice(5);
    let end;
    if (s.from <= s.through) {
      if (md < s.from || md > s.through) return {live: false, until};
      end = `${year}-${s.through}`;
    } else if (md >= s.from) {
      end = `${year + 1}-${s.through}`;
    } else if (md <= s.through) {
      end = `${year}-${s.through}`;
    } else return {live: false, until};
    until = until && until < end ? until : end;
  }
  return {live: true, until};
}

const isLive = (item, today) => !!item && item.enabled === true && !hasTodo(item) && window_(item, today).live;

// Štítek platný k danému dni: poslední záznam, jehož „from“ už nastal.
function label(item, today) {
  const valid = (item.labels || []).filter(l => !l.from || l.from <= today);
  const l = valid.sort((a, b) => (a.from || '').localeCompare(b.from || '')).pop();
  return l ? {cs: l.cs, en: l.en} : null;
}

// Veřejná data k danému dni: jen položky, které se mají ukázat. Nic jiného se do stránky nedostane.
function resolve(data, today) {
  const pick = (o, keys) => Object.fromEntries(keys.filter(k => o[k] !== undefined).map(k => [k, o[k]]));
  const card = o => ({...pick(o, ['id', 'price', 'title', 'description', 'cta', 'cover', 'url', 'hero_from']), seasonal: !!o.season, label: label(o, today), until: window_(o, today).until});
  const g = data.gifts || {};
  const live = (g.items || []).filter(o => isLive(o, today));
  const seasonal = live.some(o => o.season);
  if (!seasonal && isLive(g.evergreen_fallback, today)) live.push(g.evergreen_fallback);
  live.sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0));
  const amazon = data.amazon?.enabled ? (data.amazon.albums || []).filter(o => isLive(o, today)) : [];
  return {
    day: today,
    site: data.site,
    analytics: data.analytics || {},
    texts: {...Object.fromEntries(Object.entries(data.texts).filter(([k]) => k !== 'support' || isLive(data.subscribe, today))), ai_disclaimer: data.footer.ai_disclaimer},
    gifts: live.map(card),
    amazon: amazon.map(o => ({...pick(o, ['id', 'title', 'description', 'cover', 'url']), until: window_(o, today).until})),
    merch: isLive(data.merch, today) ? {...pick(data.merch, ['id', 'title', 'description', 'url']), until: window_(data.merch, today).until} : null,
    ...(isLive(data.subscribe, today) ? {subscribe: {...pick(data.subscribe, ['id', 'title', 'description', 'cta', 'url']), until: window_(data.subscribe, today).until}} : {}),
    listen: data.listen || [],
    songs: data.songs || [],

    en_album: isLive(data.en_album, today) ? {

      ...pick(data.en_album, ['id', 'title', 'description']),

      links: (data.en_album.links || []).map(o => pick(o, ['id', 'title', 'label', 'logo', 'url'])),

      until: window_(data.en_album, today).until

    } : null
  };
}

// Položky s hodnotou TODO, které by jinak šly na stránku (pro varování v buildu).
function pending(data) {
  const all = [...(data.gifts?.items || []), data.gifts?.evergreen_fallback, ...(data.amazon?.albums || []), data.merch, data.subscribe];
  return all.filter(o => o && o.enabled === true && hasTodo(o))
    .map(o => `${o.id}${o.active_from ? ' (od ' + o.active_from + ')' : ''}: ` +
      Object.entries(o).filter(([, v]) => hasTodo(v)).map(([k]) => k).join(', '));
}

// Hlavní karta: první (podle priority) položka, která už smí být nahoře; ostatní jdou pod ni.
function pickHero(gifts, today) {
  const i = gifts.findIndex(o => !o.hero_from || today >= o.hero_from);
  return i < 0 ? [null, gifts] : [gifts[i], gifts.filter((_, j) => j !== i)];
}

// Píseň, kvůli které návštěva přišla: utm_source = <píseň>-RRRR-MM-DD, případně -oa před dnem a -th za ním.
const songOf = (songs, src) => {
  const m = /^(.+?)(?:-oa)?-\d{4}-\d{2}-\d{2}(?:-th)?$/.exec(src || '');
  return (m && (songs || []).find(o => o.id === m[1])) || null;
};

const LOGO = {youtube: ['YouTube', 'assets/logo-youtube.svg'], spotify: ['Spotify', 'assets/logo-spotify-white.svg']};
// Apple Music platí za přehrání asi dvakrát víc než Spotify: na zařízeních Apple je první. Jinde vede YouTube (hodiny sledování).
const playOrder = apple => apple ? ['apple', 'youtube', 'spotify'] : ['youtube', 'apple', 'spotify'];
const isApple = ua => /iPhone|iPad|iPod|Macintosh/.test(ua || '');

function render(pub, today, lang, src, apple = false) {
  const song = lang === 'cs' ? songOf(pub.songs, src) : null;
  const t = k => esc(typeof pub.texts[k] === 'object' ? pub.texts[k]?.[lang] : pub.texts[k]);
  const loc = v => esc(v && typeof v === 'object' ? v[lang] : v);
  const current = o => !o.until || today <= o.until;   // pojistka v prohlížeči, kdyby se denní build zpozdil
  const live = pub.gifts.filter(current);
  const [hero, rest] = song ? [null, live] : pickHero(live, today);
  const songCard = song ? `<section class="featured" aria-labelledby="pisen"><article class="hero" data-song="${esc(song.id)}">` +
    `<img class="hero-cover" src="${esc(song.cover)}" width="820" height="820" alt="Obal alba ${esc(song.album)}"><div class="hero-body">` +
    `<h3 id="pisen">${esc(song.title)}</h3><p class="hero-text">Z alba ${esc(song.album)}</p>` +
    `<div class="play">` + playOrder(apple).filter(k => song[k]).map(k => k === 'apple' ?
      // Oficiální český odznak Apple, nesmí se upravovat.
      `<a class="play-link" href="${esc(song.apple)}" data-click="${esc(clickName('apple-pisen', src))}"><img class="play-apple" src="assets/badge-apple-music-cs.svg" alt="Poslechnout na Apple Music"></a>` :
      `<a class="play-link" href="${esc(song[k])}" data-click="${esc(clickName(k + '-pisen', src))}"><span>Pustit na</span><img src="${LOGO[k][1]}" alt="${LOGO[k][0]}"></a>`).join('') +
    `</div></div></article></section>` : '';
  const amazon = pub.amazon.filter(current);
  const merch = pub.merch && current(pub.merch) ? pub.merch : null;
  const subscribe = pub.subscribe && current(pub.subscribe) ? pub.subscribe : null;
  const badge = o => {
    const parts = [o.label && loc(o.label), o.price && loc(o.price)].filter(Boolean);
    return parts.length ? `<p class="badge${o.seasonal ? ' seasonal' : ''}">${parts.join(' · ')}</p>` : '';
  };
  const cover = (o, cls) => o.cover ? `<img class="${cls}" src="${esc(o.cover)}" width="820" height="820" alt="">` : '';
  const heroCard = o => `<article class="hero" data-offer="${esc(o.id)}">${cover(o, 'hero-cover')}<div class="hero-body">` +
    badge(o) + `<h3>${loc(o.title)}</h3>` + (o.description ? `<p class="hero-text">${loc(o.description)}</p>` : '') +
    `<a class="cta" href="${esc(outbound(o.url, o.id, src))}" data-click="${esc(clickName(o.id, src))}">${loc(o.cta)}</a></div></article>`;
  const minorCard = o => `<article class="minor" data-offer="${esc(o.id)}">${cover(o, 'minor-cover')}<div>` +
    badge(o) + `<h4>${loc(o.title)}</h4>` + (o.description ? `<p>${loc(o.description)}</p>` : '') +
    `<a class="secondary" href="${esc(outbound(o.url, o.id, src))}" data-click="${esc(clickName(o.id, src))}">${loc(o.cta)}</a></div></article>`;
  const nav = LANGS.map(l => `<a href="${l === 'en' ? 'en/?lang=en' : '../?lang=cs'}" lang="${l}" data-lang="${l}"${l === lang ? ' aria-current="true"' : ''}>${l === 'cs' ? 'CZ' : 'EN'}</a>`).join('<span aria-hidden="true">/</span>');

  const enAlbum = lang === 'en' && pub.en_album && current(pub.en_album) ? pub.en_album : null;

  const enSection = enAlbum ? `<section class="featured" aria-labelledby="en-album"><article class="hero" data-offer="${esc(enAlbum.id)}"><div class="hero-body">` +

    `<p class="badge">New album</p><h3 id="en-album">${esc(enAlbum.title)}</h3>` +

    (enAlbum.description ? `<p class="hero-text">${esc(enAlbum.description)}</p>` : '') +

    `<div class="listen-row en-links">` + enAlbum.links.map((o, i) =>

      `<a class="en-link${i === 0 ? ' en-first' : ''}" href="${esc(o.url)}" data-click="${esc(clickName(o.id, src))}" aria-label="${esc(o.label || o.title)}"><span class="en-label">${esc(o.label || o.title)}</span>` +
      (o.logo ? `<span class="en-logo${o.id === 'amazon-buy' ? ' en-logo-amazon' : ''}"><img src="${esc(o.logo)}" alt="${esc(o.title)}" loading="lazy"></span>` : '') + `</a>`).join('') +

    `</div></div></article></section>` : '';
  return `<header class="top"><nav class="language" aria-label="Language / Jazyk">${nav}</nav>` +
    `<h1 class="wordmark"><img src="${esc(pub.site.wordmark)}" width="539" height="124" alt="Draugskald"></h1>` +
    `<p class="tagline">${t('tagline')}</p></header>` +
    enSection + songCard +

    (!enAlbum && hero ? `<section class="featured" aria-labelledby="featured"><h2 id="featured" class="visually-hidden">${t('featured')}</h2>${heroCard(hero)}</section>` : '') +
    (!enAlbum && (rest.length || amazon.length) ? `<section class="more" aria-labelledby="own"><h2 id="own" class="label">${t('own')}</h2>` +
      (rest.length ? rest.map(minorCard).join('') : '') +
      (amazon.length ? `<h3 class="label">${t('amazon')}</h3>` + amazon.map(o =>
        `<article class="minor" data-album="${esc(o.id)}">${cover(o, 'minor-cover')}<div><h4>${loc(o.title)}</h4>` +
        (o.description ? `<p>${loc(o.description)}</p>` : '') + `<a class="secondary" href="${esc(o.url)}">${t('amazon_cta')}</a></div></article>`).join('') : '') +
      '</section>' : '') +
    (!enAlbum && merch ? `<section class="more" aria-labelledby="merch"><h2 id="merch" class="label">${t('merch')}</h2><article class="minor" data-offer="merch"><div>` +
      (merch.title ? `<h4>${loc(merch.title)}</h4>` : '') + (merch.description ? `<p>${loc(merch.description)}</p>` : '') +
      `<a class="secondary" href="${esc(merch.url)}">${t('merch_cta')}</a></div></article></section>` : '') +
    (!enAlbum && subscribe ? `<section class="more" aria-labelledby="support"><h2 id="support" class="label">${t('support')}</h2><article class="minor" data-offer="${esc(subscribe.id)}"><div>` +
      `<h4>${loc(subscribe.title)}</h4><p>${loc(subscribe.description)}</p>` +
      `<a class="secondary" href="${esc(outbound(subscribe.url, subscribe.id, src))}" data-click="${esc(clickName(subscribe.id, src))}">${loc(subscribe.cta)}</a></div></article></section>` : '') +
    (enAlbum ? '' : `<section class="listen" aria-labelledby="listen"><h2 id="listen" class="label">${t('listen')}</h2><div class="listen-row">` +
      pub.listen.map(o => `<a href="${esc(o.url)}" data-click="${esc(clickName(o.title, src))}">${esc(o.title)}<span aria-hidden="true">↗</span></a>`).join('') + '</div></section>') +
    `<footer class="foot">${pub.site.monogram ? `<img class="monogram" src="${esc(pub.site.monogram)}" width="183" height="110" alt="DD">` : ''}` +
    `<p>${t('ai_disclaimer')}</p>` +
    (pub.site.email ? `<p><a class="mail" href="mailto:${esc(pub.site.email)}">${esc(pub.site.email)}</a></p>` : '') + '</footer>';
}

if (typeof module !== 'undefined') module.exports = {LANGS, SOCIAL, SUBSCRIBE, source, outbound, clickName, day, adventStart, language, isTodo, hasTodo, window_, isLive, label, resolve, pending, pickHero, songOf, playOrder, isApple, render};
if (typeof document !== 'undefined') {
  const pub = JSON.parse(document.getElementById('site-data').textContent);
  const main = document.querySelector('main');
  const zone = 'Europe/Prague';
  const saved = () => { try { return localStorage.getItem('ds-language'); } catch { return null; } };
  const params = new URL(location.href).searchParams;
  const asked = params.get('lang');
  const src = source(params.get('utm_source'));
  let chosen = pub.page_lang || (LANGS.includes(asked) ? asked : LANGS.includes(saved()) ? saved() : language(navigator.language));
  const paint = () => {
    document.documentElement.lang = chosen;
    const d = document.querySelector('meta[name=description]');
    if (d) d.content = pub.texts.tagline[chosen];
    main.innerHTML = render(pub, day(new Date(), zone), chosen, src, isApple(navigator.userAgent));
  };
  if (chosen !== 'cs' || src !== 'primo' || day(new Date(), zone) !== pub.day) paint();
  // Klik na odkaz → událost v počítadle (bez cookies). Když počítadlo neběží nebo ho blokuje prohlížeč, nic se nestane.
  const counted = e => {
    const a = e.target.closest('a[data-click]');
    if (!a || (e.type === 'auxclick' && e.button !== 1)) return;
    try { window.goatcounter?.count?.({path: a.dataset.click, title: a.textContent.trim(), event: true}); } catch {}
  };
  main.addEventListener('click', counted);
  main.addEventListener('auxclick', counted);
  main.addEventListener('click', e => {
    const a = e.target.closest('a[data-lang]');
    if (!a || e.button !== 0 || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (pub.page_lang && a.dataset.lang !== pub.page_lang) return;
    e.preventDefault();
    chosen = a.dataset.lang;
    try { localStorage.setItem('ds-language', chosen); } catch {}
    const url = new URL(location.href); url.searchParams.set('lang', chosen); history.replaceState(null, '', url);
    paint();
    main.querySelector(`[data-lang="${chosen}"]`).focus();
  });
}
})();
