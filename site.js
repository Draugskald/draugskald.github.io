'use strict';
// Logika rozcestníku sdílená buildem (Node) a prohlížečem. Obsah je jen v data/site.yaml.
(function () {
const LANGS = ['cs', 'en'];
const SOCIAL = /(^|\.)(facebook\.com|fb\.com|instagram\.com|tiktok\.com|youtube\.com|youtu\.be|linktr\.ee)(\/|$)/i;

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
  const card = o => ({...pick(o, ['id', 'price', 'title', 'description', 'cta', 'cover', 'url']), label: label(o, today), until: window_(o, today).until});
  const g = data.gifts || {};
  const live = (g.items || []).filter(o => isLive(o, today));
  const seasonal = live.some(o => o.season);
  if (!seasonal && isLive(g.evergreen_fallback, today)) live.push(g.evergreen_fallback);
  live.sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0));
  const amazon = data.amazon?.enabled ? (data.amazon.albums || []).filter(o => isLive(o, today)) : [];
  return {
    day: today,
    site: data.site,
    texts: {...data.texts, ai_disclaimer: data.footer.ai_disclaimer},
    gifts: live.map(card),
    amazon: amazon.map(o => ({...pick(o, ['id', 'title', 'description', 'cover', 'url']), until: window_(o, today).until})),
    merch: isLive(data.merch, today) ? {...pick(data.merch, ['id', 'title', 'description', 'url']), until: window_(data.merch, today).until} : null,
    listen: data.listen || []
  };
}

// Položky s hodnotou TODO, které by jinak šly na stránku (pro varování v buildu).
function pending(data) {
  const all = [...(data.gifts?.items || []), data.gifts?.evergreen_fallback, ...(data.amazon?.albums || []), data.merch];
  return all.filter(o => o && o.enabled === true && hasTodo(o))
    .map(o => `${o.id}${o.active_from ? ' (od ' + o.active_from + ')' : ''}: ` +
      Object.entries(o).filter(([, v]) => hasTodo(v)).map(([k]) => k).join(', '));
}

const arrow = '<span aria-hidden="true">↗</span>';

function render(pub, today, lang) {
  const t = k => esc(typeof pub.texts[k] === 'object' ? pub.texts[k][lang] : pub.texts[k]);
  const loc = v => esc(v && typeof v === 'object' ? v[lang] : v);
  const current = o => !o.until || today <= o.until;   // pojistka v prohlížeči, kdyby se denní build zpozdil
  const gifts = pub.gifts.filter(current), amazon = pub.amazon.filter(current);
  const merch = pub.merch && current(pub.merch) ? pub.merch : null;
  const cover = o => o.cover ? `<img class="cover" width="480" height="480" src="${esc(o.cover)}" alt="">` : '';
  const gift = (o, hero) => {
    const eyebrow = [o.label && loc(o.label), o.price && esc(o.price)].filter(Boolean).join(' · ');
    return `<article class="offer${o.cover ? ' with-cover' : ''}${hero ? ' hero' : ''}" data-offer="${esc(o.id)}"><div>` +
      (eyebrow ? `<p class="eyebrow">${eyebrow}</p>` : '') + `<h3>${loc(o.title)}</h3>` +
      (o.description ? `<p class="body">${loc(o.description)}</p>` : '') +
      `<a class="button primary" href="${esc(o.url)}">${loc(o.cta)}${arrow}</a></div>${cover(o)}</article>`;
  };
  const [hero, ...rest] = gifts;
  const nav = LANGS.map(l => `<a href="?lang=${l}" lang="${l}" data-lang="${l}"${l === lang ? ' aria-current="true"' : ''}>${l === 'cs' ? 'CZ' : 'EN'}</a>`).join('');
  return `<header><nav class="language" aria-label="Language">${nav}</nav>` +
    `<h1><img src="${esc(pub.site.wordmark)}" width="270" height="62" alt="Draugskald"></h1><p>${t('tagline')}</p></header>` +
    (hero ? `<section aria-labelledby="featured"><h2 id="featured">${t('featured')}</h2>${gift(hero, true)}</section>` : '') +
    (rest.length || amazon.length ? `<section aria-labelledby="own"><h2 id="own">${t('own')}</h2>` +
      (rest.length ? `<h3 class="subheading">${t('gifts')}</h3><div class="stack">${rest.map(o => gift(o, false)).join('')}</div>` : '') +
      (amazon.length ? `<h3 class="subheading">${t('amazon')}</h3><div class="stack">` + amazon.map(o =>
        `<a class="purchase" href="${esc(o.url)}" data-album="${esc(o.id)}">${cover(o)}<span><strong>${loc(o.title)}</strong>` +
        (o.description ? `<small>${loc(o.description)}</small>` : '') + `<span class="album-action">${t('amazon_cta')}</span></span>${arrow}</a>`).join('') + '</div>' : '') +
      '</section>' : '') +
    (merch ? `<section aria-labelledby="merch"><h2 id="merch">${t('merch')}</h2><article class="offer" data-offer="merch"><div>` +
      (merch.title ? `<h3>${loc(merch.title)}</h3>` : '') + (merch.description ? `<p class="body">${loc(merch.description)}</p>` : '') +
      `<a class="button primary" href="${esc(merch.url)}">${t('merch_cta')}${arrow}</a></div></article></section>` : '') +
    `<section class="listening" aria-labelledby="listen"><h2 id="listen">${t('listen')}</h2><div>` +
      pub.listen.map(o => `<a class="quiet" href="${esc(o.url)}">${esc(o.title)}${arrow}</a>`).join('') + '</div></section>' +
    `<footer>${pub.site.monogram ? `<img src="${esc(pub.site.monogram)}" width="80" height="36" alt="">` : ''}<p>${t('ai_disclaimer')}</p></footer>`;
}

if (typeof module !== 'undefined') module.exports = {LANGS, SOCIAL, day, adventStart, language, isTodo, hasTodo, window_, isLive, label, resolve, pending, render};
if (typeof document !== 'undefined') {
  const pub = JSON.parse(document.getElementById('site-data').textContent);
  const main = document.querySelector('main');
  const zone = 'Europe/Prague';
  const saved = () => { try { return localStorage.getItem('ds-language'); } catch { return null; } };
  const asked = new URL(location.href).searchParams.get('lang');
  let chosen = LANGS.includes(asked) ? asked : LANGS.includes(saved()) ? saved() : language(navigator.language);
  const paint = () => {
    document.documentElement.lang = chosen;
    const d = document.querySelector('meta[name=description]');
    if (d) d.content = pub.texts.tagline[chosen];
    main.innerHTML = render(pub, day(new Date(), zone), chosen);
  };
  if (chosen !== 'cs' || day(new Date(), zone) !== pub.day) paint();
  main.addEventListener('click', e => {
    const a = e.target.closest('a[data-lang]');
    if (!a || e.button !== 0 || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault();
    chosen = a.dataset.lang;
    try { localStorage.setItem('ds-language', chosen); } catch {}
    const url = new URL(location.href); url.searchParams.set('lang', chosen); history.replaceState(null, '', url);
    paint();
    main.querySelector(`[data-lang="${chosen}"]`).focus();
  });
}
})();
