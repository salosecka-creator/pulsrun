// Laufband-Modi: Quiz (Kopf neigen) und Federjagd (zielen mit der Hand, schießen mit dem anderen Arm).
import { video, initCam, detect, vis } from './pose.js';
import { QUIZ } from './quizdata.js';

const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = t => Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');

let H;                       // Verbindung zum Hauptspiel
let mode = null;             // 'quiz' | 'shoot' | null
let useCam = false, paused = false, elapsed = 0, lastT = 0;
const ov = $('overlay'), octx = ov.getContext('2d');

/* ---------- gemeinsame Hilfen ---------- */
function padKmh() { return clamp(parseFloat($('padSpeed').value) || 4, .5, 12); }
// MET für Gehen grob aus der Geschwindigkeit (Compendium of Physical Activities), plus Zuschlag für Armarbeit
function kcal(seconds, armBonus) { const met = clamp(1 + .55 * padKmh(), 2, 7) + armBonus; return met * H.weight() * seconds / 3600; }
function camSmall(on) { $('cam').classList.toggle('on', on); $('cam').classList.remove('big'); }
function camBig() { $('cam').classList.add('on', 'big'); }
function drawSkel(lm) {
  if (ov.width !== video.videoWidth) { ov.width = video.videoWidth || 480; ov.height = video.videoHeight || 640; }
  octx.clearRect(0, 0, ov.width, ov.height); if (!lm) return;
  const W = ov.width, Hh = ov.height;
  octx.lineWidth = Math.max(3, W / 90); octx.strokeStyle = '#ffd166'; octx.lineCap = 'round';
  for (const [a, b] of [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [2, 5]]) {
    if (!vis(lm, a, .4) || !vis(lm, b, .4)) continue;
    octx.beginPath(); octx.moveTo(lm[a].x * W, lm[a].y * Hh); octx.lineTo(lm[b].x * W, lm[b].y * Hh); octx.stroke();
  }
}
function showScreen(id) { H.show(id); }
function finishToMenu() { stop(); H.exit(); }
function stop() {
  mode = null; paused = false;
  $('quizUI').classList.remove('show'); $('shootUI').classList.remove('show'); $('shootCv').classList.remove('show');
  $('padCalib').classList.remove('show'); camSmall(false); H.setRender(true);
}
function endScreen(title, items, extraHtml, again) {
  $('padEndTitle').textContent = title;
  $('padStats').innerHTML = items.map(([v, l]) => `<div><b>${esc(v)}</b><span>${esc(l)}</span></div>`).join('');
  $('padExtra').innerHTML = extraHtml || '';
  padAgain = again;
  $('quizUI').classList.remove('show'); $('shootUI').classList.remove('show'); $('shootCv').classList.remove('show'); camSmall(false);
  mode = null; H.setRender(true); showScreen('sPadEnd');
}
let padAgain = null;

// Kalibrierung für den Oberkörper: Schultern (und für das Quiz die Augen) müssen sichtbar sein
let calib = null;
function startCalib(need, msgOk, done) {
  calib = { t: 0, rolls: [], need, msgOk, done }; camBig(); $('padCalib').classList.add('show'); H.setRender(true);
}
function calibStep(dt, lm) {
  let ok = !!lm && calib.need.every(i => vis(lm, i)), msg;
  if (!lm) msg = 'Stell dich vor die Kamera';
  else if (!ok) msg = calib.need.includes(16) ? 'Kopf, Schultern und Hände müssen im Bild sein' : 'Kopf und Schultern müssen im Bild sein';
  else msg = calib.msgOk;
  if (ok) { calib.t += dt; const r = headRoll(lm); if (r !== null) calib.rolls.push(r); } else { calib.t = 0; calib.rolls = []; }
  $('padCalibMsg').textContent = msg; $('padCalibBar').style.width = clamp(calib.t / 1.5, 0, 1) * 100 + '%';
  if (calib.t >= 1.5) {
    const c = calib; calib = null; $('padCalib').classList.remove('show'); camSmall(true);
    c.done(c.rolls.length ? c.rolls.reduce((a, b) => a + b, 0) / c.rolls.length : 0);
  }
}

/* ---------- Quiz ---------- */
// Kopfneigung: >0 = Kopf zur eigenen linken Schulter (Auge 2 = linkes Auge der Person)
function headRoll(lm) {
  if (!vis(lm, 2) || !vis(lm, 5)) return null;
  const vw = video.videoWidth || 640, vh = video.videoHeight || 480, dx = Math.abs(lm[2].x - lm[5].x) * vw;
  if (dx < 4) return null;
  return ((lm[2].y - lm[5].y) * vh) / dx;
}
const Q_TIME = 15, HOLD = .55, TILT = .3;
let Z = null;
function startQuiz(cat, quiz) {
  H.enter('quiz'); H.setWalk(padKmh());
  Z = { cat, quiz, list: shuffle(quiz.q).map(([q, r, w]) => ({ q, r, opts: shuffle([r, w]) })), i: -1, right: 0, missed: [], t: 0,
    phase: 'wait', pick: null, hold: 0, holdSide: null, armed: true, neutral: 0, reveal: 0 };
  mode = 'quiz'; elapsed = 0; paused = false;
  $('qTitle').textContent = quiz.name;
  for (const b of [$('qA'), $('qB')]) b.querySelector('small').textContent = useCam ? (b.id === 'qA' ? '← Kopf links neigen' : 'Kopf rechts neigen →') : 'Antippen';
  if (useCam) startCalib([0, 2, 5, 11, 12], 'Gut so! Schau kurz gerade in die Kamera', n => { Z.neutral = n; nextQuestion(); });
  else { camSmall(false); nextQuestion(); }
}
function nextQuestion() {
  Z.i++;
  if (Z.i >= Z.list.length) return endQuiz();
  const it = Z.list[Z.i];
  Z.t = Q_TIME; Z.phase = 'ask'; Z.pick = null; Z.hold = 0; Z.holdSide = null;
  $('qCount').textContent = `${Z.i + 1} / ${Z.list.length}`;
  $('qQuestion').textContent = it.q;
  for (const [k, b] of [[0, $('qA')], [1, $('qB')]]) { b.querySelector('span').textContent = it.opts[k]; b.className = 'ans'; b.querySelector('.fill').style.width = '0'; }
  $('quizUI').classList.add('show');
  $('qStatus').textContent = useCam && !Z.armed ? 'Kopf wieder gerade halten' : '';
}
function answer(k) {
  if (Z.phase !== 'ask') return;
  const it = Z.list[Z.i], ok = k !== null && it.opts[k] === it.r;
  Z.phase = 'reveal'; Z.reveal = 1.7; Z.armed = false;
  const ri = it.opts.indexOf(it.r);
  [$('qA'), $('qB')][ri].classList.add('right');
  if (k !== null && !ok) [$('qA'), $('qB')][k].classList.add('wrong');
  if (ok) { Z.right++; H.tone(880, 1320, .18, 'triangle', .12); }
  else { Z.missed.push(it); H.tone(260, 160, .3, 'sawtooth', .1); }
  $('qStatus').textContent = k === null ? 'Zeit abgelaufen' : ok ? 'Richtig!' : 'Leider falsch';
}
function quizStep(dt, lm) {
  if (Z.phase === 'ask') {
    Z.t -= dt; $('qTime').style.width = clamp(Z.t / Q_TIME, 0, 1) * 100 + '%';
    if (useCam) {
      const r = headRoll(lm); let side = null;
      if (r !== null) { const d = r - Z.neutral; if (d > TILT) side = 0; else if (d < -TILT) side = 1; if (Math.abs(d) < TILT * .5) Z.armed = true; }
      if (!Z.armed) side = null;
      if (side !== null && side === Z.holdSide) Z.hold += dt; else { Z.holdSide = side; Z.hold = 0; }
      for (const [k, b] of [[0, $('qA')], [1, $('qB')]]) b.querySelector('.fill').style.width = (Z.holdSide === k ? clamp(Z.hold / HOLD, 0, 1) * 100 : 0) + '%';
      $('qStatus').textContent = r === null ? 'Ich sehe dein Gesicht nicht' : !Z.armed ? 'Kopf wieder gerade halten' : '';
      if (Z.hold >= HOLD) answer(Z.holdSide);
    }
    if (Z.t <= 0) answer(null);
  } else if (Z.phase === 'reveal') { Z.reveal -= dt; if (Z.reveal <= 0) nextQuestion(); }
}
function endQuiz() {
  const coins = Z.right * 2 + (Z.right === Z.list.length ? 10 : 0), w = H.addCoins(coins);
  const key = Z.cat.id + '/' + Z.quiz.id, best = H.store.get('quizBest', {});
  const isBest = Z.right > (best[key] ?? -1); if (isBest) { best[key] = Z.right; H.store.set('quizBest', best); }
  const km = padKmh() * elapsed / 3600;
  const items = [[`${Z.right} / ${Z.list.length}`, isBest ? 'Richtig (neuer Bestwert)' : 'Richtig'], [`+${coins}`, `Münzen (jetzt ${w})`],
    [fmt(elapsed), 'Zeit'], [km.toFixed(2).replace('.', ',') + ' km', 'Strecke (aus Tempo)'], [Math.round(kcal(elapsed, 0)) + '', 'kcal (Schätzung)'], [Z.quiz.name, Z.cat.name]];
  const missed = Z.missed.length ? '<h3>Zum Merken</h3><ul class="missed">' + Z.missed.map(m => `<li>${esc(m.q)} <b>${esc(m.r)}</b></li>`).join('') + '</ul>' : '<p class="lead">Alles richtig, stark!</p>';
  const c = Z.cat, q = Z.quiz;
  endScreen(Z.right === Z.list.length ? 'Perfekt!' : 'Quiz beendet', items, missed, () => startQuiz(c, q));
  renderQuizList();
}

/* ---------- Federjagd ---------- */
const cv = $('shootCv'), g = cv.getContext('2d');
const VH = 1000, AMMO = 8;
let S = null;
const LAYERS = { far: { p: .35, size: 30, pts: 25, sp: [70, 120], y: [170, 380] }, mid: { p: .7, size: 56, pts: 10, sp: [110, 190], y: [220, 520] },
  near: { p: 1, size: 100, pts: 5, sp: [150, 250], y: [260, 600] } };
const BIRD_COLS = [['#b5653a', '#f3c79a'], ['#7b5b3a', '#e7cfa4'], ['#c94f3d', '#f6c3a4'], ['#5d6b8a', '#d9dfee']];
function makeScene() {
  const W = 2800;
  const hills = (n, y0, amp, seed) => { const pts = []; for (let i = 0; i <= n; i++) pts.push([i / n, y0 - Math.abs(Math.sin(i * 1.7 + seed)) * amp - Math.sin(i * .6 + seed * 2) * amp * .4]); return pts; };
  const trees = []; for (let i = 0; i < 26; i++) trees.push({ x: rand(0, 1), s: rand(.7, 1.3), dark: Math.random() < .5 });
  const bushes = []; for (let i = 0; i < 7; i++) bushes.push({ x: 200 + i * 380 + rand(-60, 60), s: rand(.9, 1.3) });
  const clouds = []; for (let i = 0; i < 8; i++) clouds.push({ x: rand(0, 1), y: rand(60, 260), s: rand(.7, 1.4) });
  return { W, far: hills(14, 640, 120, 1), mid: hills(10, 720, 90, 4), trees, bushes, clouds, mill: 0.42, crowX: 1500, hat: true };
}
function startShoot(dur) {
  H.enter('shoot'); H.setWalk(padKmh()); H.setRender(false);
  mode = 'shoot'; elapsed = 0; paused = false;
  S = { dur, left: dur, score: 0, shots: 0, hits: 0, ammo: AMMO, reload: 0, birds: [], fx: [], cam: 900, aim: { x: .5, y: .45 }, aimRaw: null,
    spawn: 1, trigArmed: true, downT: 0, scene: makeScene(), flash: 0, millA: 0, msg: '', msgT: 0, pointerDown: false, combo: 0 };
  $('shootCv').classList.add('show'); resizeShoot();
  $('sReload').style.display = useCam ? 'none' : '';
  const go = () => { $('shootUI').classList.add('show'); camSmall(useCam); H.setRender(false); };
  if (useCam) { H.setRender(false); startCalib([0, 11, 12, 15, 16], 'Gut so! Gleich geht es los', go); }
  else go();
}
function resizeShoot() { const d = Math.min(devicePixelRatio, 2); cv.width = innerWidth * d; cv.height = innerHeight * d; }
addEventListener('resize', () => { if (mode === 'shoot') resizeShoot(); });
function view() { const k = cv.height / VH, vw = cv.width / k; return { k, vw, maxCam: Math.max(0, S.scene.W - vw) }; }
function spawnBird() {
  const { vw } = view(), r = Math.random();
  let kind = r < .3 ? 'far' : r < .7 ? 'mid' : 'near';
  const L = LAYERS[kind], dir = Math.random() < .5 ? 1 : -1;
  const gold = Math.random() < .06;
  const screenX = dir > 0 ? -L.size * 1.5 : vw + L.size * 1.5;
  const b = { kind, p: L.p, size: gold ? L.size * .9 : L.size, pts: gold ? 50 : L.pts, gold, x: screenX + S.cam * L.p, y: rand(...L.y), vx: dir * rand(...L.sp) * (gold ? 1.9 : 1),
    ph: Math.random() * 6, col: BIRD_COLS[Math.floor(Math.random() * BIRD_COLS.length)], state: 'fly', vy: 0, rot: 0, t: 0 };
  if (!gold && Math.random() < .22) {
    // Vogel taucht hinter einem Busch auf
    const bu = S.scene.bushes[Math.floor(Math.random() * S.scene.bushes.length)];
    Object.assign(b, { kind: 'near', p: 1, size: 86, pts: 15, x: bu.x, y: 820, vx: 0, state: 'pop', baseY: 820 });
  }
  S.birds.push(b);
}
function birdScreen(b) { const { k } = view(); return { x: (b.x - S.cam * b.p) * k, y: b.y * k, r: b.size * .62 * k }; }
function fire() {
  if (S.reload > 0) return;
  if (S.ammo <= 0) { H.tone(1200, 1100, .05, 'square', .05); S.msg = 'NACHLADEN!'; S.msgT = 1; return; }
  S.ammo--; S.shots++; S.flash = .12; shotSound();
  const ax = S.aim.x * cv.width, ay = S.aim.y * cv.height;
  // von vorne nach hinten prüfen
  const order = [...S.birds].filter(b => b.state === 'fly' || b.state === 'pop').sort((a, b) => b.p - a.p);
  for (const b of order) {
    const s = birdScreen(b);
    if (Math.hypot(ax - s.x, ay - s.y) < s.r) {
      b.state = 'hit'; b.vy = -260; b.vx *= .2; S.hits++; S.combo++;
      const pts = b.pts * (S.combo >= 5 ? 2 : 1); S.score += pts;
      S.fx.push({ t: 'txt', x: s.x, y: s.y - s.r, s: (b.gold ? '+' : '+') + pts, life: 1, col: b.gold ? '#ffd166' : '#fff' });
      for (let i = 0; i < 12; i++) S.fx.push({ t: 'feather', x: s.x, y: s.y, vx: rand(-260, 260), vy: rand(-320, 60), rot: rand(0, 6), vr: rand(-6, 6), life: rand(.8, 1.5), col: b.gold ? '#ffd166' : b.col[0], k: view().k });
      H.tone(520, 180, .18, 'triangle', .12);
      return;
    }
  }
  // Hut der Vogelscheuche
  const { k } = view(), sc = S.scene;
  if (sc.hat) { const hx = (sc.crowX - S.cam) * k, hy = 600 * k; if (Math.hypot(ax - hx, ay - hy) < 40 * k) { sc.hat = false; S.score += 30; S.fx.push({ t: 'hat', x: hx, y: hy, vx: 200, vy: -500, rot: 0, life: 2 }, { t: 'txt', x: hx, y: hy - 50 * k, s: '+30 Bonus', life: 1.2, col: '#ffd166' }); H.tone(660, 1320, .25, 'triangle', .12); return; } }
  S.combo = 0;
}
function shotSound() {
  const ac = H.getAC(); if (!ac) return;
  const len = Math.floor(ac.sampleRate * .22), buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
  const src = ac.createBufferSource(), f = ac.createBiquadFilter(), gn = ac.createGain();
  src.buffer = buf; f.type = 'lowpass'; f.frequency.value = 1800; gn.gain.value = .5;
  src.connect(f).connect(gn).connect(ac.destination); src.start();
}
function doReload() { if (S.ammo === AMMO || S.reload > 0) return; S.reload = .55; H.tone(300, 240, .08, 'square', .06); setTimeout(() => H.tone(420, 380, .08, 'square', .06), 250); }

function shootPose(dt, lm) {
  if (!lm || !vis(lm, 11) || !vis(lm, 12)) return;
  const vw = video.videoWidth || 640, vh = video.videoHeight || 480, P = i => ({ x: (1 - lm[i].x) * vw, y: lm[i].y * vh });
  const right = H.store.get('aimHand', 'right') === 'right';
  const aimI = right ? 16 : 15, trigI = right ? 15 : 16, trigSh = right ? 11 : 12;
  const sL = P(11), sR = P(12), sc = { x: (sL.x + sR.x) / 2, y: (sL.y + sR.y) / 2 }, sw = Math.max(20, Math.hypot(sL.x - sR.x, sL.y - sR.y));
  const aimVis = vis(lm, aimI, .4), trigVis = vis(lm, trigI, .4);
  if (aimVis) {
    let h = P(aimI); const fi = right ? 20 : 19; if (vis(lm, fi, .4)) { const f = P(fi); h = { x: (h.x + f.x * 2) / 3, y: (h.y + f.y * 2) / 3 }; }
    const tx = clamp(.5 + (h.x - sc.x) / (sw * 2.4), 0, 1), ty = clamp(.5 + (h.y - (sc.y - sw * .55)) / (sw * 1.9), 0, 1);
    S.aim.x = lerp(S.aim.x, tx, .55); S.aim.y = lerp(S.aim.y, ty, .55);
  }
  if (trigVis) {
    const t = P(trigI), shY = P(trigSh).y;
    if (S.trigArmed && t.y < shY - sw * .15) { S.trigArmed = false; fire(); }
    if (!S.trigArmed && t.y > shY + sw * .25) S.trigArmed = true;
  }
  // Nachladen: beide Hände unten (oder aus dem Bild)
  const low = i => !vis(lm, i, .4) || P(i).y > sc.y + sw * 1.45;
  if (low(15) && low(16)) { if (S.downT >= 0) { S.downT += dt; if (S.downT > .25) { doReload(); S.downT = -1; } } }
  else S.downT = 0;
}
function shootStep(dt, lm) {
  if (useCam) shootPose(dt, lm);
  S.left -= dt; S.millA += dt * 1.2;
  const { k, vw, maxCam } = view();
  // Schwenken am Bildrand (bei Touch nur während des Antippens)
  if (useCam || S.pointerDown) {
    if (S.aim.x < .12) S.cam -= (.12 - S.aim.x) / .12 * 1000 * dt;
    if (S.aim.x > .88) S.cam += (S.aim.x - .88) / .12 * 1000 * dt;
  }
  S.cam = clamp(S.cam, 0, maxCam);
  if (S.reload > 0) { S.reload -= dt; if (S.reload <= 0) { S.ammo = AMMO; S.reload = 0; } }
  const prog = 1 - S.left / S.dur;
  S.spawn -= dt; const alive = S.birds.filter(b => b.state !== 'hit').length;
  if (S.spawn <= 0 && alive < 4 + prog * 5) { spawnBird(); S.spawn = lerp(1.1, .45, prog) * rand(.6, 1.3); }
  for (const b of S.birds) {
    b.t += dt; b.ph += dt * (b.gold ? 22 : 14);
    if (b.state === 'fly') { b.x += b.vx * dt; b.y += Math.sin(b.t * 2 + b.ph * .05) * 30 * dt; }
    else if (b.state === 'pop') { const up = b.t < .4 ? b.t / .4 : b.t < 1.8 ? 1 : 1 - (b.t - 1.8) / .4; b.y = b.baseY - up * 170; if (b.t > 2.2) b.state = 'gone'; }
    else if (b.state === 'hit') { b.vy += 900 * dt; b.y += b.vy * dt; b.x += b.vx * dt; b.rot += dt * 9; if (b.y > 1200) b.state = 'gone'; }
    const sx = (b.x - S.cam * b.p); if (b.state === 'fly' && (sx < -400 || sx > vw + 400)) b.state = 'gone';
  }
  S.birds = S.birds.filter(b => b.state !== 'gone');
  for (const f of S.fx) { f.life -= dt; if (f.t === 'feather') { f.vy += 300 * dt; f.vx *= .97; f.x += f.vx * dt * k; f.y += f.vy * dt * k; f.rot += f.vr * dt; } else if (f.t === 'hat') { f.vy += 900 * dt; f.x += f.vx * dt * k; f.y += f.vy * dt * k; f.rot += dt * 8; } else f.y -= 40 * dt * k; }
  S.fx = S.fx.filter(f => f.life > 0);
  S.flash = Math.max(0, S.flash - dt); S.msgT -= dt;
  if (S.ammo === 0 && S.reload <= 0 && S.msgT <= 0) { S.msg = useCam ? 'NACHLADEN: beide Arme runter' : 'NACHLADEN!'; S.msgT = .1; }
  drawShoot();
  if (S.left <= 0) endShoot();
}
function poly(pts, W, off, base, col) {
  g.fillStyle = col; g.beginPath(); g.moveTo(-off, base);
  for (const [x, y] of pts) g.lineTo(x * W - off, y * (cv.height / VH));
  g.lineTo(W - off, base); g.closePath(); g.fill();
}
function drawBird(b) {
  const s = birdScreen(b), r = s.r / .62 * .5, dir = b.vx >= 0 ? 1 : -1;
  g.save(); g.translate(s.x, s.y); if (b.state === 'hit') g.rotate(b.rot); g.scale(dir, 1);
  const [c1, c2] = b.gold ? ['#f2b81c', '#ffe9a0'] : b.col;
  // Schwanz
  g.fillStyle = c1; g.beginPath(); g.moveTo(-r * .8, 0); g.lineTo(-r * 1.45, -r * .35); g.lineTo(-r * 1.4, r * .25); g.closePath(); g.fill();
  // Körper
  g.fillStyle = c1; g.beginPath(); g.ellipse(0, 0, r, r * .82, 0, 0, 7); g.fill();
  g.fillStyle = c2; g.beginPath(); g.ellipse(r * .2, r * .3, r * .62, r * .45, 0, 0, 7); g.fill();
  // Flügel
  const fl = b.state === 'hit' ? .3 : Math.sin(b.ph) * .9;
  g.fillStyle = c1; g.save(); g.translate(-r * .1, -r * .2); g.rotate(-.4 + fl); g.beginPath(); g.ellipse(-r * .35, -r * .25, r * .62, r * .3, -.3, 0, 7); g.fill(); g.restore();
  g.strokeStyle = 'rgba(0,0,0,.18)'; g.lineWidth = Math.max(1, r * .05); g.beginPath(); g.ellipse(0, 0, r, r * .82, 0, 0, 7); g.stroke();
  // Federschopf
  g.fillStyle = c1; for (let i = 0; i < 3; i++) { g.beginPath(); g.ellipse(r * (.15 + i * .12), -r * .85, r * .08, r * .25, -.4 + i * .35, 0, 7); g.fill(); }
  // Schnabel und Auge
  g.fillStyle = '#ff9f1c'; g.beginPath(); g.moveTo(r * .82, -r * .05); g.lineTo(r * 1.32, r * .1); g.lineTo(r * .82, r * .28); g.closePath(); g.fill();
  g.fillStyle = '#fff'; g.beginPath(); g.ellipse(r * .5, -r * .25, r * .3, r * .34, 0, 0, 7); g.fill();
  if (b.state === 'hit') { g.strokeStyle = '#222'; g.lineWidth = r * .08; for (const s2 of [-1, 1]) { g.beginPath(); g.moveTo(r * .38, -r * .25 - s2 * r * .12); g.lineTo(r * .62, -r * .25 + s2 * r * .12); g.stroke(); } }
  else { g.fillStyle = '#1b1b22'; g.beginPath(); g.arc(r * .6, -r * .22, r * .13, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(r * .64, -r * .27, r * .045, 0, 7); g.fill(); }
  if (b.gold) { g.strokeStyle = 'rgba(255,240,180,.8)'; g.lineWidth = r * .06; g.beginPath(); g.arc(0, 0, r * 1.25 + Math.sin(b.t * 10) * r * .08, 0, 7); g.stroke(); }
  g.restore();
}
function drawShoot() {
  const W = cv.width, Hh = cv.height, { k, vw } = view(), sc = S.scene, cam = S.cam;
  // Himmel
  const sky = g.createLinearGradient(0, 0, 0, Hh); sky.addColorStop(0, '#5fb3e8'); sky.addColorStop(.6, '#bfe4f2'); sky.addColorStop(1, '#f4ecc8');
  g.fillStyle = sky; g.fillRect(0, 0, W, Hh);
  g.fillStyle = '#fff6c9'; g.beginPath(); g.arc((2000 - cam * .1) * k, 150 * k, 70 * k, 0, 7); g.fill();
  g.fillStyle = 'rgba(255,255,255,.9)';
  for (const c of sc.clouds) { const x = ((c.x * 3200 - cam * .15 + S.millA * 8) % 3400 + 3400) % 3400 - 300; for (const [dx, dy, rr] of [[0, 0, 50], [45, -18, 42], [90, 0, 48], [45, 12, 46]]) { g.beginPath(); g.arc((x + dx * c.s) * k, (c.y + dy * c.s) * k, rr * c.s * k, 0, 7); g.fill(); } }
  // ferne Hügel
  const farW = (vw + (sc.W - vw) * .35) * k; poly(sc.far, farW * 1.05, cam * .35 * k, Hh, '#8fb9a0');
  for (const b of S.birds) if (b.kind === 'far') drawBird(b);
  // mittlere Hügel mit Bäumen und Windmühle
  const midW = (vw + (sc.W - vw) * .7) * k, offM = cam * .7 * k; poly(sc.mid, midW * 1.05, offM, Hh, '#6fa36b');
  for (const t of sc.trees) {
    const x = t.x * midW * 1.05 - offM, y = 700 * k - Math.abs(Math.sin(t.x * 10 * 1.7 + 4)) * 60 * k;
    g.fillStyle = '#6b4a2f'; g.fillRect(x - 4 * k * t.s, y - 30 * k * t.s, 8 * k * t.s, 34 * k * t.s);
    g.fillStyle = t.dark ? '#3e7a45' : '#4f9a52'; g.beginPath(); g.arc(x, y - 50 * k * t.s, 30 * k * t.s, 0, 7); g.fill();
  }
  { const mx = sc.mill * midW - offM, my = 610 * k;
    g.fillStyle = '#e9dcc4'; g.beginPath(); g.moveTo(mx - 34 * k, my + 90 * k); g.lineTo(mx - 22 * k, my - 40 * k); g.lineTo(mx + 22 * k, my - 40 * k); g.lineTo(mx + 34 * k, my + 90 * k); g.fill();
    g.fillStyle = '#b5563f'; g.beginPath(); g.moveTo(mx - 28 * k, my - 38 * k); g.lineTo(mx, my - 72 * k); g.lineTo(mx + 28 * k, my - 38 * k); g.fill();
    g.save(); g.translate(mx, my - 45 * k); g.rotate(S.millA); g.fillStyle = '#f5f0e6';
    for (let i = 0; i < 4; i++) { g.rotate(Math.PI / 2); g.fillRect(-6 * k, 0, 12 * k, 95 * k); g.fillRect(-2 * k, 20 * k, 26 * k, 70 * k); }
    g.restore(); }
  for (const b of S.birds) if (b.kind === 'mid') drawBird(b);
  // Vordergrund: Wiese, Zaun, Vogelscheuche, Büsche
  const off = cam * k;
  g.fillStyle = '#86c35a'; g.fillRect(0, 760 * k, W, Hh);
  g.fillStyle = '#9b7a52';
  for (let x = -((off) % (120 * k)); x < W; x += 120 * k) { g.fillRect(x, 700 * k, 10 * k, 90 * k); }
  g.fillRect(0, 720 * k, W, 8 * k); g.fillRect(0, 750 * k, W, 8 * k);
  { const x = (sc.crowX - cam) * k;
    g.fillStyle = '#7a5a3a'; g.fillRect(x - 5 * k, 610 * k, 10 * k, 190 * k); g.fillRect(x - 70 * k, 660 * k, 140 * k, 9 * k);
    g.fillStyle = '#d9a441'; g.beginPath(); g.arc(x, 625 * k, 28 * k, 0, 7); g.fill();
    g.fillStyle = '#c0392b'; g.fillRect(x - 32 * k, 650 * k, 64 * k, 70 * k);
    g.fillStyle = '#222'; g.beginPath(); g.arc(x - 9 * k, 620 * k, 3.5 * k, 0, 7); g.arc(x + 9 * k, 620 * k, 3.5 * k, 0, 7); g.fill();
    if (sc.hat) { g.fillStyle = '#4a3b2a'; g.fillRect(x - 40 * k, 597 * k, 80 * k, 8 * k); g.fillRect(x - 22 * k, 562 * k, 44 * k, 37 * k); } }
  for (const b of S.birds) if (b.kind === 'near' && b.state === 'pop') drawBird(b);
  for (const bu of sc.bushes) {
    const x = (bu.x - cam) * k, y = 800 * k, s = bu.s * k;
    g.fillStyle = '#3f8a3a'; for (const [dx, dy, rr] of [[-60, 10, 55], [0, -20, 70], [60, 10, 55]]) { g.beginPath(); g.arc(x + dx * s, y + dy * s, rr * s, 0, 7); g.fill(); }
    g.fillStyle = '#56a84a'; g.beginPath(); g.arc(x - 15 * s, y - 35 * s, 30 * s, 0, 7); g.fill();
  }
  g.fillStyle = '#6aa84a'; g.fillRect(0, 880 * k, W, Hh);
  for (const b of S.birds) if (b.kind === 'near' && b.state !== 'pop') drawBird(b);
  // Effekte
  for (const f of S.fx) {
    g.globalAlpha = clamp(f.life, 0, 1);
    if (f.t === 'feather') { g.save(); g.translate(f.x, f.y); g.rotate(f.rot); g.fillStyle = f.col; g.beginPath(); g.ellipse(0, 0, 14 * f.k, 5 * f.k, 0, 0, 7); g.fill(); g.restore(); }
    else if (f.t === 'hat') { g.save(); g.translate(f.x, f.y); g.rotate(f.rot); g.fillStyle = '#4a3b2a'; g.fillRect(-40 * k, 30 * k, 80 * k, 8 * k); g.fillRect(-22 * k, -5 * k, 44 * k, 37 * k); g.restore(); }
    else { g.fillStyle = f.col; g.font = `900 ${54 * k}px system-ui,sans-serif`; g.textAlign = 'center'; g.lineWidth = 6 * k; g.strokeStyle = 'rgba(0,0,0,.45)'; g.strokeText(f.s, f.x, f.y); g.fillText(f.s, f.x, f.y); }
    g.globalAlpha = 1;
  }
  // Fadenkreuz
  const ax = S.aim.x * W, ay = S.aim.y * Hh, R = 46 * k;
  if (S.flash > 0) { g.fillStyle = `rgba(255,240,180,${S.flash * 5})`; g.beginPath(); g.arc(ax, ay, R * 1.6, 0, 7); g.fill(); }
  g.strokeStyle = S.reload > 0 || S.ammo === 0 ? '#ff6b4a' : '#fff'; g.lineWidth = 5 * k;
  g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 6 * k;
  g.beginPath(); g.arc(ax, ay, R, 0, 7); g.stroke();
  g.beginPath(); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { g.moveTo(ax + dx * R * .45, ay + dy * R * .45); g.lineTo(ax + dx * R * 1.35, ay + dy * R * 1.35); } g.stroke();
  g.shadowBlur = 0;
  // Anzeige: Punkte, Zeit, Munition
  const pad = 22 * k, fs = 48 * k;
  g.font = `900 ${fs}px system-ui,sans-serif`; g.textAlign = 'right'; g.fillStyle = '#fff'; g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 7 * k;
  const st = `${S.score}`; g.strokeText(st, W - pad, pad + fs); g.fillText(st, W - pad, pad + fs);
  g.textAlign = 'center'; const tt = fmt(Math.max(0, S.left)); g.strokeText(tt, W / 2, pad + fs); g.fillText(tt, W / 2, pad + fs);
  for (let i = 0; i < AMMO; i++) {
    const x = W - pad - (AMMO - i) * 30 * k, y = Hh - pad - 64 * k, full = i < S.ammo && S.reload <= 0;
    g.fillStyle = full ? '#d6402e' : 'rgba(0,0,0,.25)'; g.fillRect(x, y + 18 * k, 22 * k, 46 * k);
    g.fillStyle = full ? '#e8c35a' : 'rgba(0,0,0,.2)'; g.fillRect(x, y + 50 * k, 22 * k, 14 * k);
  }
  if (S.combo >= 5) { g.textAlign = 'left'; g.font = `900 ${36 * k}px system-ui,sans-serif`; g.fillStyle = '#ffd166'; g.strokeText('Serie x2', pad + 90 * k, pad + 40 * k); g.fillText('Serie x2', pad + 90 * k, pad + 40 * k); }
  if (S.msgT > 0 && S.msg) { g.textAlign = 'center'; g.font = `900 ${64 * k}px system-ui,sans-serif`; g.fillStyle = '#ffd166'; g.strokeText(S.msg, W / 2, Hh * .45); g.fillText(S.msg, W / 2, Hh * .45); }
}
function endShoot() {
  const coins = Math.floor(S.score / 20), w = H.addCoins(coins);
  const best = H.store.get('shootBest', 0), isBest = S.score > best; if (isBest) H.store.set('shootBest', S.score);
  const km = padKmh() * elapsed / 3600, quote = S.shots ? Math.round(S.hits / S.shots * 100) : 0;
  const d = S.dur;
  endScreen('Jagd beendet', [[S.score, isBest ? 'Punkte (neuer Bestwert)' : 'Punkte'], [`+${coins}`, `Münzen (jetzt ${w})`], [S.hits, 'Treffer'], [quote + ' %', 'Trefferquote'],
    [S.shots, 'Schüsse (Armheben)'], [fmt(elapsed), 'Zeit'], [km.toFixed(2).replace('.', ',') + ' km', 'Strecke (aus Tempo)'], [Math.round(kcal(elapsed, useCam ? 1 : 0)) + '', 'kcal (Schätzung)']],
    '<p class="small">Kalorien grob geschätzt aus Laufband-Tempo, Körpergewicht und Armarbeit, kein Messwert.</p>', () => startShoot(d));
}
// Touch und Maus
cv.addEventListener('pointerdown', e => { if (mode !== 'shoot' || paused || useCam) return; H.initAudio(); S.pointerDown = true; setAim(e); if (e.button === 2) doReload(); else fire(); });
cv.addEventListener('pointermove', e => { if (mode === 'shoot' && !useCam && (e.pointerType === 'mouse' || S.pointerDown)) setAim(e); });
addEventListener('pointerup', () => { if (S) S.pointerDown = false; });
cv.addEventListener('contextmenu', e => e.preventDefault());
function setAim(e) { S.aim.x = e.clientX / innerWidth; S.aim.y = e.clientY / innerHeight; }
addEventListener('keydown', e => { if (mode === 'shoot' && (e.key === 'r' || e.key === 'R')) doReload(); });

/* ---------- Schleife ---------- */
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(.05, (now - (lastT || now)) / 1000); lastT = now;
  if (!mode || paused) return;
  let lm = null;
  if (useCam) { const r = detect(now); lm = r.lm; if (r.fresh) drawSkel(lm); }
  if (calib) { calibStep(dt, lm); if (mode === 'shoot') drawShoot(); return; }
  elapsed += dt;
  if (mode === 'quiz') quizStep(dt, lm);
  else if (mode === 'shoot') shootStep(dt, lm);
}
requestAnimationFrame(loop);

/* ---------- Menü ---------- */
let quizCat = 0;
function renderQuizList() {
  const best = H.store.get('quizBest', {});
  $('quizCats').innerHTML = QUIZ.map((c, i) => `<button data-i="${i}" class="${i === quizCat ? 'on' : ''}">${esc(c.name)}</button>`).join('');
  const c = QUIZ[quizCat];
  $('quizList').innerHTML = c.quizzes.map((q, i) => {
    const b = best[c.id + '/' + q.id];
    return `<button class="ghost qitem" data-q="${i}"><span>${esc(q.name)}</span><small>${b === undefined ? '10 Fragen' : `Bestwert ${b}/10`}</small></button>`;
  }).join('');
}
function pause() {
  if (!mode || calib) return; paused = true; showScreen('sPadPause');
}
async function withCam(fn) {
  H.initAudio();
  if (!useCam) return fn();
  $('loading').classList.add('show');
  try { await initCam(); $('loading').classList.remove('show'); fn(); }
  catch (e) {
    $('loading').classList.remove('show');
    $('padMsg').textContent = e && e.name === 'NotAllowedError' ? 'Kamerazugriff verweigert. In Safari: aA, Website-Einstellungen, Kamera erlauben.' : 'Kamera konnte nicht starten: ' + (e && (e.message || e.name) || e);
  }
}

export function initPad(hooks) {
  H = hooks;
  renderQuizList();
  $('quizCats').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; quizCat = +b.dataset.i; renderQuizList(); });
  $('quizList').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    useCam = $('quizCam').checked; H.store.set('quizCam', useCam);
    const c = QUIZ[quizCat], q = c.quizzes[+b.dataset.q];
    withCam(() => startQuiz(c, q));
  });
  $('quizCam').checked = H.store.get('quizCam', true);
  const sp = $('padSpeed'); sp.value = H.store.get('padSpeed', 4); sp.addEventListener('change', () => { H.store.set('padSpeed', padKmh()); sp.value = padKmh(); });
  const durEl = $('shootDur'), handEl = $('aimHand');
  let shootDur = H.store.get('shootDur', 120);
  const segInit = (el, attr, cur, f) => { for (const b of el.children) { b.classList.toggle('on', b.dataset[attr] === String(cur)); b.addEventListener('click', () => { for (const o of el.children) o.classList.toggle('on', o === b); f(b.dataset[attr]); }); } };
  segInit(durEl, 'd', shootDur, v => { shootDur = +v; H.store.set('shootDur', shootDur); });
  segInit(handEl, 'h', H.store.get('aimHand', 'right'), v => H.store.set('aimHand', v));
  $('btnShoot').addEventListener('click', () => { useCam = true; withCam(() => startShoot(shootDur)); });
  $('btnShootTest').addEventListener('click', () => { useCam = false; withCam(() => startShoot(shootDur)); });
  $('sReload').addEventListener('click', () => { if (S) doReload(); });
  $('sPauseBtn').addEventListener('click', pause); $('qPause').addEventListener('click', pause);
  $('qA').addEventListener('click', () => mode === 'quiz' && answer(0));
  $('qB').addEventListener('click', () => mode === 'quiz' && answer(1));
  $('padResume').addEventListener('click', () => { paused = false; H.show(null); });
  $('padQuit').addEventListener('click', () => { paused = false; H.show(null); if (mode === 'quiz') endQuiz(); else if (mode === 'shoot') endShoot(); });
  $('padCalibCancel').addEventListener('click', () => { calib = null; finishToMenu(); });
  $('padAgain').addEventListener('click', () => { H.show(null); padAgain && padAgain(); });
  $('padMenu').addEventListener('click', finishToMenu);
}
export function padActive() { return !!mode; }
// Testzugang (nur für automatisierte Tests)
window.__padDebug = { get S() { return S; }, birdScreen: b => birdScreen(b), headRoll, shootPose: (dt, lm) => shootPose(dt, lm), setVideoSize: null };
