'use strict';
// Sestaví dist/ z data/site.yaml. Do stránky se dostanou jen položky platné k dnešku (Europe/Prague).
// Použití: node tools/build.cjs [--day RRRR-MM-DD] [--out složka]
const fs = require('node:fs');
const path = require('node:path');
const yaml = require('js-yaml');
const S = require('../site.js');

const ROOT = path.join(__dirname, '..');

function load(file = path.join(ROOT, 'data/site.yaml')) {
  // CORE_SCHEMA: data jako 2026-12-18 zůstanou textem, ne objektem Date.
  const data = yaml.load(fs.readFileSync(file, 'utf8'), {schema: yaml.CORE_SCHEMA});
  const songs = path.join(path.dirname(file), 'songs.json');
  if (fs.existsSync(songs)) data.songs = JSON.parse(fs.readFileSync(songs, 'utf8'));
  return data;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const MD = /^\d{2}-\d{2}$/;
const both = v => v && typeof v === 'object' && S.LANGS.every(l => typeof v[l] === 'string' && v[l].trim());
const text = v => typeof v === 'string' ? v.trim() : both(v);
const realDate = s => {
  const d = DATE.test(s) && new Date(s + 'T00:00:00Z');
  return !!d && !isNaN(d) && d.toISOString().slice(0, 10) === s;
};

// Kontrola dat. Chyby zastaví build (stránka zůstane v poslední dobré verzi); TODO jen skryje položku.
function check(data, root = ROOT) {
  const errors = [];
  const err = (where, msg) => errors.push(`${where}: ${msg}`);
  const url = (where, u, subscribe = false) => {
    if (S.isTodo(u)) return;
    if (subscribe && typeof u === 'string' && S.SUBSCRIBE.test(u)) return;   // úzká výjimka: jen přesný tvar promo odkazu předplatného
    if (typeof u !== 'string' || !/^https:\/\/[^\s]+$/.test(u)) err(where, `odkaz musí být https: ${u}`);
    else if (S.SOCIAL.test(new URL(u).hostname)) err(where, `odkaz na sociální síť je zakázaný: ${u}`);
  };
  const asset = (where, f) => {
    if (f === undefined || S.isTodo(f)) return;
    if (typeof f !== 'string' || !/^assets\/[\w.-]+$/.test(f) || !fs.existsSync(path.join(root, f))) err(where, `soubor neexistuje: ${f}`);
  };
  const item = (where, o, kind) => {
    if (!o || typeof o !== 'object') return err(where, 'chybí');
    if (typeof o.enabled !== 'boolean') err(where, 'enabled musí být true nebo false');
    if (!o.enabled) return;                         // vypnutá položka se nekontroluje ani nezobrazí
    if (typeof o.id !== 'string' || !o.id) err(where, 'chybí id');
    for (const k of ['active_from', 'active_until', 'hero_from']) if (o[k] !== undefined && !realDate(o[k])) err(where, `${k} není datum RRRR-MM-DD: ${o[k]}`);
    if (o.active_from && o.active_until && o.active_from > o.active_until) err(where, 'active_from je po active_until');
    if (o.season !== undefined && o.season !== 'advent' &&
        !(o.season && MD.test(o.season.from) && MD.test(o.season.through))) err(where, 'season je „advent“ nebo {from: "MM-DD", through: "MM-DD"}');
    url(where, o.url, kind === 'subscribe');
    asset(where, o.cover);
    if (S.hasTodo(o)) return;                       // nedoplněná položka: jen varování
    if (kind === 'gift' || kind === 'subscribe') {
      for (const k of ['title', 'cta']) if (!both(o[k])) err(where, `${k} potřebuje cs i en`);
      if (o.description !== undefined && !both(o.description)) err(where, 'description potřebuje cs i en');
      if (o.price !== undefined && !text(o.price)) err(where, 'price je text, nebo {cs, en}');
      for (const l of o.labels || []) {
        if (!both(l)) err(where, 'štítek potřebuje cs i en');
        if (l.from !== undefined && !realDate(l.from)) err(where, `štítek: from není datum: ${l.from}`);
      }
      if (kind === 'subscribe' && !both(o.description)) err(where, 'description potřebuje cs i en');
    } else if (kind === 'album') {
      if (!text(o.title)) err(where, 'chybí title');
      if (o.description !== undefined && !both(o.description)) err(where, 'description potřebuje cs i en');
    }
  };
  if (typeof data?.timezone !== 'string') err('timezone', 'chybí');
  for (const k of ['wordmark', 'monogram']) { if (!data?.site?.[k]) err('site.' + k, 'chybí'); asset('site.' + k, data?.site?.[k]); }
  if (data?.site?.email !== undefined && !/^[^\s@<>"]+@[^\s@<>"]+\.[a-z]{2,}$/i.test(data.site.email)) err('site.email', `neplatný e-mail: ${data.site.email}`);
  const needed = ['tagline', 'featured', 'own', 'gifts', 'merch', 'merch_cta', 'listen', 'support', ...(data?.amazon?.enabled ? ['amazon', 'amazon_cta'] : [])];
  for (const k of needed) if (!both(data?.texts?.[k]) || S.hasTodo(data.texts[k])) err('texts.' + k, 'potřebuje cs i en bez TODO');
  if (!both(data?.footer?.ai_disclaimer) || S.hasTodo(data.footer.ai_disclaimer)) err('footer.ai_disclaimer', 'potřebuje cs i en bez TODO');
  const gc = data?.analytics?.goatcounter;
  if (gc !== undefined && gc !== null && gc !== '' && !S.isTodo(gc) && !COUNTER.test(gc)) err('analytics.goatcounter', `adresa musí být https://<kód>.goatcounter.com/count: ${gc}`);
  (data?.gifts?.items || []).forEach((o, i) => item(`gifts.items[${i}]`, o, 'gift'));
  item('gifts.evergreen_fallback', data?.gifts?.evergreen_fallback, 'gift');
  if (typeof data?.amazon?.enabled !== 'boolean') err('amazon.enabled', 'musí být true nebo false');
  (data?.amazon?.albums || []).forEach((o, i) => item(`amazon.albums[${i}]`, o, 'album'));
  item('merch', data?.merch, 'merch');
  item('subscribe', data?.subscribe, 'subscribe');
  (data?.listen || []).forEach((o, i) => { if (!text(o.title)) err(`listen[${i}]`, 'chybí title'); url(`listen[${i}]`, o.url); if (S.isTodo(o.url)) err(`listen[${i}]`, 'TODO'); });

  (data?.songs || []).forEach((o, i) => {
    const w = `songs[${i}]`;
    if (!/^[a-z0-9-]+$/.test(o?.id || '')) err(w, 'id jsou jen malá písmena, číslice a pomlčka');
    if (!text(o.title) || !text(o.album) || !o.cover) err(w, 'chybí title, album nebo cover');
    asset(w, o.cover);
    if (o.youtube !== undefined && !/^https:\/\/www\.youtube\.com\/watch\?v=[\w-]{11}(&t=\d+s)?$/.test(o.youtube)) err(w, `youtube musí být odkaz na video: ${o.youtube}`);
    if (o.apple !== undefined && !/^https:\/\/music\.apple\.com\/[^\s]+[?&]i=\d+$/.test(o.apple)) err(w, `apple musí být odkaz na skladbu: ${o.apple}`);
    if (o.spotify !== undefined && !/^https:\/\/open\.spotify\.com\/track\/\w{22}$/.test(o.spotify)) err(w, `spotify musí být odkaz na skladbu: ${o.spotify}`);
    if (!o.youtube && !o.apple && !o.spotify) err(w, 'chybí odkaz');
    if ((data.songs || []).findIndex(x => x.id === o.id) !== i) err(w, `duplicitní id ${o.id}`);
  });
  const ea = data?.en_album;

  if (ea !== undefined) {

    if (typeof ea.enabled !== 'boolean') err('en_album.enabled', 'musí být true nebo false');

    else if (ea.enabled && !S.hasTodo(ea)) {

      if (!text(ea.title)) err('en_album', 'chybí title');

      if (!Array.isArray(ea.links) || !ea.links.length) err('en_album.links', 'chybí odkazy');

      (ea.links || []).forEach((o, i) => {

        if (!text(o.id) || !text(o.title)) err(`en_album.links[${i}]`, 'chybí id/title');
        asset(`en_album.links[${i}].logo`, o.logo);

        // Jediná výjimka ze zákazu sítí vedle subscribe: YouTube kanál v anglickém rozcestníku.

        if (typeof o.url !== 'string' || !/^https:\/\/[^\s]+$/.test(o.url)) err(`en_album.links[${i}]`, `odkaz musí být https: ${o.url}`);

        else if (S.SOCIAL.test(new URL(o.url).hostname) && !/(^|\.)youtube\.com$/i.test(new URL(o.url).hostname))

          err(`en_album.links[${i}]`, `odkaz na sociální síť je zakázaný: ${o.url}`);

      });

    }

  }
  const ids = [...(data?.gifts?.items || []), ...(data?.amazon?.albums || []), data?.subscribe].map(o => o?.id).filter(Boolean);
  ids.filter((x, i) => ids.indexOf(x) !== i).forEach(x => err('id', `duplicitní id ${x}`));
  return errors;
}

function page(pub, lang = 'cs') {
  pub = {...pub, page_lang: lang};
  const json = JSON.stringify(pub).replace(/</g, '\\u003c');
  const desc = esc(pub.texts.tagline[lang]);
  return `<!doctype html>
<html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Draugskald</title><link rel="canonical" href="${esc(pub.site.url)}${lang === 'en' ? 'en/' : ''}">${lang === 'en' ? '<base href="../">' : ''}
<meta name="description" content="${desc}"><meta name="theme-color" content="#121214">
<meta property="og:type" content="website"><meta property="og:title" content="Draugskald"><meta property="og:description" content="${desc}">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cuprum:wght@400;500;700&amp;subset=latin-ext&amp;display=swap">
<link rel="stylesheet" href="style.css"><script defer src="site.js"></script>${counter(pub)}</head>
<body><main>${S.render(pub, pub.day, lang)}</main>
<script type="application/json" id="site-data">${json}</script></body></html>
`;
}
// Skript počítadla GoatCounter (bez cookies), jen když je v datech platná adresa …goatcounter.com/count.
const counter = pub => {
  const u = pub.analytics?.goatcounter;
  return COUNTER.test(u || '') ? `<script data-goatcounter="${esc(u)}" async src="https://gc.zgo.at/count.js"></script>` : '';
};
const COUNTER = /^https:\/\/[a-z0-9-]+\.goatcounter\.com\/count$/;
const esc = s => String(s ?? '').replace(/[&<>"']/g, x => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[x]);

// Soubory, které stránka k danému dni opravdu používá (do dist nejdou obaly budoucích ani vypnutých položek).
function usedAssets(pub) {
  const files = new Set([pub.site.wordmark, pub.site.monogram]);
  for (const o of [...pub.gifts, ...pub.amazon]) if (o.cover) files.add(o.cover);
  for (const o of pub.songs || []) for (const f of [o.cover, 'assets/logo-youtube.svg', 'assets/logo-spotify-white.svg', 'assets/badge-apple-music-cs.svg']) files.add(f);
  for (const o of pub.en_album?.links || []) if (o.logo) files.add(o.logo);
  return [...files].filter(Boolean);
}

function build({today, out = path.join(ROOT, 'dist'), data = load()} = {}) {
  const errors = check(data);
  if (errors.length) throw new Error('Chyby v data/site.yaml:\n- ' + errors.join('\n- '));
  today = today || S.day(new Date(), data.timezone);
  const pub = S.resolve(data, today);
  fs.rmSync(out, {recursive: true, force: true});
  fs.mkdirSync(path.join(out, 'assets'), {recursive: true});
  for (const f of ['site.js', 'style.css', ...usedAssets(pub)]) fs.copyFileSync(path.join(ROOT, f), path.join(out, f));
  fs.writeFileSync(path.join(out, 'index.html'), page({...pub, en_album: null}));
  if (pub.en_album) {
    const enPub = {...pub, gifts: [], amazon: [], merch: null, songs: []};
    delete enPub.subscribe;
    fs.mkdirSync(path.join(out, 'en'), {recursive: true});
    fs.writeFileSync(path.join(out, 'en', 'index.html'), page(enPub, 'en'));
  }
  fs.writeFileSync(path.join(out, '.nojekyll'), '');
  return {pub, warnings: S.pending(data)};
}

if (require.main === module) {
  const arg = k => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : undefined; };
  try {
    const {pub, warnings} = build({today: arg('--day'), out: arg('--out')});
    const gh = !!process.env.GITHUB_ACTIONS;
    for (const w of warnings) console.log(gh ? `::warning title=Nedoplněno v data/site.yaml::${w}` : `VAROVÁNÍ (TODO, nezobrazeno): ${w}`);
    console.log(`Stránka pro ${pub.day}: hlavní karta ${pub.gifts[0]?.id || '—'}, dárky ${pub.gifts.slice(1).map(o => o.id).join(', ') || '—'}, ` +
      `Amazon ${pub.amazon.map(o => o.id).join(', ') || '—'}, merch ${pub.merch ? 'ano' : 'ne'}`);
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}

module.exports = {load, check, page, build, usedAssets};
