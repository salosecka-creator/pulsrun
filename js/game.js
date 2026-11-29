// Pulsrun: Spiellogik, Bewegungserkennung, Menüs und Shop.
import * as THREE from '../lib/three.module.min.js';
import { createWorlds, LANE_W } from './world.js';
import { createRunner, SHOP, DEFAULT_OUTFIT, itemOf, swatch, freeItems } from './runner.js';

const $ = id => document.getElementById(id);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const rnd = n => Math.floor(Math.random() * n);
const store = {
  get(k, d) { try { const v = localStorage.getItem('pulsrun.' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('pulsrun.' + k, JSON.stringify(v)); } catch (e) {} }
};
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ---------- Szene ---------- */
const LANES = [-LANE_W, 0, LANE_W], SPAWN_Z = -140;
const renderer = new THREE.WebGLRenderer({ canvas: $('game'), antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(65, 1, 0.1, 420);
const world = createWorlds(scene);
let mapId = store.get('map', 'city');
world.set(mapId);

const coinGeo = new THREE.CylinderGeometry(.3, .3, .07, 20); coinGeo.rotateX(Math.PI / 2);
const coinMat = new THREE.MeshLambertMaterial({ color: 0xffc531, emissive: 0x7a4c00 });

/* ---------- Figur und Besitz ---------- */
const R = createRunner(scene);
let wallet = store.get('wallet', 0);
const owned = new Set([...store.get('owned', []), ...freeItems()]);
let outfit = { ...DEFAULT_OUTFIT, ...store.get('outfit', {}) };
for (const k in outfit) if (!itemOf(k, outfit[k])) outfit[k] = DEFAULT_OUTFIT[k];
R.apply(outfit);

function resize() {
  const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h;
  if (w < h) { camera.fov = 72; camera.userData = { y: 5, z: 9 }; } else { camera.fov = 58; camera.userData = { y: 3.9, z: 7.5 }; }
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();

/* ---------- Ton ---------- */
let ac = null;
function initAudio() { try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); } catch (e) {} }
function tone(f1, f2, dur, type = 'sine', vol = .14) {
  if (!ac) return; const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f1, t); o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + dur);
}
const sfx = {
  coin: () => tone(988, 1480, .12, 'triangle', .12), jump: () => tone(300, 640, .16, 'sine', .08),
  hit: () => tone(220, 55, .4, 'sawtooth', .18), beep: () => tone(660, 660, .12, 'square', .07), go: () => tone(990, 1320, .3, 'square', .08),
  buy: () => { tone(660, 990, .12, 'triangle', .1); setTimeout(() => tone(990, 1480, .18, 'triangle', .1), 110); }
};
let wakeLock = null;
async function keepAwake() { try { wakeLock = await navigator.wakeLock?.request('screen'); } catch (e) {} }
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && state === 'play') keepAwake();
  if (document.visibilityState === 'hidden' && state === 'play') pause('Pause', 'Kurz durchatmen.');
});

/* ---------- Spielzustand ---------- */
let state = 'menu', duration = 300, camMode = false, laneMode = store.get('laneMode', 'small');
const P = { lane: 1, x: 0, y: 0, vy: 0, duck: 0, duckHold: false, inv: 0 };
let obs = [], coins = [], speed = 4, penalty = 1, dist = 0, elapsed = 0, lives = 3, score = 0, spawnAcc = 0, nextGap = 8, shake = 0;
let stats = { jumps: 0, squats: 0, lanes: 0, coins: 0, kcal: 0, hits: 0 };
const weightIn = $('weight'); weightIn.value = store.get('weight', 75);
$('best').textContent = store.get('best', 0);
function showWallet() { $('walletStart').textContent = $('walletShop').textContent = '● ' + wallet; }
showWallet();

function ducking() { return P.duckHold || P.duck > 0; }
const game = {
  onLane(l) { l = clamp(l, 0, 2); if (state === 'play' && l !== P.lane) { P.lane = l; stats.lanes++; } else if (state !== 'play') P.lane = l; },
  onJump() { if (state !== 'play' || P.y > .05) return; P.vy = 7.8; P.duck = 0; stats.jumps++; sfx.jump(); },
  onSquat(on) {
    if (state !== 'play') { P.duckHold = false; return; }
    if (on && !P.duckHold) { stats.squats++; if (P.y > .05) P.vy = -12; }
    P.duckHold = on;
  },
  onSwipeDuck() { if (state !== 'play') return; stats.squats++; P.duck = .8; if (P.y > .05) P.vy = -12; }
};

function clearWorld() { for (const o of obs) scene.remove(o.g); for (const c of coins) scene.remove(c.m); obs = []; coins = []; }
function newGame() {
  clearWorld();
  Object.assign(P, { lane: 1, x: 0, y: 0, vy: 0, duck: 0, duckHold: false, inv: 0 });
  speed = 8; penalty = 1; dist = 0; elapsed = 0; lives = 3; score = 0; spawnAcc = 0; nextGap = 8; shake = 0;
  stats = { jumps: 0, squats: 0, lanes: 0, coins: 0, kcal: 0, hits: 0 };
  M.lane = 1;
}
function diff() { const span = duration || 240; return clamp(elapsed / span, 0, 1); }

function addObs(type, lane, z) {
  const b = world.build(type); b.g.position.set(LANES[lane], 0, z); scene.add(b.g);
  obs.push({ type, lane, z, half: b.half, off: b.off || 0, g: b.g, done: false, hinted: false });
}
function addCoins(lane, z, n, arc) {
  for (let i = 0; i < n; i++) {
    const zz = z + i * 2.2, y = arc ? .9 + Math.sin(i / (n - 1) * Math.PI) * 1.2 : .9;
    const m = new THREE.Mesh(coinGeo, coinMat); m.position.set(LANES[lane], y, zz); scene.add(m);
    coins.push({ lane, z: zz, y, m });
  }
}
function spawnPattern(z) {
  const r = Math.random(), free = rnd(3), other = (free + 1 + rnd(2)) % 3;
  if (r < .22) { for (let l = 0; l < 3; l++) addObs('barrier', l, z); addCoins(rnd(3), z - 4.4, 5, true); }
  else if (r < .42) { for (let l = 0; l < 3; l++) addObs('bar', l, z); addCoins(rnd(3), z - 3, 3); }
  else if (r < .62) { for (let l = 0; l < 3; l++) if (l !== free) addObs('block', l, z); addCoins(free, z - 2, 5); }
  else if (r < .82) { const t = ['barrier', 'bar', 'block'].sort(() => Math.random() - .5); for (let l = 0; l < 3; l++) addObs(t[l], l, z); }
  else { addObs('block', free, z); addObs(Math.random() < .5 ? 'barrier' : 'bar', other, z - 10); addCoins(3 - free - other, z - 6, 6); }
}

function hurt() {
  lives--; stats.hits++; P.inv = 1.6; shake = .45; penalty = .55; sfx.hit();
  if (lives <= 0) endGame(false);
}
let hintT = 0;
function showHint(t, s = .9) { $('hint').textContent = t; $('hint').classList.add('show'); hintT = s; }

function update(dt) {
  elapsed += dt;
  const d = diff();
  const base = lerp(9, 15.5, d);
  let moveF = 1;
  if (camMode) moveF = clamp(.55 + M.energy * .22, .55, 1.15);
  penalty = Math.min(1, penalty + dt * .35);
  speed += (base * moveF * penalty - speed) * Math.min(1, dt * 2);
  const dz = speed * dt; dist += dz; score += dz * moveF;

  // kcal: MET-Schätzung aus Bewegungsintensität (nur Kameramodus)
  if (camMode) {
    const met = M.visible ? clamp(3 + M.energy * 2.2, 3, 10) : 1.5;
    stats.kcal += met * (parseFloat(weightIn.value) || 75) * dt / 3600;
  }

  P.x += (LANES[P.lane] - P.x) * Math.min(1, dt * 12);
  P.vy -= 24 * dt; P.y = Math.max(0, P.y + P.vy * dt); if (P.y === 0) P.vy = 0;
  P.duck = Math.max(0, P.duck - dt); P.inv = Math.max(0, P.inv - dt);

  spawnAcc += dz;
  if (spawnAcc >= nextGap) { spawnAcc = 0; nextGap = lerp(34, 21, d) + Math.random() * 7; spawnPattern(SPAWN_Z); }

  for (const o of obs) {
    o.z += dz; o.g.position.z = o.z;
    const near = Math.abs(P.x - LANES[o.lane]) < .8;
    if (!o.hinted && o.z > -speed * 1.4 && near && o.type !== 'block') { o.hinted = true; showHint(o.type === 'barrier' ? 'SPRING!' : 'DUCKEN!'); }
    const zc = o.z + o.off;
    if (!o.done && near && Math.abs(zc) < o.half + .3) {
      const hit = o.type === 'block' || (o.type === 'barrier' && P.y < .5) || (o.type === 'bar' && !ducking());
      if (hit) { o.done = true; if (P.inv <= 0) hurt(); }
    }
    if (zc > o.half + .3) o.done = true;
  }
  obs = obs.filter(o => { if (o.z > 18) { scene.remove(o.g); return false; } return true; });
  const cy = P.y + (ducking() ? .5 : .95);
  for (const c of coins) {
    c.z += dz; c.m.position.z = c.z; c.m.rotation.y += dt * 4;
    if (!c.got && Math.abs(c.z) < .7 && Math.abs(P.x - LANES[c.lane]) < .7 && Math.abs(cy - c.y) < .95) {
      c.got = true; scene.remove(c.m); stats.coins++; score += 25; sfx.coin();
    }
  }
  coins = coins.filter(c => { if (c.got || c.z > 18) { scene.remove(c.m); return false; } return true; });

  if (camMode && M.visible && M.energy < .6 && elapsed > 4 && hintT <= 0 && Math.random() < dt * .5) showHint('LAUF WEITER!', 1.2);
  if (duration && elapsed >= duration) endGame(true);
}

function animateRunner(dt, spd, showcase) {
  R.g.position.set(showcase ? 0 : P.x, showcase ? 0 : P.y, 0); R.shadow.position.x = R.g.position.x;
  const s = 1 - Math.min(.6, P.y * .3); R.shadow.scale.set(s, s, s);
  const dk = !showcase && ducking();
  R.body.scale.y = lerp(R.body.scale.y, dk ? .55 : 1, Math.min(1, dt * 18));
  R.body.rotation.x = lerp(R.body.rotation.x, dk ? -.35 : showcase ? 0 : -.08, Math.min(1, dt * 12));
  if (!showcase && P.y > .05) {
    R.legL.rotation.x = -.9; R.legR.rotation.x = .5; R.armL.rotation.x = .9; R.armR.rotation.x = -1.2;
  } else {
    R.phase += dt * (showcase ? 3 : 4 + spd * .55);
    const amp = showcase ? .35 : .95, a = Math.sin(R.phase) * amp;
    R.legL.rotation.x = a; R.legR.rotation.x = -a; R.armL.rotation.x = -a * .8; R.armR.rotation.x = a * .8;
    R.body.position.y = Math.abs(Math.cos(R.phase)) * (showcase ? .02 : .06);
  }
  R.cape.rotation.x = showcase ? .15 + Math.sin(R.phase * 2) * .05 : .55 + Math.min(.5, spd * .03) + Math.sin(R.phase * 2) * .08;
  R.g.rotation.z = showcase ? 0 : (LANES[P.lane] - P.x) * -.12;
  R.g.visible = showcase || P.inv <= 0 || Math.floor(P.inv * 12) % 2 === 0;
}

function updateHud() {
  $('score').textContent = Math.floor(score);
  const t = duration ? Math.max(0, duration - elapsed) : elapsed;
  $('timer').textContent = Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0');
  $('hearts').textContent = '♥'.repeat(Math.max(0, lives)) + '♡'.repeat(3 - Math.max(0, lives));
  $('coins').textContent = '● ' + stats.coins;
  $('kcal').textContent = camMode ? Math.round(stats.kcal) + ' kcal' : 'Testmodus';
  if (camMode) $('tempoBar').style.width = clamp(M.energy / 2.7, 0, 1) * 100 + '%';
}

/* ---------- Bildschirme ---------- */
function show(id) { for (const s of document.querySelectorAll('.screen')) s.classList.toggle('show', s.id === id); }
let countT = 0, countLast = 0, afterCount = null;
function countdown(fn) { state = 'count'; countT = 3; countLast = 4; afterCount = fn; show(null); $('count').classList.add('show'); }
function startPlay() {
  state = 'play'; $('hud').classList.add('show'); $('tempo').classList.toggle('show', camMode);
  $('cam').classList.toggle('on', camMode); $('cam').classList.remove('big'); keepAwake();
}
function pause(title, text, auto = false) {
  if (state !== 'play') return;
  state = auto ? 'lost' : 'paused'; $('pauseTitle').textContent = title; $('pauseText').textContent = text;
  $('btnRecal').style.display = camMode ? '' : 'none'; show('sPause');
}
function endGame(done) {
  state = 'end'; $('hud').classList.remove('show'); $('tempo').classList.remove('show'); $('cam').classList.remove('on');
  const fs = Math.floor(score), best = store.get('best', 0);
  if (fs > best) store.set('best', fs);
  $('best').textContent = Math.max(fs, best);
  wallet += stats.coins; store.set('wallet', wallet); showWallet();
  $('endTitle').textContent = done ? 'Geschafft!' : 'Keine Leben mehr';
  $('endCoins').textContent = `+${stats.coins} Münzen, jetzt ${wallet} im Geldbeutel`;
  const mm = Math.floor(elapsed / 60) + ':' + String(Math.floor(elapsed % 60)).padStart(2, '0');
  const items = [[fs, fs > best ? 'Punkte (neuer Bestwert)' : 'Punkte'], [mm, 'Zeit'], [stats.jumps, 'Sprünge'], [stats.squats, 'Kniebeugen'],
    [stats.lanes, 'Spurwechsel'], [stats.coins, 'Münzen'], [camMode ? Math.round(stats.kcal) : 'nur Kamera', 'kcal (Schätzung)'], [Math.round(dist) + ' m', 'Strecke im Spiel']];
  $('stats').innerHTML = items.map(([v, l]) => `<div><b>${esc(v)}</b><span>${esc(l)}</span></div>`).join('');
  $('endNote').textContent = camMode ? 'Kalorien sind eine grobe Schätzung aus Körpergewicht und Bewegungsintensität (MET), kein Messwert.' : '';
  show('sEnd');
  try { wakeLock?.release(); } catch (e) {}
}
function toMenu() { state = 'menu'; clearWorld(); P.x = 0; P.lane = 1; show('sStart'); }

/* ---------- Garderobe und Shop ---------- */
let shopCat = 'shirt', preview = { ...outfit }, spin = 0, dragX = null;
function openShop() { preview = { ...outfit }; state = 'shop'; clearWorld(); P.x = 0; P.y = 0; show('sShop'); renderShop(); }
function renderShop() {
  showWallet();
  $('tabs').innerHTML = SHOP.map(c => `<button data-c="${c.id}" class="${c.id === shopCat ? 'on' : ''}">${esc(c.name)}</button>`).join('');
  const cat = SHOP.find(c => c.id === shopCat);
  $('items').innerHTML = cat.items.map(it => {
    const has = owned.has(cat.id + ':' + it.id), sel = preview[cat.id] === it.id, worn = outfit[cat.id] === it.id;
    const sub = has ? (worn ? 'angezogen' : 'gehört dir') : `<small class="price">● ${it.p}</small>`;
    return `<button class="item ${sel ? 'sel' : ''}" data-i="${it.id}"><i style="background:${swatch(it)}"></i><span>${esc(it.n)}</span>${has ? `<small>${sub}</small>` : sub}</button>`;
  }).join('');
  const it = itemOf(shopCat, preview[shopCat]), has = owned.has(shopCat + ':' + it.id), b = $('btnBuy');
  if (has) b.style.display = 'none';
  else {
    b.style.display = ''; b.disabled = wallet < it.p;
    b.textContent = wallet >= it.p ? `${it.n} kaufen: ● ${it.p}` : `Noch ${it.p - wallet} Münzen sammeln`;
  }
}
$('tabs').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; shopCat = b.dataset.c; renderShop(); });
$('items').addEventListener('click', e => {
  const b = e.target.closest('.item'); if (!b) return;
  preview[shopCat] = b.dataset.i;
  if (owned.has(shopCat + ':' + b.dataset.i)) { outfit[shopCat] = b.dataset.i; store.set('outfit', outfit); }
  R.apply(preview); renderShop();
});
$('btnBuy').addEventListener('click', () => {
  initAudio();
  const it = itemOf(shopCat, preview[shopCat]); if (wallet < it.p) return;
  wallet -= it.p; owned.add(shopCat + ':' + it.id); outfit[shopCat] = it.id; sfx.buy();
  store.set('wallet', wallet); store.set('owned', [...owned]); store.set('outfit', outfit); renderShop();
});
$('btnShopDone').addEventListener('click', () => { R.apply(outfit); toMenu(); });
addEventListener('pointerdown', e => { if (state === 'shop' && !e.target.closest('.card')) dragX = e.clientX; });
addEventListener('pointermove', e => { if (dragX !== null) { spin += (e.clientX - dragX) * .012; dragX = e.clientX; } });
addEventListener('pointerup', () => { dragX = null; });

/* ---------- Bewegungserkennung ---------- */
const video = $('video'), ov = $('overlay'), octx = ov.getContext('2d');
let landmarker = null, lastVT = -1;
const BONES = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28]];
// Schwellen in Rumpflängen (Schulter bis Hüfte): [Spur wechseln ab, zurück zur Mitte unter]
const LANE_THR = { small: [.32, .16], big: [.6, .35], lean: [.2, .09] };
const M = {
  base: null, s: null, visible: false, feet: false, lane: 1, squat: false, armed: true, energy: 0, prev: null, prevT: 0, lostT: 0, seenT: 0,
  update(lm, t) {
    const v = i => lm && lm[i] && (lm[i].visibility ?? 1) > .5;
    if (!lm || ![11, 12, 23, 24].every(v)) { this.visible = false; this.prev = null; this.energy *= .97; return; }
    this.visible = true; this.feet = v(27) && v(28);
    const f = { hx: (lm[23].x + lm[24].x) / 2, hy: (lm[23].y + lm[24].y) / 2, sx: (lm[11].x + lm[12].x) / 2, sy: (lm[11].y + lm[12].y) / 2,
      kl: lm[25].y, kr: lm[26].y, al: lm[27].y, ar: lm[28].y };
    if (!this.s) this.s = { ...f }; else for (const k in f) this.s[k] = lerp(this.s[k], f[k], .65);
    const s = this.s, B = this.base;
    if (this.prev && t > this.prevT) {
      const dt = t - this.prevT, T = B ? B.torso : Math.max(.05, s.hy - s.sy);
      const vel = (Math.abs(s.kl - this.prev.kl) + Math.abs(s.kr - this.prev.kr) + Math.abs(s.hy - this.prev.hy)) / dt / T;
      this.energy += (Math.min(vel, 8) - this.energy) * Math.min(1, dt * 2.5);
    }
    this.prev = { kl: s.kl, kr: s.kr, hy: s.hy }; this.prevT = t;
    if (!B) return;
    const T = B.torso;
    // Spurwechsel. Rohbild der Frontkamera ist nicht gespiegelt: Bild-x kleiner = Nutzer geht nach rechts.
    const right = laneMode === 'lean' ? -((s.sx - s.hx) - B.lean) / T : -(s.hx - B.hx) / T;
    const [on, off] = LANE_THR[laneMode] || LANE_THR.small;
    let lane = this.lane;
    if (right > on) lane = 2; else if (right < -on) lane = 0; else if (Math.abs(right) < off) lane = 1;
    if (lane !== this.lane) { this.lane = lane; game.onLane(lane); }
    // Kniebeuge
    const drop = (s.hy - B.hy) / T;
    if (!this.squat && drop > .33) { this.squat = true; game.onSquat(true); }
    else if (this.squat && drop < .18) { this.squat = false; game.onSquat(false); }
    // Sprung: Hüfte hoch und beide Füße vom Boden
    const rise = (B.hy - s.hy) / T;
    const feetRise = this.feet ? Math.min(B.al - s.al, B.ar - s.ar) / T : rise - .06;
    if (this.armed && rise > .17 && feetRise > .11) { this.armed = false; game.onJump(); }
    if (!this.armed && rise < .07) this.armed = true;
    if (!this.squat && Math.abs(rise) < .08) { B.hy += (s.hy - B.hy) * .01; if (this.feet) { B.al += (s.al - B.al) * .01; B.ar += (s.ar - B.ar) * .01; } }
  }
};
function fitCam() {
  const w = video.videoWidth, h = video.videoHeight; if (!w || !h) return;
  const cs = $('cam').style; cs.setProperty('--car', w + '/' + h); cs.setProperty('--carn', String(w / h));
  const land = innerWidth > innerHeight;
  cs.setProperty('--cw', (w > h ? (land ? 200 : 140) : (land ? 120 : 96)) + 'px');
}
video.addEventListener('loadedmetadata', fitCam); video.addEventListener('resize', fitCam);
let wasLand = innerWidth > innerHeight;
addEventListener('resize', () => {
  const land = innerWidth > innerHeight; fitCam();
  if (land === wasLand) return; wasLand = land;
  if (camMode && ['play', 'count', 'lost', 'paused'].includes(state)) { $('count').classList.remove('show'); startCalib(); }
});
function drawPose(lm) {
  if (ov.width !== video.videoWidth) { ov.width = video.videoWidth || 480; ov.height = video.videoHeight || 640; }
  octx.clearRect(0, 0, ov.width, ov.height);
  if (!lm) return;
  const W = ov.width, H = ov.height;
  octx.lineWidth = Math.max(3, W / 90); octx.strokeStyle = M.visible ? '#ffd166' : '#ff6b4a'; octx.lineCap = 'round';
  for (const [a, b] of BONES) { if ((lm[a].visibility ?? 1) < .4 || (lm[b].visibility ?? 1) < .4) continue; octx.beginPath(); octx.moveTo(lm[a].x * W, lm[a].y * H); octx.lineTo(lm[b].x * W, lm[b].y * H); octx.stroke(); }
  if (M.base && state === 'play' && laneMode !== 'lean') {
    const k = (LANE_THR[laneMode] || LANE_THR.small)[0];
    octx.strokeStyle = 'rgba(255,255,255,.5)'; octx.lineWidth = 2;
    for (const d of [-k, k]) { const x = (M.base.hx + d * M.base.torso) * W; octx.beginPath(); octx.moveTo(x, 0); octx.lineTo(x, H); octx.stroke(); }
  }
}
async function initCam() {
  if (!window.isSecureContext) throw new Error('insecure');
  const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false });
  video.srcObject = stream; await video.play();
  if (landmarker) return;
  const { PoseLandmarker, FilesetResolver } = await import('../lib/vision_bundle.mjs');
  const fsr = await FilesetResolver.forVisionTasks(new URL('../lib/wasm', import.meta.url).href);
  const opts = d => ({ baseOptions: { modelAssetPath: new URL('../models/pose_landmarker_lite.task', import.meta.url).href, delegate: d },
    runningMode: 'VIDEO', numPoses: 1, minPoseDetectionConfidence: .5, minPosePresenceConfidence: .5, minTrackingConfidence: .5 });
  try { landmarker = await PoseLandmarker.createFromOptions(fsr, opts('GPU')); }
  catch (e) { landmarker = await PoseLandmarker.createFromOptions(fsr, opts('CPU')); }
}
function processPose(now) {
  if (!landmarker || video.readyState < 2 || video.currentTime === lastVT) return;
  lastVT = video.currentTime;
  let lm = null;
  try { const r = landmarker.detectForVideo(video, now); lm = r.landmarks && r.landmarks[0]; } catch (e) { return; }
  M.update(lm, now / 1000); drawPose(lm);
}

/* Kalibrierung */
const C = { t: 0, samples: [] };
function startCalib() {
  M.base = null; C.t = 0; C.samples = [];
  $('laneMoveName').textContent = laneMode === 'lean' ? 'Oberkörper neigen' : laneMode === 'big' ? 'Großer Schritt zur Seite' : 'Kleiner Schritt zur Seite';
  state = 'calib'; show(null); $('cam').classList.add('on', 'big'); $('calibBox').classList.add('show');
  $('hud').classList.remove('show'); $('tempo').classList.remove('show');
}
function calibStep(dt) {
  const s = M.s; let msg = '', ok = false;
  if (!M.visible || !s) msg = 'Stell dich vor die Kamera, ganzer Körper ins Bild';
  else if (!M.feet) msg = 'Geh etwas weiter zurück, bis deine Füße im Bild sind';
  else if (s.hx < .3 || s.hx > .7) msg = 'Stell dich in die Bildmitte';
  else if (s.hy - s.sy < .1) msg = 'Komm etwas näher';
  else { ok = true; msg = 'Gut so! Bleib kurz ruhig und gerade stehen'; }
  if (ok) { C.t += dt; C.samples.push({ ...s }); } else { C.t = 0; C.samples = []; }
  $('calibMsg').textContent = msg; $('calibBar').style.width = clamp(C.t / 2, 0, 1) * 100 + '%';
  if (C.t >= 2) {
    const n = C.samples.length, avg = k => C.samples.reduce((a, b) => a + b[k], 0) / n;
    M.base = { hx: avg('hx'), hy: avg('hy'), al: avg('al'), ar: avg('ar'), torso: Math.max(.05, avg('hy') - avg('sy')), lean: avg('sx') - avg('hx') };
    M.lane = 1; M.squat = false; M.armed = true;
    $('calibBox').classList.remove('show'); $('cam').classList.remove('big');
    countdown(startPlay);
  }
}

/* ---------- Hauptschleife ---------- */
let last = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  const dt = Math.min(.05, (now - last) / 1000); last = now;
  if (camMode) processPose(now);
  if (state === 'calib') calibStep(dt);
  if (state === 'count') {
    countT -= dt; const n = Math.ceil(countT);
    if (n !== countLast) { countLast = n; $('count').textContent = n > 0 ? n : 'LOS!'; n > 0 ? sfx.beep() : sfx.go(); }
    if (countT <= -.5) { $('count').classList.remove('show'); afterCount && afterCount(); }
  }
  if (state === 'play') {
    update(dt);
    if (camMode) {
      if (!M.visible) { M.lostT += dt; if (M.lostT > 1.3) pause('Ich sehe dich nicht', 'Stell dich wieder vor die Kamera. Es geht automatisch weiter.', true); }
      else M.lostT = 0;
    }
  } else if (state === 'lost') {
    if (M.visible) { M.seenT += dt; if (M.seenT > 1) { M.seenT = 0; M.lostT = 0; countdown(startPlay); } } else M.seenT = 0;
  } else if (state === 'menu' || state === 'calib' || state === 'end' || state === 'shop') {
    speed = lerp(speed, state === 'shop' ? 0 : 4, Math.min(1, dt * 3));
  }
  const frozen = state === 'paused' || state === 'lost' || state === 'count';
  world.move(frozen ? 0 : speed * dt, now / 1000);
  const showcase = state === 'shop';
  animateRunner(frozen ? 0 : dt, state === 'play' ? speed : 4, showcase);
  if (hintT > 0) { hintT -= dt; if (hintT <= 0) $('hint').classList.remove('show'); }
  shake = Math.max(0, shake - dt);
  if (showcase) {
    if (dragX === null) spin += dt * .5;
    R.g.rotation.y = Math.PI + spin;
    const land = innerWidth > innerHeight, W = innerWidth, H = innerHeight;
    camera.position.set(0, 1.15, land ? 3.6 : 5.4); camera.lookAt(0, .95, 0);
    // Figur in den freien Bereich neben bzw. über der Shop-Karte schieben
    const card = document.querySelector('#sShop .card').getBoundingClientRect();
    if (land) camera.setViewOffset(W, H, Math.round((W - card.left) / 2 - 8), 0, W, H);
    else camera.setViewOffset(W, H, 0, Math.round((H - card.top) / 2 + 6), W, H);
  } else {
    if (camera.view && camera.view.enabled) camera.clearViewOffset();
    R.g.rotation.y = 0;
    const cu = camera.userData;
    camera.position.set(P.x * .45 + (Math.random() - .5) * shake * .6, cu.y + (Math.random() - .5) * shake * .4, cu.z);
    camera.lookAt(P.x * .3, 1.1, -8);
  }
  if (state === 'play') updateHud();
  renderer.render(scene, camera);
}
requestAnimationFrame(loop);

/* ---------- Eingaben ---------- */
function seg(id, attr, cur, onPick) {
  const el = $(id);
  for (const b of el.children) {
    b.classList.toggle('on', b.dataset[attr] === String(cur));
    b.addEventListener('click', () => { for (const o of el.children) o.classList.toggle('on', o === b); onPick(b.dataset[attr]); });
  }
}
duration = store.get('dur', 300);
seg('dur', 'd', duration, v => { duration = +v; store.set('dur', duration); });
seg('laneMode', 'l', laneMode, v => { laneMode = v; store.set('laneMode', v); });
seg('maps', 'm', mapId, v => { mapId = v; store.set('map', v); world.set(v); });
weightIn.addEventListener('change', () => store.set('weight', clamp(+weightIn.value || 75, 30, 250)));

$('btnCam').addEventListener('click', async () => {
  initAudio(); $('startMsg').textContent = ''; $('loading').classList.add('show');
  try { await initCam(); camMode = true; newGame(); $('loading').classList.remove('show'); startCalib(); }
  catch (e) {
    $('loading').classList.remove('show');
    $('startMsg').textContent = e && e.name === 'NotAllowedError' ? 'Kamerazugriff verweigert. In Safari: aA links in der Adresszeile, Website-Einstellungen, Kamera erlauben.'
      : e && e.message === 'insecure' ? 'Die Kamera funktioniert nur über eine https-Adresse.'
      : 'Kamera oder Erkennung konnte nicht starten: ' + (e && (e.message || e.name) || e);
  }
});
$('btnDemo').addEventListener('click', () => { initAudio(); camMode = false; newGame(); countdown(startPlay); });
$('btnShop').addEventListener('click', openShop);
$('btnEndShop').addEventListener('click', openShop);
$('calibCancel').addEventListener('click', () => { $('calibBox').classList.remove('show'); $('cam').classList.remove('on', 'big'); toMenu(); });
$('pauseBtn').addEventListener('click', () => pause('Pause', 'Kurz durchatmen.'));
$('btnResume').addEventListener('click', () => { initAudio(); M.lostT = 0; countdown(startPlay); });
$('btnRecal').addEventListener('click', () => startCalib());
$('btnQuit').addEventListener('click', () => endGame(false));
$('btnAgain').addEventListener('click', () => { newGame(); camMode ? startCalib() : countdown(startPlay); });
$('btnMenu').addEventListener('click', toMenu);

addEventListener('keydown', e => {
  if (state !== 'play') return;
  if (e.key === 'ArrowLeft' || e.key === 'a') game.onLane(P.lane - 1);
  else if (e.key === 'ArrowRight' || e.key === 'd') game.onLane(P.lane + 1);
  else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === ' ') game.onJump();
  else if (e.key === 'ArrowDown' || e.key === 's') game.onSwipeDuck();
  else if (e.key === 'Escape' || e.key === 'p') pause('Pause', 'Kurz durchatmen.');
});
let ts = null;
addEventListener('touchstart', e => { if (e.target.closest('button,input,.card')) return; const t = e.touches[0]; ts = { x: t.clientX, y: t.clientY }; }, { passive: true });
addEventListener('touchend', e => {
  if (!ts || state !== 'play') { ts = null; return; }
  const t = e.changedTouches[0], dx = t.clientX - ts.x, dy = t.clientY - ts.y; ts = null;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < 28) return;
  if (Math.abs(dx) > Math.abs(dy)) game.onLane(P.lane + (dx > 0 ? 1 : -1)); else dy < 0 ? game.onJump() : game.onSwipeDuck();
}, { passive: true });

window.__pulsrun = { game, M, P, get state() { return state; }, setWallet(v) { wallet = v; showWallet(); } };
