// @ts-nocheck
// Fabrique procédurale : matériaux, textures canvas (aucun fichier externe), engrenages, cloches…
import * as THREE from 'three';

const matCache = new Map();

export function stdMat(color, opts = {}) {
  const cacheable = !opts.map && !opts.emissiveMap;
  const key = cacheable ? color + '|' + JSON.stringify(opts) : null;
  if (key && matCache.has(key)) return matCache.get(key);
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.82, metalness: 0.0, ...opts });
  if (key) matCache.set(key, m);
  return m;
}

export function glowMat(color, intensity = 1.6, opts = {}) {
  return stdMat(color, { emissive: color, emissiveIntensity: intensity, roughness: 0.5, ...opts });
}

export function brassMat(opts = {}) {
  return stdMat(0xc99a3a, { metalness: 0.85, roughness: 0.35, emissive: 0x3a2204, emissiveIntensity: 0.6, ...opts });
}

export function canvasTex(w, h, draw, opts = {}) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  draw(ctx, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (opts.repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(opts.repeat[0], opts.repeat[1]);
  }
  t.anisotropy = 4;
  return t;
}

let _glow = null;
export function glowTexture() {
  if (_glow) return _glow;
  _glow = canvasTex(128, 128, (g, w, h) => {
    const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(0.22, 'rgba(255,255,255,0.5)');
    gr.addColorStop(0.6, 'rgba(255,255,255,0.08)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
  });
  return _glow;
}

export function glowSprite(color = 0xffaa44, scale = 3, opacity = 0.8) {
  const m = new THREE.SpriteMaterial({
    map: glowTexture(),
    color,
    transparent: true,
    opacity,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const s = new THREE.Sprite(m);
  s.scale.set(scale, scale, 1);
  return s;
}

let _wood = null;
export function woodTexture() {
  if (_wood) return _wood;
  _wood = canvasTex(
    512,
    512,
    (g, w, h) => {
      const grd = g.createLinearGradient(0, 0, 0, h);
      grd.addColorStop(0, '#6a2a1a');
      grd.addColorStop(0.5, '#52200f');
      grd.addColorStop(1, '#63271a');
      g.fillStyle = grd;
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 320; i++) {
        const y = Math.random() * h;
        const dark = Math.random() < 0.7;
        g.strokeStyle = dark
          ? `rgba(${15 + (Math.random() * 30) | 0},${4 + (Math.random() * 8) | 0},2,${0.12 + Math.random() * 0.3})`
          : `rgba(${170 + (Math.random() * 50) | 0},${70 + (Math.random() * 30) | 0},${40 + (Math.random() * 20) | 0},${0.04 + Math.random() * 0.1})`;
        g.lineWidth = 0.5 + Math.random() * 2.4;
        g.beginPath();
        g.moveTo(0, y);
        for (let x = 0; x <= w; x += 24) {
          g.lineTo(x, y + Math.sin(x * 0.02 + i) * 3 + Math.sin(x * 0.065 + i * 2.1) * 1.4);
        }
        g.stroke();
      }
    },
    { repeat: [3, 1] }
  );
  return _wood;
}

let _snow = null;
export function snowTexture() {
  if (_snow) return _snow;
  _snow = canvasTex(
    256,
    256,
    (g, w, h) => {
      g.fillStyle = '#e4edff';
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 900; i++) {
        const a = Math.random() * 0.22;
        g.fillStyle = Math.random() < 0.5 ? `rgba(150,175,230,${a})` : `rgba(255,255,255,${a * 1.6})`;
        const r = 1 + Math.random() * 6;
        g.beginPath();
        g.ellipse(Math.random() * w, Math.random() * h, r * 1.6, r, 0, 0, 7);
        g.fill();
      }
    },
    { repeat: [9, 9] }
  );
  return _snow;
}

let _cobble = null;
export function cobbleTexture() {
  if (_cobble) return _cobble;
  _cobble = canvasTex(
    256,
    256,
    (g, w, h) => {
      g.fillStyle = '#3a4260';
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 160; i++) {
        const x = Math.random() * w;
        const y = Math.random() * h;
        const v = 70 + Math.random() * 40;
        g.fillStyle = `rgb(${v * 0.8},${v * 0.9},${v * 1.25})`;
        g.beginPath();
        g.ellipse(x, y, 10 + Math.random() * 6, 7 + Math.random() * 4, Math.random() * 3, 0, 7);
        g.fill();
        g.strokeStyle = 'rgba(15,20,40,0.5)';
        g.stroke();
      }
      for (let i = 0; i < 120; i++) {
        g.fillStyle = `rgba(235,242,255,${Math.random() * 0.25})`;
        g.beginPath();
        g.ellipse(Math.random() * w, Math.random() * h, 5 + Math.random() * 9, 3 + Math.random() * 5, 0, 0, 7);
        g.fill();
      }
    },
    { repeat: [6, 6] }
  );
  return _cobble;
}

export function stripeTexture(c1 = '#c0392b', c2 = '#f6ebd2', n = 8) {
  return canvasTex(
    256,
    64,
    (g, w, h) => {
      const sw = w / n;
      for (let i = 0; i < n; i++) {
        g.fillStyle = i % 2 ? c2 : c1;
        g.fillRect(i * sw, 0, sw + 1, h);
      }
      const gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, 'rgba(0,0,0,0.0)');
      gr.addColorStop(1, 'rgba(0,0,0,0.18)');
      g.fillStyle = gr;
      g.fillRect(0, 0, w, h);
    },
    {}
  );
}

export function labelTexture(text, { w = 512, h = 128, bg = '#3a1a10', fg = '#f2c14e', font = 'bold 64px Georgia, serif' } = {}) {
  return canvasTex(w, h, (g) => {
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    g.strokeStyle = fg;
    g.lineWidth = 6;
    g.strokeRect(8, 8, w - 16, h - 16);
    g.fillStyle = fg;
    g.font = font;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, w / 2, h / 2 + 4);
  });
}

const ROMAN = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
export function clockFaceTexture() {
  return canvasTex(1024, 1024, (g, w, h) => {
    const cx = w / 2;
    const cy = h / 2;
    const bg = g.createRadialGradient(cx, cy, 20, cx, cy, w / 2);
    bg.addColorStop(0, '#16275f');
    bg.addColorStop(0.7, '#0b1640');
    bg.addColorStop(1, '#060c2a');
    g.fillStyle = bg;
    g.beginPath();
    g.arc(cx, cy, w / 2, 0, 7);
    g.fill();
    // étoiles du cadran
    for (let i = 0; i < 90; i++) {
      const a = Math.random() * 7;
      const r = Math.random() * w * 0.34;
      g.fillStyle = `rgba(255,240,200,${0.15 + Math.random() * 0.5})`;
      g.fillRect(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 2, 2);
    }
    const gold = g.createLinearGradient(0, 0, w, h);
    gold.addColorStop(0, '#ffe08a');
    gold.addColorStop(0.5, '#b98022');
    gold.addColorStop(1, '#ffd36a');
    g.strokeStyle = gold;
    g.lineWidth = 26;
    g.beginPath();
    g.arc(cx, cy, w / 2 - 20, 0, 7);
    g.stroke();
    g.lineWidth = 5;
    g.beginPath();
    g.arc(cx, cy, w / 2 - 70, 0, 7);
    g.stroke();
    g.beginPath();
    g.arc(cx, cy, w * 0.27, 0, 7);
    g.stroke();
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * Math.PI * 2;
      const big = i % 5 === 0;
      const r1 = w / 2 - 74;
      const r2 = r1 - (big ? 44 : 20);
      g.lineWidth = big ? 8 : 3;
      g.beginPath();
      g.moveTo(cx + Math.sin(a) * r1, cy - Math.cos(a) * r1);
      g.lineTo(cx + Math.sin(a) * r2, cy - Math.cos(a) * r2);
      g.stroke();
    }
    g.fillStyle = gold;
    g.font = 'bold 92px "Cinzel","Times New Roman",serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const r = w * 0.355;
      g.save();
      g.translate(cx + Math.sin(a) * r, cy - Math.cos(a) * r);
      g.rotate(a);
      g.font = (ROMAN[i].length > 2 ? 'bold 66px' : 'bold 82px') + ' "Cinzel","Times New Roman",serif';
      g.fillText(ROMAN[i], 0, 0);
      g.restore();
    }
    g.font = 'italic 40px Georgia,serif';
    g.fillText("L'HORLOGER", cx, cy + 150);
  });
}

/** Engrenage à dents trapézoïdales, extrudé le long de z, centré. */
export function gearGeometry(teeth = 12, rOut = 1, rIn = 0.82, thick = 0.15, hole = 0.2, spokes = 0) {
  const s = new THREE.Shape();
  const step = (Math.PI * 2) / teeth;
  for (let i = 0; i < teeth; i++) {
    const a = i * step;
    const pts = [
      [a, rIn],
      [a + step * 0.16, rIn],
      [a + step * 0.3, rOut],
      [a + step * 0.62, rOut],
      [a + step * 0.76, rIn],
    ];
    for (let j = 0; j < pts.length; j++) {
      const x = Math.cos(pts[j][0]) * pts[j][1];
      const y = Math.sin(pts[j][0]) * pts[j][1];
      if (i === 0 && j === 0) s.moveTo(x, y);
      else s.lineTo(x, y);
    }
  }
  s.closePath();
  if (hole > 0) {
    const h = new THREE.Path();
    h.absarc(0, 0, hole, 0, Math.PI * 2, true);
    s.holes.push(h);
  }
  for (let i = 0; i < spokes; i++) {
    const a = (i / spokes) * Math.PI * 2;
    const rm = (hole + rIn) / 2;
    const h = new THREE.Path();
    h.absarc(Math.cos(a) * rm, Math.sin(a) * rm, (rIn - hole) * 0.27, 0, Math.PI * 2, true);
    s.holes.push(h);
  }
  const g = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false, curveSegments: 6 });
  g.translate(0, 0, -thick / 2);
  return g;
}

export function bellGeometry(scale = 1) {
  const pts = [
    [0.001, 0.92],
    [0.1, 0.9],
    [0.17, 0.82],
    [0.21, 0.62],
    [0.27, 0.36],
    [0.38, 0.14],
    [0.5, 0.02],
    [0.54, -0.04],
    [0.47, -0.05],
    [0.36, 0.06],
    [0.2, 0.2],
    [0.001, 0.5],
  ].map((p) => new THREE.Vector2(p[0] * scale, p[1] * scale));
  return new THREE.LatheGeometry(pts, 20);
}

/** Étoile à 5 branches extrudée. */
export function starGeometry(rOut = 0.5, rIn = 0.22, depth = 0.12) {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? rOut : rIn;
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) s.moveTo(x, y);
    else s.lineTo(x, y);
  }
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 1 });
  g.translate(0, 0, -depth / 2);
  return g;
}

export function shadowify(obj, cast = true, receive = true) {
  obj.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = cast;
      o.receiveShadow = receive;
    }
  });
  return obj;
}

export function ring(r0, r1, material, seg = 48) {
  const m = new THREE.Mesh(new THREE.RingGeometry(r0, r1, seg), material);
  m.rotation.x = -Math.PI / 2;
  return m;
}
