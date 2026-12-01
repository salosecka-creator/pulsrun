'use strict';
const $ = id => document.getElementById(id);
const SECTIONS = {
  1: { t: 'Abschnitt 1: Grundlagen', s: 'Begrüßen, vorstellen, erste Wörter (A1)', c: 'linear-gradient(135deg,#16b97a,#0e8f5d)' },
  2: { t: 'Abschnitt 2: Alltag', s: 'Wohnen, Einkaufen, Wege, Freizeit (A1/A2)', c: 'linear-gradient(135deg,#3b82f6,#2560c4)' },
  3: { t: 'Abschnitt 3: Zeiten & Gefühle', s: 'Gegenwart, Vergangenheit, Zukunft (A2)', c: 'linear-gradient(135deg,#a335ee,#7417b8)' },
  4: { t: 'Abschnitt 4: Fortgeschritten', s: 'Perfekt, Vergleiche, Redewendungen (B1)', c: 'linear-gradient(135deg,#ff7a00,#d65b00)' },
};
const NODE_COL = { 1: ['#16b97a', '#0e8f5d'], 2: ['#3b82f6', '#2560c4'], 3: ['#a335ee', '#7417b8'], 4: ['#ff7a00', '#c45400'] };
const LESSONS = 4; // 3 Lernlektionen + 1 Meisterlektion

// ---------- Hilfsfunktionen ----------
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const sample = (a, n) => shuffle(a).slice(0, n);
const dstr = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const today = () => dstr(new Date());
const yesterday = () => { const d = new Date(); d.setDate(d.getDate() - 1); return dstr(d); };
const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const pair = s => { const i = s.indexOf('='); const en = s.slice(0, i).split('/'), de = s.slice(i + 1).split('/'); return { en: en[0], ens: en, de: de[0], des: de }; };

// Daten aufbereiten
for (const u of UNITS) {
  u.W = u.words.map(pair); u.S = u.sents.map(pair);
  u.G = (u.gaps || []).map(g => { const p = g.split('|'); return { s: p[0], a: p[1], w: p.slice(2, p.length - 1), de: p[p.length - 1] }; });
}
const ALL_WORDS = UNITS.flatMap(u => u.W.map(w => Object.assign({ unit: u.id }, w)));

// ---------- Speicher ----------
const KEY = 'sprachpfad-v1';
const S = Object.assign({ xp: 0, done: {}, words: {}, streak: { last: '', n: 0 }, day: { d: '', xp: 0 }, goal: 30, lessons: 0, perfect: 0, minutes: 0,
  settings: { sound: true, speech: true, typing: false, unlock: false } }, JSON.parse(localStorage.getItem(KEY) || '{}'));
const save = () => localStorage.setItem(KEY, JSON.stringify(S));
const todayXp = () => S.day.d === today() ? S.day.xp : 0;

// ---------- Normalisierung & Vergleich ----------
const CONTR = [[/\bi'm\b/g, 'i am'], [/\byou're\b/g, 'you are'], [/\bwe're\b/g, 'we are'], [/\bthey're\b/g, 'they are'], [/\b(he|she|it|that|what|where|who|there)'s\b/g, '$1 is'],
  [/\bcan't\b/g, 'cannot'], [/\bcan not\b/g, 'cannot'], [/\bwon't\b/g, 'will not'], [/\bshan't\b/g, 'shall not'], [/\b(\w+)n't\b/g, '$1 not'],
  [/\b(i|you|we|they|he|she|it)'ll\b/g, '$1 will'], [/\b(i|you|we|they)'ve\b/g, '$1 have'], [/\b(i|you|we|they|he|she)'d\b/g, '$1 would'], [/\blet's\b/g, 'let us']];
function norm(s, lang) {
  s = s.toLowerCase().replace(/[’‘`´]/g, "'").replace(/[„“”"]/g, '');
  if (lang === 'en') for (const [r, t] of CONTR) s = s.replace(r, t);
  return s.replace(/[.,!?;:()…–-]/g, ' ').replace(/\s+/g, ' ').trim();
}
const stripArt = s => s.replace(/^(the|a|an|to) /, '');
function lev(a, b) {
  const m = a.length, n = b.length; if (Math.abs(m - n) > 2) return 9;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) { const cur = [i]; for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = cur; }
  return prev[n];
}
// Ergebnis: 2 = exakt, 1 = kleiner Tippfehler, 0 = falsch
function compare(input, answers, lang, word) {
  let x = norm(input, lang); if (word) x = stripArt(x);
  let best = 0;
  for (const a of answers) {
    let y = norm(a, lang); if (word) y = stripArt(y);
    if (x === y) return 2;
    const tol = y.length >= 12 ? 2 : y.length >= 5 ? 1 : 0;
    if (tol && lev(x, y) <= tol) best = 1;
  }
  return best;
}

// ---------- Ton & Sprache ----------
let AC;
function tone(notes, type = 'sine', vol = .12) {
  if (!S.settings.sound) return;
  try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); let t = AC.currentTime;
    for (const [f, d] of notes) { const o = AC.createOscillator(), g = AC.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + d); o.connect(g).connect(AC.destination); o.start(t); o.stop(t + d); t += d * .8; }
  } catch (e) { }
}
const SND = { ok: () => tone([[700, .1], [1050, .2]], 'triangle'), bad: () => tone([[220, .15], [170, .25]], 'sawtooth', .05), win: () => tone([[523, .12], [659, .12], [784, .12], [1047, .35]], 'triangle'), pop: () => tone([[900, .05]], 'sine', .06) };
const TTS = 'speechSynthesis' in window;
let VOICE = null;
function pickVoice() {
  if (!TTS) return; const vs = speechSynthesis.getVoices().filter(v => /^en[-_]/i.test(v.lang));
  const pref = ['Samantha', 'Daniel', 'Google US English', 'Google UK English Female', 'Karen', 'Serena', 'Microsoft Aria', 'Microsoft Jenny'];
  VOICE = vs.find(v => pref.some(p => v.name.includes(p))) || vs.find(v => /en[-_](US|GB)/i.test(v.lang)) || vs[0] || null;
}
if (TTS) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }
const canSpeak = () => TTS && S.settings.speech;
function speak(text, slow) {
  if (!canSpeak()) return;
  try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.lang = VOICE ? VOICE.lang : 'en-US'; if (VOICE) u.voice = VOICE; u.rate = slow ? .6 : .92; speechSynthesis.speak(u); } catch (e) { }
}

// ---------- Konfetti & Toast ----------
const fx = $('fx'), fctx = fx.getContext('2d'); let parts = [], fxRun = false;
const resizeFx = () => { fx.width = innerWidth * devicePixelRatio; fx.height = innerHeight * devicePixelRatio; };
addEventListener('resize', resizeFx); resizeFx();
function confetti(n = 120) {
  const cols = ['#16b97a', '#3b82f6', '#ffb800', '#ef4b5a', '#a335ee', '#ff7a00'];
  for (let i = 0; i < n; i++) parts.push({ x: fx.width / 2, y: fx.height * .3, vx: (Math.random() - .5) * 28, vy: -Math.random() * 22 - 6, r: Math.random() * 7 + 4, c: cols[i % cols.length], a: Math.random() * 6, life: 100 + Math.random() * 40 });
  if (!fxRun) { fxRun = true; requestAnimationFrame(loop); }
  function loop() {
    fctx.clearRect(0, 0, fx.width, fx.height); parts = parts.filter(p => p.life-- > 0);
    for (const p of parts) { p.vy += .7; p.vx *= .98; p.x += p.vx; p.y += p.vy; p.a += .2; fctx.save(); fctx.translate(p.x, p.y); fctx.rotate(p.a); fctx.fillStyle = p.c; fctx.globalAlpha = Math.min(1, p.life / 30); fctx.fillRect(-p.r, -p.r / 2, p.r * 2, p.r); fctx.restore(); }
    if (parts.length) requestAnimationFrame(loop); else { fxRun = false; fctx.clearRect(0, 0, fx.width, fx.height); }
  }
}
function toast(m) { const t = $('toast'); t.textContent = m; t.classList.add('show'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('show'), 2600); }

// ---------- Navigation ----------
function show(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.toggle('show', s.id === id));
  $('nav').style.display = ['learn', 'words', 'profile'].includes(id) ? '' : 'none';
  document.querySelectorAll('[data-nav]').forEach(b => b.classList.toggle('on', b.dataset.nav === id));
  scrollTo(0, 0);
}
document.querySelectorAll('[data-nav]').forEach(b => b.onclick = () => { if (b.dataset.nav === 'learn') renderPath(); if (b.dataset.nav === 'words') renderWords(); if (b.dataset.nav === 'profile') renderProfile(); show(b.dataset.nav); });

// ---------- Lernpfad ----------
const doneOf = u => S.done[u.id] || 0;
const unlocked = i => S.settings.unlock || i === 0 || doneOf(UNITS[i - 1]) >= 3;
function topbar() {
  const alive = S.streak.last === today() || S.streak.last === yesterday();
  $('tStreak').textContent = '🔥 ' + (alive ? S.streak.n : 0);
  $('tXp').textContent = '⚡ ' + S.xp;
  $('tGoal').style.setProperty('--p', Math.min(100, todayXp() / S.goal * 100));
  $('tGoal').title = `Tagesziel: ${todayXp()} / ${S.goal} XP`;
}
function renderPath() {
  topbar();
  const box = $('path'); box.innerHTML = '';
  let sec = 0, path = null, k = 0;
  const curIdx = UNITS.findIndex((u, i) => unlocked(i) && doneOf(u) < LESSONS);
  UNITS.forEach((u, i) => {
    if (u.sec !== sec) {
      sec = u.sec; const h = document.createElement('div'); h.className = 'section'; h.style.background = SECTIONS[sec].c;
      h.innerHTML = `<b>${SECTIONS[sec].t}</b><span>${SECTIONS[sec].s}</span>`; box.appendChild(h);
      path = document.createElement('div'); path.className = 'path'; box.appendChild(path); k = 0;
    }
    const open = unlocked(i), d = doneOf(u);
    const n = document.createElement('div'); n.className = 'node' + (open ? '' : ' locked') + (i === curIdx ? ' cur' : '');
    n.style.transform = `translateX(${Math.round(Math.sin(k++ * 1.1) * 70)}px)`;
    n.style.setProperty('--c', NODE_COL[u.sec][0]); n.style.setProperty('--c2', NODE_COL[u.sec][1]);
    n.innerHTML = (i === curIdx ? `<span class="bubble">${d ? 'WEITER' : 'START'}</span>` : '') +
      `<button class="btn" aria-label="${esc(u.t)}"><span class="ring" style="--p:${d / LESSONS * 100}"></span>${open ? u.e : '🔒'}${d >= LESSONS ? '<span class="crown">👑</span>' : ''}</button><div class="lbl">${esc(u.t)}</div>`;
    n.querySelector('.btn').onclick = () => open ? openUnit(i) : toast('Schließe erst die vorherige Einheit ab (3 Lektionen).');
    path.appendChild(n);
  });
  if (curIdx >= 0 && !renderPath.scrolled) { renderPath.scrolled = true; setTimeout(() => { const c = box.querySelector('.cur'); if (c && c.getBoundingClientRect().top > innerHeight * .7) c.scrollIntoView({ block: 'center' }); }, 50); }
}
let curUnit = 0;
function openUnit(i) {
  curUnit = i; const u = UNITS[i], d = doneOf(u);
  $('uE').textContent = u.e; $('uT').textContent = u.t; $('uSec').textContent = SECTIONS[u.sec].t.split(':')[0] + ' · Einheit ' + (i + 1);
  $('uTip').innerHTML = '💡 <b>Tipp:</b> ' + esc(u.tip);
  const L = $('uLessons'); L.innerHTML = '';
  for (let l = 0; l < LESSONS; l++) {
    const b = document.createElement('button'); b.className = 'les' + (l < d ? ' done' : l === Math.min(d, LESSONS - 1) ? ' next' : '');
    b.innerHTML = `<span class="e">${l < d ? '✅' : l === LESSONS - 1 ? '👑' : '📘'}</span>${l === LESSONS - 1 ? 'Meister' : 'Lektion ' + (l + 1)}`;
    b.onclick = () => { if (l > d) { toast('Mach zuerst Lektion ' + (d + 1) + '.'); return; } closeSheet(); startLesson(i, l); };
    L.appendChild(b);
  }
  $('uStart').textContent = d >= LESSONS ? 'Meisterlektion wiederholen' : d === LESSONS - 1 ? 'Meisterlektion starten' : 'Lektion ' + (d + 1) + ' starten';
  $('uStart').onclick = () => { closeSheet(); startLesson(i, Math.min(d, LESSONS - 1)); };
  $('sheet').classList.add('show');
}
const closeSheet = () => $('sheet').classList.remove('show');
$('uClose').onclick = closeSheet; $('sheet').onclick = e => { if (e.target === $('sheet')) closeSheet(); };

// ---------- Übungen erzeugen ----------
const chunk = (arr, k, n = 3) => { const size = Math.ceil(arr.length / n); return arr.slice(k * size, (k + 1) * size); };
function wordPool(uIdx) { const ws = []; for (let i = 0; i <= uIdx; i++) ws.push(...UNITS[i].W); return ws; }
const isNew = w => !S.words[w.en];
function exWord(type, w, pool) { return { type, w, pool }; }
function exSent(s, units, lessonKind) {
  const r = Math.random();
  if (canSpeak() && r < .25) return { type: 'listen', s, units };
  if (r < .55 || S.settings.typing && r < .7) return { type: S.settings.typing && r > .4 ? 'typeSent' : 'buildEn', s, units };
  return { type: 'buildDe', s, units };
}
function buildLesson(uIdx, l) {
  const u = UNITS[uIdx], pool = wordPool(uIdx), units = UNITS.slice(Math.max(0, uIdx - 2), uIdx + 1);
  const ex = [];
  if (l < 3) {
    const W = chunk(u.W, l), Sn = chunk(u.S, l), G = chunk(u.G, l);
    const intro = W.map(w => exWord(isNew(w) ? 'pickNew' : 'pick', w, pool));
    const mid = [];
    if (W.length + (l ? chunk(u.W, l - 1).length : 0) >= 4) mid.push({ type: 'match', words: sample([...W, ...u.W.filter(x => !W.includes(x))], 5) });
    sample(W, 2).forEach(w => mid.push(exWord(canSpeak() ? 'hear' : 'pickRev', w, pool)));
    sample(W, Math.min(2, W.length)).forEach(w => mid.push(exWord('type', w, pool)));
    Sn.forEach(s => mid.push(exSent(s, units)));
    G.forEach(g => mid.push({ type: 'gap', g }));
    ex.push(...intro, ...shuffle(mid));
  } else {
    sample(u.W, 3).forEach(w => ex.push(exWord('pickRev', w, pool)));
    ex.push({ type: 'match', words: sample(u.W, 5) });
    sample(u.W, 3).forEach(w => ex.push(exWord('type', w, pool)));
    sample(u.S, 4).forEach(s => ex.push(exSent(s, units)));
    sample(u.G, 3).forEach(g => ex.push({ type: 'gap', g }));
    if (canSpeak()) sample(u.W, 1).forEach(w => ex.push(exWord('hear', w, pool)));
    return [ex[0], ...shuffle(ex.slice(1))];
  }
  return ex;
}
function buildPractice() {
  // schwächste gelernte Wörter + Sätze aus begonnenen Einheiten
  const learned = ALL_WORDS.filter(w => S.words[w.en]);
  const units = UNITS.filter(u => doneOf(u) > 0);
  if (learned.length < 5 || !units.length) return null;
  const score = w => { const s = S.words[w.en]; const age = (Date.now() - (s.t || 0)) / 864e5; return s.s - Math.min(3, age / 2) + Math.random(); };
  const weak = learned.map(w => [score(w), w]).sort((a, b) => a[0] - b[0]).slice(0, 8).map(x => x[1]);
  const pool = learned;
  const ex = [];
  weak.slice(0, 3).forEach(w => ex.push(exWord('type', w, pool)));
  weak.slice(3, 5).forEach(w => ex.push(exWord(canSpeak() ? 'hear' : 'pickRev', w, pool)));
  weak.slice(5, 8).forEach(w => ex.push(exWord('pick', w, pool)));
  ex.push({ type: 'match', words: sample(weak, 5) });
  const sents = units.flatMap(u => u.S), gaps = units.flatMap(u => u.G);
  sample(sents, 3).forEach(s => ex.push(exSent(s, units)));
  sample(gaps, 2).forEach(g => ex.push({ type: 'gap', g }));
  return shuffle(ex);
}

// ---------- Lektion ----------
let L = null;
function startLesson(uIdx, l) {
  L = { uIdx, l, queue: buildLesson(uIdx, l), pos: 0, total: 0, mistakes: 0, streak: 0, t0: Date.now(), practice: false, firstTry: 0 };
  L.total = L.queue.length; runLesson();
}
$('btnPractice').onclick = () => {
  const q = buildPractice();
  if (!q) { toast('Schließe zuerst eine Lektion ab, dann kannst du hier üben.'); return; }
  L = { practice: true, queue: q, pos: 0, total: q.length, mistakes: 0, streak: 0, t0: Date.now(), firstTry: 0 };
  runLesson();
};
function runLesson() { show('lesson'); nextEx(); }
$('lClose').onclick = () => { if (confirm('Lektion abbrechen? Dein Fortschritt in dieser Lektion geht verloren.')) { if (TTS) speechSynthesis.cancel(); renderPath(); show('learn'); } };

let cur = null, answerFn = null;
function nextEx() {
  $('fb').className = 'feedback';
  if (L.pos >= L.queue.length) return finishLesson();
  cur = L.queue[L.pos];
  $('lProg').style.width = (Math.min(L.pos, L.total) / L.total * 100) + '%';
  $('lStreak').textContent = L.streak >= 3 ? '🔥' + L.streak : '';
  const box = $('ex'); box.innerHTML = '';
  $('btnCheck').disabled = true; $('btnCheck').textContent = 'Überprüfen'; $('btnCheck').hidden = false;
  RENDER[cur.type](box, cur);
}
const setReady = ok => { $('btnCheck').disabled = !ok; };
$('btnCheck').onclick = () => { if (answerFn) answerFn(); };

function kind(box, text, isNewWord) { const d = document.createElement('div'); d.className = 'kind' + (isNewWord ? ' new' : ''); d.innerHTML = esc(text) + (isNewWord ? '<span class="newbadge">NEUES WORT</span>' : ''); box.appendChild(d); }
function prompt(box, html) { const d = document.createElement('div'); d.className = 'prompt'; d.innerHTML = html; box.appendChild(d); return d; }
function speakRow(box, text, en, big) {
  const d = document.createElement('div'); d.className = 'say';
  d.innerHTML = `<span class="fox">🦊</span>` + (en && canSpeak() ? `<button class="spk ${big ? 'hugeS' : ''}" aria-label="Anhören">🔊</button><button class="spk slow" aria-label="Langsam anhören">🐢</button>` : '') + (text ? `<div class="speech"></div>` : '');
  if (text) d.querySelector('.speech').textContent = text;
  const b = d.querySelectorAll('.spk'); if (b[0]) { b[0].onclick = () => speak(en); b[1].onclick = () => speak(en, true); }
  box.appendChild(d); return d;
}
function options(box, list, correct, onPick) {
  const o = document.createElement('div'); o.className = 'opts'; let sel = null;
  list.forEach(t => { const b = document.createElement('button'); b.className = 'opt'; b.textContent = t; b.onclick = () => { o.querySelectorAll('.opt').forEach(x => x.classList.remove('sel')); b.classList.add('sel'); sel = t; setReady(true); if (onPick) onPick(t); }; o.appendChild(b); });
  box.appendChild(o);
  answerFn = () => { const ok = sel === correct; o.querySelectorAll('.opt').forEach(x => { x.disabled = true; if (x.textContent === correct) x.classList.add('okc'); else if (x.textContent === sel) x.classList.add('bad'); }); judge(ok ? 2 : 0, correct); };
}
function distract(w, pool, key, n = 3) {
  const seen = new Set([w[key].toLowerCase()]); const out = [];
  for (const x of shuffle(pool)) { const v = x[key]; if (seen.has(v.toLowerCase()) || x.en === w.en) continue; seen.add(v.toLowerCase()); out.push(v); if (out.length >= n) break; }
  return out;
}
function tokens(s) { return s.replace(/[.,!?;:„“"]/g, '').split(/\s+/).filter(Boolean); }

const RENDER = {
  pickNew(box, c) { RENDER.pick(box, c, true); },
  pick(box, c, isNewW) {
    kind(box, 'Wähle die richtige Übersetzung', isNewW);
    prompt(box, `„${esc(c.w.de)}“`);
    options(box, shuffle([c.w.en, ...distract(c.w, c.pool, 'en')]), c.w.en, t => speak(t));
  },
  pickRev(box, c) {
    kind(box, 'Was bedeutet das?');
    speakRow(box, c.w.en, c.w.en); speak(c.w.en);
    options(box, shuffle([c.w.de, ...distract(c.w, c.pool, 'de')]), c.w.de);
  },
  hear(box, c) {
    kind(box, 'Hör zu und wähle die Bedeutung');
    speakRow(box, '', c.w.en, true); setTimeout(() => speak(c.w.en), 250);
    options(box, shuffle([c.w.de, ...distract(c.w, c.pool, 'de')]), c.w.de);
  },
  type(box, c) {
    kind(box, 'Schreib auf Englisch');
    prompt(box, `„${esc(c.w.de)}“`);
    const ta = document.createElement('textarea'); ta.setAttribute('autocapitalize', 'off'); ta.setAttribute('autocorrect', 'off'); ta.setAttribute('spellcheck', 'false'); ta.placeholder = 'Auf Englisch …'; ta.style.minHeight = '70px';
    ta.oninput = () => setReady(ta.value.trim().length > 0); box.appendChild(ta);
    ta.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); if (ta.value.trim()) answerFn(); } };
    setTimeout(() => ta.focus(), 100);
    answerFn = () => { ta.disabled = true; judge(compare(ta.value, c.w.ens, 'en', true), c.w.en, ta.value); };
  },
  match(box, c) {
    kind(box, 'Finde die Paare');
    const words = c.words.filter((w, i, a) => a.findIndex(x => x.en === w.en || x.de === w.de) === i).slice(0, 5);
    const grid = document.createElement('div'); grid.className = 'match';
    const left = shuffle(words), right = shuffle(words); let pick = null, solved = 0, errs = 0;
    const mk = (w, side) => { const b = document.createElement('button'); b.className = 'opt'; b.textContent = side === 'en' ? w.en : w.de; b.dataset.k = w.en; b.dataset.side = side; return b; };
    for (let i = 0; i < words.length; i++) { grid.appendChild(mk(left[i], 'en')); grid.appendChild(mk(right[i], 'de')); }
    grid.onclick = e => {
      const b = e.target.closest('.opt'); if (!b || b.disabled) return;
      if (b.dataset.side === 'en') speak(b.textContent);
      if (!pick || pick.dataset.side === b.dataset.side) { grid.querySelectorAll('.sel').forEach(x => x.classList.remove('sel')); b.classList.add('sel'); pick = b; return; }
      if (pick.dataset.k === b.dataset.k) {
        [pick, b].forEach(x => { x.classList.remove('sel'); x.classList.add('okc'); x.disabled = true; setTimeout(() => x.classList.add('gone'), 350); });
        SND.pop(); solved++; pick = null;
        if (solved === words.length) { words.forEach(w => markWord(w, true)); setTimeout(() => judge(errs ? 1 : 2, null, null, true), 450); }
      } else {
        errs++; [pick, b].forEach(x => { x.classList.add('bad'); setTimeout(() => x.classList.remove('bad', 'sel'), 450); }); pick = null; SND.bad();
      }
    };
    box.appendChild(grid); $('btnCheck').hidden = true;
  },
  buildEn(box, c) { buildTiles(box, c, 'en'); },
  buildDe(box, c) { buildTiles(box, c, 'de'); },
  listen(box, c) { buildTiles(box, c, 'listen'); },
  typeSent(box, c) {
    kind(box, 'Übersetze ins Englische');
    speakRow(box, c.s.de, null);
    const ta = document.createElement('textarea'); ta.setAttribute('autocapitalize', 'sentences'); ta.setAttribute('autocorrect', 'off'); ta.setAttribute('spellcheck', 'false'); ta.placeholder = 'Auf Englisch …';
    ta.oninput = () => setReady(ta.value.trim().length > 0); box.appendChild(ta);
    answerFn = () => { ta.disabled = true; judge(compare(ta.value, c.s.ens, 'en'), c.s.en, ta.value); };
  },
  gap(box, c) {
    kind(box, 'Fülle die Lücke');
    const g = c.g; const d = document.createElement('div'); d.className = 'gapline';
    d.innerHTML = esc(g.s).replace('___', '<u id="gapSlot">&nbsp;</u>'); box.appendChild(d);
    const h = document.createElement('div'); h.className = 'hint'; h.textContent = g.de; box.appendChild(h);
    options(box, shuffle([g.a, ...g.w]), g.a, t => { $('gapSlot').textContent = t; });
    const orig = answerFn; answerFn = () => { orig(); speak(g.s.replace(/\s*\(.*?\)\s*/g, ' ').replace('___', g.a)); };
  },
};
function buildTiles(box, c, mode) {
  const target = mode === 'buildDe' || mode === 'de' ? 'de' : 'en';
  kind(box, mode === 'listen' ? 'Schreib, was du hörst' : target === 'en' ? 'Übersetze ins Englische' : 'Übersetze ins Deutsche');
  if (mode === 'listen') { speakRow(box, '', c.s.en, true); setTimeout(() => speak(c.s.en), 250); }
  else if (target === 'en') speakRow(box, c.s.de, null);
  else { speakRow(box, c.s.en, c.s.en); speak(c.s.en); }
  const words = tokens(target === 'en' ? c.s.en : c.s.de);
  // Ablenker aus anderen Sätzen derselben Sprache
  const others = shuffle(c.units.flatMap(u => u.S).filter(s => s !== c.s)).flatMap(s => tokens(target === 'en' ? s.en : s.de));
  const lower = new Set(words.map(w => w.toLowerCase())); const extra = [];
  for (const w of others) { if (!lower.has(w.toLowerCase())) { lower.add(w.toLowerCase()); extra.push(w); } if (extra.length >= Math.min(4, Math.max(2, Math.ceil(words.length / 2)))) break; }
  const line = document.createElement('div'); line.className = 'answerline';
  const bank = document.createElement('div'); bank.className = 'bank';
  const chosen = [];
  shuffle([...words, ...extra]).forEach(w => {
    const t = document.createElement('button'); t.className = 'tile'; t.textContent = w;
    t.onclick = () => {
      if (t.classList.contains('used')) return; t.classList.add('used'); SND.pop();
      const a = document.createElement('button'); a.className = 'tile'; a.textContent = w;
      a.onclick = () => { if (L.locked) return; a.remove(); t.classList.remove('used'); chosen.splice(chosen.indexOf(a), 1); setReady(chosen.length > 0); };
      chosen.push(a); line.appendChild(a); setReady(true);
      if (target === 'en') speak(w);
    };
    bank.appendChild(t);
  });
  box.appendChild(line); box.appendChild(bank);
  answerFn = () => {
    const txt = chosen.map(a => a.textContent).join(' ');
    const r = compare(txt, target === 'en' ? c.s.ens : c.s.des, target);
    judge(r === 2 ? 2 : 0, target === 'en' ? c.s.en : c.s.de, txt);
  };
}
function markWord(w, ok) {
  const s = S.words[w.en] || { s: 0, t: 0 };
  s.s = ok ? Math.min(5, s.s + 1) : Math.max(0, s.s - 2); s.t = Date.now(); S.words[w.en] = s;
}
const PRAISE = ['Super!', 'Richtig!', 'Klasse!', 'Genau so!', 'Stark!', 'Perfekt!', 'Weiter so!', 'Great job!', 'Awesome!'];
function judge(r, correct, given, silentWord) {
  L.locked = true; answerFn = null; $('btnCheck').hidden = true;
  const ok = r > 0;
  if (cur.w && !silentWord) markWord(cur.w, ok);
  if (ok) { L.streak++; if (!cur.retry) L.firstTry++; SND.ok(); }
  else { L.streak = 0; L.mistakes++; SND.bad(); $('ex').classList.add('shake'); setTimeout(() => $('ex').classList.remove('shake'), 400); L.queue.push(Object.assign({}, cur, { retry: true })); }
  const fb = $('fb'); fb.className = 'feedback show ' + (ok ? 'ok' : 'bad');
  $('fbT').textContent = ok ? (r === 1 && correct ? '👍 Fast richtig!' : '✅ ' + PRAISE[Math.floor(Math.random() * PRAISE.length)]) : '❌ Nicht ganz';
  let p = '';
  if (ok && r === 1 && correct) p = 'Achte auf die Schreibweise: ' + correct;
  else if (!ok) p = 'Richtige Lösung: ' + correct + (cur.retry ? '' : ' · Kommt gleich nochmal dran.');
  if (ok && L.streak >= 5 && L.streak % 5 === 0) p = `🔥 ${L.streak} richtige in Folge!`;
  $('fbP').textContent = p; $('fbP').hidden = !p;
  $('btnCont').className = 'big' + (ok ? '' : ' red');
  if (cur.type === 'type' || cur.type === 'pickNew' || cur.type === 'pick') speak(cur.w.en);
  if (cur.s && (cur.type === 'buildEn' || cur.type === 'typeSent')) speak(cur.s.en);
  L.pos++;
  $('lProg').style.width = (Math.min(L.pos, L.total) / L.total * 100) + '%';
  setTimeout(() => $('btnCont').focus({ preventScroll: true }), 50);
}
$('btnCont').onclick = () => { L.locked = false; nextEx(); };
document.addEventListener('keydown', e => {
  if (!$('lesson').classList.contains('show')) return;
  if (e.key === 'Enter') {
    if ($('fb').classList.contains('show')) { e.preventDefault(); $('btnCont').click(); }
    else if (!$('btnCheck').disabled && !$('btnCheck').hidden && e.target.tagName !== 'TEXTAREA') { e.preventDefault(); $('btnCheck').click(); }
  }
});

// ---------- Abschluss ----------
function finishLesson() {
  const secs = Math.round((Date.now() - L.t0) / 1000);
  const acc = Math.round(L.firstTry / L.total * 100);
  const perfect = L.mistakes === 0;
  const xp = (L.practice ? 10 : L.l === 3 ? 20 : 15) + (perfect ? 5 : 0);
  S.xp += xp; S.lessons++; if (perfect) S.perfect++; S.minutes += secs / 60;
  if (S.day.d !== today()) S.day = { d: today(), xp: 0 };
  const before = S.day.xp; S.day.xp += xp;
  if (S.streak.last !== today()) { S.streak.n = S.streak.last === yesterday() ? S.streak.n + 1 : 1; S.streak.last = today(); }
  let sub = '';
  if (!L.practice) {
    const u = UNITS[L.uIdx];
    if (doneOf(u) === L.l) S.done[u.id] = L.l + 1;
    if (L.l === 3) sub = '👑 Einheit „' + u.t + '“ gemeistert!';
    else if (L.l === 2 && UNITS[L.uIdx + 1]) sub = '🔓 Neue Einheit freigeschaltet: ' + UNITS[L.uIdx + 1].t;
  }
  if (before < S.goal && S.day.xp >= S.goal) sub = (sub ? sub + ' · ' : '') + '🎯 Tagesziel erreicht!';
  save();
  $('dEmoji').textContent = perfect ? '🏆' : acc >= 70 ? '🦊' : '💪';
  $('dTitle').textContent = L.practice ? 'Training geschafft!' : perfect ? 'Perfekte Lektion!' : 'Lektion geschafft!';
  $('dSub').textContent = sub || (S.streak.n > 1 ? `🔥 ${S.streak.n} Tage in Folge!` : 'Toll, dass du heute gelernt hast!');
  $('dXp').textContent = '+' + xp; $('dAcc').textContent = acc + ' %'; $('dTime').textContent = Math.floor(secs / 60) + ':' + String(secs % 60).padStart(2, '0');
  show('finish'); SND.win(); confetti(perfect ? 180 : 110);
}
$('dCont').onclick = () => { renderPath(); show('learn'); };

// ---------- Vokabeln ----------
function renderWords() {
  const q = norm($('wSearch').value || '', 'de');
  const avail = UNITS.filter((u, i) => unlocked(i) || doneOf(u) > 0);
  const list = avail.flatMap(u => u.W.map(w => Object.assign({ u }, w))).filter(w => !q || norm(w.en, 'de').includes(q) || w.des.some(d => norm(d, 'de').includes(q)));
  const learned = ALL_WORDS.filter(w => S.words[w.en]).length;
  $('wInfo').textContent = `${learned} von ${new Set(ALL_WORDS.map(w => w.en)).size} Wörtern schon geübt. Tippe auf 🔊 zum Anhören.`;
  const box = $('wList'); box.innerHTML = '';
  let last = null;
  for (const w of list) {
    if (w.u !== last) { last = w.u; const h = document.createElement('div'); h.className = 'kind'; h.style.marginTop = '16px'; h.textContent = w.u.e + ' ' + w.u.t; box.appendChild(h); }
    const s = S.words[w.en];
    const d = document.createElement('div'); d.className = 'word';
    d.innerHTML = `<div class="grow"><b></b><span></span></div><span class="dots">${s ? '●'.repeat(s.s) + '○'.repeat(5 - s.s) : ''}</span>` + (canSpeak() ? '<button class="spk" style="width:40px;height:40px;font-size:18px" aria-label="Anhören">🔊</button>' : '');
    d.querySelector('b').textContent = w.en; d.querySelector('.grow span').textContent = w.des.join(', ');
    const b = d.querySelector('.spk'); if (b) b.onclick = () => speak(w.en);
    box.appendChild(d);
  }
}
$('wSearch').oninput = renderWords;

// ---------- Profil ----------
function renderProfile() {
  const units = UNITS.filter(u => doneOf(u) >= LESSONS).length;
  $('pStats').innerHTML = [
    ['⚡ ' + S.xp, 'XP gesamt'], ['🔥 ' + (S.streak.last === today() || S.streak.last === yesterday() ? S.streak.n : 0), 'Tage in Folge'],
    ['📘 ' + S.lessons, 'Lektionen'], ['🏆 ' + S.perfect, 'perfekte Lektionen'],
    ['👑 ' + units + ' / ' + UNITS.length, 'Einheiten gemeistert'], ['📖 ' + Object.keys(S.words).length, 'Wörter geübt'],
  ].map(([b, s]) => `<div class="box"><b>${b}</b><span>${s}</span></div>`).join('');
  const seg = $('goalSeg'); seg.innerHTML = '';
  [[10, 'Locker'], [20, 'Normal'], [30, 'Ernst'], [50, 'Intensiv']].forEach(([g, n]) => { const b = document.createElement('button'); b.textContent = g; b.title = n + ': ' + g + ' XP pro Tag'; b.className = S.goal === g ? 'on' : ''; b.onclick = () => { S.goal = g; save(); renderProfile(); }; seg.appendChild(b); });
  document.querySelectorAll('[data-set]').forEach(t => t.classList.toggle('on', !!S.settings[t.dataset.set]));
  if (!TTS) document.querySelector('[data-set=speech]').parentElement.querySelector('span').textContent = '🗣️ Vorlesen (auf diesem Gerät nicht verfügbar)';
}
document.querySelectorAll('[data-set]').forEach(t => t.onclick = () => { S.settings[t.dataset.set] = !S.settings[t.dataset.set]; save(); renderProfile(); });
$('btnReset').onclick = () => { if (confirm('Wirklich den gesamten Lernfortschritt löschen?')) { localStorage.removeItem(KEY); location.reload(); } };

renderPath();
