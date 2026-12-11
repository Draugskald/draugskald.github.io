'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const S = require('../site.js');
const B = require('./build.cjs');

const data = B.load();
const html = (d, day, lang = 'cs', src) => S.render(S.resolve(d, day), day, lang, src);
const page = (d, day) => B.page(S.resolve(d, day));
// Kopie dat s doplněnými odkazy (jako až je Honza doplní).
function filled() {
  const d = structuredClone(data);
  d.gifts.items.find(o => o.id === 'fimbulvetr').url = 'https://draugskald.gumroad.com/l/fimbulvetr';
  d.amazon.albums.find(o => o.id === 'vanaheimr-en').url = 'https://www.amazon.com/dp/VANAHEIMR';
  return d;
}

test('skutečná data projdou kontrolou', () => {
  assert.deepEqual(B.check(data), []);
});

test('1. adventní neděle a okno do 25. 12.', () => {
  assert.equal(S.adventStart(2022), '2022-11-27');
  assert.equal(S.adventStart(2026), '2026-11-29');
  assert.equal(S.adventStart(2027), '2027-11-28');
  assert.equal(S.adventStart(2028), '2028-12-03');
  const svetlo = data.gifts.items.find(o => o.id === 'svetlo-na-prahu');
  assert.equal(S.isLive(svetlo, '2026-11-28'), false);
  for (const d of ['2026-11-29', '2026-12-09', '2026-12-25']) assert.equal(S.isLive(svetlo, d), true, d);
  assert.equal(S.isLive(svetlo, '2026-12-26'), false);
  assert.equal(S.isLive(svetlo, '2027-11-28'), true);
});

test('pevné sezónní okno MM-DD i přes Nový rok', () => {
  const o = {enabled: true, season: {from: '12-20', through: '01-06'}};
  assert.equal(S.isLive(o, '2026-12-19'), false);
  assert.deepEqual(S.window_(o, '2026-12-31'), {live: true, until: '2027-01-06'});
  assert.deepEqual(S.window_(o, '2027-01-06'), {live: true, until: '2027-01-06'});
  assert.equal(S.isLive(o, '2027-01-07'), false);
  assert.equal(S.isLive({enabled: true, season: {from: '03-01', through: '03-31'}}, '2027-03-15'), true);
});

test('dnes: jediná hlavní karta Světlo na prahu s přesným zněním; Fimbulvetr, Amazon ani merch ve stránce nejsou', () => {
  const p = page(data, '2026-12-09');
  assert.equal((p.match(/<article class="hero"/g) || []).length, 1);
  assert.match(p, /Adventní dar/);
  assert.match(p, /Sedm zimních písní a klidná atmosféra adventu\. Celé album ti dávám jako dárek – poslechni si ho v klidu, bez reklam\./);
  assert.match(p, /href="https:\/\/draugskald\.gumroad\.com\/l\/pytskx\?utm_source=rozcestnik&amp;utm_medium=primo&amp;utm_campaign=svetlo-na-prahu" data-click="klik-svetlo-na-prahu-primo">Stáhnout dárek</);
  const en = html(data, '2026-12-09', 'en');
  for (const x of ['Advent Gift', 'Light at the Threshold', 'Get the gift',
    "Seven winter songs and the quiet of Advent. I&#39;m giving you the whole album as a gift – listen in peace, without ads."]) assert.ok(en.includes(x), x);
  assert.doesNotMatch(p, /fimbulvetr|vanaheimr|midgardr|Miðgarðr|amazon\.com|na Amazonu|on Amazon|Koupit|MP3|WAV|TODO|fourthwall|evergreen|portrait/i);
  assert.equal((p.match(/class="cta"/g) || []).length, 1);
});

test('hlavička: wordmark a jedna věta, bez profilovky', () => {
  const cs = html(data, '2026-12-09', 'cs'), en = html(data, '2026-12-09', 'en');
  assert.match(cs, /<p class="tagline">Temný severský folk a hudební příběhy ze světa starých mýtů\.<\/p>/);
  assert.match(en, /<p class="tagline">Dark Nordic folk and musical tales woven from ancient myths\.<\/p>/);
  const header = cs.slice(0, cs.indexOf('</header>'));
  assert.equal((header.match(/<img /g) || []).length, 1);
  assert.match(header, /wordmark\.webp/);
});

test('Fimbulvetr: do 31. 12. 2026 ani s doplněným odkazem ve stránce není, od 1. 1. 2027 nahoře', () => {
  const d = filled();
  const f = d.gifts.items.find(o => o.id === 'fimbulvetr');
  assert.equal(f.active_from, '2027-01-01');
  assert.equal(f.hero_from, '2027-01-01');
  for (const day of ['2026-12-18', '2026-12-31']) assert.doesNotMatch(page(d, day), /fimbulvetr/i, day);
  const r = S.resolve(d, '2027-01-01');
  assert.equal(S.pickHero(r.gifts, '2027-01-01')[0].id, 'fimbulvetr');
  assert.match(html(d, '2027-01-01'), /Sběratelská edice · 399 Kč bez DPH/);
  assert.match(html(d, '2027-01-01', 'en'), /Collector’s edition · CZK 399 excl\. VAT/);
  assert.ok(S.pending(data).some(w => w.startsWith('fimbulvetr (od 2027-01-01): url')));
});

test('hero_from: aktivní položka s pozdějším hero_from zůstane pod hlavní kartou', () => {
  const d = filled();
  const f = d.gifts.items.find(o => o.id === 'fimbulvetr');
  f.active_from = '2026-12-18';
  const r = S.resolve(d, '2026-12-20');
  const [hero, rest] = S.pickHero(r.gifts, '2026-12-20');
  assert.equal(hero.id, 'svetlo-na-prahu');
  assert.deepEqual(rest.map(o => o.id), ['fimbulvetr']);
  assert.ok(html(d, '2026-12-20').indexOf('data-offer="svetlo-na-prahu"') < html(d, '2026-12-20').indexOf('data-offer="fimbulvetr"'));
  assert.equal(S.pickHero(S.resolve(d, '2027-11-29').gifts, '2027-11-29')[0].id, 'fimbulvetr');
});

test('Amazon vypnutý celý, po zapnutí podle enabled a active_from', () => {
  assert.equal(data.amazon.enabled, false);
  assert.deepEqual(S.resolve(data, '2026-12-20').amazon, []);
  const d = filled();
  d.amazon.enabled = true;
  d.texts.amazon = {cs: 'Alba', en: 'Albums'}; d.texts.amazon_cta = {cs: 'Otevřít', en: 'Open'};
  assert.deepEqual(S.resolve(d, '2026-12-17').amazon.map(o => o.id), ['aesir-en', 'muspellheimr']);
  assert.deepEqual(S.resolve(d, '2026-12-18').amazon.map(o => o.id), ['aesir-en', 'muspellheimr', 'vanaheimr-en']);
  delete d.texts.amazon;
  assert.ok(B.check(d).some(e => e.includes('texts.amazon')));
});

test('evergreen vypnutý; když se zapne, nastoupí jen mimo sezónní okno', () => {
  assert.equal(data.gifts.evergreen_fallback.enabled, false);
  assert.equal(S.resolve(data, '2026-12-26').gifts.length, 0);
  assert.doesNotMatch(html(data, '2026-12-26'), /class="hero"|<form|subscribe/i);
  const d = filled();
  Object.assign(d.gifts.evergreen_fallback, {enabled: true, labels: [{cs: 'Dar', en: 'Gift'}], title: {cs: 'Dar', en: 'Gift'},
    cta: {cs: 'Stáhnout', en: 'Download'}, url: 'https://draugskald.gumroad.com/l/dar'});
  assert.ok(!S.resolve(d, '2026-12-20').gifts.some(o => o.id === 'evergreen'));
  assert.equal(S.pickHero(S.resolve(d, '2026-12-26').gifts, '2026-12-26')[0].id, 'evergreen');
});

test('merch skrytý, po zapnutí jeden blok', () => {
  assert.equal(S.resolve(data, '2026-12-09').merch, null);
  const d = filled();
  Object.assign(d.merch, {enabled: true, url: 'https://draugskald.fourthwall.com/'});
  assert.match(html(d, '2026-12-09'), /id="merch"[\s\S]*fourthwall\.com/);
});

test('pořadí: hlavička, hlavní karta, poslech, patička s AI textem, DD a e-mailem; žádné sítě ani formulář', () => {
  for (const lang of S.LANGS) {
    const s = html(data, '2026-12-09', lang);
    const order = ['<header', 'class="hero"', 'class="listen"', '<footer'].map(x => s.indexOf(x));
    assert.ok(order.every((x, i) => x >= 0 && (i === 0 || x > order[i - 1])), lang + ' ' + order);
    assert.doesNotMatch(s, /facebook\.com|instagram\.com|tiktok\.com|youtube\.com|youtu\.be|<form|<input/i);
    const listen = s.slice(s.indexOf('class="listen"'), s.indexOf('<footer'));
    assert.deepEqual([...listen.matchAll(/href="([^"]+)"/g)].map(m => new URL(m[1]).hostname), ['open.spotify.com', 'music.apple.com']);
    const foot = s.slice(s.indexOf('<footer'));
    assert.match(foot, /alt="DD"/);
    assert.match(foot, /mailto:draugskaldmusic@gmail\.com/);
  }
  assert.match(html(data, '2026-12-09', 'cs'), /Texty, mytologické prameny, výběr i zvukový mastering vznikají ručně\. Hudební a obrazová podoba vzniká s pomocí AI nástrojů\./);
  assert.match(html(data, '2026-12-09', 'en'), /Lyrics, mythological sources, curation, and mastering are crafted by hand\. Music and visuals are created with the help of AI tools\./);
  const bad = filled();
  bad.listen.push({title: 'YouTube', url: 'https://www.youtube.com/@draugskald'});
  assert.ok(B.check(bad).some(e => e.includes('sociální síť')));
});

test('jazyk: cs a sk česky, ostatní anglicky', () => {
  assert.equal(S.language('cs-CZ'), 'cs');
  assert.equal(S.language('sk'), 'cs');
  assert.equal(S.language('en-US'), 'en');
  assert.equal(S.language('de-DE'), 'en');
  assert.equal(S.language(''), 'en');
});

test('pojistka v prohlížeči: prošlá položka zmizí i bez nového buildu', () => {
  const pub = S.resolve(filled(), '2026-12-25');
  assert.match(S.render(pub, '2026-12-25', 'cs'), /Světlo na prahu/);
  assert.doesNotMatch(S.render(pub, '2026-12-26', 'cs'), /Světlo na prahu/);
});

test('chybná data build zastaví', () => {
  const d = filled();
  d.gifts.items[1].season = 'zima';
  d.amazon.albums[0].active_from = '2026-13-01';
  d.gifts.items[1].cover = 'assets/neexistuje.webp';
  const e = B.check(d);
  assert.ok(e.some(x => x.includes('season')) && e.some(x => x.includes('active_from')) && e.some(x => x.includes('neexistuje')));
});

test('build: dist obsahuje jen používané obaly', () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'draugskald-'));
  B.build({today: '2026-12-09', out});
  const files = fs.readdirSync(path.join(out, 'assets'));
  assert.deepEqual(files.sort(), ['monogram.webp', 'svetlo.webp', 'wordmark.webp']);
  assert.ok(fs.existsSync(path.join(out, 'index.html')) && fs.existsSync(path.join(out, '.nojekyll')));
  fs.rmSync(out, {recursive: true, force: true});
});

test('veřejné texty bez slova „zdarma“ / „free“ v obou jazycích', () => {
  const d = filled();
  for (const day of ['2026-12-11', '2027-01-01']) for (const lang of ['cs', 'en'])
    assert.doesNotMatch(html(d, day, lang), /zdarma|\bfree\b/i, `${day} ${lang}`);
});

test('UTM: odchod na Gumroad nese zdroj návštěvy, Spotify a Apple Music zůstanou beze změny', () => {
  const ig = html(data, '2026-12-11', 'cs', 'instagram');
  assert.ok(ig.includes('href="https://draugskald.gumroad.com/l/pytskx?utm_source=rozcestnik&amp;utm_medium=instagram&amp;utm_campaign=svetlo-na-prahu"'));
  assert.ok(ig.includes('data-click="klik-svetlo-na-prahu-instagram"'));
  assert.ok(ig.includes('href="https://open.spotify.com/artist/490IFbjTWC9wMBrlzPSQjF" data-click="klik-spotify-instagram"'));
  assert.ok(ig.includes('data-click="klik-apple-music-instagram"'));
  assert.equal(S.source('Instagram'), 'primo');
  assert.equal(S.source('"><script>'), 'primo');
  assert.equal(S.source('tiktok'), 'tiktok');
  assert.equal(S.outbound('https://open.spotify.com/x', 'a', 'facebook'), 'https://open.spotify.com/x');
  assert.equal(S.outbound('https://draugskald.gumroad.com/l/fimbulvetr?wanted=true', 'fimbulvetr', 'youtube'),
    'https://draugskald.gumroad.com/l/fimbulvetr?wanted=true&utm_source=rozcestnik&utm_medium=youtube&utm_campaign=fimbulvetr');
});

test('počítadlo GoatCounter: skript jen s platnou adresou, bez cookies', () => {
  const p = page(data, '2026-12-11');
  assert.ok(p.includes('<script data-goatcounter="https://draugskald.goatcounter.com/count" async src="https://gc.zgo.at/count.js"></script>'));
  for (const v of [undefined, '', 'TODO účet']) {
    const d = structuredClone(data); d.analytics = {goatcounter: v};
    assert.deepEqual(B.check(d), [], String(v));
    assert.doesNotMatch(page(d, '2026-12-11'), /gc\.zgo\.at|data-goatcounter/, String(v));
  }
  const bad = structuredClone(data); bad.analytics = {goatcounter: 'https://evil.example/count'};
  assert.equal(B.check(bad).length, 1);
  assert.doesNotMatch(fs.readFileSync(path.join(__dirname, '..', 'site.js'), 'utf8'), /document\.cookie/);
});
