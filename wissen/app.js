'use strict';
// ---------- Kategorien ----------
const CATS = [
  { id: 'geo', name: 'Geografie', e: '🌍', c: 'linear-gradient(135deg,#06d6a0,#118ab2)' },
  { id: 'laender', name: 'Hauptstädte & Flaggen', e: '🏳️', c: 'linear-gradient(135deg,#4361ee,#3a0ca3)' },
  { id: 'gesch', name: 'Geschichte', e: '🏛️', c: 'linear-gradient(135deg,#bc6c25,#7f4f24)' },
  { id: 'wiss', name: 'Physik & Chemie', e: '🔬', c: 'linear-gradient(135deg,#4cc9f0,#4361ee)' },
  { id: 'bio', name: 'Mensch & Körper', e: '🫀', c: 'linear-gradient(135deg,#ff5d8f,#c9184a)' },
  { id: 'natur', name: 'Tiere & Pflanzen', e: '🐾', c: 'linear-gradient(135deg,#80b918,#2b9348)' },
  { id: 'space', name: 'Weltraum', e: '🚀', c: 'linear-gradient(135deg,#5a189a,#240046)' },
  { id: 'kunst', name: 'Kunst & Literatur', e: '🎨', c: 'linear-gradient(135deg,#f77f00,#d62828)' },
  { id: 'musik', name: 'Musik & Film', e: '🎬', c: 'linear-gradient(135deg,#f72585,#7209b7)' },
  { id: 'sport', name: 'Sport', e: '⚽', c: 'linear-gradient(135deg,#38b000,#007200)' },
  { id: 'sprache', name: 'Sprache & Wörter', e: '📚', c: 'linear-gradient(135deg,#ffb703,#fb8500)' },
  { id: 'essen', name: 'Essen & Trinken', e: '🍕', c: 'linear-gradient(135deg,#ff7b00,#e85d04)' },
  { id: 'technik', name: 'Technik & Erfindungen', e: '💡', c: 'linear-gradient(135deg,#00b4d8,#0077b6)' },
  { id: 'gesell', name: 'Politik & Gesellschaft', e: '⚖️', c: 'linear-gradient(135deg,#6c757d,#343a40)' },
  { id: 'mathe', name: 'Mathe & Logik', e: '🧮', c: 'linear-gradient(135deg,#9d4edd,#5a189a)' },
];
const CAT = Object.fromEntries(CATS.map(c => [c.id, c]));
const LVL_NAME = { 1: 'Leicht', 2: 'Mittel', 3: 'Schwer' };
const TITLES = ['Neugierige Nase', 'Wissensdurst', 'Bücherwurm', 'Quizfuchs', 'Schlauberger', 'Denkmaschine', 'Lexikon auf Beinen', 'Professor', 'Superhirn', 'Universalgenie', 'Wandelnde Bibliothek', 'Quiz-Legende'];

// ---------- Hilfsfunktionen ----------
const $ = id => document.getElementById(id);
const hash = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };
function shuffle(a, rnd = Math.random) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function seeded(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const dstr = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const today = () => dstr(new Date());
const yesterday = () => { const y = new Date(); y.setDate(y.getDate() - 1); return dstr(y); };
const fmt = n => n.toLocaleString('de-DE');

// ---------- Flaggen-Unterstützung prüfen ----------
function flagsSupported() {
  try {
    const c = document.createElement('canvas'); c.width = c.height = 32;
    const x = c.getContext('2d'); x.textBaseline = 'top'; x.font = '28px sans-serif'; x.fillText('🇩🇪', 0, 0);
    const d = x.getImageData(0, 0, 32, 32).data;
    for (let i = 0; i < d.length; i += 4) { if (d[i + 3] > 0 && (Math.abs(d[i] - d[i + 1]) > 40 || Math.abs(d[i + 1] - d[i + 2]) > 40)) return true; }
  } catch (e) { }
  return false;
}
const FLAG_OK = flagsSupported();
const flagOf = iso => String.fromCodePoint(...[...iso].map(ch => 0x1F1E6 + ch.charCodeAt(0) - 65));

// ---------- Fragen aufbauen ----------
for (const q of DB) q.id = hash(q.cat + q.q);
const COUNTRIES = LAENDER.map(l => { const p = l.split('|'); return { iso: p[0], name: p[1], cap: p[2], cont: p[3], lvl: +p[4] }; });
function pickOthers(c, key) {
  const same = shuffle(COUNTRIES.filter(o => o !== c && o.cont === c.cont));
  const rest = shuffle(COUNTRIES.filter(o => o !== c && o.cont !== c.cont));
  return same.concat(rest).slice(0, 3).map(o => o[key]);
}
for (const c of COUNTRIES) {
  DB.push({ cat: 'laender', lvl: c.lvl, q: `Was ist die Hauptstadt von ${c.name}?`, a: c.cap, w: pickOthers(c, 'cap'), info: '', id: 'H' + c.iso });
  if (c.cap !== c.name) DB.push({ cat: 'laender', lvl: Math.min(3, c.lvl), q: `${c.cap} ist die Hauptstadt von …`, a: c.name, w: pickOthers(c, 'name'), info: '', id: 'R' + c.iso });
  if (FLAG_OK) DB.push({ cat: 'laender', lvl: c.lvl, q: 'Zu welchem Land gehört diese Flagge?', flag: flagOf(c.iso), a: c.name, w: pickOthers(c, 'name'), info: '', id: 'F' + c.iso });
}

// ---------- Speicher ----------
const KEY = 'schlaukopf-v1';
const S = Object.assign({
  xp: 0, stats: {}, stars: {}, career: 1, best: { blitz: 0, survive: 0 }, streak: { last: '', n: 0 }, daily: { date: '', score: 0, right: 0 },
  badges: [], total: 0, right: 0, bestCombo: 0, perfect: 0, rounds: 0, catsPlayed: [],
  settings: { sound: true, timer: false, vib: true, flags: true },
}, JSON.parse(localStorage.getItem(KEY) || '{}'));
const save = () => localStorage.setItem(KEY, JSON.stringify(S));
const usable = q => !(q.flag && !S.settings.flags);

// ---------- Level ----------
const xpFor = n => 60 * n * (n - 1); // XP, ab der Level n erreicht ist
function levelOf(xp) { let n = 1; while (xp >= xpFor(n + 1)) n++; return n; }
const titleOf = n => TITLES[Math.min(TITLES.length - 1, Math.floor((n - 1) / 3))];

// ---------- Töne ----------
let AC;
function tone(notes, type = 'sine', vol = .12) {
  if (!S.settings.sound) return;
  try {
    AC = AC || new (window.AudioContext || window.webkitAudioContext)();
    let t = AC.currentTime;
    for (const [f, d] of notes) {
      const o = AC.createOscillator(), g = AC.createGain();
      o.type = type; o.frequency.value = f; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + d);
      o.connect(g).connect(AC.destination); o.start(t); o.stop(t + d); t += d * .8;
    }
  } catch (e) { }
}
const SND = {
  ok: () => tone([[660, .1], [880, .18]], 'triangle'),
  bad: () => tone([[200, .18], [150, .25]], 'sawtooth', .06),
  win: () => tone([[523, .12], [659, .12], [784, .12], [1047, .3]], 'triangle'),
  tick: () => tone([[1200, .04]], 'square', .03),
};
const vib = p => { if (S.settings.vib && navigator.vibrate) navigator.vibrate(p); };

// ---------- Konfetti ----------
const fx = $('fx'), fctx = fx.getContext('2d'); let parts = [], fxRun = false;
function resizeFx() { fx.width = innerWidth * devicePixelRatio; fx.height = innerHeight * devicePixelRatio; }
addEventListener('resize', resizeFx); resizeFx();
function confetti(n = 80, y = .35) {
  const cols = ['#ffd23f', '#2ed47a', '#4cc9f0', '#f72585', '#ff8c42', '#fff'];
  for (let i = 0; i < n; i++) parts.push({ x: fx.width / 2, y: fx.height * y, vx: (Math.random() - .5) * 26, vy: -Math.random() * 22 - 6, r: Math.random() * 7 + 4, c: cols[i % cols.length], a: Math.random() * 6, life: 90 + Math.random() * 40 });
  if (!fxRun) { fxRun = true; requestAnimationFrame(fxLoop); }
}
function fxLoop() {
  fctx.clearRect(0, 0, fx.width, fx.height);
  parts = parts.filter(p => p.life-- > 0);
  for (const p of parts) {
    p.vy += .7; p.vx *= .98; p.x += p.vx; p.y += p.vy; p.a += .2;
    fctx.save(); fctx.translate(p.x, p.y); fctx.rotate(p.a); fctx.fillStyle = p.c; fctx.globalAlpha = Math.min(1, p.life / 30);
    fctx.fillRect(-p.r, -p.r / 2, p.r * 2, p.r); fctx.restore();
  }
  if (parts.length) requestAnimationFrame(fxLoop); else { fxRun = false; fctx.clearRect(0, 0, fx.width, fx.height); }
}
function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('show'), 2600); }

// ---------- Bildschirme ----------
function show(id) { document.querySelectorAll('.screen').forEach(s => s.classList.toggle('show', s.id === id)); scrollTo(0, 0); }

// ---------- Fragenauswahl ----------
// Bevorzugt ungesehene Fragen, dann zuletzt falsch beantwortete, dann selten richtig beantwortete.
function pick(pool, n, rnd) {
  if (rnd) return shuffle(pool, rnd).slice(0, n);
  const pr = q => { const s = S.stats[q.id]; if (!s) return 0; if (s[2]) return 1; return 2 + s[1]; };
  return pool.map(q => [pr(q) + Math.random() * 1.5, q]).sort((a, b) => a[0] - b[0]).slice(0, n).map(x => x[1]);
}
function poolFor({ cat, lvls }) { return DB.filter(q => usable(q) && (!cat || q.cat === cat) && (!lvls || lvls.includes(q.lvl))); }
function careerMix(L) {
  if (L <= 3) return [1, 1, 1, 1, 1, 1, 1, 1, 1, 2];
  if (L <= 6) return [1, 1, 1, 1, 1, 2, 2, 2, 2, 2];
  if (L <= 10) return [1, 1, 2, 2, 2, 2, 2, 2, 3, 3];
  if (L <= 15) return [2, 2, 2, 2, 2, 3, 3, 3, 3, 3];
  return [2, 2, 3, 3, 3, 3, 3, 3, 3, 3];
}
function buildByMix(mix, rnd) {
  const out = [], used = new Set();
  for (const l of [1, 2, 3]) {
    const k = mix.filter(x => x === l).length; if (!k) continue;
    const pool = poolFor({ lvls: [l] }).filter(q => !used.has(q.id));
    // Themen möglichst gemischt halten
    const chosen = []; const perCat = {};
    const ordered = pick(pool, pool.length, rnd);
    for (const q of ordered) { if (chosen.length >= k) break; if (perCat[q.cat]) continue; perCat[q.cat] = 1; chosen.push(q); used.add(q.id); }
    for (const q of ordered) { if (chosen.length >= k) break; if (!used.has(q.id)) { chosen.push(q); used.add(q.id); } }
    out.push(...chosen);
  }
  return out; // von leicht nach schwer
}

// ---------- Spielzustand ----------
let G = null;
function start(mode, opts = {}) {
  let qs = [], title = '';
  if (mode === 'cat') {
    const lvls = opts.lvl ? [opts.lvl] : [1, 2, 3];
    qs = pick(poolFor({ cat: opts.cat, lvls }), 10); title = CAT[opts.cat].name + ' · ' + (opts.lvl ? LVL_NAME[opts.lvl] : 'Gemischt');
  } else if (mode === 'mix') {
    qs = opts.lvl ? pick(poolFor({ lvls: [opts.lvl] }), 10) : buildByMix([1, 1, 1, 2, 2, 2, 2, 3, 3, 3]); title = 'Bunter Mix · ' + (opts.lvl ? LVL_NAME[opts.lvl] : 'Gemischt');
  } else if (mode === 'career') {
    qs = buildByMix(careerMix(S.career)); title = 'Karriere · Level ' + S.career;
  } else if (mode === 'daily') {
    const d = today(); const rnd = seeded(parseInt(d.replace(/-/g, ''), 10));
    qs = buildByMix([1, 1, 1, 1, 2, 2, 2, 2, 3, 3], rnd); title = 'Tagesquiz ' + d.split('-').reverse().join('.');
  } else if (mode === 'mistakes') {
    qs = shuffle(DB.filter(q => usable(q) && S.stats[q.id] && S.stats[q.id][2])).slice(0, 10); title = 'Fehler-Training';
  } else if (mode === 'blitz') {
    qs = pick(poolFor({ lvls: [1, 2] }), 200); title = 'Blitzrunde';
  } else if (mode === 'survive') {
    qs = []; title = 'Überleben';
  }
  if (!qs.length && mode !== 'survive') { toast('Hier gibt es gerade keine Fragen.'); return; }
  G = { mode, opts, qs, i: 0, score: 0, right: 0, combo: 0, maxCombo: 0, lives: 3, wrong: [], j50: 2, jSkip: 1, title, startXp: S.xp, timeLeft: 60, survLvl: 1, answered: 0, seenIds: new Set() };
  $('jokers').hidden = mode === 'blitz' || mode === 'survive';
  $('j50').textContent = '✂️ 50:50 (' + G.j50 + ')'; $('jSkip').textContent = '⏭️ Überspringen (' + G.jSkip + ')';
  $('j50').disabled = $('jSkip').disabled = false;
  show('quiz');
  if (mode === 'blitz') startBlitzClock();
  next();
}
function survivalQuestion() {
  const lvl = G.right < 6 ? 1 : G.right < 14 ? 2 : 3;
  const pool = poolFor({ lvls: [lvl] }).filter(q => !G.seenIds.has(q.id));
  return pick(pool, 1)[0];
}
function next() {
  clearInterval(G.qTimer);
  if (G.mode === 'survive') { if (G.lives <= 0) return finish(); const q = survivalQuestion(); if (!q) return finish(); G.qs[G.i] = q; }
  if (G.mode === 'blitz' && G.timeLeft <= 0) return finish();
  if (G.i >= G.qs.length) return finish();
  const q = G.qs[G.i]; G.cur = q; G.seenIds.add(q.id); G.locked = false; G.t0 = Date.now();
  const cat = CAT[q.cat];
  $('qChip').textContent = cat.e + ' ' + cat.name + ' · ' + LVL_NAME[q.lvl];
  $('qChip').style.background = cat.c;
  $('qText').textContent = q.q;
  $('qFlag').hidden = !q.flag; $('qFlag').textContent = q.flag || '';
  const opts = shuffle([q.a, ...q.w]);
  const box = $('answers'); box.innerHTML = '';
  opts.forEach((o, k) => {
    const b = document.createElement('button'); b.className = 'ans'; b.innerHTML = `<span class="k">${'ABCD'[k]}</span><span></span>`;
    b.lastChild.textContent = o; b.dataset.v = o; b.onclick = () => answer(b); box.appendChild(b);
  });
  $('feedback').className = 'feedback'; $('btnNext').hidden = true;
  $('j50').disabled = G.j50 <= 0; $('jSkip').disabled = G.jSkip <= 0;
  hud();
  const timed = S.settings.timer && G.mode !== 'blitz';
  $('timer').hidden = !timed && G.mode !== 'blitz';
  if (timed) {
    const T = 20000; $('timer').classList.remove('warn');
    G.qTimer = setInterval(() => {
      const left = T - (Date.now() - G.t0); $('timerBar').style.width = Math.max(0, left / T * 100) + '%';
      $('timer').classList.toggle('warn', left < 5000);
      if (left <= 0) { clearInterval(G.qTimer); answer(null); }
    }, 100);
  }
}
function hud() {
  const m = G.mode;
  let prog = m === 'blitz' ? (G.timeLeft / 60) : m === 'survive' ? Math.min(1, G.right / 30) : G.i / G.qs.length;
  $('qProg').style.width = (prog * 100) + '%';
  $('qHud').textContent = m === 'survive' ? '❤️'.repeat(G.lives) + '🖤'.repeat(3 - G.lives) + ' ' + G.right
    : m === 'blitz' ? '⏱️ ' + Math.ceil(G.timeLeft) + ' s · ' + G.right
      : '⭐ ' + fmt(G.score);
}
function startBlitzClock() {
  $('timer').hidden = false;
  G.blitzT = setInterval(() => {
    G.timeLeft -= .1; $('timerBar').style.width = Math.max(0, G.timeLeft / 60 * 100) + '%';
    $('timer').classList.toggle('warn', G.timeLeft < 10);
    if (G.timeLeft <= 10 && Math.abs(G.timeLeft - Math.round(G.timeLeft)) < .05) SND.tick();
    hud();
    if (G.timeLeft <= 0) { clearInterval(G.blitzT); if (!G.locked) finish(); }
  }, 100);
}
function record(q, ok) {
  const s = S.stats[q.id] || [0, 0, 0];
  s[0]++; if (ok) { s[1]++; s[2] = 0; } else s[2] = 1;
  S.stats[q.id] = s; S.total++; if (ok) S.right++;
  if (!S.catsPlayed.includes(q.cat)) S.catsPlayed.push(q.cat);
}
function answer(btn) {
  if (G.locked) return; G.locked = true; clearInterval(G.qTimer);
  const q = G.cur, ok = !!btn && btn.dataset.v === q.a;
  const buttons = [...document.querySelectorAll('.ans')];
  buttons.forEach(b => { b.disabled = true; if (b.dataset.v === q.a) b.classList.add('ok'); });
  if (btn && !ok) btn.classList.add('bad');
  record(q, ok); G.answered++;
  const secs = (Date.now() - G.t0) / 1000;
  if (ok) {
    G.right++; G.combo++; G.maxCombo = Math.max(G.maxCombo, G.combo);
    const mult = G.combo >= 6 ? 3 : G.combo >= 3 ? 2 : 1;
    const pts = Math.round((q.lvl * 100 + Math.max(0, 50 - secs * 5)) * mult);
    G.score += pts;
    SND.ok(); vib(15);
    if (G.combo === 3 || G.combo === 6 || (G.combo >= 10 && G.combo % 5 === 0)) { comboPop(G.combo >= 6 ? `🔥 ${G.combo}er-Serie! ×3` : `🔥 ${G.combo}er-Serie! ×2`); confetti(40, .4); }
  } else {
    G.combo = 0; G.wrong.push({ q, given: btn ? btn.dataset.v : '(Zeit abgelaufen)' });
    SND.bad(); vib([30, 40, 30]);
    if (G.mode === 'survive') G.lives--;
    if (G.mode === 'blitz') G.timeLeft = Math.max(0, G.timeLeft - 3);
  }
  hud(); save();
  if (G.mode === 'blitz') { G.i++; setTimeout(() => G.timeLeft > 0 ? next() : finish(), ok ? 350 : 750); return; }
  const fb = $('feedback'); fb.className = 'feedback show ' + (ok ? 'ok' : 'bad');
  const praise = ['Richtig!', 'Super!', 'Stark!', 'Genau!', 'Klasse!', 'Volltreffer!', 'Bravo!'];
  $('fbTitle').textContent = ok ? '✅ ' + praise[Math.floor(Math.random() * praise.length)] : (btn ? '❌ Leider falsch' : '⏰ Zeit abgelaufen');
  $('fbText').textContent = (ok ? '' : 'Richtig ist: ' + q.a + '. ') + (q.info || '');
  $('fbText').hidden = !$('fbText').textContent;
  $('btnNext').hidden = false;
  $('btnNext').textContent = (G.mode === 'survive' && G.lives <= 0) || (G.mode !== 'survive' && G.i + 1 >= G.qs.length) ? 'Zum Ergebnis' : 'Weiter';
  $('btnNext').focus({ preventScroll: true });
  G.i++;
}
function comboPop(t) { const c = $('combo'); c.textContent = t; c.classList.remove('go'); void c.offsetWidth; c.classList.add('go'); }
$('btnNext').onclick = () => next();
$('j50').onclick = () => {
  if (G.locked || G.j50 <= 0) return; G.j50--; $('j50').textContent = '✂️ 50:50 (' + G.j50 + ')'; $('j50').disabled = true;
  const wrong = shuffle([...document.querySelectorAll('.ans')].filter(b => b.dataset.v !== G.cur.a)).slice(0, 2);
  wrong.forEach(b => { b.classList.add('gone'); b.disabled = true; });
};
$('jSkip').onclick = () => {
  if (G.locked || G.jSkip <= 0) return; G.jSkip--; $('jSkip').textContent = '⏭️ Überspringen (' + G.jSkip + ')';
  // Ersatzfrage aus demselben Pool ans Ende hängen
  const q = G.cur; const alt = DB.filter(x => usable(x) && x.lvl === q.lvl && (G.mode === 'cat' ? x.cat === q.cat : true) && !G.qs.includes(x));
  G.qs.splice(G.i, 1); if (alt.length) G.qs.push(pick(alt, 1)[0]);
  next();
};
$('qClose').onclick = () => { if (confirm('Runde wirklich beenden?')) { clearInterval(G.blitzT); clearInterval(G.qTimer); G = null; home(); } };
document.addEventListener('keydown', e => {
  if (!G || !$('quiz').classList.contains('show')) return;
  if (!G.locked && '1234abcd'.includes(e.key.toLowerCase())) { const k = '1234abcd'.indexOf(e.key.toLowerCase()) % 4; const b = document.querySelectorAll('.ans')[k]; if (b && !b.disabled) answer(b); }
  else if (G.locked && e.key === 'Enter' && !$('btnNext').hidden) { e.preventDefault(); next(); }
});

// ---------- Ergebnis ----------
function finish() {
  clearInterval(G.blitzT); clearInterval(G.qTimer);
  const m = G.mode, n = m === 'blitz' || m === 'survive' ? G.answered : G.qs.length;
  const ratio = n ? G.right / n : 0;
  const stars = m === 'blitz' ? (G.right >= 20 ? 3 : G.right >= 12 ? 2 : G.right >= 6 ? 1 : 0)
    : m === 'survive' ? (G.right >= 25 ? 3 : G.right >= 12 ? 2 : G.right >= 5 ? 1 : 0)
      : ratio >= .9 ? 3 : ratio >= .7 ? 2 : ratio >= .5 ? 1 : 0;
  const oldLvl = levelOf(S.xp);
  const xp = G.right * 10 + stars * 15 + (G.maxCombo >= 5 ? 20 : 0);
  S.xp += xp; S.rounds++; S.bestCombo = Math.max(S.bestCombo, G.maxCombo);
  if (m !== 'blitz' && m !== 'survive' && G.right === n && n >= 10) S.perfect++;
  let title = ['Weiter üben!', 'Gut gemacht!', 'Richtig stark!', 'Grandios!'][stars];
  let extra = '';
  if (m === 'cat') { const k = G.opts.cat + '_' + (G.opts.lvl || 0); S.stars[k] = Math.max(S.stars[k] || 0, stars); }
  if (m === 'career') {
    if (G.right >= 7) { S.career++; title = '🎉 Level geschafft!'; extra = 'Weiter geht es mit Karriere-Level ' + S.career; }
    else { title = 'Knapp vorbei!'; extra = 'Du brauchst 7 richtige Antworten. Versuch es gleich nochmal!'; }
  }
  if (m === 'daily') { if (S.daily.date !== today()) { S.daily = { date: today(), score: G.score, right: G.right }; } else extra = 'Gewertet wird dein erster Versuch von heute.'; }
  if (m === 'blitz') { if (G.right > S.best.blitz) { S.best.blitz = G.right; extra = '🏅 Neuer Rekord!'; } }
  if (m === 'survive') { if (G.right > S.best.survive) { S.best.survive = G.right; extra = '🏅 Neuer Rekord!'; } }
  // Tagesserie
  const d = today();
  if (S.streak.last !== d) {
    S.streak.n = S.streak.last === yesterday() ? S.streak.n + 1 : 1; S.streak.last = d;
    if (S.streak.n > 1) extra += (extra ? ' ' : '') + '🔥 ' + S.streak.n + ' Tage in Folge!';
  }
  const newLvl = levelOf(S.xp);
  const newBadges = checkBadges();
  save();

  $('rTitle').textContent = title;
  $('rStars').textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
  $('rStars').style.color = stars ? 'var(--sun)' : 'var(--muted)';
  $('rScore').textContent = fmt(m === 'blitz' || m === 'survive' ? G.right : G.score);
  $('rScore').nextElementSibling.textContent = m === 'blitz' || m === 'survive' ? 'richtige Antworten' : 'Punkte';
  $('rRight').textContent = G.right + '/' + n; $('rCombo').textContent = G.maxCombo; $('rXp').textContent = '+' + xp;
  $('rLevel').textContent = (newLvl > oldLvl ? `⬆️ Level ${newLvl}: ${titleOf(newLvl)}! ` : '') + extra;
  const rv = $('rReview'); rv.innerHTML = '';
  if (G.wrong.length) {
    const h = document.createElement('h2'); h.textContent = 'Das merken wir uns'; rv.appendChild(h);
    for (const w of G.wrong) {
      const d2 = document.createElement('div'); d2.className = 'rv';
      d2.innerHTML = '<div></div><div class="y"></div><div class="c"></div><div class="small muted"></div>';
      d2.children[0].textContent = (w.q.flag ? w.q.flag + ' ' : '') + w.q.q;
      d2.children[1].textContent = w.given; d2.children[2].textContent = '✓ ' + w.q.a; d2.children[3].textContent = w.q.info;
      rv.appendChild(d2);
    }
  }
  show('result');
  if (stars >= 2 || newLvl > oldLvl) { SND.win(); confetti(stars === 3 ? 160 : 90, .3); }
  newBadges.forEach((b, i) => setTimeout(() => toast('Neues Abzeichen: ' + b.e + ' ' + b.n), 900 + i * 2800));
  $('rAgain').onclick = () => start(G.mode, G.opts);
}
$('rHome').onclick = () => home();

// ---------- Abzeichen ----------
const BADGES = [
  { id: 'first', e: '🎈', n: 'Erste Runde', t: 'Eine Runde gespielt', ok: () => S.rounds >= 1 },
  { id: 'perfect', e: '💯', n: 'Perfekt', t: 'Eine Runde ohne Fehler', ok: () => S.perfect >= 1 },
  { id: 'perfect5', e: '👑', n: 'Fehlerlos ×5', t: '5 perfekte Runden', ok: () => S.perfect >= 5 },
  { id: 'combo10', e: '🔥', n: 'Heiße Serie', t: '10 richtige am Stück', ok: () => S.bestCombo >= 10 },
  { id: 'combo25', e: '☄️', n: 'Unaufhaltsam', t: '25 richtige am Stück', ok: () => S.bestCombo >= 25 },
  { id: 'r100', e: '🥉', n: '100 richtig', t: '100 richtige Antworten', ok: () => S.right >= 100 },
  { id: 'r500', e: '🥈', n: '500 richtig', t: '500 richtige Antworten', ok: () => S.right >= 500 },
  { id: 'r1000', e: '🥇', n: '1000 richtig', t: '1.000 richtige Antworten', ok: () => S.right >= 1000 },
  { id: 'allcats', e: '🧭', n: 'Allrounder', t: 'Jedes Thema gespielt', ok: () => S.catsPlayed.length >= CATS.length },
  { id: 'c5', e: '🧗', n: 'Aufsteiger', t: 'Karriere-Level 5 erreicht', ok: () => S.career >= 5 },
  { id: 'c10', e: '⛰️', n: 'Bergsteiger', t: 'Karriere-Level 10 erreicht', ok: () => S.career >= 10 },
  { id: 'c20', e: '🏔️', n: 'Gipfelstürmer', t: 'Karriere-Level 20 erreicht', ok: () => S.career >= 20 },
  { id: 'blitz15', e: '⚡', n: 'Blitzmerker', t: '15 richtige in der Blitzrunde', ok: () => S.best.blitz >= 15 },
  { id: 'surv20', e: '🛡️', n: 'Überlebenskünstler', t: '20 richtige im Überleben', ok: () => S.best.survive >= 20 },
  { id: 's3', e: '📆', n: '3 Tage', t: '3 Tage in Folge gespielt', ok: () => S.streak.n >= 3 },
  { id: 's7', e: '🗓️', n: 'Eine Woche', t: '7 Tage in Folge gespielt', ok: () => S.streak.n >= 7 },
  { id: 's30', e: '🏆', n: 'Ein Monat', t: '30 Tage in Folge gespielt', ok: () => S.streak.n >= 30 },
  { id: 'world', e: '✈️', n: 'Weltenbummler', t: '50 Länderfragen richtig', ok: () => Object.entries(S.stats).filter(([k, v]) => /^[HRF][A-Z]{2}$/.test(k) && v[1] > 0).length >= 50 },
  { id: 'hard', e: '🧠', n: 'Harte Nuss', t: '3 Sterne auf „Schwer“ in einem Thema', ok: () => Object.entries(S.stars).some(([k, v]) => k.endsWith('_3') && v === 3) },
  { id: 'lvl10', e: '🎓', n: 'Level 10', t: 'Spielerlevel 10 erreicht', ok: () => levelOf(S.xp) >= 10 },
];
function checkBadges() {
  const got = [];
  for (const b of BADGES) if (!S.badges.includes(b.id) && b.ok()) { S.badges.push(b.id); got.push(b); }
  return got;
}

// ---------- Startseite ----------
function catProgress(cat) {
  const qs = DB.filter(q => q.cat === cat && usable(q));
  const done = qs.filter(q => S.stats[q.id] && S.stats[q.id][1] > 0).length;
  return [done, qs.length];
}
function home() {
  G = null;
  const L = levelOf(S.xp), a = xpFor(L), b = xpFor(L + 1);
  $('lvlTitle').textContent = `Level ${L} · ${titleOf(L)}`;
  $('xpBar').style.width = ((S.xp - a) / (b - a) * 100) + '%';
  $('xpText').textContent = `${fmt(S.xp - a)} / ${fmt(b - a)} XP bis Level ${L + 1}`;
  $('avatar').textContent = ['🐣', '🦉', '🦊', '🐬', '🦁', '🐉', '🧙'][Math.min(6, Math.floor((L - 1) / 3))];
  const alive = S.streak.last === today() || S.streak.last === yesterday();
  $('streak').textContent = '🔥 ' + (alive ? S.streak.n : 0);
  $('careerTitle').textContent = 'Karriere: Level ' + S.career;
  const mix = careerMix(S.career); const lv = [...new Set(mix)].map(x => LVL_NAME[x]).join(' + ');
  $('careerSub').textContent = `10 Fragen (${lv}), 7 richtig zum Aufstieg`;
  const dd = S.daily.date === today();
  $('dailySub').textContent = dd ? `Heute: ${S.daily.right}/10 ✓` : '10 Fragen, jeden Tag neu';
  $('btnDaily').classList.toggle('done', dd);
  $('blitzSub').textContent = S.best.blitz ? 'Rekord: ' + S.best.blitz + ' richtige' : '60 Sekunden Vollgas';
  $('surviveSub').textContent = S.best.survive ? 'Rekord: ' + S.best.survive + ' richtige' : '3 Leben, wird immer schwerer';
  const nm = DB.filter(q => usable(q) && S.stats[q.id] && S.stats[q.id][2]).length;
  $('mistakeSub').textContent = nm ? `${nm} Fragen warten auf eine Revanche` : 'Noch keine Fehler gesammelt. Sehr gut!';
  const box = $('cats'); box.innerHTML = '';
  for (const c of CATS) {
    const [done, all] = catProgress(c.id);
    const b = document.createElement('button'); b.className = 'cat'; b.style.background = c.c;
    b.innerHTML = `<span class="e">${c.e}</span><b></b><div class="mini"><i style="width:${all ? done / all * 100 : 0}%"></i></div><small>${done} / ${all} gelöst</small>`;
    b.querySelector('b').textContent = c.name; b.onclick = () => openSheet(c.id); box.appendChild(b);
  }
  $('countInfo').textContent = `${fmt(DB.filter(usable).length)} Fragen in ${CATS.length} Themen`;
  show('home');
}
function openSheet(cat) {
  const c = cat ? CAT[cat] : { e: '🎲', name: 'Bunter Mix' };
  $('shEmoji').textContent = c.e; $('shTitle').textContent = c.name;
  const [done, all] = cat ? catProgress(cat) : [0, 0];
  $('shInfo').textContent = cat ? `${done} von ${all} Fragen schon richtig beantwortet` : 'Fragen aus allen Themen';
  const box = $('shDiffs'); box.innerHTML = '';
  const rows = [[1, '🟢', 'Leicht', 'Zum Warmwerden'], [2, '🟡', 'Mittel', 'Jetzt wird’s spannend'], [3, '🔴', 'Schwer', 'Für echte Profis'], [0, '🌈', 'Gemischt', 'Von allem etwas']];
  for (const [l, e, n, t] of rows) {
    const st = cat ? (S.stars[cat + '_' + l] || 0) : -1;
    const cnt = poolFor({ cat, lvls: l ? [l] : null }).length;
    const b = document.createElement('button'); b.className = 'diff';
    b.innerHTML = `<span class="e">${e}</span><span class="grow"><b>${n}</b><br><span class="small muted">${t} · ${cnt} Fragen</span></span>` + (st >= 0 ? `<span class="stars" style="color:var(--sun)">${'★'.repeat(st)}${'☆'.repeat(3 - st)}</span>` : '');
    b.onclick = () => { closeSheet(); start(cat ? 'cat' : 'mix', { cat, lvl: l }); };
    box.appendChild(b);
  }
  $('sheet').classList.add('show');
}
function closeSheet() { $('sheet').classList.remove('show'); }
$('shClose').onclick = closeSheet;
$('sheet').onclick = e => { if (e.target === $('sheet')) closeSheet(); };
$('btnCareer').onclick = () => start('career');
$('btnDaily').onclick = () => start('daily');
$('btnBlitz').onclick = () => start('blitz');
$('btnSurvive').onclick = () => start('survive');
$('btnMix').onclick = () => openSheet(null);
$('btnMistakes').onclick = () => start('mistakes');

// ---------- Statistik ----------
$('btnStats').onclick = () => {
  const acc = S.total ? Math.round(S.right / S.total * 100) : 0;
  $('sTotals').innerHTML = `<div class="box"><b>${fmt(S.total)}</b><span>Antworten</span></div><div class="box"><b>${acc} %</b><span>Trefferquote</span></div><div class="box"><b>${S.bestCombo}</b><span>beste Serie</span></div>`
    + `<div class="box"><b>${S.career}</b><span>Karriere-Level</span></div><div class="box"><b>${S.best.blitz}</b><span>Blitz-Rekord</span></div><div class="box"><b>${S.best.survive}</b><span>Überleben-Rekord</span></div>`;
  $('sBadges').innerHTML = BADGES.map(b => `<div class="badge ${S.badges.includes(b.id) ? '' : 'off'}"><span class="e">${b.e}</span><b>${b.n}</b><br><span class="muted">${b.t}</span></div>`).join('');
  $('sCats').innerHTML = CATS.map(c => {
    const ids = DB.filter(q => q.cat === c.id).map(q => q.id); let s = 0, r = 0;
    for (const id of ids) { const v = S.stats[id]; if (v) { s += v[0]; r += v[1]; } }
    const p = s ? Math.round(r / s * 100) : 0;
    return `<div class="statrow"><span class="n">${c.e} ${c.name}</span><div class="bar"><i style="width:${p}%"></i></div><span style="width:44px;text-align:right">${s ? p + ' %' : '–'}</span></div>`;
  }).join('');
  show('stats');
};
document.querySelectorAll('[data-home]').forEach(b => b.onclick = home);

// ---------- Einstellungen ----------
function renderSettings() { document.querySelectorAll('[data-set]').forEach(t => t.classList.toggle('on', !!S.settings[t.dataset.set])); }
document.querySelectorAll('[data-set]').forEach(t => t.onclick = () => { S.settings[t.dataset.set] = !S.settings[t.dataset.set]; save(); renderSettings(); });
$('btnSettings').onclick = () => { renderSettings(); if (!FLAG_OK) document.querySelector('[data-set=flags]').parentElement.hidden = true; show('settings'); };
$('btnReset').onclick = () => { if (confirm('Wirklich den gesamten Fortschritt löschen?')) { localStorage.removeItem(KEY); location.reload(); } };

home();
