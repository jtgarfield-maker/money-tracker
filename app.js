'use strict';

/* ---------- defaults ---------- */
const PERSONAL_SPEND = [
  { n: 'Rent/Housing', need: true }, { n: 'Food', need: true }, { n: 'Transport', need: true },
  { n: 'Bills', need: true }, { n: 'Subscriptions', need: false }, { n: 'Going out', need: false },
  { n: 'Shopping', need: false }, { n: 'Other', need: false },
];
const PERSONAL_INCOME = ['Wages', 'Side income', 'Gifts', 'Other'];
const BUSINESS_SPEND = ['Materials', 'Tools/Equipment', 'Fuel', 'Marketing', 'Software', 'Insurance', 'Other']
  .map(n => ({ n, need: true }));
const BUSINESS_INCOME = ['Sales/Jobs', 'Other'];

const KEYWORDS = [
  [/rent|mortgage|landlord|letting/i, 'Rent/Housing'],
  [/tesco|sainsbury|asda|aldi|lidl|morrisons|waitrose|co-?op|walmart|kroger|grocer|supermarket|mcdonald|kfc|burger|pizza|deliveroo|just eat|uber ?eats|doordash|greggs|cafe|coffee|starbucks|costa/i, 'Food'],
  [/\bshell\b|\bbp\b|esso|texaco|petrol|fuel|uber(?! ?eats)|lyft|\btfl\b|train|\brail|\bbus\b|parking/i, 'Transport'],
  [/electric|energy|water|council tax|gas bill|broadband|virgin media|vodafone|\bee\b|\bo2\b|\bthree\b|verizon|at&t|insurance/i, 'Bills'],
  [/netflix|spotify|disney|prime video|apple\.com|youtube|patreon|subscription|gym/i, 'Subscriptions'],
  [/\bpub\b|\bbar\b|\bclub\b|cinema|ticket|bowling/i, 'Going out'],
  [/amazon|ebay|argos|primark|asos|zara|h&m|shop/i, 'Shopping'],
  [/salary|wages|payroll|pay ?slip/i, 'Wages'],
  [/screwfix|toolstation|wickes|b&q|home depot|travis perkins|builders/i, 'Materials'],
  [/facebook ads|meta ads|google ads|marketing/i, 'Marketing'],
];

const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

function guessCurrency() {
  const lang = navigator.language || 'en-US';
  const map = { 'en-GB': 'GBP', 'en-IE': 'EUR', 'en-AU': 'AUD', 'en-CA': 'CAD', 'en-NZ': 'NZD', 'en-IN': 'INR' };
  if (map[lang]) return map[lang];
  if (/^(de|fr|es|it|nl|pt|fi|el)/.test(lang)) return 'EUR';
  return 'USD';
}

function newProfile(name, kind) {
  return {
    id: uid(), name, kind, goal: 0,
    spend: kind === 'business' ? BUSINESS_SPEND.map(c => ({ ...c })) : PERSONAL_SPEND.map(c => ({ ...c })),
    income: kind === 'business' ? [...BUSINESS_INCOME] : [...PERSONAL_INCOME],
  };
}

/* ---------- state ---------- */
const KEY = 'ledger.v1';
let state = load();
const ui = { tab: 'overview', month: monthKey(new Date()) };

function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s && s.profiles && s.profiles.length) return s;
  } catch (e) { /* fall through to a fresh start */ }
  const p = newProfile('Personal', 'personal');
  return { currency: guessCurrency(), profiles: [p], active: p.id, entries: [], hintDismissed: false };
}
function save() { localStorage.setItem(KEY, JSON.stringify(state)); }

const profile = () => state.profiles.find(p => p.id === state.active) || state.profiles[0];

/* ---------- helpers ---------- */
function monthKey(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); }
function shiftMonth(key, by) {
  const [y, m] = key.split('-').map(Number);
  return monthKey(new Date(y, m - 1 + by, 1));
}
function monthName(key, opts = { month: 'long', year: 'numeric' }) {
  const [y, m] = key.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString(undefined, opts);
}
function money(v, sign = false) {
  const f = new Intl.NumberFormat(undefined, { style: 'currency', currency: state.currency });
  const s = f.format(Math.abs(v));
  if (!sign) return s;
  return (v > 0 ? '+' : v < 0 ? '−' : '') + s;
}
function currencySymbol() {
  return new Intl.NumberFormat(undefined, { style: 'currency', currency: state.currency })
    .formatToParts(0).find(p => p.type === 'currency').value;
}
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const today = () => new Date().toISOString().slice(0, 10);

function entriesFor(pid, month) {
  return state.entries.filter(e => e.pid === pid && (!month || e.date.slice(0, 7) === month))
    .sort((a, b) => b.date.localeCompare(a.date));
}
function totals(list) {
  let inc = 0, out = 0;
  for (const e of list) e.type === 'in' ? inc += e.amount : out += e.amount;
  return { inc, out, net: inc - out };
}
function byCategory(list) {
  const m = {};
  for (const e of list) m[e.cat] = (m[e.cat] || 0) + e.amount;
  return Object.entries(m).sort((a, b) => b[1] - a[1]);
}

function toast(msg) {
  const t = document.createElement('div');
  t.className = 'toast'; t.textContent = msg; t.setAttribute('role', 'status');
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 2200);
}

/* ---------- jars ---------- */
const CAT_COLORS = ['#3B5BA5', '#E07A3F', '#3FA796', '#7D5BA6', '#E86A92', '#D64545', '#7FB2E5', '#B58A5A', '#5C8A3A', '#C2549B'];
const KEPT = '#FFD84D';
const INCOME = '#F4B400';
function catColor(p, name) {
  if (name === 'Other') return '#9AA5B1';
  const i = p.spend.findIndex(c => c.n === name);
  return CAT_COLORS[(i < 0 ? name.length : i) % CAT_COLORS.length];
}

const JAR_BODY = 'M50 40H150Q160 40 160 52V58Q180 66 180 92V210Q180 240 150 240H50Q20 240 20 210V92Q20 66 40 58V52Q40 40 50 40Z';
const FILL_TOP = 72, FILL_BOTTOM = 240, FILL_H = FILL_BOTTOM - FILL_TOP;
let jarSeq = 0;

// layers: [{v, color}] bottom first. capacity: value of a full jar.
function jarSVG({ layers, capacity, over = false, target = null, animate = false, label = '' }) {
  const id = 'jar' + (++jarSeq);
  let y = FILL_BOTTOM, rects = '', delay = 0;
  const total = layers.reduce((a, l) => a + l.v, 0);
  const scale = capacity > 0 ? FILL_H / Math.max(capacity, total) : 0;
  layers.forEach((l, i) => {
    const h = l.v * scale;
    if (h <= 0) return;
    y -= h;
    const top = i === layers.length - 1;
    const anim = animate ? ` class="pour" style="animation-delay:${delay}ms"` : '';
    rects += `<g${anim}><rect x="0" y="${y.toFixed(1)}" width="200" height="${(h + 1).toFixed(1)}" fill="${l.color}"/>` +
      (top ? `<path d="M0 ${y.toFixed(1)}q25 -5 50 0t50 0t50 0t50 0v6H0z" fill="${l.color}"/>` : '') + '</g>';
    delay += 90;
  });
  const tline = target != null
    ? `<line x1="14" x2="186" y1="${FILL_BOTTOM - FILL_H * target}" y2="${FILL_BOTTOM - FILL_H * target}" stroke="#1B2A3A" stroke-width="3" stroke-dasharray="8 6"/>` : '';
  const drips = over ? `<path class="drip" d="M162 44c10 4 14 14 14 26 0 8-4 12-8 12s-8-4-8-12c0-8 2-16 2-26z" fill="#D64545"/>
    <path class="drip" d="M38 44c-8 6-10 14-10 22 0 6 3 9 6 9s6-3 6-9c0-6-1-14-2-22z" fill="#D64545" style="animation-delay:.4s"/>` : '';
  return `<svg class="jar${over ? ' over' : ''}" viewBox="0 0 200 250" role="img" aria-label="${esc(label)}">
    <defs><clipPath id="${id}"><path d="${JAR_BODY}"/></clipPath></defs>
    <path d="${JAR_BODY}" fill="rgba(255,255,255,.55)"/>
    <g clip-path="url(#${id})">${rects}${tline}</g>
    <path d="M36 104V196" stroke="#fff" stroke-width="7" stroke-linecap="round" opacity=".55"/>
    <path d="${JAR_BODY}" fill="none" stroke="${over ? '#D64545' : '#1B2A3A'}" stroke-width="4"/>
    <rect x="44" y="6" width="112" height="30" rx="8" fill="#C9A45C" stroke="#1B2A3A" stroke-width="4"/>
    <path d="M60 14V28M76 14V28M92 14V28M108 14V28M124 14V28M140 14V28" stroke="#1B2A3A" stroke-width="2" opacity=".35"/>
    ${drips}</svg>`;
}

/* ---------- render ---------- */
function render() {
  const p = profile();
  const pages = state.profiles.map(x =>
    `<button role="tab" aria-selected="${x.id === p.id}" data-pid="${x.id}">${esc(x.name)}</button>`).join('');
  document.getElementById('profiles').innerHTML = pages +
    (state.profiles.some(x => x.kind === 'business') ? '' : '<button class="add-page" data-addpage>+ Business</button>');

  document.getElementById('monthLabel').textContent = monthName(ui.month);
  document.getElementById('nextMonth').disabled = ui.month >= monthKey(new Date());

  const list = entriesFor(p.id, ui.month);
  const t = totals(list);
  const prev = totals(entriesFor(p.id, shiftMonth(ui.month, -1)));
  const key = p.id + ui.month + list.length;
  const animate = ui.lastJar !== key && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  ui.lastJar = key;
  renderHero(p, list, t, prev, animate);

  const typed = state.entries.filter(e => e.pid === p.id && !e.imported).length;
  document.getElementById('importHint').hidden = state.hintDismissed || typed < 3;

  document.querySelectorAll('.tabs button').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === ui.tab));
  const view = document.getElementById('view');
  view.innerHTML = ui.tab === 'overview' ? overview(p, list, t) : typeView(p, list, ui.tab);
}

function renderHero(p, list, t, prev, animate) {
  const hero = document.getElementById('hero');
  const spend = byCategory(list.filter(e => e.type === 'out')).reverse(); // biggest settles at the bottom
  const bottomFirst = spend.slice().reverse();
  const down = t.net < 0;
  hero.classList.toggle('down', down);

  let headline, sub;
  const last = monthName(shiftMonth(ui.month, -1), { month: 'long' });
  const vsLast = (prev.inc || prev.out) && list.length
    ? (t.net === prev.net ? ` Same as ${last}.` : ` ${money(Math.abs(t.net - prev.net))} ${t.net > prev.net ? 'better' : 'worse'} than ${last}.`) : '';
  if (!list.length) { headline = 'Your jar is empty'; sub = 'Add the money that comes in, then what goes out, and watch it fill.'; }
  else if (!t.inc) { headline = `${money(t.out)} out`; sub = 'Nothing has come in yet this month, so the jar has nothing to hold.'; }
  else if (down) { headline = `${money(-t.net)} over`; sub = `You spent more than the ${money(t.inc)} that came in.${vsLast}`; }
  else { headline = `You kept ${money(t.net)}`; sub = `of the ${money(t.inc)} that came in.${vsLast}`; }

  const layers = bottomFirst.map(([n, v]) => ({ v, color: catColor(p, n) }));
  if (t.net > 0) layers.push({ v: t.net, color: KEPT });
  const legend = [];
  if (t.net > 0) legend.push(`<li class="kept"><span class="sw" style="background:${KEPT}"></span><span class="nm">Kept</span><span class="num">${money(t.net)}</span></li>`);
  for (const [n, v] of spend) legend.push(
    `<li><span class="sw" style="background:${catColor(p, n)}"></span><span class="nm">${esc(n)}</span><span class="num">${money(v)}</span></li>`);

  hero.innerHTML = `
    <h2 class="headline num">${headline}</h2>
    <p class="hero-sub">${sub}</p>
    <div class="shelf-row">
      <div class="hero-jar">${jarSVG({ layers, capacity: Math.max(t.inc, t.out), over: down, animate,
        label: `Money in ${money(t.inc)}, money out ${money(t.out)}` })}</div>
      ${legend.length ? `<ul class="jar-legend">${legend.join('')}</ul>` : ''}
    </div>
    <div class="shelf"></div>
    <div class="inout num"><span>In <strong>${money(t.inc)}</strong></span><span>Out <strong>${money(t.out)}</strong></span></div>`;
}

function barList(rows, colorOf) {
  const max = rows.length ? rows[0][1] : 1;
  return `<ul class="bars">${rows.map(([n, v]) => `
    <li><div class="row"><span><span class="sw" style="background:${colorOf(n)}"></span>${esc(n)}</span><span class="num">${money(v)}</span></div>
    <div class="track"><div class="fill" style="width:${(v / max) * 100}%;background:${colorOf(n)}"></div></div></li>`).join('')}</ul>`;
}

function entryList(p, list, limit) {
  const shown = limit ? list.slice(0, limit) : list;
  if (!shown.length) return '<p class="empty">No entries yet.</p>';
  return `<ul class="entries">${shown.map(e => `
    <li><button data-edit="${e.id}">
      <span class="sw" style="background:${e.type === 'in' ? INCOME : catColor(p, e.cat)}"></span>
      <span class="what"><span class="cat">${esc(e.cat)}</span>
        <span class="note">${esc(new Date(e.date + 'T12:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short' }))}${e.note ? ', ' + esc(e.note) : ''}</span></span>
      <span class="amt num ${e.type}">${e.type === 'in' ? '+' : '−'}${money(e.amount)}</span>
    </button></li>`).join('')}</ul>`;
}

// A row of small jars on one shelf, with their labels underneath.
// jars: [{name, fill (0-1, can go over), target, color, line1, line2, bad, spill}]
function shelfOfJars(jars) {
  return `<div class="jars3">${jars.map(j => `<div class="mini">${jarSVG({
      layers: [{ v: Math.min(j.fill, 1), color: j.color }], capacity: 1, target: j.target,
      over: !!j.spill && j.fill > 1, label: `${j.name}: ${j.line1}, ${j.line2}` })}</div>`).join('')}</div>
    <div class="shelf"></div>
    <div class="jars3 caps">${jars.map(j => `<p><strong>${j.name}</strong>
      <span class="num${j.bad ? ' bad' : ''}">${j.line1}</span><span class="num">${j.line2}</span></p>`).join('')}</div>`;
}

function overview(p, list, t) {
  let html = p.kind === 'business' ? businessSplit(t) : personalSplit(p, list, t);

  const allNet = totals(entriesFor(p.id)).net;
  if (p.goal > 0) {
    const frac = Math.max(0, allNet) / p.goal;
    html += `<section class="block"><h2>Savings jar</h2>
      <div class="goal">
        <div class="mini">${jarSVG({ layers: [{ v: Math.min(frac, 1), color: KEPT }], capacity: 1, label: `Saved ${Math.round(frac * 100)}% of goal` })}</div>
        <div><p class="big num">${money(Math.max(0, allNet))}</p>
        <p class="muted">saved of your ${money(p.goal)} goal (${Math.min(100, Math.round(frac * 100))}%). Everything you've kept on this page counts.</p>
        <button class="link" data-goal>Change goal</button></div>
      </div><div class="shelf"></div></section>`;
  } else {
    html += `<section class="block"><h2>Savings jar</h2>
      <p class="muted">Pick an amount to save up for and your leftover money will fill this jar.</p>
      <button class="link" data-goal>Set a goal</button></section>`;
  }
  html += `<section class="block"><h2>Latest</h2><div class="sheet-card">${entryList(p, list, 5)}</div></section>`;
  return html;
}

function personalSplit(p, list, t) {
  if (!t.inc) return `<section class="block"><h2>Three jars</h2>
    <p class="muted">Add what came in this month and you'll see how the 50/30/20 rule would split it.</p></section>`;
  const needSet = new Set(p.spend.filter(c => c.need).map(c => c.n));
  let needs = 0, wants = 0;
  for (const e of list) if (e.type === 'out') needSet.has(e.cat) ? needs += e.amount : wants += e.amount;
  const kept = Math.max(0, t.net);
  const T = .7; // the dashed line sits at 70% of each jar
  const jar = (name, share, actual, color, isSavings) => {
    const target = t.inc * share;
    return { name, fill: (actual / target) * T, target: T, color, line1: money(actual), line2: `aim ${money(target)}`,
      bad: isSavings ? actual < target : actual > target, spill: !isSavings };
  };
  return `<section class="block"><h2>Three jars</h2>
    <p class="muted">The 50/30/20 rule splits what came in: half for needs, under a third for wants, a fifth saved. The dashed line is the aim.</p>
    ${shelfOfJars([jar('Needs', .5, needs, '#3B5BA5', false), jar('Wants', .3, wants, '#E86A92', false), jar('Saved', .2, kept, KEPT, true)])}
    <p class="fine">General guidance, not personal financial advice.</p></section>`;
}

function businessSplit(t) {
  if (t.net <= 0) return `<section class="block"><h2>Three jars</h2>
    <p class="muted">Once the business makes a profit this month, you'll see a suggested way to split it here.</p></section>`;
  const rows = [['Tax', .3, '#7D5BA6'], ['Pay you', .5, KEPT], ['Business', .2, '#3FA796']];
  return `<section class="block"><h2>Three jars</h2>
    <p class="muted">A common way to split ${money(t.net)} of profit: some put aside for tax, most paid to you, the rest kept in the business.</p>
    ${shelfOfJars(rows.map(([n, s, c]) => ({ name: n, fill: s / .5 * .85, target: null, color: c, line1: money(t.net * s), line2: `${s * 100}%` })))}
    <p class="fine">General guidance, not personal financial advice. How much tax you owe depends on where you live, so check with an accountant.</p></section>`;
}

function typeView(p, list, type) {
  const sub = list.filter(e => e.type === type);
  const total = sub.reduce((a, e) => a + e.amount, 0);
  const word = type === 'in' ? 'Income' : 'Spending';
  const colorOf = type === 'in' ? () => INCOME : n => catColor(p, n);
  return `<section class="block"><h2>${word} in ${monthName(ui.month, { month: 'long' })}</h2>
      <p class="big num">${money(total)}</p>
      ${sub.length ? barList(byCategory(sub), colorOf) : `<p class="muted">No ${word.toLowerCase()} logged this month.</p>`}</section>
    <section class="block"><h2>All ${word.toLowerCase()}</h2><div class="sheet-card">${entryList(p, sub)}</div></section>`;
}

/* ---------- sheets ---------- */
const sheet = document.getElementById('sheet');
const sheetBody = document.getElementById('sheetBody');
function openSheet(html, bind) {
  sheetBody.innerHTML = html;
  if (!sheet.open) sheet.showModal();
  bind && bind(sheetBody);
}
function closeSheet() { sheet.close(); render(); }
sheet.addEventListener('click', e => { if (e.target === sheet) sheet.close(); });

function entrySheet(existing) {
  const p = profile();
  const d = existing ? { ...existing } : { type: 'out', amount: '', cat: '', note: '', date: today() };
  const draw = () => {
    const cats = d.type === 'in' ? p.income : p.spend.map(c => c.n);
    if (!cats.includes(d.cat)) d.cat = '';
    openSheet(`
      <h2>${existing ? 'Edit entry' : 'Add entry'}</h2>
      <div class="seg" role="group" aria-label="Type">
        <button data-type="out" aria-pressed="${d.type === 'out'}">Spending</button>
        <button data-type="in" aria-pressed="${d.type === 'in'}">Income</button>
      </div>
      <div class="amount-field"><span>${esc(currencySymbol())}</span>
        <input id="amt" inputmode="decimal" placeholder="0.00" aria-label="Amount" value="${d.amount}"></div>
      <div class="field" style="font-size:13px;color:var(--muted)">Category</div>
      <div class="chips">${cats.map(c => `<button data-cat="${esc(c)}" aria-pressed="${c === d.cat}">${esc(c)}</button>`).join('')}
        <button class="new" data-newcat>+ New</button></div>
      <div class="row2">
        <label class="field">Date<input type="date" id="date" value="${d.date}" max="${today()}"></label>
        <label class="field">Note (optional)<input id="note" value="${esc(d.note)}" placeholder="e.g. Tesco"></label>
      </div>
      <button class="btn" id="saveEntry">${existing ? 'Save changes' : 'Add entry'}</button>
      ${existing ? '<button class="btn danger" id="delEntry">Delete entry</button>' : ''}
    `, root => {
      const amt = root.querySelector('#amt');
      const sync = () => {
        d.amount = amt.value; d.note = root.querySelector('#note').value; d.date = root.querySelector('#date').value;
      };
      if (!existing) setTimeout(() => amt.focus(), 50);
      root.querySelectorAll('[data-type]').forEach(b => b.onclick = () => { sync(); d.type = b.dataset.type; draw(); });
      root.querySelectorAll('[data-cat]').forEach(b => b.onclick = () => { sync(); d.cat = b.dataset.cat; draw(); });
      root.querySelector('[data-newcat]').onclick = () => {
        sync();
        const name = (prompt('Name the new category') || '').trim();
        if (!name) return;
        if (d.type === 'in') { if (!p.income.includes(name)) p.income.push(name); }
        else if (!p.spend.some(c => c.n === name)) {
          const need = p.kind === 'business' ? true : confirm(`Is "${name}" a need (like rent or bills)?\nOK = need, Cancel = want`);
          p.spend.push({ n: name, need });
        }
        d.cat = name; save(); draw();
      };
      root.querySelector('#saveEntry').onclick = () => {
        sync();
        const amount = Math.round(parseFloat(String(d.amount).replace(/[^0-9.]/g, '')) * 100) / 100;
        if (!amount || amount <= 0) { toast('Enter an amount above zero'); amt.focus(); return; }
        if (!d.cat) { toast('Pick a category'); return; }
        const rec = { id: existing ? existing.id : uid(), pid: p.id, type: d.type, amount, cat: d.cat, note: d.note.trim(), date: d.date || today() };
        if (existing) state.entries[state.entries.findIndex(e => e.id === existing.id)] = { ...existing, ...rec };
        else state.entries.push(rec);
        save(); ui.month = rec.date.slice(0, 7); closeSheet();
        toast(existing ? 'Changes saved' : 'Entry added');
      };
      const del = root.querySelector('#delEntry');
      if (del) del.onclick = () => {
        if (!confirm('Delete this entry? This can\'t be undone.')) return;
        state.entries = state.entries.filter(e => e.id !== existing.id);
        save(); closeSheet(); toast('Entry deleted');
      };
    });
  };
  draw();
}

function goalSheet() {
  const p = profile();
  openSheet(`<h2>Savings goal</h2>
    <p class="muted">How much do you want to have kept on your ${esc(p.name)} page?</p>
    <div class="amount-field"><span>${esc(currencySymbol())}</span>
      <input id="goal" inputmode="decimal" placeholder="0.00" aria-label="Goal amount" value="${p.goal || ''}"></div>
    <button class="btn" id="saveGoal">Save goal</button>
    ${p.goal ? '<button class="btn danger" id="clearGoal">Remove goal</button>' : ''}`, root => {
    root.querySelector('#saveGoal').onclick = () => {
      const v = parseFloat(root.querySelector('#goal').value.replace(/[^0-9.]/g, ''));
      if (!v || v <= 0) { toast('Enter a goal above zero'); return; }
      p.goal = v; save(); closeSheet(); toast('Goal saved');
    };
    const c = root.querySelector('#clearGoal');
    if (c) c.onclick = () => { p.goal = 0; save(); closeSheet(); toast('Goal removed'); };
  });
}

function addBusinessSheet() {
  openSheet(`<h2>Add a business page</h2>
    <p class="muted">Keep your business money apart from your personal money. Each page has its own totals and categories.</p>
    <label class="field">Business name<input id="bname" placeholder="e.g. Smith Plumbing"></label>
    <button class="btn" id="mk">Add page</button>`, root => {
    root.querySelector('#bname').focus();
    root.querySelector('#mk').onclick = () => {
      const name = root.querySelector('#bname').value.trim() || 'Business';
      const p = newProfile(name, 'business');
      state.profiles.push(p); state.active = p.id; save(); closeSheet(); toast('Page added');
    };
  });
}

function settingsSheet() {
  const p = profile();
  const currencies = ['GBP', 'USD', 'EUR', 'CAD', 'AUD', 'NZD', 'INR', 'ZAR'];
  openSheet(`<h2>Settings</h2>
    <label class="field">Currency<select id="cur">${currencies.map(c => `<option ${c === state.currency ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
    <button class="btn secondary" id="imp">Import from bank</button>
    <button class="btn secondary" id="exp">Download a backup (CSV)</button>
    ${p.kind === 'business' ? '<button class="btn danger" id="rmPage">Delete this business page</button>' : ''}
    <button class="btn danger" id="wipe">Delete all data</button>
    <p class="fine">Everything stays on this device. Nothing is sent anywhere.</p>`, root => {
    root.querySelector('#cur').onchange = e => { state.currency = e.target.value; save(); render(); };
    root.querySelector('#imp').onclick = importSheet;
    root.querySelector('#exp').onclick = exportCsv;
    const rm = root.querySelector('#rmPage');
    if (rm) rm.onclick = () => {
      if (!confirm(`Delete the ${p.name} page and all its entries? This can't be undone.`)) return;
      state.entries = state.entries.filter(e => e.pid !== p.id);
      state.profiles = state.profiles.filter(x => x.id !== p.id);
      state.active = state.profiles[0].id; save(); closeSheet(); toast('Page deleted');
    };
    root.querySelector('#wipe').onclick = () => {
      if (!confirm('Delete every entry and page? This can\'t be undone.')) return;
      localStorage.removeItem(KEY); state = load(); closeSheet(); toast('All data deleted');
    };
  });
}

/* ---------- bank import ---------- */
function parseCsv(text) {
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      if (row.some(x => x.trim())) rows.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell); if (row.some(x => x.trim())) rows.push(row);
  return rows;
}

function toNumber(s) {
  if (s == null) return NaN;
  let t = String(s).trim();
  const neg = /^\(.*\)$/.test(t) || /^-/.test(t) || /-$/.test(t);
  t = t.replace(/[^0-9.]/g, '');
  const n = parseFloat(t);
  return isNaN(n) ? NaN : neg ? -n : n;
}

function readBankRows(rows) {
  const head = rows[0].map(h => h.toLowerCase().trim());
  const find = re => head.findIndex(h => re.test(h));
  const iDate = find(/date/);
  const iDesc = find(/desc|detail|narrative|payee|merchant|name|reference|memo|transaction/);
  const iAmt = find(/^amount|amount$|value/);
  const iOut = find(/debit|paid out|money out|withdraw/);
  const iIn = find(/credit|paid in|money in|deposit/);
  if (iDate < 0 || (iAmt < 0 && iOut < 0 && iIn < 0)) return null;

  const body = rows.slice(1);
  // dd/mm vs mm/dd: if any first part is over 12, it's day-first
  const slashDates = body.map(r => (r[iDate] || '').trim().match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})$/)).filter(Boolean);
  const dayFirst = slashDates.some(m => +m[1] > 12) || (!slashDates.some(m => +m[2] > 12) && !/^en-US/.test(navigator.language));

  const out = [];
  for (const r of body) {
    const raw = (r[iDate] || '').trim();
    let date;
    let m = raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) date = `${m[1]}-${m[2]}-${m[3]}`;
    else if ((m = raw.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})$/))) {
      let [, a, b, y] = m; if (y.length === 2) y = '20' + y;
      const [d, mo] = dayFirst ? [a, b] : [b, a];
      date = `${y}-${mo.padStart(2, '0')}-${d.padStart(2, '0')}`;
    } else {
      const t = Date.parse(raw); if (isNaN(t)) continue;
      date = new Date(t).toISOString().slice(0, 10);
    }
    let amount;
    if (iAmt >= 0 && r[iAmt] && r[iAmt].trim()) amount = toNumber(r[iAmt]);
    else amount = (toNumber(r[iIn]) || 0) - Math.abs(toNumber(r[iOut]) || 0);
    if (!amount || isNaN(amount)) continue;
    out.push({ date, amount, note: iDesc >= 0 ? (r[iDesc] || '').trim() : '' });
  }
  return out;
}

function guessCat(p, note, type) {
  const cats = type === 'in' ? p.income : p.spend.map(c => c.n);
  for (const [re, cat] of KEYWORDS) if (re.test(note) && cats.includes(cat)) return cat;
  if (p.kind === 'business' && type === 'out' && /\bshell\b|\bbp\b|esso|texaco|fuel|petrol/i.test(note)) return 'Fuel';
  return cats.includes('Other') ? 'Other' : cats[cats.length - 1];
}

function importSheet() {
  const p = profile();
  openSheet(`<h2>Import from your bank</h2>
    <p>Log in to your bank's website or app, find your statement, and choose <strong>Export</strong> or <strong>Download</strong> as a <strong>CSV</strong> file. Then pick that file here.</p>
    <p class="muted">Entries go onto your ${esc(p.name)} page. The app guesses a category for each one, and you can change any of them after.</p>
    <label class="btn" style="text-align:center">Choose CSV file<input type="file" id="file" accept=".csv,text/csv" hidden></label>
    <button class="btn secondary" id="cancel">Cancel</button>`, root => {
    root.querySelector('#cancel').onclick = () => sheet.close();
    root.querySelector('#file').onchange = async e => {
      const f = e.target.files[0]; if (!f) return;
      const rows = parseCsv(await f.text());
      const items = rows.length > 1 ? readBankRows(rows) : null;
      if (!items || !items.length) {
        openSheet(`<h2>That file didn't work</h2>
          <p>The app couldn't find a date and an amount column in it. Check that it's the CSV export of a statement, not a PDF, and try again.</p>
          <button class="btn" id="again">Try another file</button>`, r => r.querySelector('#again').onclick = importSheet);
        return;
      }
      const seen = new Set(state.entries.filter(x => x.pid === p.id).map(x => `${x.date}|${x.amount}|${x.type}|${x.note}`));
      const fresh = items.map(it => {
        const type = it.amount > 0 ? 'in' : 'out';
        return { id: uid(), pid: p.id, type, amount: Math.abs(it.amount), cat: guessCat(p, it.note, type), note: it.note, date: it.date, imported: true };
      }).filter(x => !seen.has(`${x.date}|${x.amount}|${x.type}|${x.note}`));
      const t = totals(fresh);
      openSheet(`<h2>Ready to import</h2>
        <p>Found <strong>${fresh.length}</strong> new ${fresh.length === 1 ? 'entry' : 'entries'}${items.length > fresh.length ? ` (${items.length - fresh.length} already in the app were skipped)` : ''}.</p>
        <ul class="settings-list"><li><span>Money in</span><strong class="num">${money(t.inc)}</strong></li>
        <li><span>Money out</span><strong class="num">${money(t.out)}</strong></li></ul>
        <button class="btn" id="go" ${fresh.length ? '' : 'disabled'}>Import ${fresh.length} ${fresh.length === 1 ? 'entry' : 'entries'}</button>
        <button class="btn secondary" id="cancel">Cancel</button>`, r => {
        r.querySelector('#cancel').onclick = () => sheet.close();
        r.querySelector('#go').onclick = () => {
          state.entries.push(...fresh); state.hintDismissed = true;
          if (fresh.length) ui.month = fresh.map(x => x.date).sort().pop().slice(0, 7);
          save(); closeSheet(); toast(`Imported ${fresh.length} ${fresh.length === 1 ? 'entry' : 'entries'}`);
        };
      });
    };
  });
}

function exportCsv() {
  const names = Object.fromEntries(state.profiles.map(p => [p.id, p.name]));
  const q = v => `"${String(v).replace(/"/g, '""')}"`;
  const lines = ['Page,Date,Type,Category,Amount,Note', ...state.entries
    .sort((a, b) => a.date.localeCompare(b.date))
    .map(e => [names[e.pid], e.date, e.type === 'in' ? 'Income' : 'Spending', e.cat, e.amount.toFixed(2), e.note].map(q).join(','))];
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv' }));
  a.download = `ledger-backup-${today()}.csv`;
  a.click();
}

/* ---------- events ---------- */
document.getElementById('profiles').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.addpage !== undefined) return addBusinessSheet();
  state.active = b.dataset.pid; save(); render();
});
document.getElementById('prevMonth').onclick = () => { ui.month = shiftMonth(ui.month, -1); render(); };
document.getElementById('nextMonth').onclick = () => { ui.month = shiftMonth(ui.month, 1); render(); };
document.querySelector('.tabs').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  ui.tab = b.dataset.tab; render();
});
document.getElementById('view').addEventListener('click', e => {
  const ed = e.target.closest('[data-edit]');
  if (ed) return entrySheet(state.entries.find(x => x.id === ed.dataset.edit));
  if (e.target.closest('[data-goal]')) goalSheet();
});
document.getElementById('addBtn').onclick = () => entrySheet();
document.getElementById('settingsBtn').onclick = settingsSheet;
document.getElementById('hintImport').onclick = importSheet;
document.getElementById('hintDismiss').onclick = () => { state.hintDismissed = true; save(); render(); };

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('sw.js');
}

render();
