// @ts-nocheck
// QUARTIER 2 (Est) : La Cascade de Cadeaux : boulangerie, store-trampoline, chat, trois paquets suspendus.
import * as THREE from 'three';
import { clamp, lerp } from './Config.js';
import { TemporalEntity } from './TemporalCausalityEngine.js';
import { stdMat, glowMat, brassMat, shadowify, stripeTexture, cobbleTexture, glowSprite } from './Procedural.js';
import { makeFigure, poseFigure, makeCat, makeGiftBox } from './Characters.js';
import { makeChalet, makeCrateStack, makeBarrel, makeLamp } from './Architecture.js';
import { flatPoly } from './QuarterNorth.js';
import { compactGroupMeshes, markDynamic } from './merge.js';

const AW_X0 = 14.2; // bord extérieur du store
const AW_X1 = 16.2; // mur de la boulangerie
const AW_LEN = 7.0;
export const CHIMNEY = new THREE.Vector3(18.0, 5.0, 1.6);
const G = 6;

const awningY = (x) => 2.0 + ((x - AW_X0) / (AW_X1 - AW_X0)) * 0.8;
const roofY = (x) => (x < 18.6 ? 3.0 + ((x - 15.9) / 2.7) * 1.2 : 3.0 + ((21.3 - x) / 2.7) * 1.2) + 0.25;
function floorY(x, z) {
  if (Math.abs(z) < 3.8 && x > 15.9 && x < 21.3) return roofY(x);
  if (Math.abs(z) < 3.6 && x > AW_X0 && x <= 15.9) return awningY(x);
  return 0.02;
}

const GIFTS = [
  { x: 14.55, z: -2.4, Y0: 7.2, tHit: 0.34, t0: 0.2, color: 0xcc2b2b, ribbon: 0xf2c14e },
  { x: 14.8, z: 0.0, Y0: 7.0, tHit: 0.46, t0: 0.34, color: 0x2e8a52, ribbon: 0xe8e8f0 },
  { x: 14.65, z: 2.4, Y0: 6.8, tHit: 0.58, t0: 0.49, color: 0x2f62c4, ribbon: 0xf2c14e },
];

const _catS = new THREE.Vector3(12.1, 1.22, 0.1);
const _catH = new THREE.Vector3(14.75, 2.22, 0.0);
const _catR = new THREE.Vector3(17.1, 3.85, -2.3);
const _catP = new THREE.Vector3();
const _catNext = new THREE.Vector3();
const _catPrev = new THREE.Vector3();
const _catDelta = new THREE.Vector3();
const _giftPos = new THREE.Vector3();

function catAt(t, out = _catP) {
  let u;
  if (t < 0.5) {
    u = t / 0.5;
    out.lerpVectors(_catS, _catH, u);
    out.y += 4 * 1.3 * u * (1 - u);
  } else {
    u = (t - 0.5) / 0.5;
    const s = u * u * (3 - 2 * u);
    out.lerpVectors(_catH, _catR, s);
    out.y += 4 * 2.2 * u * (1 - u);
  }
  return out;
}

function giftAt(t, c, cat) {
  const hitY = awningY(c.x) + 0.27;
  if (t < c.tHit) {
    const f = t / c.tHit;
    return { pos: _giftPos.set(c.x, c.Y0 - (c.Y0 - hitY) * f * f, c.z), k: 0, u: 0, delivered: false, fall: true };
  }
  const k = cat ? cat.k : 0;
  const u = (t - c.tHit) / (1 - c.tHit);
  const dx = (CHIMNEY.x - c.x) * k;
  const dz = (CHIMNEY.z - c.z) * k;
  const vy = (CHIMNEY.y - hitY + G) * (0.12 + 0.88 * k);
  const x0 = c.x;
  const z0 = c.z;
  let px = x0 + dx * u;
  let py = hitY + vy * u - G * u * u;
  let pz = z0 + dz * u;
  if (k < 0.999) {
    for (let s = 1; s <= 40; s++) {
      const uu = (u * s) / 40;
      const ax = x0 + dx * uu;
      const ay = hitY + vy * uu - G * uu * uu;
      const az = z0 + dz * uu;
      const fl = floorY(ax, az) + 0.27;
      if (ay < fl) {
        px = ax;
        py = fl;
        pz = az;
        break;
      }
    }
  } else {
    px = x0 + dx * u;
  }
  return { pos: _giftPos.set(px, py, pz), k, u, delivered: k >= 0.999 && t >= 0.985, fall: false };
}

export function buildEastQuarter(world) {
  const root = new THREE.Group();
  world.add(root);
  const q = {
    id: 'east',
    name: 'La Cascade de Cadeaux',
    center: new THREE.Vector3(14.5, 0, 0),
    zone: 9.5,
    solved: false,
    announced: false,
    sealSource: new THREE.Vector3(CHIMNEY.x, CHIMNEY.y + 0.3, CHIMNEY.z),
    narration: 'Trois présents suspendus entre ciel et toit attendent le bond du chat sur la toile…',
    hints: [
      "Le chat ne bondit qu'une fois : c'est son instant qui fait chanter la toile.",
      "Garde la toile tendue à son sommet : le sablier sait la retenir : puis laisse chaque présent finir sa chute, un à un.",
      'Seul un paquet qui touche la toile au sommet de son rebond trouve le chemin de la cheminée.',
    ],
  };

  // ---------- ruelle pavée ----------
  root.add(
    flatPoly(
      [[8.2, -3.3], [16.0, -3.5], [16.0, 3.5], [8.2, 3.3]],
      new THREE.MeshStandardMaterial({ map: cobbleTexture(), color: 0xb7c2e8, roughness: 0.9 }),
      0.02
    )
  );

  // ---------- boulangerie ----------
  const bak = makeChalet({ w: 4.8, d: 7.0, h: 3.0, roofH: 1.2, wall: 0xc9a46a, roof: 0x7a3a28, windows: 2, chimney: false, door: false });
  bak.position.set(18.6, 0, 0);
  root.add(bak);
  world.addBox(18.6, 0, 2.5, 3.6, 0);
  // devanture sur la face ouest
  const shop = new THREE.Group();
  shop.position.set(16.2 - 0.04, 0, 0);
  shop.rotation.y = -Math.PI / 2;
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.7, 0.1), stdMat(0x4a2a18));
  door.position.set(-1.6, 0.85, 0);
  const win = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 1.1), glowMat(0xffb44a, 2.4));
  win.position.set(1.0, 1.25, 0.06);
  const winFrame = new THREE.Mesh(new THREE.BoxGeometry(2.3, 1.3, 0.08), stdMat(0x3a1c10));
  winFrame.position.set(1.0, 1.25, 0.0);
  const sill = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.1, 0.3), stdMat(0xf1f6ff));
  sill.position.set(1.0, 0.62, 0.15);
  shop.add(winFrame, win, door, sill);
  for (let i = 0; i < 5; i++) {
    const loaf = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.22, 3, 6), stdMat(0xc88a3a));
    loaf.rotation.z = Math.PI / 2 + i * 0.2;
    loaf.position.set(0.3 + i * 0.35, 0.8, 0.2);
    shop.add(loaf);
  }
  root.add(shop);
  const sign = new THREE.Mesh(
    new THREE.BoxGeometry(0.1, 0.5, 2.6),
    stdMat(0x3a1a10)
  );
  sign.position.set(16.15, 2.5, 0.0);
  root.add(sign);
  const signGlow = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.46), new THREE.MeshStandardMaterial({ map: signTex(), emissiveMap: signTex(), emissive: 0xffffff, emissiveIntensity: 0.8 }));
  signGlow.rotation.y = -Math.PI / 2;
  signGlow.position.set(16.09, 2.5, 0.0);
  root.add(signGlow);

  // grande cheminée du boulanger (cible de la catapulte)
  const chim = new THREE.Group();
  const bricks = stdMat(0x8a4a3a, { roughness: 0.95 });
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.8, 1.1), bricks);
  shaft.position.set(CHIMNEY.x, CHIMNEY.y - 1.35 - 0.1, CHIMNEY.z);
  const rim = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.18, 1.4), stdMat(0x5a3328));
  rim.position.set(CHIMNEY.x, CHIMNEY.y - 0.1, CHIMNEY.z);
  const hole = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.02, 0.82), stdMat(0x0a0606));
  hole.position.set(CHIMNEY.x, CHIMNEY.y - 0.0, CHIMNEY.z);
  const snowCap = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.08, 0.3), stdMat(0xf1f6ff));
  snowCap.position.set(CHIMNEY.x, CHIMNEY.y + 0.04, CHIMNEY.z - 0.58);
  chim.add(shaft, rim, hole, snowCap);
  root.add(chim);
  const chimGlow = glowSprite(0xffaa44, 2.4, 0.0);
  chimGlow.position.set(CHIMNEY.x, CHIMNEY.y + 0.3, CHIMNEY.z);
  root.add(chimGlow);
  markDynamic(chimGlow);
  world.chimneys.push(new THREE.Vector3(CHIMNEY.x, CHIMNEY.y + 0.2, CHIMNEY.z));

  // ---------- store rayé (trampoline) ----------
  const SW = 8;
  const SH = 14;
  const awGeo = new THREE.PlaneGeometry(1, 1, SW, SH);
  const uvA = awGeo.attributes.uv;
  const posA = awGeo.attributes.position;
  for (let i = 0; i < posA.count; i++) {
    const ix = i % (SW + 1);
    const iy = Math.floor(i / (SW + 1));
    uvA.setXY(i, iy / SH, ix / SW);
  }
  const awMat = new THREE.MeshStandardMaterial({ map: stripeTexture('#c0392b', '#f6ebd2', 14), roughness: 0.75, side: THREE.DoubleSide, emissive: 0xffa030, emissiveIntensity: 0 });
  const awning = new THREE.Mesh(awGeo, awMat);
  awning.castShadow = true;
  awning.receiveShadow = true;
  root.add(awning);
  markDynamic(awning);
  let lastDip = -1;
  const shapeAwning = (dip) => {
    if (Math.abs(dip - lastDip) < 0.002) return;
    lastDip = dip;
    for (let i = 0; i < posA.count; i++) {
      const ix = i % (SW + 1);
      const iy = Math.floor(i / (SW + 1));
      const u = ix / SW;
      const v = iy / SH;
      const sag = dip * 0.36 * Math.sin(Math.PI * v) * Math.sin(Math.PI * (0.12 + 0.76 * u));
      posA.setXYZ(i, AW_X0 + (AW_X1 - AW_X0) * u, awningY(AW_X0 + (AW_X1 - AW_X0) * u) - sag, -AW_LEN / 2 + AW_LEN * v);
    }
    posA.needsUpdate = true;
    awGeo.computeVertexNormals();
  };
  shapeAwning(0);
  // festons
  const fest = stdMat(0xc0392b);
  const festCream = stdMat(0xf6ebd2, { side: THREE.DoubleSide });
  const festRed = new THREE.MeshStandardMaterial({ color: 0xc0392b, roughness: 0.75, side: THREE.DoubleSide });
  for (let i = 0; i < 14; i++) {
    // demi-disques festonnés, plan YZ tourné vers l'ouest
    const f = new THREE.Mesh(new THREE.CircleGeometry(AW_LEN / 28, 10, Math.PI, Math.PI), i % 2 ? festCream : festRed);
    f.rotation.y = -Math.PI / 2;
    f.position.set(AW_X0 - 0.02, 2.0, -AW_LEN / 2 + (i + 0.5) * (AW_LEN / 14));
    root.add(f);
  }
  void fest;
  for (const sz of [-1, 1]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.0, 8), brassMat());
    pole.position.set(AW_X0 + 0.05, 1.0, sz * (AW_LEN / 2 - 0.05));
    root.add(pole);
    world.addCircle(AW_X0 + 0.05, sz * (AW_LEN / 2 - 0.05), 0.2);
  }

  // ---------- accessoires d'alley ----------
  const crates = makeCrateStack();
  crates.position.set(12.0, 0, 0.1);
  root.add(crates);
  world.addBox(12.2, 0.1, 0.6, 0.5, 0);
  const barrel = makeBarrel();
  barrel.position.set(15.5, 0, 3.0);
  root.add(barrel);
  world.addCircle(15.5, 3.0, 0.4);
  const barrel2 = makeBarrel(0x5a3a22);
  barrel2.position.set(15.9, 0, -3.0);
  root.add(barrel2);
  world.addCircle(15.9, -3.0, 0.4);
  const lamp = makeLamp({ beam: true, height: 3.0 });
  lamp.position.set(10.6, 0, 3.6);
  root.add(lamp);
  world.addCircle(10.6, 3.6, 0.3);
  world.lamps.push({ pos: new THREE.Vector3(10.6, 3.3, 3.6) });

  // le traîneau cassé (d'où tombent les cadeaux)
  const sled = new THREE.Group();
  const redW = stdMat(0xa02828);
  const sb = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.35, 0.8), redW);
  sb.position.y = 0.55;
  const back = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.6, 0.8), redW);
  back.position.set(-0.8, 0.85, 0);
  sled.add(sb, back);
  for (const sz of [-1, 1]) {
    const run = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.04, 6, 12, Math.PI), brassMat());
    run.position.set(0.2, 0.42, sz * 0.5);
    run.rotation.set(0, 0, Math.PI * 1.1);
    sled.add(run);
  }
  sled.position.set(11.6, 0, -5.8);
  sled.rotation.set(0.15, 0.6, 0.12);
  shadowify(sled);
  root.add(sled);
  world.addCircle(11.6, -5.8, 1.0);

  // ---------- chat & cadeaux ----------
  const cat = makeCat();
  root.add(cat);
  markDynamic(cat);
  compactGroupMeshes(cat);
  const catEnt = new TemporalEntity({
    id: 'catAwning',
    label: 'Chat & Store',
    quarter: 'east',
    t0: 0.2,
    mobile: true,
    fixedAnchor: new THREE.Vector3(12.9, 1.7, 0.1),
    describe: (s) => (s.k >= 0.999 ? 'toile tendue au sommet' : 'bond en cours, toile molle'),
    evaluateState: (t) => {
      const dip = Math.exp(-Math.pow((t - 0.5) / 0.075, 2));
      const power = clamp(1 - Math.abs(t - 0.5) / 0.14, 0, 1);
      return { pos: catAt(t), dip, power, k: clamp(power / 0.5, 0, 1) };
    },
    apply: (s, e) => {
      shapeAwning(s.dip);
      awMat.emissiveIntensity = s.power * 0.5;
      cat.position.copy(s.pos);
      cat.position.y -= s.dip * 0.28 * (e.t > 0.42 && e.t < 0.58 ? 1 : 0);
      const nxt = catAt(Math.min(1, e.t + 0.02), _catNext);
      const prv = catAt(Math.max(0, e.t - 0.02), _catPrev);
      const d = _catDelta.subVectors(nxt, prv);
      if (d.lengthSq() > 1e-6) {
        cat.rotation.y = Math.atan2(d.x, d.z);
        cat.rotation.x = -Math.atan2(d.y, Math.hypot(d.x, d.z)) * 0.7;
      }
      cat.userData.tail.rotation.x = Math.sin(e.t * 20) * 0.35 + 0.3;
    },
  });
  world.temporal.register(catEnt);

  const gifts = GIFTS.map((c, i) => {
    const mesh = makeGiftBox(c.color, c.ribbon, 0.54);
    root.add(mesh);
    markDynamic(mesh);
    compactGroupMeshes(mesh);
    const ent = new TemporalEntity({
      id: 'gift' + (i + 1),
      label: 'Cadeau ' + (i + 1),
      quarter: 'east',
      t0: c.t0,
      mobile: true,
      dependsOn: ['catAwning'],
      describe: (s) => (s.delivered ? 'cadeau livré' : s.fall ? 'cadeau en chute' : 'cadeau sur la toile'),
      evaluateState: (t, inp) => giftAt(t, c, inp.catAwning),
      apply: (s, e) => {
        mesh.position.copy(s.pos);
        const spin = s.fall ? e.t * 4 : 1.6 + s.u * 7;
        mesh.rotation.set(spin * 0.8 + i, spin + i * 2, spin * 0.5);
        const inCh = s.k >= 0.999 && s.u > 0.96;
        mesh.visible = !inCh;
        if (!s.fall && !inCh && s.k > 0.3 && e.t !== e.prevT && s.u < 0.97) {
          world.sparks.emitColor(s.pos.x, s.pos.y, s.pos.z, (Math.random() - 0.5) * 0.8, (Math.random() - 0.2) * 0.8, (Math.random() - 0.5) * 0.8, 0.7, 0.16, 0xffd36a, 0.9);
        }
      },
    });
    world.temporal.register(ent);
    return ent;
  });
  q.entities = [catEnt, ...gifts];

  // ---------- figurines ----------
  const baker = makeFigure({ scale: 1.0, coat: 0xf2efe6, pants: 0x3a3a50, hat: 'cap', hatColor: 0xf2efe6, beard: false, scarf: 0xf2efe6 });
  baker.position.set(15.35, 0, -0.9);
  baker.rotation.y = -1.9;
  root.add(baker);
  world.addVillager(baker, { lArm: [-2.7, -0.3], rArm: [-0.3, 0.2], headX: -0.55, lean: -0.1 }, 0.3);
  const kid = makeFigure({ scale: 0.72, coat: 0x3a8a6a, hat: 'bobble', hatColor: 0xd24a3a, scarf: 0xf2c14e });
  kid.position.set(13.2, 0, 2.9);
  kid.rotation.y = 1.3;
  root.add(kid);
  world.addVillager(kid, { rArm: [-2.6, 0.15], lArm: [0.2, -0.3], headX: -0.5, lean: -0.15, lift: 0.0 }, 1.9);
  world.addCircle(15.35, -0.9, 0.35);

  q.update = (dt, time) => {
    let delivered = 0;
    for (const g of gifts) {
      if (!g.done && g.state && g.state.delivered) {
        g.done = true;
        catEnt.done = true; // la toile reste verrouillée au sommet de son rebond
        world.sparks.burst(CHIMNEY.x, CHIMNEY.y + 0.1, CHIMNEY.z, 34, 3.2, 1.3, 0.2, 0xffd36a, 1);
        world.hooks.chime && world.hooks.chime(delivered);
      }
      if (g.done) delivered++;
    }
    chimGlow.material.opacity = (delivered / 3) * (0.55 + 0.2 * Math.sin(time * 3));
    if (!q.solved && delivered >= 3) q.solved = true;
  };
  q.restoreSolved = () => {
    q.solved = true;
    q.announced = true;
    catEnt.t = 0.5;
    catEnt.done = true;
    gifts.forEach((g) => {
      g.t = 1;
      g.done = true;
    });
    world.temporal.evaluateAll(0);
  };
  return q;
}

function signTex() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 96;
  const g = c.getContext('2d');
  g.fillStyle = '#3a1a10';
  g.fillRect(0, 0, 512, 96);
  g.strokeStyle = '#f2c14e';
  g.lineWidth = 5;
  g.strokeRect(6, 6, 500, 84);
  g.fillStyle = '#f2c14e';
  g.font = 'bold 54px Georgia, serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('BOULANGERIE', 256, 52);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
