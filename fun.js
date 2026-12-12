'use strict';
/* Ploink extras: the pig's voice, sounds, streaks, hats, quick-add, first-time setup and backups.
   Loaded before app.js; everything here is only called once the app is running. */

const pick = a => a[Math.floor(Math.random() * a.length)];
const FLAME = '<svg viewBox="0 0 16 20" width="13" height="16" aria-hidden="true"><path d="M8 1c1 4 6 6 6 11a6 6 0 0 1-12 0c0-3 2-4 3-6 0 2 1 3 2 3 0-3-1-5 1-8z" fill="#FF7A1A" stroke="#2A1A22" stroke-width="1.5" stroke-linejoin="round"/></svg>';

/* ---------- sounds (made on the fly, no sound files) ---------- */
const Sound = (() => {
  let ctx;
  const ac = () => {
    if (!ctx) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return null; ctx = new C(); }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  };
  const on = () => state.sound && ac();
  function tone({ type = 'sine', f0, f1 = f0, dur = .15, vol = .2, at = 0, filter }) {
    const c = ac(); const t = c.currentTime + at;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + .012);
    g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    let node = o;
    if (filter) { const fl = c.createBiquadFilter(); fl.type = 'bandpass'; fl.frequency.value = filter; fl.Q.value = 1.8; o.connect(fl); node = fl; }
    node.connect(g); g.connect(c.destination);
    o.start(t); o.stop(t + dur + .03);
  }
  return {
    unlock() { ac(); }, // phones only allow sound after the first tap
    clink(at = 0) { if (!on()) return; tone({ type: 'triangle', f0: 2400, f1: 2250, dur: .09, vol: .12, at }); tone({ f0: 3600, f1: 3450, dur: .2, vol: .07, at: at + .03 }); },
    pop(at = 0) { if (!on()) return; tone({ type: 'triangle', f0: 520, f1: 1500, dur: .1, vol: .14, at }); },
    oink(at = 0) { if (!on()) return; [0, .17].forEach(d => tone({ type: 'sawtooth', f0: 270, f1: 150, dur: .14, vol: .2, at: at + d, filter: 900 })); },
    giggle() { if (!on()) return; [0, .09, .18].forEach((d, i) => tone({ type: 'square', f0: 700 + i * 130, f1: 950 + i * 130, dur: .07, vol: .05, at: d, filter: 1500 })); },
    fanfare() { if (!on()) return; [523, 659, 784, 1047].forEach((f, i) => tone({ type: 'triangle', f0: f, dur: .2, vol: .13, at: i * .1 })); },
    sad() { if (!on()) return; [440, 392, 330].forEach((f, i) => tone({ type: 'triangle', f0: f, f1: f * .96, dur: .26, vol: .12, at: i * .18 })); },
  };
})();
const buzz = ms => { if (state.sound && navigator.vibrate) navigator.vibrate(ms); };

/* ---------- numbers that count up ---------- */
function countUp(el) {
  if (!el) return;
  const from = +el.dataset.from, to = +el.dataset.to;
  if (from === to || matchMedia('(prefers-reduced-motion: reduce)').matches) { el.textContent = money(to); return; }
  const t0 = performance.now(), dur = 800;
  const step = now => {
    const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3);
    el.textContent = money(from + (to - from) * e);
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/* ---------- streaks ---------- */
const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function recordLogDay() {
  const k = dayKey();
  if (!state.logDays.includes(k)) state.logDays = [...state.logDays, k].slice(-400);
}
function streakDays() {
  const days = new Set(state.logDays);
  const d = new Date();
  if (!days.has(dayKey(d))) d.setDate(d.getDate() - 1); // today not logged yet: the streak is still alive from yesterday
  let n = 0;
  while (days.has(dayKey(d))) { n++; d.setDate(d.getDate() - 1); }
  return n;
}

/* ---------- hats ---------- */
function anyGreatMonth() {
  const months = {};
  for (const e of state.entries) {
    const k = e.pid + e.date.slice(0, 7);
    months[k] = months[k] || { inc: 0, out: 0 };
    months[k][e.type === 'in' ? 'inc' : 'out'] += e.amount;
  }
  return Object.values(months).some(m => m.inc > 0 && (m.inc - m.out) / m.inc >= .2);
}
const HATS = {
  party:  { name: 'Party hat', how: 'Unlock it by adding your first entry', test: () => state.entries.length > 0 },
  flower: { name: 'Flower',    how: 'Unlock it by setting a savings goal', test: () => state.profiles.some(p => p.goal > 0) },
  beanie: { name: 'Beanie',    how: 'Unlock it by adding something 7 days in a row', test: () => streakDays() >= 7 },
  tophat: { name: 'Top hat',   how: 'Unlock it by keeping a fifth of a month\'s income', test: anyGreatMonth },
  crown:  { name: 'Crown',     how: 'Unlock it by reaching a savings goal', test: () => state.profiles.some(p => p.goal > 0 && totals(entriesFor(p.id)).net >= p.goal) },
};
function hatShape(id) {
  const S = 'var(--pig-ink, #2A1A22)';
  return {
    party: `<path d="M-20 0L0-48L20 0z" fill="#7B4BFF" stroke="${S}" stroke-width="3" stroke-linejoin="round"/>
      <circle cx="-6" cy="-12" r="3.5" fill="#FFD43B"/><circle cx="5" cy="-24" r="3.5" fill="#FFD43B"/><circle cx="-2" cy="-36" r="3" fill="#FFD43B"/>
      <circle cy="-50" r="6.5" fill="#FFD43B" stroke="${S}" stroke-width="3"/>`,
    flower: [0, 72, 144, 216, 288].map(a => `<circle cx="${(Math.cos(a * Math.PI / 180) * 10).toFixed(1)}" cy="${(-14 + Math.sin(a * Math.PI / 180) * 10).toFixed(1)}" r="8" fill="#FF8FB1" stroke="${S}" stroke-width="2.5"/>`).join('') +
      `<circle cy="-14" r="6.5" fill="#FFD43B" stroke="${S}" stroke-width="2.5"/>`,
    beanie: `<path d="M-26 0a26 26 0 0 1 52 0z" fill="#3FA796" stroke="${S}" stroke-width="3"/>
      <rect x="-29" y="-8" width="58" height="13" rx="6.5" fill="#2E7F6A" stroke="${S}" stroke-width="3"/>
      <circle cy="-30" r="7.5" fill="#fff" stroke="${S}" stroke-width="3"/>`,
    tophat: `<rect x="-18" y="-42" width="36" height="42" rx="4" fill="#2A1A22" stroke="${S}" stroke-width="3"/>
      <rect x="-18" y="-13" width="36" height="8" fill="#D64545"/>
      <ellipse cy="0" rx="31" ry="7" fill="#2A1A22" stroke="${S}" stroke-width="3"/>
      <path d="M-11-36v18" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".35"/>`,
    crown: `<path d="M-25 0V-27L-12-13L0-34L12-13L25-27V0z" fill="#FFD43B" stroke="${S}" stroke-width="3" stroke-linejoin="round"/>
      <circle cy="-8" r="4" fill="#D64545" stroke="${S}" stroke-width="1.5"/><circle cx="-15" cy="-6" r="3" fill="#3B5BA5"/><circle cx="15" cy="-6" r="3" fill="#3FA796"/>`,
  }[id] || '';
}
// Worn at a jaunty angle on the pig's head, beside the coin slot.
const hatSVG = id => `<g class="hat" transform="translate(72 46) rotate(-20)">${hatShape(id)}</g>`;

function wardrobeHTML() {
  return `<div class="wardrobe">${Object.entries(HATS).map(([id, h]) => {
    const got = state.unlocked.includes(id);
    return `<button data-hat="${id}" aria-pressed="${state.hat === id}" class="${got ? '' : 'locked'}" aria-label="${h.name}${got ? '' : ', locked. ' + h.how}">
      <svg viewBox="-36 -58 72 66" aria-hidden="true">${hatShape(id)}</svg><span>${got ? h.name : 'Locked'}</span></button>`;
  }).join('')}</div>
  <p class="fine" style="margin:-8px 0 14px">Tap a hat to wear it. Locked ones say how to win them.</p>`;
}

// Unlock any hats that have been earned. Celebrate each new one (after `delay` ms).
function checkUnlocks(delay = 0) {
  const fresh = Object.keys(HATS).filter(id => !state.unlocked.includes(id) && HATS[id].test());
  if (!fresh.length) return false;
  state.unlocked = [...state.unlocked, ...fresh];
  if (!state.hat) state.hat = fresh[0];
  save();
  setTimeout(() => {
    render();
    const h = HATS[fresh[0]];
    celebrate();
    say(fresh.length > 1 ? `${fresh.length} new hats! Check them out in settings.` : `Ooh, a ${h.name.toLowerCase()}! It's in settings.`, 4200);
    toast(`New hat unlocked: ${fresh.map(id => HATS[id].name).join(', ')}`);
  }, delay);
  return true;
}

/* ---------- the pig talks ---------- */
const LINES = {
  great:   ['Look at me, I\'m loaded!', 'Best. Month. Ever.', 'I could get used to this.', 'So many coins in here!'],
  ok:      ['Doing alright, aren\'t we?', 'Steady as a pig.', 'Not bad at all.', 'Keep the coins coming!'],
  worried: ['Bit tight this month...', 'I\'m feeling a bit empty.', 'Maybe skip the next treat?'],
  broke:   ['Ouch. I\'m cracked.', 'We\'re over. Next month we fix this.', 'The plaster is holding... just.'],
  asleep:  ['Zzz... feed me some coins?', 'Zzz...'],
  in:      ['Ooh, payday!', 'Ploink! Lovely.', 'Into the belly it goes!', 'Yum, coins!', 'More please!'],
  out:     ['Bye bye, coins...', 'There goes a bit of me.', 'Spend it wisely!', 'Ouch, that tickled.'],
  bigOut:  ['Whoa, that\'s a big one!', 'That really emptied me out!', 'My belly feels lighter...'],
  poke:    ['Hehe, that tickles!', 'Oink!', 'Hey! I\'m counting in here.', 'Boop!', 'Careful, I\'m fragile!', 'Shake me, I dare you.'],
};
function say(text, ms = 3600) {
  const b = document.getElementById('bubble');
  if (!b) return;
  b.textContent = text;
  b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
  clearTimeout(say.t);
  say.t = setTimeout(() => b.classList.remove('show'), ms);
}
const ordinal = n => n + (['th', 'st', 'nd', 'rd'][(n % 100 > 10 && n % 100 < 14) ? 0 : n % 10] || 'th');
function entryLine(rec, coins) {
  if (rec.type === 'out') {
    const weekAgo = new Date(); weekAgo.setDate(weekAgo.getDate() - 7);
    const since = weekAgo.toISOString().slice(0, 10);
    const same = state.entries.filter(e => e.pid === rec.pid && e.type === 'out' && e.cat === rec.cat && e.date >= since).length;
    if (same >= 3 && rec.cat !== 'Other') return `That's your ${ordinal(same)} ${rec.cat.toLowerCase()} this week...`;
    if (coins >= 4) return pick(LINES.bigOut);
  }
  return pick(LINES[rec.type]);
}

// Little stars that burst out of the pig.
function celebrate() {
  Sound.fanfare(); buzz([20, 40, 20]);
  const stage = document.querySelector('.pig-stage');
  if (!stage || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  for (let i = 0; i < 10; i++) {
    const s = document.createElement('span');
    s.className = 'spark';
    const a = (i / 10) * Math.PI * 2;
    s.style.setProperty('--x', Math.cos(a) * 120 + 'px');
    s.style.setProperty('--y', Math.sin(a) * 90 - 20 + 'px');
    s.style.animationDelay = (i % 3) * 60 + 'ms';
    stage.appendChild(s);
    s.addEventListener('animationend', () => s.remove());
  }
}

let pokes = 0, lastPoke = 0;
function pokePig() {
  Sound.unlock();
  const now = Date.now();
  if (now - lastPoke < 250) return;
  lastPoke = now;
  const stage = document.querySelector('.pig-stage');
  stage.classList.remove('poked'); void stage.offsetWidth; stage.classList.add('poked');
  buzz(12);
  pokes++;
  if (pokes % 2) Sound.giggle(); else Sound.oink();
  const t = totals(entriesFor(state.active, ui.month));
  if (pokes % 5 === 0 && t.inc) say(t.net >= 0 ? `I'm holding ${money(t.net)} this month.` : `We're ${money(-t.net)} over this month.`);
  else say(pick(LINES.poke), 2200);
}

/* ---------- adding an entry: coins, sounds, reactions ---------- */
function addEntry(rec) {
  const month = rec.date.slice(0, 7);
  const beforeList = entriesFor(rec.pid, month);
  const before = moodFor(totals(beforeList), beforeList.length);
  state.entries.push(rec);
  recordLogDay();
  state.lastCat[rec.pid + rec.type] = rec.cat;
  save();
  ui.month = month;
  if (sheet.open) sheet.close();
  render();

  const list = entriesFor(rec.pid, month), t = totals(list);
  const after = moodFor(t, list.length);
  const n = coinsFor(rec.amount, t.inc || state.usualIncome);
  coinAnimation(rec.type, n);
  for (let i = 0; i < n; i++) {
    if (rec.type === 'in') Sound.clink(.25 + i * .16 + .62);
    else Sound.pop(.25 + i * .16 + .05);
  }
  buzz(15);
  const settle = 250 + n * 160 + 750;
  setTimeout(() => {
    if (MOOD_RANK[after] > MOOD_RANK[before] && before !== 'asleep') {
      celebrate(); say(`Woohoo! ${state.pigName} ${MOOD_WORDS[after]}!`);
    } else if (MOOD_RANK[after] < MOOD_RANK[before] && after !== 'asleep') {
      Sound.sad(); say(pick(LINES[after]));
    } else {
      if (rec.type === 'in') Sound.oink();
      say(entryLine(rec, n));
    }
    checkUnlocks(2600);
  }, settle);
}

/* ---------- quick add ---------- */
// The entries you add most often (same type, category, note and amount) in the last 90 days.
function quickPicks(p) {
  const since = new Date(); since.setDate(since.getDate() - 90);
  const cutoff = since.toISOString().slice(0, 10);
  const groups = {};
  for (const e of state.entries) {
    if (e.pid !== p.id || e.imported || e.date < cutoff) continue;
    const k = [e.type, e.cat, e.note.toLowerCase(), e.amount].join('|');
    groups[k] = groups[k] || { type: e.type, cat: e.cat, note: e.note, amount: e.amount, n: 0, last: '' };
    groups[k].n++;
    if (e.date > groups[k].last) groups[k].last = e.date;
  }
  return Object.values(groups).sort((a, b) => b.n - a.n || b.last.localeCompare(a.last)).slice(0, 4);
}

/* ---------- backups ---------- */
function backupDue() {
  if (state.entries.length < 10) return false;
  if (!state.lastBackup) return true;
  return (Date.now() - new Date(state.lastBackup).getTime()) / 864e5 >= 30;
}
function backupCard() {
  const pig = esc(state.pigName);
  return `<section class="block"><div class="card backup">
    <h2>Back up ${pig}</h2>
    <p class="muted">Everything lives only on this phone. If you lose it, your entries go with it. A backup keeps them safe, and you can restore it from settings.</p>
    <button class="btn" data-backup>Download backup</button>
    <button class="link quiet" data-backup-later>Remind me next month</button>
  </div></section>`;
}
function restoreBackup(text) {
  const rows = parseCsv(text);
  const head = (rows[0] || []).map(h => h.trim().toLowerCase()).join(',');
  if (head !== 'page,date,type,category,amount,note') {
    toast('That isn\'t a Ploink backup file'); return;
  }
  const seen = new Set(state.entries.map(e => `${e.pid}|${e.date}|${e.type}|${e.amount}|${e.note}`));
  let added = 0;
  for (const [page, date, type, cat, amount, note = ''] of rows.slice(1)) {
    if (!page || !/^\d{4}-\d{2}-\d{2}$/.test(date)) continue;
    let p = state.profiles.find(x => x.name === page);
    if (!p) { p = newProfile(page, 'business'); state.profiles.push(p); }
    const rec = { id: uid(), pid: p.id, type: /^income$/i.test(type) ? 'in' : 'out', amount: +amount, cat, note, date };
    const k = `${rec.pid}|${rec.date}|${rec.type}|${rec.amount}|${rec.note}`;
    if (!rec.amount || seen.has(k)) continue;
    seen.add(k); state.entries.push(rec); added++;
  }
  save(); closeSheet();
  toast(added ? `Restored ${added} ${added === 1 ? 'entry' : 'entries'}` : 'Everything in that backup is already here');
}

/* ---------- first-time setup ---------- */
function onboard(step = 1) {
  const presets = charOf().presets;
  const name = esc(state.pigName);
  const dots = `<div class="steps" aria-hidden="true">${[1, 2, 3].map(i => `<i class="${i === step ? 'on' : ''}"></i>`).join('')}</div>`;
  const finish = () => {
    state.onboarded = true; save(); closeSheet();
    setTimeout(() => { Sound.oink(); say(`Hi, I'm ${state.pigName}! Tap the gold coin to feed me.`, 5000); }, 300);
    checkUnlocks(5500);
  };
  if (step === 1) openSheet(`${dots}
    <div class="onb-pig">${pigSVG('ok', 'Your piggy bank')}</div>
    <h2>Meet your pig</h2>
    <p>This little one keeps an eye on your money. It's happy when you save and sad when you overspend.</p>
    <label class="field">What should we call it?<input id="nm" value="${name}" maxlength="20" autocomplete="off"></label>
    <button class="btn" id="next">Next</button>`, root => {
    root.querySelector('#next').onclick = () => {
      Sound.unlock(); Sound.oink();
      state.pigName = root.querySelector('#nm').value.trim().slice(0, 20) || 'Trotter';
      save(); render(); onboard(2);
    };
  });
  if (step === 2) openSheet(`${dots}
    <h2>Pick ${name}'s colours</h2>
    <div class="presets">${Object.entries(presets).map(([k, t]) => `
      <button data-preset="${k}" aria-pressed="${k === state.preset}" style="background:${t.bg};color:${t.ink}">
        <span class="swatches"><i style="background:${t.body}"></i><i style="background:${t.accent}"></i><i style="background:${t.surface}"></i></span>${t.name}</button>`).join('')}</div>
    <label class="field">Your currency<select id="cur">${['GBP', 'USD', 'EUR', 'CAD', 'AUD', 'NZD', 'INR', 'ZAR'].map(c => `<option ${c === state.currency ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
    <p class="fine" style="margin:-6px 0 14px">You can change these any time in settings.</p>
    <button class="btn" id="next">Next</button>`, root => {
    root.querySelectorAll('[data-preset]').forEach(b => b.onclick = () => { state.preset = b.dataset.preset; save(); render(); onboard(2); });
    root.querySelector('#cur').onchange = e => { state.currency = e.target.value; save(); render(); };
    root.querySelector('#next').onclick = () => onboard(3);
  });
  if (step === 3) openSheet(`${dots}
    <h2>Roughly how much comes in a month?</h2>
    <p>This helps ${name} tell a big spend from a small one. A rough guess is fine, and you can skip it.</p>
    <div class="amount-field"><span>${esc(currencySymbol())}</span>
      <input id="inc" inputmode="decimal" placeholder="0.00" aria-label="Usual monthly income" value="${state.usualIncome || ''}"></div>
    <button class="btn" id="done">Let's go</button>
    <button class="btn secondary" id="skip">Skip</button>`, root => {
    root.querySelector('#done').onclick = () => {
      state.usualIncome = parseFloat(root.querySelector('#inc').value.replace(/[^0-9.]/g, '')) || 0; finish();
    };
    root.querySelector('#skip').onclick = finish;
  });
}

function startUp() {
  document.addEventListener('pointerdown', () => Sound.unlock(), { once: true });
  if (!state.onboarded) { onboard(1); return; }
  const list = entriesFor(state.active, ui.month);
  setTimeout(() => say(pick(LINES[moodFor(totals(list), list.length)])), 700);
  checkUnlocks(4500);
}
