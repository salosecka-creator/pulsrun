// Welten (Strecken): Stadt und Dschungeltempel.
// Jede Welt hat Hintergrund, Licht, scrollende Texturen, Randobjekte und eigene Hindernisse.
import * as THREE from '../lib/three.module.min.js';

export const LANE_W = 1.9;
export const ROAD_W = LANE_W * 3 + 0.6;
const ROAD_LEN = 340, ROAD_REP = 34, TILE = ROAD_LEN / ROAD_REP, ROAD_Z = -ROAD_LEN / 2 + 25;
const rnd = n => Math.floor(Math.random() * n);
const pick = a => a[rnd(a.length)];

export function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function skyTex(stops) {
  return canvasTex(4, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    for (const [o, c] of stops) gr.addColorStop(o, c);
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
}
const boxGeo = new THREE.BoxGeometry(1, 1, 1);
function part(mat, sx, sy, sz, x, y, z) { const m = new THREE.Mesh(boxGeo, mat); m.scale.set(sx, sy, sz); m.position.set(x, y, z); return m; }
const L = (c, extra = {}) => new THREE.MeshLambertMaterial({ color: c, ...extra });
function stripeTex(a, b) {
  return canvasTex(128, 32, (g, w, h) => {
    for (let i = 0; i < 9; i++) { g.fillStyle = i % 2 ? a : b; g.beginPath(); g.moveTo(i * 16, 0); g.lineTo(i * 16 + 16, 0); g.lineTo(i * 16 + 8, h); g.lineTo(i * 16 - 8, h); g.fill(); }
  });
}
function repeatTex(t, rx, ry) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = 8; return t; }

/* ---------------- Stadt ---------------- */
function makeCity() {
  const root = new THREE.Group();
  const roadTex = repeatTex(canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#3a3a4a'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i++) { g.fillStyle = Math.random() < .5 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.08)'; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
    g.fillStyle = '#efe6d6'; g.fillRect(4, 0, 6, h); g.fillRect(w - 10, 0, 6, h);
    const d1 = (0.3 + LANE_W) / ROAD_W * w, d2 = w - d1;
    g.fillRect(d1 - 3, 0, 6, h * .5); g.fillRect(d2 - 3, 0, 6, h * .5);
  }), 1, ROAD_REP);
  const road = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_W, ROAD_LEN), L(0xffffff, { map: roadTex }));
  road.rotation.x = -Math.PI / 2; road.position.z = ROAD_Z; root.add(road);

  const walkTex = repeatTex(canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#a99cae'; g.fillRect(0, 0, w, h); g.strokeStyle = '#8c7f95'; g.lineWidth = 3;
    for (let i = 0; i <= 2; i++) { g.beginPath(); g.moveTo(0, i * 64); g.lineTo(w, i * 64); g.stroke(); g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64, h); g.stroke(); }
  }), 1, ROAD_LEN / 3);
  const walkMat = L(0xffffff, { map: walkTex });
  for (const s of [-1, 1]) { const w = new THREE.Mesh(new THREE.BoxGeometry(3, .22, ROAD_LEN), walkMat); w.position.set(s * (ROAD_W / 2 + 1.5), .11, ROAD_Z); root.add(w); }
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(240, ROAD_LEN), L(0x3b2f4f));
  ground.rotation.x = -Math.PI / 2; ground.position.set(0, -.02, ROAD_Z); root.add(ground);
  const sun = new THREE.Mesh(new THREE.CircleGeometry(34, 48), new THREE.MeshBasicMaterial({ color: 0xffe0a0, fog: false }));
  sun.position.set(-30, 26, -360); root.add(sun);

  const WALLS = ['#c4645a', '#d8996c', '#8a6c9c', '#5d6a94', '#dcae7a', '#7b8db0', '#b5577a'];
  const mats = WALLS.map(col => {
    const lit = [];
    const map = canvasTex(64, 128, (g, w, h) => {
      g.fillStyle = col; g.fillRect(0, 0, w, h);
      for (let y = 0; y < 8; y++) for (let x = 0; x < 4; x++) { const on = Math.random() < .35; lit.push(on); g.fillStyle = on ? '#ffe2a0' : 'rgba(30,25,60,.55)'; g.fillRect(x * 16 + 4, y * 16 + 4, 8, 9); }
    });
    let i = 0;
    const em = canvasTex(64, 128, (g, w, h) => { g.fillStyle = '#000'; g.fillRect(0, 0, w, h); for (let y = 0; y < 8; y++) for (let x = 0; x < 4; x++) if (lit[i++]) { g.fillStyle = '#ffc870'; g.fillRect(x * 16 + 4, y * 16 + 4, 8, 9); } });
    return L(0xffffff, { map, emissive: 0xffffff, emissiveMap: em, emissiveIntensity: .8 });
  });
  const side = s => {
    const w = 4 + Math.random() * 4, d = 6 + Math.random() * 8, h = 8 + Math.random() * 24;
    const m = new THREE.Mesh(boxGeo, pick(mats)); m.scale.set(w, h, d);
    m.position.set(s * (ROAD_W / 2 + 3.2 + w / 2 + Math.random()), h / 2, 0);
    return { obj: m, d };
  };
  const poleMat = L(0x2a2540), bulbMat = new THREE.MeshBasicMaterial({ color: 0xffe7b0 });
  const lamp = s => {
    const g = new THREE.Group();
    g.add(part(poleMat, .12, 4.6, .12, 0, 2.3, 0), part(poleMat, .9, .1, .1, -s * .4, 4.55, 0), part(bulbMat, .4, .14, .26, -s * .8, 4.45, 0));
    g.position.set(s * (ROAD_W / 2 + .5), .22, 0); return g;
  };

  const M = {
    rw: L(0xffffff, { map: stripeTex('#ffffff', '#e8432f') }), yk: L(0xffffff, { map: stripeTex('#1c1b26', '#ffc42e'), emissive: 0x332200 }),
    post: L(0x9aa0b4), glass: L(0x24304c), wheel: L(0x15151c), vans: [0xeef0f4, 0x3b7fe0, 0xf3c232, 0x48b78a].map(c => L(c))
  };
  const wheelGeo = new THREE.CylinderGeometry(.36, .36, .26, 16); wheelGeo.rotateZ(Math.PI / 2);
  const build = {
    barrier() { const g = new THREE.Group(); g.add(part(M.post, .08, .8, .08, -.68, .4, 0), part(M.post, .08, .8, .08, .68, .4, 0), part(M.rw, 1.6, .26, .1, 0, .64, 0), part(M.rw, 1.6, .18, .1, 0, .3, 0)); return { g, half: .15 }; },
    bar() { const g = new THREE.Group(); g.add(part(M.post, .1, 1.9, .1, -.86, .95, 0), part(M.post, .1, 1.9, .1, .86, .95, 0), part(M.yk, 1.8, .46, .14, 0, 1.47, 0)); return { g, half: .12 }; },
    block() {
      const g = new THREE.Group(), c = pick(M.vans);
      g.add(part(c, 1.6, 2.0, 3.6, 0, 1.35, -.6), part(c, 1.6, 1.4, 1.1, 0, 1.05, 1.65), part(M.glass, 1.46, .55, .05, 0, 1.4, 2.21));
      for (const x of [-.76, .76]) for (const z of [1.4, -1.7]) { const w = new THREE.Mesh(wheelGeo, M.wheel); w.position.set(x, .36, z); g.add(w); }
      return { g, half: 2.3, off: -.1 };
    }
  };
  return {
    id: 'city', name: 'Stadt', root, bg: skyTex([[0, '#231f5c'], [.4, '#6d3f86'], [.62, '#e2786d'], [.8, '#ffb37a'], [1, '#ffd49a']]),
    fog: 0xee8a70, hemi: [0xffd9c4, 0x3b2f55, 1.25], sun: [0xffb98a, 1.7, -6, 10, -8],
    scroll: [[roadTex, TILE], [walkTex, 3]], side, sideGap: [.6, 2.6], lamp, lampGap: 20, build
  };
}

/* ---------------- Dschungeltempel ---------------- */
function makeTemple() {
  const root = new THREE.Group();
  const stoneCanvas = (base, w = 128, h = 128, rows = 4, cols = 2) => canvasTex(w, h, (g) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    const bh = h / rows;
    for (let r = 0; r < rows; r++) {
      const off = r % 2 ? w / cols / 2 : 0;
      for (let c = -1; c <= cols; c++) {
        const x = c * w / cols + off;
        g.fillStyle = `rgba(${Math.random() < .5 ? '255,240,210' : '40,30,20'},${.04 + Math.random() * .1})`;
        g.fillRect(x + 2, r * bh + 2, w / cols - 4, bh - 4);
      }
      g.fillStyle = 'rgba(50,38,26,.75)'; g.fillRect(0, r * bh, w, 3);
      for (let c = 0; c <= cols; c++) g.fillRect(c * w / cols + off - 1, r * bh, 3, bh);
    }
    for (let i = 0; i < 10; i++) { g.fillStyle = `rgba(70,120,50,${.25 + Math.random() * .3})`; g.beginPath(); g.arc(Math.random() * w, Math.random() * h, 3 + Math.random() * 9, 0, 7); g.fill(); }
  });
  // Steinpfad
  const pathTex = repeatTex(canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#ad9470'; g.fillRect(0, 0, w, h);
    const rows = 4;
    for (let r = 0; r < rows; r++) {
      const off = r % 2 ? 32 : 0;
      for (let c = -1; c < 5; c++) {
        g.fillStyle = `hsl(${32 + Math.random() * 8},${22 + Math.random() * 10}%,${46 + Math.random() * 12}%)`;
        g.fillRect(c * 64 + off + 3, r * 64 + 3, 58, 58);
      }
    }
    for (let i = 0; i < 14; i++) { g.fillStyle = `rgba(80,130,55,${.3 + Math.random() * .35})`; g.beginPath(); g.arc(Math.random() * w, Math.random() * h, 4 + Math.random() * 12, 0, 7); g.fill(); }
    // dezente Spurrillen
    g.fillStyle = 'rgba(60,45,30,.35)';
    const d1 = (0.3 + LANE_W) / ROAD_W * w; g.fillRect(d1 - 2, 0, 4, h); g.fillRect(w - d1 - 2, 0, 4, h);
  }), 1, ROAD_REP);
  const path = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_W, ROAD_LEN), L(0xffffff, { map: pathTex }));
  path.rotation.x = -Math.PI / 2; path.position.z = ROAD_Z; root.add(path);
  // niedrige Mauern links und rechts
  const wallTex = repeatTex(stoneCanvas('#8f7a5c'), 1, ROAD_LEN / 2);
  const wallMat = L(0xffffff, { map: wallTex });
  for (const s of [-1, 1]) { const w = new THREE.Mesh(new THREE.BoxGeometry(.5, .55, ROAD_LEN), wallMat); w.position.set(s * (ROAD_W / 2 + .25), .27, ROAD_Z); root.add(w); }
  const grassTex = repeatTex(canvasTex(128, 128, (g, w, h) => {
    g.fillStyle = '#3d6b33'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 400; i++) { g.fillStyle = Math.random() < .5 ? 'rgba(120,170,80,.35)' : 'rgba(20,50,20,.35)'; g.fillRect(Math.random() * w, Math.random() * h, 3, 5); }
  }), 30, ROAD_LEN / 4);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(240, ROAD_LEN), L(0xffffff, { map: grassTex }));
  ground.rotation.x = -Math.PI / 2; ground.position.set(0, -.02, ROAD_Z); root.add(ground);
  const sun = new THREE.Mesh(new THREE.CircleGeometry(26, 48), new THREE.MeshBasicMaterial({ color: 0xfff6cf, fog: false }));
  sun.position.set(40, 60, -360); root.add(sun);

  const trunkMat = L(0x6b4a2f), leafMats = [0x2f6b34, 0x3d8a3e, 0x4f9a45, 0x2a5a36].map(c => L(c, { flatShading: true }));
  const stoneMat = L(0xffffff, { map: stoneCanvas('#9c8766', 128, 128, 4, 2) });
  const mossMat = L(0x4d8a3c, { flatShading: true });
  const leafGeo = new THREE.IcosahedronGeometry(1, 0), trunkGeo = new THREE.CylinderGeometry(.28, .45, 1, 8);
  const side = s => {
    const g = new THREE.Group(); let d;
    if (Math.random() < .72) {
      const h = 6 + Math.random() * 6, x = s * (ROAD_W / 2 + 2 + Math.random() * 6);
      const t = new THREE.Mesh(trunkGeo, trunkMat); t.scale.set(1, h, 1); t.position.y = h / 2; g.add(t);
      for (let i = 0; i < 3; i++) {
        const r = 1.8 + Math.random() * 1.6, l = new THREE.Mesh(leafGeo, pick(leafMats));
        l.scale.set(r, r * .75, r); l.position.set((Math.random() - .5) * 2, h - .5 + i * .9, (Math.random() - .5) * 2); l.rotation.y = Math.random() * 3; g.add(l);
      }
      g.position.x = x; d = 4 + Math.random() * 3;
    } else {
      const h = 2.5 + Math.random() * 4.5;
      g.add(part(stoneMat, 1.1, h, 1.1, 0, h / 2, 0), part(stoneMat, 1.5, .4, 1.5, 0, .2, 0));
      if (Math.random() < .6) g.add(part(stoneMat, 1.5, .35, 1.5, 0, h + .17, 0));
      const m = new THREE.Mesh(leafGeo, mossMat); m.scale.set(.7, .35, .7); m.position.y = h + .35; g.add(m);
      g.position.x = s * (ROAD_W / 2 + 1.8 + Math.random() * 3); g.rotation.z = (Math.random() - .5) * .12; d = 3 + Math.random() * 3;
    }
    return { obj: g, d };
  };
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xffa23a }), flameCore = new THREE.MeshBasicMaterial({ color: 0xffe28a });
  const coneGeo = new THREE.ConeGeometry(.14, .45, 8);
  const lamp = s => {
    const g = new THREE.Group();
    g.add(part(trunkMat, .1, 1.5, .1, 0, .75, 0), part(stoneMat, .3, .18, .3, 0, 1.55, 0));
    const f = new THREE.Mesh(coneGeo, flameMat); f.position.y = 1.85; g.add(f);
    const c = new THREE.Mesh(coneGeo, flameCore); c.scale.set(.5, .6, .5); c.position.y = 1.78; g.add(c);
    g.userData.flame = f; g.position.set(s * (ROAD_W / 2 + .25), .55, 0); return g;
  };
  const barkTex = repeatTex(canvasTex(64, 64, (g, w, h) => {
    g.fillStyle = '#6d4a2c'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 12; i++) { g.fillStyle = 'rgba(30,18,8,.5)'; g.fillRect(0, Math.random() * h, w, 2); }
  }), 3, 1);
  const barkMat = L(0xffffff, { map: barkTex }), ringMat = L(0xc79a62);
  const logGeo = new THREE.CylinderGeometry(.36, .36, 1.75, 14); logGeo.rotateZ(Math.PI / 2);
  const capGeo = new THREE.CircleGeometry(.34, 14);
  const vineMat = L(0x3f8a3a);
  const build = {
    barrier() {
      const g = new THREE.Group(); const lg = new THREE.Mesh(logGeo, barkMat); lg.position.y = .36; g.add(lg);
      for (const s of [-1, 1]) { const c = new THREE.Mesh(capGeo, ringMat); c.rotation.y = s * Math.PI / 2; c.position.set(s * .876, .36, 0); g.add(c); }
      const m = new THREE.Mesh(leafGeo, mossMat); m.scale.set(.4, .18, .3); m.position.set(.3, .7, 0); g.add(m);
      return { g, half: .36 };
    },
    bar() {
      const g = new THREE.Group();
      g.add(part(stoneMat, .28, 1.9, .3, -.82, .95, 0), part(stoneMat, .28, 1.9, .3, .82, .95, 0), part(stoneMat, 1.95, .46, .34, 0, 1.47, 0));
      for (const x of [-.5, -.1, .35, .6]) g.add(part(vineMat, .05, .25 + Math.random() * .3, .05, x, 1.15, -.18));
      return { g, half: .17 };
    },
    block() {
      const g = new THREE.Group();
      g.add(part(stoneMat, 1.7, 1.25, 2.2, 0, .62, 0), part(stoneMat, 1.5, 1.2, 1.9, 0, 1.85, 0));
      const m = new THREE.Mesh(leafGeo, mossMat); m.scale.set(.8, .3, .9); m.position.y = 2.5; g.add(m);
      return { g, half: 1.1 };
    }
  };
  return {
    id: 'temple', name: 'Tempel', root, bg: skyTex([[0, '#2f7f86'], [.45, '#7fbf9c'], [.7, '#d9e3a4'], [1, '#f4e6b0']]),
    fog: 0xc7d8a0, hemi: [0xf0ffd8, 0x3a4a2a, 1.35], sun: [0xfff0c0, 1.8, 6, 12, -6],
    scroll: [[pathTex, TILE], [wallTex, 2], [grassTex, 4]], side, sideGap: [.4, 3], lamp, lampGap: 14, build
  };
}

/* ---------------- Verwaltung ---------------- */
export function createWorlds(scene) {
  const hemi = new THREE.HemisphereLight(0xffffff, 0x333333, 1.2); scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 1.6); scene.add(sun);
  scene.fog = new THREE.Fog(0xffffff, 40, 150);
  const worlds = { city: makeCity(), temple: makeTemple() };
  for (const w of Object.values(worlds)) {
    w.sides = []; w.lamps = [];
    for (const s of [-1, 1]) {
      let z = 25;
      while (z > -230) {
        const it = w.side(s); it.obj.position.z = z - it.d / 2; it.obj.userData = { s, d: it.d };
        w.root.add(it.obj); w.sides.push(it.obj); z -= it.d + w.sideGap[0] + Math.random() * w.sideGap[1];
      }
      const n = Math.ceil(240 / w.lampGap);
      for (let i = 0; i < n; i++) { const l = w.lamp(s); l.position.z = 20 - i * w.lampGap; w.root.add(l); w.lamps.push(l); }
    }
    w.root.visible = false; scene.add(w.root);
  }
  let cur = null;
  const api = {
    worlds,
    get current() { return cur; },
    set(id) {
      if (cur) cur.root.visible = false;
      cur = worlds[id] || worlds.city; cur.root.visible = true;
      scene.background = cur.bg; scene.fog.color.setHex(cur.fog);
      hemi.color.setHex(cur.hemi[0]); hemi.groundColor.setHex(cur.hemi[1]); hemi.intensity = cur.hemi[2];
      sun.color.setHex(cur.sun[0]); sun.intensity = cur.sun[1]; sun.position.set(cur.sun[2], cur.sun[3], cur.sun[4]);
    },
    move(dz, t) {
      const w = cur;
      for (const [tex, tile] of w.scroll) tex.offset.y += dz / tile;
      for (const b of w.sides) {
        b.position.z += dz;
        if (b.position.z - b.userData.d / 2 > 30) {
          let min = Infinity;
          for (const o of w.sides) if (o.userData.s === b.userData.s) min = Math.min(min, o.position.z - o.userData.d / 2);
          b.position.z = min - w.sideGap[0] - Math.random() * w.sideGap[1] - b.userData.d / 2;
        }
      }
      const span = w.lamps.length / 2 * w.lampGap;
      for (const l of w.lamps) {
        l.position.z += dz; if (l.position.z > 25) l.position.z -= span;
        const f = l.userData.flame; if (f) { const k = 1 + Math.sin(t * 17 + l.position.z) * .12; f.scale.set(k, 1 + Math.sin(t * 23 + l.position.x) * .18, k); }
      }
    },
    build(type) { return cur.build[type](); }
  };
  return api;
}
