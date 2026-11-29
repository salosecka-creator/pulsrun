// Spielfigur mit austauschbaren Outfit-Teilen und Shop-Katalog.
import * as THREE from '../lib/three.module.min.js';
import { canvasTex } from './world.js';

const hex = n => '#' + n.toString(16).padStart(6, '0');
const pat = {
  stripes: (a, b) => canvasTex(64, 64, (g, w, h) => { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? a : b; g.fillRect(0, i * 8, w, 8); } }),
  flames: () => canvasTex(64, 64, (g, w, h) => {
    g.fillStyle = '#1d1b24'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 6; i++) { g.fillStyle = i % 2 ? '#ff7a2a' : '#ffcc33'; g.beginPath(); g.moveTo(i * 11 - 4, h); g.quadraticCurveTo(i * 11 + 2, h * .35, i * 11 + 6, h * .15); g.quadraticCurveTo(i * 11 + 8, h * .5, i * 11 + 14, h); g.fill(); }
  }),
  camo: () => canvasTex(64, 64, (g, w, h) => {
    g.fillStyle = '#55613f'; g.fillRect(0, 0, w, h);
    for (const c of ['#3b4530', '#7b7a52', '#2a2f22']) for (let i = 0; i < 7; i++) { g.fillStyle = c; g.beginPath(); g.ellipse(Math.random() * w, Math.random() * h, 4 + Math.random() * 8, 3 + Math.random() * 5, Math.random() * 3, 0, 7); g.fill(); }
  }),
  dots: (a, b) => canvasTex(64, 64, (g, w, h) => { g.fillStyle = a; g.fillRect(0, 0, w, h); g.fillStyle = b; for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.beginPath(); g.arc(x * 16 + (y % 2) * 8 + 4, y * 16 + 8, 3, 0, 7); g.fill(); } })
};

// Katalog. p = Preis in Münzen (0 = gratis). c = Farbe. sw = CSS für die Vorschau-Kachel.
export const SHOP = [
  { id: 'skin', name: 'Haut', items: [
    { id: 'sk1', n: 'Hell', c: 0xf3d2b3 }, { id: 'sk2', n: 'Mittel', c: 0xe0ac84 }, { id: 'sk3', n: 'Oliv', c: 0xc68a5e },
    { id: 'sk4', n: 'Braun', c: 0x8d5a3b }, { id: 'sk5', n: 'Dunkel', c: 0x5a3825 }] },
  { id: 'hair', name: 'Frisur', items: [
    { id: 'h_short', n: 'Kurz' }, { id: 'h_tail', n: 'Zopf' }, { id: 'h_none', n: 'Glatze' },
    { id: 'h_curls', n: 'Locken', p: 40 }, { id: 'h_mohawk', n: 'Irokese', p: 120 }] },
  { id: 'hairc', name: 'Haarfarbe', items: [
    { id: 'hc1', n: 'Dunkelbraun', c: 0x3a2a22 }, { id: 'hc2', n: 'Schwarz', c: 0x17151a }, { id: 'hc3', n: 'Blond', c: 0xe2bf6a },
    { id: 'hc4', n: 'Rot', c: 0xb4472a, p: 30 }, { id: 'hc5', n: 'Blau', c: 0x3b7be8, p: 80 }, { id: 'hc6', n: 'Pink', c: 0xff6fb5, p: 80 }, { id: 'hc7', n: 'Silber', c: 0xd8dbe4, p: 120 }] },
  { id: 'hat', name: 'Kopf', items: [
    { id: 'none', n: 'Nichts' }, { id: 'hat_band', n: 'Stirnband', p: 30, c: 0xff6b4a }, { id: 'hat_cap', n: 'Cap', p: 60, c: 0x2f6fe0 },
    { id: 'hat_beanie', n: 'Mütze', p: 90, c: 0x3fb27f }, { id: 'hat_crown', n: 'Krone', p: 500, c: 0xffc531 }] },
  { id: 'shirt', name: 'Oberteil', items: [
    { id: 't_coral', n: 'Koralle', c: 0xff6b4a }, { id: 't_mint', n: 'Mint', c: 0x5fd3a8 }, { id: 't_sky', n: 'Himmel', c: 0x5aa8ff, p: 40 },
    { id: 't_black', n: 'Schwarz', c: 0x222028, p: 40 }, { id: 't_stripe', n: 'Ringel', tex: 'stripes', a: '#ffffff', b: '#e8432f', p: 120, sw: 'repeating-linear-gradient(#fff 0 6px,#e8432f 6px 12px)' },
    { id: 't_dots', n: 'Punkte', tex: 'dots', a: '#ffd166', b: '#1d1638', p: 150, sw: 'radial-gradient(#1d1638 25%,#ffd166 30%) 0 0/10px 10px' },
    { id: 't_flame', n: 'Flammen', tex: 'flames', p: 250, sw: 'linear-gradient(0deg,#ffcc33,#ff7a2a 50%,#1d1b24)' },
    { id: 't_gold', n: 'Gold', c: 0xffc531, glow: 0x6a4200, p: 400 }] },
  { id: 'pants', name: 'Hose', items: [
    { id: 'p_navy', n: 'Marine', c: 0x2b3050 }, { id: 'p_black', n: 'Schwarz', c: 0x18171d }, { id: 'p_grey', n: 'Grau', c: 0x8a8f9c, p: 30 },
    { id: 'p_red', n: 'Rot', c: 0xc8352a, p: 60 }, { id: 'p_camo', n: 'Tarnmuster', tex: 'camo', p: 150, sw: 'radial-gradient(#3b4530 30%,#55613f 35%) 0 0/12px 12px' }] },
  { id: 'shoes', name: 'Schuhe', items: [
    { id: 'sh_white', n: 'Weiß', c: 0xf6f6f6 }, { id: 'sh_black', n: 'Schwarz', c: 0x1a1a1f }, { id: 'sh_neon', n: 'Neon', c: 0xb6ff3b, glow: 0x2a4a00, p: 80 },
    { id: 'sh_gold', n: 'Gold', c: 0xffc531, glow: 0x6a4200, p: 300 }] },
  { id: 'extra', name: 'Extra', items: [
    { id: 'none', n: 'Nichts' }, { id: 'x_glasses', n: 'Sonnenbrille', p: 100, c: 0x15151c }, { id: 'x_pack', n: 'Rucksack', p: 150, c: 0xffc42e },
    { id: 'x_cape', n: 'Umhang', p: 350, c: 0xd62d4f }] }
];
export const DEFAULT_OUTFIT = { skin: 'sk1', hair: 'h_short', hairc: 'hc1', hat: 'none', shirt: 't_coral', pants: 'p_navy', shoes: 'sh_white', extra: 'none' };
export const itemOf = (cat, id) => SHOP.find(c => c.id === cat).items.find(i => i.id === id);
export function swatch(it) {
  if (it.sw) return it.sw;
  if (it.c !== undefined) return hex(it.c);
  return 'rgba(255,255,255,.15)';
}
export function freeItems() { const s = []; for (const c of SHOP) for (const i of c.items) if (!i.p) s.push(c.id + ':' + i.id); return s; }

export function createRunner(scene) {
  const L = c => new THREE.MeshLambertMaterial({ color: c });
  const mat = { skin: L(0xf3d2b3), hair: L(0x3a2a22), shirt: L(0xff6b4a), pants: L(0x2b3050), shoes: L(0xf6f6f6), hat: L(0xff6b4a), extra: L(0xffffff), dark: L(0x15151c) };
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const add = (m, x, y, z, parent = body) => { m.position.set(x, y, z); parent.add(m); return m; };
  const box = (m, sx, sy, sz, x, y, z, parent) => { const b = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m); return add(b, x, y, z, parent); };
  add(new THREE.Mesh(new THREE.CapsuleGeometry(.23, .4, 4, 12), mat.shirt), 0, 1.22, 0);
  add(new THREE.Mesh(new THREE.CapsuleGeometry(.2, .1, 4, 10), mat.pants), 0, .95, 0);
  add(new THREE.Mesh(new THREE.SphereGeometry(.19, 18, 14), mat.skin), 0, 1.73, 0);
  // Gesicht (Blickrichtung -z): Augen
  for (const x of [-.065, .065]) add(new THREE.Mesh(new THREE.SphereGeometry(.025, 8, 6), mat.dark), x, 1.76, -.175);
  const limb = (m, len, r, x, y, foot) => {
    const p = new THREE.Group(); p.position.set(x, y, 0);
    const c = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 4, 8), m); c.position.y = -len / 2 - r * .5; p.add(c);
    if (foot) box(mat.shoes, .17, .1, .3, 0, -len - r - .02, -.06, p);
    body.add(p); return p;
  };
  const legL = limb(mat.pants, .58, .1, -.12, .9, true), legR = limb(mat.pants, .58, .1, .12, .9, true);
  const armL = limb(mat.skin, .44, .075, -.33, 1.47), armR = limb(mat.skin, .44, .075, .33, 1.47);
  // Ärmel
  for (const a of [armL, armR]) add(new THREE.Mesh(new THREE.CapsuleGeometry(.09, .1, 4, 8), mat.shirt), 0, -.08, 0, a);

  // Frisuren
  const hairs = {};
  const dome = (r, m) => new THREE.Mesh(new THREE.SphereGeometry(r, 18, 12, 0, Math.PI * 2, 0, Math.PI * .55), m);
  hairs.h_short = new THREE.Group(); add(dome(.2, mat.hair), 0, 1.75, .01, hairs.h_short);
  hairs.h_tail = new THREE.Group(); add(dome(.2, mat.hair), 0, 1.75, .01, hairs.h_tail);
  { const t = new THREE.Mesh(new THREE.CapsuleGeometry(.06, .22, 4, 8), mat.hair); t.rotation.x = -.5; add(t, 0, 1.64, .24, hairs.h_tail); }
  hairs.h_curls = new THREE.Group();
  for (let i = 0; i < 9; i++) { const a = i / 9 * Math.PI * 2; add(new THREE.Mesh(new THREE.SphereGeometry(.085, 10, 8), mat.hair), Math.cos(a) * .15, 1.84 + (i % 2) * .03, Math.sin(a) * .15 + .02, hairs.h_curls); }
  add(new THREE.Mesh(new THREE.SphereGeometry(.1, 10, 8), mat.hair), 0, 1.92, 0, hairs.h_curls);
  hairs.h_mohawk = new THREE.Group(); box(mat.hair, .06, .14, .36, 0, 1.92, .02, hairs.h_mohawk);
  hairs.h_none = new THREE.Group();
  for (const h of Object.values(hairs)) body.add(h);

  // Kopfbedeckungen
  const hats = { none: new THREE.Group() };
  hats.hat_band = new THREE.Group(); { const t = new THREE.Mesh(new THREE.TorusGeometry(.19, .03, 8, 24), mat.hat); t.rotation.x = Math.PI / 2; add(t, 0, 1.81, 0, hats.hat_band); }
  hats.hat_cap = new THREE.Group(); add(dome(.205, mat.hat), 0, 1.77, .01, hats.hat_cap); box(mat.hat, .22, .025, .16, 0, 1.81, -.22, hats.hat_cap);
  hats.hat_beanie = new THREE.Group(); { const d = dome(.215, mat.hat); d.scale.y = 1.25; add(d, 0, 1.74, .01, hats.hat_beanie); add(new THREE.Mesh(new THREE.SphereGeometry(.05, 8, 6), L(0xffffff)), 0, 2.02, 0, hats.hat_beanie); }
  hats.hat_crown = new THREE.Group();
  add(new THREE.Mesh(new THREE.CylinderGeometry(.15, .14, .1, 16, 1, true), mat.hat), 0, 1.93, 0, hats.hat_crown);
  for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; add(new THREE.Mesh(new THREE.ConeGeometry(.035, .1, 6), mat.hat), Math.cos(a) * .14, 2.02, Math.sin(a) * .14, hats.hat_crown); }
  for (const h of Object.values(hats)) body.add(h);

  // Extras
  const extras = { none: new THREE.Group() };
  extras.x_glasses = new THREE.Group(); box(mat.extra, .32, .07, .04, 0, 1.765, -.18, extras.x_glasses);
  extras.x_pack = new THREE.Group(); box(mat.extra, .34, .4, .17, 0, 1.24, .27, extras.x_pack); box(mat.dark, .36, .05, .19, 0, 1.12, .27, extras.x_pack);
  extras.x_cape = new THREE.Group();
  const capeGeo = new THREE.PlaneGeometry(.55, .85); capeGeo.translate(0, -.425, 0);
  const capeMat = new THREE.MeshLambertMaterial({ color: 0xd62d4f, side: THREE.DoubleSide });
  const cape = add(new THREE.Mesh(capeGeo, capeMat), 0, 1.5, .2, extras.x_cape);
  for (const h of Object.values(extras)) body.add(h);

  scene.add(g);
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(.45, 24), new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: .3 }));
  shadow.rotation.x = -Math.PI / 2; shadow.position.y = .02; scene.add(shadow);

  const texCache = {};
  function paint(m, it) {
    if (it.tex) {
      const key = it.id; texCache[key] = texCache[key] || pat[it.tex](it.a, it.b);
      m.map = texCache[key]; m.color.setHex(0xffffff);
    } else { m.map = null; m.color.setHex(it.c); }
    m.emissive.setHex(it.glow || 0); m.needsUpdate = true;
  }
  function apply(o) {
    paint(mat.skin, itemOf('skin', o.skin));
    paint(mat.hair, itemOf('hairc', o.hairc));
    paint(mat.shirt, itemOf('shirt', o.shirt));
    paint(mat.pants, itemOf('pants', o.pants));
    paint(mat.shoes, itemOf('shoes', o.shoes));
    for (const [k, h] of Object.entries(hairs)) h.visible = k === o.hair;
    for (const [k, h] of Object.entries(hats)) h.visible = k === o.hat;
    for (const [k, h] of Object.entries(extras)) h.visible = k === o.extra;
    // Mit Kopfbedeckung kein doppeltes Haar oben
    if (o.hat === 'hat_cap' || o.hat === 'hat_beanie') { hairs.h_curls.visible = false; hairs.h_mohawk.visible = false; }
    const hat = itemOf('hat', o.hat); if (hat.c) { mat.hat.color.setHex(hat.c); mat.hat.emissive.setHex(o.hat === 'hat_crown' ? 0x6a4200 : 0); }
    const ex = itemOf('extra', o.extra); if (ex.c) { mat.extra.color.setHex(ex.c); capeMat.color.setHex(ex.c); }
  }
  return { g, body, legL, legR, armL, armR, shadow, cape, phase: 0, apply };
}
