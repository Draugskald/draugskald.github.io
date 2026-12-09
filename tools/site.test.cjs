'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const S = require('../site.js');
const B = require('./build.cjs');

const data = B.load();
const html = (d, day, lang = 'cs') => S.render(S.resolve(d, day), day, lang);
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

test('dnes: hlavní karta Světlo na prahu, Fimbulvetr ani Vanaheimr ve stránce nejsou', () => {
  const p = page(data, '2026-12-09');
  assert.equal(S.resolve(data, '2026-12-09').gifts[0].id, 'svetlo-na-prahu');
  assert.doesNotMatch(p, /fimbulvetr|vanaheimr|midgardr|Miðgarðr|TODO|fourthwall|evergreen/i);
  assert.equal((p.match(/class="offer with-cover hero"/g) || []).length, 1);
});

test('nedoplněný Fimbulvetr se 18. 12. neukáže a build ho hlásí', () => {
  assert.equal(S.resolve(data, '2026-12-18').gifts[0].id, 'svetlo-na-prahu');
  assert.ok(S.pending(data).some(w => w.startsWith('fimbulvetr (od 2026-12-18): url')));
});

test('od 18. 12. Fimbulvetr nahoře, Světlo pod ním, po adventu zmizí; štítek se 1. 1. přepne', () => {
  const d = filled();
  assert.equal(S.resolve(d, '2026-12-17').gifts[0].id, 'svetlo-na-prahu');
  assert.ok(!page(d, '2026-12-17').includes('fimbulvetr'));
  const r18 = S.resolve(d, '2026-12-18');
  assert.deepEqual(r18.gifts.map(o => o.id), ['fimbulvetr', 'svetlo-na-prahu']);
  assert.deepEqual(r18.gifts[0].label, {cs: 'Přednostní přístup', en: 'Early access'});
  assert.match(html(d, '2026-12-18'), /Přednostní přístup · 16 €\+/);
  assert.deepEqual(S.resolve(d, '2026-12-26').gifts.map(o => o.id), ['fimbulvetr']);
  assert.deepEqual(S.resolve(d, '2027-01-01').gifts[0].label, {cs: 'Sběratelská edice', en: 'Collector’s edition'});
  assert.match(html(d, '2027-01-01', 'en'), /Collector’s edition · 16 €\+/);
});

test('Amazon: alba podle enabled a active_from, celá sekce vypínatelná', () => {
  const d = filled();
  assert.deepEqual(S.resolve(d, '2026-12-17').amazon.map(o => o.id), ['aesir-en', 'muspellheimr']);
  assert.deepEqual(S.resolve(d, '2026-12-18').amazon.map(o => o.id), ['aesir-en', 'muspellheimr', 'vanaheimr-en']);
  d.amazon.enabled = false;
  assert.deepEqual(S.resolve(d, '2026-12-18').amazon, []);
  assert.doesNotMatch(page(d, '2026-12-18'), /amazon\.com/);
});

test('evergreen nastoupí jen mimo sezónní okno', () => {
  const d = filled();
  Object.assign(d.gifts.evergreen_fallback, {enabled: true, labels: [{cs: 'Dárek', en: 'Gift'}], title: {cs: 'Dárek', en: 'Gift'},
    cta: {cs: 'Stáhnout', en: 'Download'}, url: 'https://draugskald.gumroad.com/l/darek'});
  assert.ok(!S.resolve(d, '2026-12-20').gifts.some(o => o.id === 'evergreen'));
  assert.deepEqual(S.resolve(d, '2026-12-26').gifts.map(o => o.id), ['fimbulvetr', 'evergreen']);
  d.gifts.items[0].enabled = false;
  assert.equal(S.resolve(d, '2026-12-26').gifts[0].id, 'evergreen');
  d.gifts.evergreen_fallback.enabled = false;
  assert.equal(S.resolve(d, '2026-12-26').gifts.length, 0);
  assert.doesNotMatch(html(d, '2026-12-26'), /id="featured"/);
});

test('merch skrytý, po zapnutí jeden blok', () => {
  assert.equal(S.resolve(data, '2026-12-09').merch, null);
  const d = filled();
  Object.assign(d.merch, {enabled: true, url: 'https://draugskald.fourthwall.com/'});
  assert.match(html(d, '2026-12-09'), /id="merch"[\s\S]*fourthwall\.com/);
});

test('pevné pořadí bloků a žádné sociální sítě', () => {
  const d = filled();
  Object.assign(d.merch, {enabled: true, url: 'https://draugskald.fourthwall.com/'});
  for (const lang of S.LANGS) {
    const s = html(d, '2026-12-20', lang);
    const order = ['<header', 'id="featured"', 'id="own"', 'id="merch"', 'id="listen"', '<footer'].map(x => s.indexOf(x));
    assert.ok(order.every((x, i) => x >= 0 && (i === 0 || x > order[i - 1])), lang + ' ' + order);
    assert.doesNotMatch(s, /facebook\.com|instagram\.com|tiktok\.com|youtube\.com|youtu\.be/i);
    assert.match(s, /open\.spotify\.com[\s\S]*music\.apple\.com/);
  }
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
  assert.ok(files.includes('svetlo.webp') && files.includes('aesir.webp'));
  assert.ok(!files.includes('midgardr.webp'));
  assert.ok(fs.existsSync(path.join(out, 'index.html')) && fs.existsSync(path.join(out, '.nojekyll')));
  fs.rmSync(out, {recursive: true, force: true});
});
