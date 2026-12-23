// @ts-nocheck
// Éléments d'architecture procéduraux : chalets, sapins, réverbères, clôtures, bonhomme de neige…
import * as THREE from 'three';
import { stdMat, glowMat, brassMat, glowSprite, shadowify, woodTexture, labelTexture } from './Procedural.js';

const SNOW = 0xf1f6ff;

/** Chalet à toit pentu enneigé, fenêtres ambrées. Ridge le long de z, façade +z. */
export function makeChalet({
  w = 4,
  d = 3.4,
  h = 2.4,
  roofH = 1.5,
  wall = 0xb08a5a,
  roof = 0x6b3a2a,
  windows = 2,
  chimney = true,
  door = true,
  sign = null,
  doorSide = 'front',
} = {}) {
  const g = new THREE.Group();
  const wallMat = stdMat(wall);
  const walls = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
  walls.position.y = h / 2;
  g.add(walls);
  // colombages
  const beamMat = stdMat(0x3a2418);
  for (const y of [0.04, h - 0.04, h * 0.5]) {
    for (const sz of [-1, 1]) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.08, 0.06), beamMat);
      b.position.set(0, y, sz * (d / 2 + 0.02));
      g.add(b);
    }
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.12, h, 0.12), beamMat);
    p.position.set(sx * (w / 2), h / 2, sz * (d / 2));
    g.add(p);
  }
  // pignons
  const shape = new THREE.Shape();
  shape.moveTo(-w / 2, 0);
  shape.lineTo(w / 2, 0);
  shape.lineTo(0, roofH);
  shape.closePath();
  const gable = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: d - 0.02, bevelEnabled: false }), stdMat(new THREE.Color(wall).offsetHSL(0, 0, 0.05).getHex()));
  gable.position.set(0, h, -(d - 0.02) / 2);
  g.add(gable);
  // toiture + neige
  const a = Math.atan2(roofH, w / 2 + 0.3);
  const L = Math.hypot(w / 2 + 0.3, roofH) + 0.05;
  for (const sx of [-1, 1]) {
    const piv = new THREE.Group();
    piv.position.set(0, h + roofH, 0);
    piv.rotation.z = -sx * a;
    const r = new THREE.Mesh(new THREE.BoxGeometry(L, 0.13, d + 0.6), stdMat(roof));
    r.position.x = (sx * L) / 2;
    const s = new THREE.Mesh(new THREE.BoxGeometry(L * 0.98, 0.17, d + 0.5), stdMat(SNOW, { roughness: 0.95 }));
    s.position.set((sx * L) / 2, 0.14, 0);
    piv.add(r, s);
    g.add(piv);
  }
  const ridge = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, d + 0.55, 8), stdMat(SNOW, { roughness: 0.95 }));
  ridge.rotation.x = Math.PI / 2;
  ridge.position.y = h + roofH + 0.12;
  g.add(ridge);

  // fenêtres
  const winGlow = glowMat(0xffaa44, 2.1);
  const frame = stdMat(0x2e1c12);
  const mkWin = (x, y, z, ry) => {
    const wnd = new THREE.Group();
    const f = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.72, 0.06), frame);
    const p = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.6), winGlow);
    p.position.z = 0.032;
    const c1 = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.04, 0.02), frame);
    c1.position.z = 0.04;
    const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.6, 0.02), frame);
    c2.position.z = 0.04;
    const sill = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.05, 0.14), stdMat(SNOW));
    sill.position.set(0, -0.38, 0.05);
    wnd.add(f, p, c1, c2, sill);
    wnd.position.set(x, y, z);
    wnd.rotation.y = ry;
    g.add(wnd);
  };
  const nW = Math.max(1, windows);
  for (let i = 0; i < nW; i++) {
    const x = nW === 1 ? 0 : -w / 2 + 0.9 + (i * (w - 1.8)) / (nW - 1);
    if (!(door && doorSide === 'front' && Math.abs(x) < 0.6)) mkWin(x, h * 0.55, d / 2 + 0.01, 0);
    mkWin(x, h * 0.55, -d / 2 - 0.01, Math.PI);
  }
  mkWin(w / 2 + 0.01, h * 0.55, 0, Math.PI / 2);
  mkWin(-w / 2 - 0.01, h * 0.55, 0, -Math.PI / 2);
  if (door) {
    const dm = new THREE.Mesh(new THREE.BoxGeometry(0.78, 1.5, 0.09), stdMat(0x4a2a18));
    dm.position.set(0, 0.75, d / 2 + 0.03);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 5), brassMat());
    knob.position.set(0.25, 0.75, d / 2 + 0.1);
    const step = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.12, 0.4), stdMat(SNOW));
    step.position.set(0, 0.06, d / 2 + 0.25);
    g.add(dm, knob, step);
  }
  if (sign) {
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 0.55, 0.08),
      [stdMat(0x3a1a10), stdMat(0x3a1a10), stdMat(0x3a1a10), stdMat(0x3a1a10), new THREE.MeshStandardMaterial({ map: labelTexture(sign, { w: 512, h: 128 }), roughness: 0.6 }), stdMat(0x3a1a10)]
    );
    board.position.set(0, h - 0.5, d / 2 + 0.07);
    g.add(board);
  }
  let chimneyTop = null;
  if (chimney) {
    const cx = w * 0.2;
    const cz = -d * 0.15;
    const baseY = h + roofH * (1 - (Math.abs(cx) / (w / 2 + 0.3))) - 0.1;
    const ch = 1.5;
    const c = new THREE.Mesh(new THREE.BoxGeometry(0.62, ch, 0.62), stdMat(0x7a5a4a, { roughness: 0.95 }));
    c.position.set(cx, baseY + ch / 2, cz);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.12, 0.78), stdMat(0x5a4236));
    cap.position.set(cx, baseY + ch + 0.05, cz);
    const sn = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.1, 0.72), stdMat(SNOW));
    sn.position.set(cx, baseY + ch + 0.15, cz);
    g.add(c, cap, sn);
    chimneyTop = new THREE.Vector3(cx, baseY + ch + 0.2, cz);
  }
  shadowify(g, true, true);
  g.userData.chimneyTop = chimneyTop;
  return g;
}

export function makeFir(h = 5, r = 1.8, { baubles = false, tiers = 4, rng = Math.random } = {}) {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.22 * (r / 1.8), 0.3 * (r / 1.8), h * 0.3, 8), stdMat(0x4a2e1a));
  trunk.position.y = h * 0.15;
  g.add(trunk);
  const green = stdMat(0x1d4a38, { roughness: 0.9 });
  const white = stdMat(SNOW, { roughness: 0.95 });
  const baseY = h * 0.16;
  const span = h - baseY;
  for (let i = 0; i < tiers; i++) {
    const f = i / tiers;
    const th = (span / tiers) * 1.75;
    const rr = r * (1 - f * 0.78);
    const y0 = baseY + f * span * 0.92;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(rr, th, 12), green);
    cone.position.y = y0 + th / 2;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(rr * 0.66, th * 0.62, 12), white);
    cap.position.y = y0 + th - th * 0.31 + 0.02;
    g.add(cone, cap);
    if (baubles) {
      const cols = [0xff4a4a, 0xffcc44, 0x5aa8ff, 0xff8fd0];
      for (let k = 0; k < 6; k++) {
        const a = rng() * Math.PI * 2;
        const fh = 0.15 + rng() * 0.5;
        const rad = rr * (1 - fh) * 0.92;
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), glowMat(cols[(rng() * 4) | 0], 1.1));
        b.position.set(Math.cos(a) * rad, y0 + fh * th, Math.sin(a) * rad);
        g.add(b);
      }
    }
  }
  shadowify(g, true, false);
  return g;
}

export function makeLamp({ beam = true, height = 3.1 } = {}) {
  const g = new THREE.Group();
  const iron = stdMat(0x1d1f2c, { metalness: 0.6, roughness: 0.45 });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.4, 8), iron);
  base.position.y = 0.2;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, height, 8), iron);
  pole.position.y = height / 2;
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.025, 6, 10), brassMat());
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 1.2;
  const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.15, 0.42, 6), glowMat(0xffaa44, 2.6));
  lantern.position.y = height + 0.2;
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.2, 6), iron);
  cap.position.y = height + 0.52;
  const snow = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.1, 6), stdMat(SNOW));
  snow.position.y = height + 0.58;
  g.add(base, pole, collar, lantern, cap, snow);
  const halo = glowSprite(0xffaa44, 2.6, 0.75);
  halo.position.y = height + 0.2;
  g.add(halo);
  if (beam) {
    const bm = new THREE.Mesh(
      new THREE.ConeGeometry(1.9, height + 0.1, 20, 1, true),
      new THREE.ShaderMaterial({
        uniforms: { uColor: { value: new THREE.Color(0xffb455) } },
        vertexShader: 'varying float vY; void main(){ vY = position.y; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
        fragmentShader: `uniform vec3 uColor; varying float vY; void main(){ float k = clamp((vY/${(height + 0.1).toFixed(2)}) + 0.5, 0.0, 1.0); gl_FragColor = vec4(uColor, 0.02 + 0.075 * k); }`,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      })
    );
    bm.position.y = (height + 0.1) / 2 + 0.1;
    bm.renderOrder = 4;
    bm.rotation.x = Math.PI; // sommet en haut
    bm.rotation.x = 0;
    g.add(bm);
  }
  shadowify(g, true, false);
  g.userData.lightPos = new THREE.Vector3(0, height + 0.3, 0);
  return g;
}

export function makeFence(len = 4, posts = 5, color = 0x6a4a30) {
  const g = new THREE.Group();
  const m = stdMat(color);
  for (let i = 0; i < posts; i++) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.9, 0.12), m);
    p.position.set(-len / 2 + (i * len) / (posts - 1), 0.45, 0);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.16), stdMat(SNOW));
    cap.position.set(p.position.x, 0.92, 0);
    g.add(p, cap);
  }
  for (const y of [0.35, 0.7]) {
    const r = new THREE.Mesh(new THREE.BoxGeometry(len, 0.08, 0.06), m);
    r.position.y = y;
    g.add(r);
    const s = new THREE.Mesh(new THREE.BoxGeometry(len, 0.04, 0.08), stdMat(SNOW));
    s.position.y = y + 0.06;
    g.add(s);
  }
  shadowify(g, true, false);
  return g;
}

export function makeBarrel(color = 0x6a4326) {
  const g = new THREE.Group();
  const b = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.3, 0.8, 12), stdMat(color));
  b.position.y = 0.4;
  g.add(b);
  for (const y of [0.18, 0.62]) {
    const h = new THREE.Mesh(new THREE.TorusGeometry(0.325 - (y > 0.4 ? 0 : 0.01), 0.018, 6, 14), brassMat({ emissiveIntensity: 0.2 }));
    h.rotation.x = Math.PI / 2;
    h.position.y = y;
    g.add(h);
  }
  const sn = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.06, 12), stdMat(SNOW));
  sn.position.y = 0.82;
  g.add(sn);
  shadowify(g, true, false);
  return g;
}

export function makeSnowman() {
  const g = new THREE.Group();
  const sm = stdMat(SNOW, { roughness: 0.95 });
  const a = new THREE.Mesh(new THREE.SphereGeometry(0.55, 14, 10), sm);
  a.position.y = 0.5;
  const b = new THREE.Mesh(new THREE.SphereGeometry(0.4, 14, 10), sm);
  b.position.y = 1.25;
  const c = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 9), sm);
  c.position.y = 1.78;
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.22, 6), stdMat(0xff7a22));
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, 1.78, 0.3);
  const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.26, 10), stdMat(0x1a1a24));
  hat.position.y = 2.08;
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.03, 12), stdMat(0x1a1a24));
  brim.position.y = 1.96;
  g.add(a, b, c, nose, hat, brim);
  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 5), stdMat(0x111111));
    eye.position.set(sx * 0.1, 1.85, 0.25);
    g.add(eye);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.02, 0.7, 5), stdMat(0x4a2e1a));
    arm.position.set(sx * 0.55, 1.35, 0);
    arm.rotation.z = sx * 1.0;
    g.add(arm);
  }
  shadowify(g, true, false);
  return g;
}

export function makeBench() {
  const g = new THREE.Group();
  const m = stdMat(0x5a3a22);
  const seat = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.08, 0.45), m);
  seat.position.y = 0.5;
  const back = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.35, 0.06), m);
  back.position.set(0, 0.78, -0.2);
  const snow = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.05, 0.4), stdMat(SNOW));
  snow.position.y = 0.57;
  g.add(seat, back, snow);
  for (const sx of [-1, 1]) {
    const l = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.5, 0.4), stdMat(0x1d1f2c));
    l.position.set(sx * 0.65, 0.25, 0);
    g.add(l);
  }
  shadowify(g, true, false);
  return g;
}

export function makeCrateStack() {
  const g = new THREE.Group();
  const m = stdMat(0x7a5632);
  for (const [x, y, z, s] of [[0, 0.3, 0, 0.6], [0.65, 0.25, 0.1, 0.5], [0.1, 0.9, 0, 0.5]]) {
    const c = new THREE.Mesh(new THREE.BoxGeometry(s, s, s), m);
    c.position.set(x, y, z);
    c.rotation.y = x * 0.5;
    g.add(c);
    const sn = new THREE.Mesh(new THREE.BoxGeometry(s * 0.95, 0.04, s * 0.95), stdMat(SNOW));
    sn.position.set(x, y + s / 2 + 0.02, z);
    sn.rotation.y = c.rotation.y;
    g.add(sn);
  }
  shadowify(g, true, false);
  return g;
}

export { woodTexture };
