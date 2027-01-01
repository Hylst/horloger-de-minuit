// @ts-nocheck
// QUARTIER 4 (Ouest) : Le Carillon des Automates : kiosque, trois automates de laiton, cloches colorées.
import * as THREE from 'three';
import { clamp, QUARTER_COLORS } from './Config.js';
import { TemporalEntity } from './TemporalCausalityEngine.js';
import { stdMat, glowMat, brassMat, bellGeometry, gearGeometry, shadowify, glowSprite } from './Procedural.js';
import { makeFigure } from './Characters.js';
import { makeFir, makeBench, makeLamp } from './Architecture.js';
import { markDynamic } from './merge.js';

const K = new THREE.Vector3(-13.5, 0, 0);
const COLS = [QUARTER_COLORS.blue, QUARTER_COLORS.gold, QUARTER_COLORS.red];
const COL_NAMES = ['Bleu', 'Or', 'Rouge'];
// Forme propre a chaque automate : l'ordre du cadran reste lisible sans distinguer les couleurs.
const SYMBOL_NAMES = ['rond', 'losange', 'triangle'];
const SYMBOL_LABELS = ['Automate Bleu (rond)', 'Automate Or (losange)', 'Automate Rouge (triangle)'];
const symbolGeometry = (i, scale = 1) => {
  if (i === 0) return new THREE.SphereGeometry(0.18 * scale, 16, 12);
  if (i === 1) return new THREE.OctahedronGeometry(0.22 * scale);
  return new THREE.ConeGeometry(0.19 * scale, 0.3 * scale, 3);
};
const ANGLES = [(150 * Math.PI) / 180, (-90 * Math.PI) / 180, (30 * Math.PI) / 180];
const T0 = [0.44, 0.47, 0.41];

const _autoPos = new THREE.Vector3();

function autoState(t) {
  let a;
  if (t < 0.46) a = 1;
  else if (t < 0.5) {
    const u = (t - 0.46) / 0.04;
    a = 1 - u * u;
  } else if (t < 0.56) {
    const u = (t - 0.5) / 0.06;
    a = 0.35 * Math.sin(u * Math.PI * 0.5);
  } else a = 0.35 + (0.65 * (t - 0.56)) / 0.44;
  const ring = t >= 0.5 ? (t - 0.5) / 0.5 : 0;
  return { hammer: a, ring, struck: t >= 0.5, pos: _autoPos };
}

export function buildWestQuarter(world) {
  const root = new THREE.Group();
  world.add(root);
  const q = {
    id: 'west',
    name: 'Le Carillon des Automates',
    center: new THREE.Vector3(K.x, 0, K.z),
    zone: 8.5,
    solved: false,
    announced: false,
    sealSource: new THREE.Vector3(K.x, 2.3, K.z),
    narration: 'Trois automates retiennent leur souffle de laiton. Chaque cloche sa couleur, chaque marteau son instant…',
    hints: [
      "Chaque cloche a sa couleur, chaque marteau son instant. Écoute l'ordre que le cadran réclame.",
      "Tout ce qui est dans la bulle avance du même pas : désaccorde-les d'abord, un à un, puis laisse-les chanter ensemble.",
      "Bleu d'abord, puis l'or, enfin le rouge : le marteau le plus proche du coup doit être celui de la cloche bleue.",
    ],
  };

  // ---------- kiosque ----------
  const floor = new THREE.Mesh(new THREE.CylinderGeometry(2.4, 2.5, 0.16, 8), stdMat(0x6a4a30));
  floor.position.set(K.x, 0.08, K.z);
  floor.receiveShadow = true;
  root.add(floor);
  const wood = stdMat(0x5a3a22);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const x = K.x + Math.cos(a) * 2.05;
    const z = K.z + Math.sin(a) * 2.05;
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 2.7, 8), wood);
    p.position.set(x, 1.5, z);
    root.add(p);
    world.addCircle(x, z, 0.16);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), brassMat());
    cap.position.set(x, 2.9, z);
    root.add(cap);
  }
  const beam = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.09, 6, 8), stdMat(0x3a2418));
  beam.rotation.x = Math.PI / 2;
  beam.rotation.z = Math.PI / 8;
  beam.position.set(K.x, 2.75, K.z);
  root.add(beam);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(3.0, 1.5, 8), stdMat(0x1c3a6a, { metalness: 0.4, roughness: 0.55 }));
  roof.position.set(K.x, 3.65, K.z);
  roof.rotation.y = Math.PI / 8;
  const roofSnow = new THREE.Mesh(new THREE.ConeGeometry(2.4, 1.0, 8), stdMat(0xf1f6ff, { roughness: 0.95 }));
  roofSnow.position.set(K.x, 3.95, K.z);
  roofSnow.rotation.y = Math.PI / 8;
  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), glowMat(0xffd25a, 1.6));
  finial.position.set(K.x, 4.55, K.z);
  root.add(roof, roofSnow, finial);
  world.heightFns.push((x, z) => (Math.hypot(x - K.x, z - K.z) < 2.35 ? 0.16 : null));
  // piédestal & cadran de la séquence
  const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.45, 1.0, 10), stdMat(0x4a3022));
  ped.position.set(K.x, 0.66, K.z);
  root.add(ped);
  world.addCircle(K.x, K.z, 0.5);
  const gems = [];
  const lamps = [];
  // Temoins du cadran : un materiau partage par couleur (mis a jour ensemble).
  const lampMats = [0, 1, 2].map(
    () => new THREE.MeshStandardMaterial({ color: 0x444455, emissive: 0x444455, emissiveIntensity: 0.2 })
  );
  for (const side of [1, -1]) {
    const board = new THREE.Group();
    board.position.set(K.x, 1.45, K.z + side * 0.12);
    board.rotation.y = side > 0 ? 0 : Math.PI;
    board.rotation.x = -0.28;
    const plate = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.75, 0.09), brassMat());
    board.add(plate);
    for (let i = 0; i < 3; i++) {
      const x = side > 0 ? (i - 1) * 0.55 : (1 - i) * 0.55;
      const g = new THREE.Mesh(symbolGeometry(i, 0.95), glowMat(COLS[i], 1.2));
      g.position.set(x, 0.07, 0.1);
      const bez = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.025, 6, 16), brassMat());
      bez.position.set(x, 0.07, 0.08);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), lampMats[i]);
      lamp.position.set(x, -0.22, 0.09);
      board.add(g, bez, lamp);
      gems.push({ mesh: g, i });
      lamps.push({ mesh: lamp, i });
      // flèche entre gemmes
      if (i < 2) {
        const ar = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.1, 3), brassMat());
        ar.rotation.z = side > 0 ? -Math.PI / 2 : Math.PI / 2;
        ar.position.set(x + (side > 0 ? 0.275 : -0.275), 0.07, 0.1);
        board.add(ar);
      }
    }
    root.add(board);
  }
  const dialGlow = glowSprite(0xffcf80, 2.6, 0.35);
  dialGlow.position.set(K.x, 1.6, K.z);
  root.add(dialGlow);
  markDynamic(dialGlow);

  // ---------- automates ----------
  const autos = [];
  const rings = [];
  const bellMats = [];
  for (let n = 0; n < 3; n++) {
    const a = ANGLES[n];
    const ax = K.x + Math.cos(a) * 3.2;
    const az = K.z + Math.sin(a) * 3.2;
    const g = new THREE.Group();
    g.position.set(ax, 0, az);
    g.rotation.y = Math.atan2(K.x - ax, K.z - az); // regarde le kiosque
    const col = COLS[n];
    const brass = brassMat();
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.58, 0.45, 12), stdMat(0x3a2a1e, { metalness: 0.3 }));
    plinth.position.y = 0.225;
    const plRing = new THREE.Mesh(new THREE.TorusGeometry(0.54, 0.04, 6, 20), brass);
    plRing.rotation.x = Math.PI / 2;
    plRing.position.y = 0.44;
    g.add(plinth, plRing);
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.85, 12), brass);
    torso.position.y = 0.9;
    g.add(torso);
    for (const y of [0.62, 0.95, 1.25]) {
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.015, 5, 16), stdMat(0x5a3a14, { metalness: 0.8 }));
      band.rotation.x = Math.PI / 2;
      band.position.y = y;
      g.add(band);
    }
    const chest = new THREE.Mesh(new THREE.CircleGeometry(0.12, 12), glowMat(col, 1.8));
    chest.position.set(0, 1.05, 0.31);
    g.add(chest);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.21, 14, 10), brass);
    head.position.y = 1.58;
    g.add(head);
    for (const sx of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.CircleGeometry(0.055, 10), glowMat(0xfff0b0, 2.0));
      eye.position.set(sx * 0.08, 1.62, 0.205);
      g.add(eye);
    }
    const hatC = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.3, 10), stdMat(0x23242f, { metalness: 0.6 }));
    hatC.position.y = 1.9;
    g.add(hatC);
    const gearBack = new THREE.Mesh(gearGeometry(12, 0.3, 0.24, 0.05, 0.05, 0), brass);
    gearBack.position.set(0, 1.0, -0.36);
    g.add(gearBack);
    // bras gauche (repos)
    const armL = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.55, 8), brass);
    armL.position.set(0.4, 1.0, 0.05);
    armL.rotation.z = -0.25;
    g.add(armL);
    // bras marteau
    const pivot = new THREE.Group();
    pivot.position.set(-0.36, 1.4, 0);
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.0, 8), brass);
    rod.position.y = -0.5;
    const mallet = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), stdMat(0x2a1a10));
    mallet.position.y = -1.02;
    const malletGlow = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), glowMat(col, 0.0, { transparent: true, opacity: 0.85 }));
    malletGlow.position.y = -1.02;
    pivot.add(rod, mallet, malletGlow);
    g.add(pivot);
    // cloche + portique
    const bellMat = new THREE.MeshStandardMaterial({ color: col, metalness: 0.85, roughness: 0.28, emissive: col, emissiveIntensity: 0.35 });
    bellMats.push(bellMat);
    const bell = new THREE.Mesh(bellGeometry(0.9), bellMat);
    bell.material.side = THREE.DoubleSide;
    bell.position.set(-1.75, 1.02, 0);
    g.add(bell);
    for (const sz of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.95, 8), stdMat(0x2a2018));
      post.position.set(-1.75, 0.975, sz * 0.55);
      g.add(post);
    }
    const cross = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.2, 8), stdMat(0x2a2018));
    cross.rotation.x = Math.PI / 2;
    cross.position.set(-1.75, 1.95, 0);
    g.add(cross);
    const clapper = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), brass);
    clapper.position.set(-1.75, 1.08, 0);
    g.add(clapper);
    const bellGlow = glowSprite(col, 2.2, 0.0);
    bellGlow.position.set(-1.75, 1.3, 0);
    g.add(bellGlow);
    const symbol = new THREE.Mesh(symbolGeometry(n, 0.9), glowMat(0xfff0b0, 2.0, { roughness: 0.25, metalness: 0.6 }));
    symbol.position.set(-1.75, 2.35, 0);
    g.add(symbol);
    // anneaux d'ondes sonores pétrifiées
    const ringMeshes = [];
    for (let k = 0; k < 4; k++) {
      const m = new THREE.Mesh(
        new THREE.TorusGeometry(1, 0.018, 6, 56),
        new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false })
      );
      m.rotation.x = Math.PI / 2;
      m.position.set(-1.75, 1.3, 0);
      g.add(m);
      ringMeshes.push(m);
    }
    // cadran de cycle sur le socle
    const dial = new THREE.Group();
    dial.position.set(0, 0.24, -0.585);
    dial.rotation.y = Math.PI;
    const dd = new THREE.Mesh(new THREE.CircleGeometry(0.2, 20), stdMat(0x0b1238));
    const db = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.02, 6, 20), brass);
    const mark = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.07, 0.03), glowMat(col, 2.2));
    mark.position.set(0, -0.15, 0.02);
    const hand = new THREE.Group();
    const hm = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.17, 0.02), glowMat(0xffe9b0, 1.5));
    hm.position.y = 0.085;
    hand.add(hm);
    hand.position.z = 0.03;
    dial.add(dd, db, mark, hand);
    g.add(dial);
    shadowify(g, true, false);
    root.add(g);
    markDynamic(pivot, hand, bell, clapper, gearBack, ...ringMeshes, bellGlow);
    world.addCircle(ax, az, 0.62);

    const ent = new TemporalEntity({
      id: 'auto' + (n + 1),
      label: SYMBOL_LABELS[n],
      quarter: 'west',
      t0: T0[n],
      fixedAnchor: new THREE.Vector3(ax, 1.1, az),
      describe: (s) => (s.struck ? 'cloche sonnée' : s.hammer > 0.8 ? 'marteau levé' : 'marteau en mouvement'),
      evaluateState: (t) => autoState(t),
      apply: (s, e) => {
        pivot.rotation.z = -Math.PI / 2 - 1.05 * s.hammer;
        hand.rotation.z = -e.t * Math.PI * 2;
        const flash = s.struck ? Math.max(0, 1 - s.ring / 0.1) : 0;
        bellMat.emissiveIntensity = 0.35 + 2.4 * flash;
        malletGlow.material.emissiveIntensity = (s.hammer < 0.12 ? 3 : 0.0) + flash * 2;
        bellGlow.material.opacity = flash * 0.9;
        bell.rotation.z = Math.sin(e.t * 90) * 0.05 * flash;
        clapper.position.x = -1.75 + Math.sin(e.t * 90) * 0.05 * flash;
        gearBack.rotation.z = e.t * 14;
        for (let k = 0; k < 4; k++) {
          const r = 0.85 + k * 0.5 + s.ring * 2.6;
          ringMeshes[k].scale.set(r, r, r);
          ringMeshes[k].material.opacity = s.struck ? Math.max(0.08, 0.5 * (1 - s.ring * 0.8)) * (1 - k * 0.12) : 0.42 - k * 0.07;
        }
        chest.material.emissiveIntensity = 1.2 + flash * 2;
      },
    });
    world.temporal.register(ent);
    autos.push(ent);
    rings.push(ringMeshes);
  }
  q.entities = autos;

  // ---------- décor ----------
  const b1 = makeBench();
  b1.position.set(-9.2, 0, -3.4);
  b1.rotation.y = Math.PI * 0.9;
  root.add(b1);
  world.addBox(-9.2, -3.4, 0.85, 0.4, Math.PI * 0.9);
  const b2 = makeBench();
  b2.position.set(-17.8, 0, -2.2);
  b2.rotation.y = -Math.PI * 0.45;
  root.add(b2);
  world.addBox(-17.8, -2.2, 0.4, 0.85, -Math.PI * 0.45);
  const lamp = makeLamp({ beam: true, height: 3.0 });
  lamp.position.set(-9.4, 0, 3.6);
  root.add(lamp);
  world.addCircle(-9.4, 3.6, 0.3);
  world.lamps.push({ pos: new THREE.Vector3(-9.4, 3.3, 3.6) });
  for (const [x, z, s] of [[-19.5, -5.5, 1.1], [-19, 6.5, 1.0], [-15.5, 8.8, 0.9], [-15, -8.4, 1.1]]) {
    const f = makeFir(5.2 * s, 1.8 * s, { rng: world.rng, tiers: 4 });
    f.position.set(x, 0, z);
    root.add(f);
    world.addCircle(x, z, 0.55 * s + 0.35);
  }
  const listener = makeFigure({ scale: 0.95, coat: 0x6a3a8a, hat: 'fur', hatColor: 0x8a6a4a, scarf: 0x4aa3ff });
  listener.position.set(-9.8, 0, -1.6);
  listener.rotation.y = -1.4;
  root.add(listener);
  world.addVillager(listener, { lArm: [-1.9, 0.1], rArm: [0.1, 0.25], headZ: 0.25, lean: 0.05 }, 0.9);
  const dancer = makeFigure({ scale: 0.72, coat: 0xd24a8a, hat: 'bobble', hatColor: 0xffcc44, scarf: 0x4aa3ff });
  dancer.position.set(-12.0, 0, 5.4);
  dancer.rotation.y = 0.4;
  root.add(dancer);
  world.addVillager(dancer, { lArm: [-0.6, -1.3], rArm: [-0.4, 1.3], lLeg: 0.5, rLeg: -0.2, lift: 0.18, roll: 0.15 }, 2.0);

  // ---------- logique de l'énigme ----------
  const prevT = autos.map((e) => e.t);
  let registry = [];
  let lastStrike = -99;
  let failFlash = -99;
  let solvedAt = -99;
  const lampState = [0, 0, 0];
  const warm = new THREE.Color(0xfff0b0);
  const grey = new THREE.Color(0x444455);
  const red = new THREE.Color(0xff3a3a);

  const fail = (time) => {
    registry = [];
    failFlash = time;
    world.hooks.discord && world.hooks.discord();
    world.hooks.msg && world.hooks.msg("Les cloches se disputent… l'harmonie n'y est pas.");
  };
  const onStrike = (i, time) => {
    world.hooks.bell && world.hooks.bell(i);
    if (q.solved) return;
    if (time - lastStrike > 4.5) registry = [];
    lastStrike = time;
    registry.push(i);
    if (registry[registry.length - 1] !== registry.length - 1) {
      fail(time);
      return;
    }
    if (registry.length === 3) {
      q.solved = true;
      solvedAt = time;
      autos.forEach((e) => (e.done = true));
    }
  };

  q.update = (dt, time) => {
    const strikes = [];
    for (let i = 0; i < 3; i++) {
      const prev = prevT[i];
      const cur = autos[i].t;
      if (prev < 0.5 && cur >= 0.5) strikes.push({ i, prev });
      else if (prev >= 0.5 && cur < 0.5 && !q.solved) world.hooks.bellRev && world.hooks.bellRev(i);
      prevT[i] = cur;
    }
    strikes.sort((a, b) => b.prev - a.prev);
    for (const s of strikes) onStrike(s.i, time);
    if (registry.length && time - lastStrike > 4.5) registry = [];
    // témoins lumineux du cadran
    for (let i = 0; i < 3; i++) {
      lampState[i] = q.solved ? 2 : registry.length > i ? 1 : 0;
    }
    const failing = time - failFlash < 1.0;
    for (const l of lamps) {
      const st = lampState[l.i];
      const m = l.mesh.material;
      if (failing) {
        m.emissive.copy(red);
        m.emissiveIntensity = 2.5 * (1 - (time - failFlash));
      } else if (st > 0) {
        m.emissive.copy(warm);
        m.emissiveIntensity = st === 2 ? 3.0 + Math.sin(time * 6) * 0.6 : 2.4;
      } else {
        m.emissive.copy(grey);
        m.emissiveIntensity = 0.3;
      }
    }
    for (const g of gems) {
      g.mesh.material.emissiveIntensity = q.solved ? 2.6 + Math.sin(time * 5 + g.i) * 0.6 : 1.1 + (registry.includes(g.i) ? 1.0 : 0);
    }
    dialGlow.material.opacity = q.solved ? 0.8 : 0.3 + (registry.length ? 0.25 : 0);
  };
  q.progress = () => registry.length;
  q.restoreSolved = () => {
    q.solved = true;
    q.announced = true;
    for (let i = 0; i < 3; i++) {
      autos[i].t = 0.78;
      autos[i].done = true;
      prevT[i] = 0.78;
    }
    world.temporal.evaluateAll(0);
  };
  return q;
}
