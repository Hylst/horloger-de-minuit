// @ts-nocheck
// QUARTIER 1 (Nord) : Le Pont du Patineur, rivière gelée, moulin à eau, pont-levis, enfant patineur, levier-sceau.
import * as THREE from 'three';
import { clamp, lerp, smoothstep } from './Config.js';
import { TemporalEntity } from './TemporalCausalityEngine.js';
import { stdMat, glowMat, brassMat, gearGeometry, shadowify, woodTexture, canvasTex } from './Procedural.js';
import { makeFigure, poseFigure, applause } from './Characters.js';
import { makeChalet, makeFir, makeLamp } from './Architecture.js';
import { compactFigure, compactGroupMeshes, markDynamic } from './merge.js';

export const RZ = -15; // axe de la rivière
export const CRACK0 = 1.0;
export const CRACK1 = 3.6;
const DECK_LEN = CRACK1 - CRACK0;
const X0 = -15;
const V = 20;
const EDGE = CRACK0 - 0.25;
const DEG80 = 1.396;
const LOWERED_ANGLE = 0.14; // ≈ 8°

export function flatPoly(points, material, y = 0.03) {
  // points : [x, z] ; garantit une face visible vers le haut
  let area = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    area += a[0] * -b[1] - b[0] * -a[1];
  }
  const pts = area < 0 ? points.slice().reverse() : points;
  const shape = new THREE.Shape();
  pts.forEach((p, i) => (i ? shape.lineTo(p[0], -p[1]) : shape.moveTo(p[0], -p[1])));
  const m = new THREE.Mesh(new THREE.ShapeGeometry(shape), material);
  m.rotation.x = -Math.PI / 2;
  m.position.y = y;
  m.receiveShadow = true;
  return m;
}

function iceTexture() {
  return canvasTex(512, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, h);
    gr.addColorStop(0, '#a9dcf7');
    gr.addColorStop(0.5, '#7fbce6');
    gr.addColorStop(1, '#9ad0f0');
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) {
      g.strokeStyle = `rgba(255,255,255,${0.1 + Math.random() * 0.35})`;
      g.lineWidth = 0.6 + Math.random() * 1.4;
      g.beginPath();
      let x = Math.random() * w;
      let y = Math.random() * h;
      g.moveTo(x, y);
      for (let k = 0; k < 5; k++) {
        x += (Math.random() - 0.5) * 90;
        y += (Math.random() - 0.5) * 50;
        g.lineTo(x, y);
      }
      g.stroke();
    }
    // traces de patins
    g.strokeStyle = 'rgba(255,255,255,0.35)';
    g.lineWidth = 1.2;
    for (let i = 0; i < 3; i++) {
      g.beginPath();
      g.moveTo(0, 90 + i * 40);
      g.bezierCurveTo(w * 0.3, 40 + i * 70, w * 0.6, 200 - i * 40, w, 120 + i * 20);
      g.stroke();
    }
  });
}

const _skaterPos = new THREE.Vector3();

/** Évalue la trajectoire du patineur (fonction pure). */
export function skaterAt(t, mill) {
  const lowered = mill ? mill.lowered : true;
  const ang = mill ? mill.deckAngle : 0;
  const rawX = X0 + V * t;
  let x = rawX;
  const sl = 1 - smoothstep(0.55, 0.78, t);
  const weave = Math.sin(t * 7.0) * 0.9 * sl;
  const dzdx = (Math.cos(t * 7.0) * 0.9 * 7.0 * sl) / V;
  let z = RZ + weave;
  let y = 0.04;
  let failed = false;
  let fall = 0;
  let leverHit = false;
  if (!lowered && rawX > EDGE) {
    const over = rawX - EDGE;
    x = EDGE + Math.min(over, 0.9) * 0.5;
    fall = clamp(over / 2.4, 0, 1);
    y = 0.04 - fall * 2.7;
    failed = true;
  } else if (lowered) {
    const cx = clamp(x, CRACK0, CRACK1);
    const ramp = smoothstep(CRACK0 - 0.35, CRACK0, x) * (1 - smoothstep(CRACK1, CRACK1 + 0.35, x));
    const deckY = 0.29 + (CRACK1 - cx) * Math.tan(ang);
    y = lerp(0.04, deckY, ramp);
    leverHit = rawX >= 4.6;
    x = Math.min(x, 4.85);
  }
  return {
    pos: _skaterPos.set(x, y, z),
    heading: Math.PI / 2 - Math.atan(dzdx),
    failed,
    fall,
    leverHit,
    lowered,
  };
}

export function buildNorthQuarter(world) {
  const root = new THREE.Group();
  world.add(root);
  const q = {
    id: 'north',
    name: 'Le Pont du Patineur',
    center: new THREE.Vector3(1.5, 0, -16),
    zone: 11.5,
    solved: false,
    announced: false,
    sealSource: new THREE.Vector3(5.15, 1.8, -14.5),
    narration:
      "Un enfant file vers la fissure noire ; le pont dort à mi-course, et la roue du moulin se souvient de l'eau…",
    hints: [
      "La roue du moulin garde la clef du tablier. Que sait la glace des instants passés ?",
      "Ce que tu fais reculer d'un côté, ne le laisse pas reculer de l'autre : le sablier sait retenir un instant.",
      "Rembobine la roue, scelle-la sous le sablier, puis laisse l'enfant courir jusqu'au levier.",
    ],
  };

  // ---------- rivière gelée ----------
  const iceMat = new THREE.MeshStandardMaterial({
    map: iceTexture(),
    roughness: 0.14,
    metalness: 0.25,
    emissive: 0x16365f,
    emissiveIntensity: 0.5,
  });
  const riverPts = [
    [-15.3, -17.5],
    [15.3, -17.5],
    [16.7, -16.9],
    [18.5, -12.5],
    [-18.5, -12.5],
    [-16.7, -16.9],
  ];
  root.add(flatPoly(riverPts, iceMat, 0.03));
  // crevasse
  const left = [];
  const right = [];
  for (let z = -17.5; z <= -12.49; z += 0.5) {
    left.push([CRACK0 + 0.22 * Math.sin(z * 4.1) + 0.12 * Math.sin(z * 9.3), z]);
    right.push([CRACK1 + 0.2 * Math.sin(z * 3.3 + 1) + 0.1 * Math.sin(z * 8.1), z]);
  }
  const crackMat = new THREE.MeshStandardMaterial({ color: 0x02050c, emissive: 0x0b3350, emissiveIntensity: 0.9, roughness: 0.3 });
  root.add(flatPoly(left.concat(right.reverse()), crackMat, 0.045));
  // éclats de glace sur les bords
  const shardMat = stdMat(0xcdeeff, { roughness: 0.15, emissive: 0x2a5a88, emissiveIntensity: 0.4 });
  for (let i = 0; i < 14; i++) {
    const side = i % 2 ? CRACK1 + 0.15 : CRACK0 - 0.15;
    const s = new THREE.Mesh(new THREE.ConeGeometry(0.1 + (i % 3) * 0.05, 0.4 + (i % 4) * 0.12, 4), shardMat);
    s.position.set(side + (i % 2 ? 0.1 : -0.1), 0.2, -17.2 + i * 0.38);
    s.rotation.set(0.2 * Math.sin(i), i, 0.35 * (i % 2 ? 1 : -1));
    root.add(s);
  }
  // berges neigeuses
  const snowMat = stdMat(0xe6efff, { roughness: 0.95 });
  for (let i = 0; i < 26; i++) {
    const x = -15 + i * 1.18;
    for (const [z, s] of [[-17.7, 1], [-12.3, -1]]) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.5 + ((i * 7) % 5) * 0.08, 8, 6), snowMat);
      m.scale.set(1.5, 0.55, 1);
      m.position.set(x + (i % 3) * 0.2, 0.08, z + s * ((i % 4) * 0.08));
      m.receiveShadow = true;
      root.add(m);
    }
  }
  // roseaux gelés
  const reedMat = stdMat(0x8a7a52);
  for (let i = 0; i < 18; i++) {
    const r = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.014, 0.8 + (i % 3) * 0.2, 4), reedMat);
    r.position.set(-12 + i * 1.5 + Math.sin(i) * 0.4, 0.4, -17.7 - (i % 3) * 0.15);
    r.rotation.z = Math.sin(i * 2) * 0.2;
    root.add(r);
  }

  // ---------- pont-levis ----------
  const bridge = { lowered: false, angle: 0.7 };
  const stone = stdMat(0x59607a, { roughness: 0.95 });
  for (const [x, w] of [[CRACK0 - 0.55, 0.9], [CRACK1 + 0.55, 0.9]]) {
    const ab = new THREE.Mesh(new THREE.BoxGeometry(w, 0.26, 3.4), stone);
    ab.position.set(x, 0.13, RZ);
    root.add(ab);
    const sn = new THREE.Mesh(new THREE.BoxGeometry(w * 0.95, 0.05, 3.3), stdMat(0xeaf2ff));
    sn.position.set(x, 0.28, RZ);
    root.add(sn);
  }
  const wood = woodTexture();
  const plankMat = new THREE.MeshStandardMaterial({ map: wood, color: 0xd9a070, roughness: 0.8 });
  const deckPivot = new THREE.Group();
  deckPivot.position.set(CRACK1, 0.22, RZ);
  const deck = new THREE.Group();
  deck.position.x = -DECK_LEN / 2;
  const planks = new THREE.Mesh(new THREE.BoxGeometry(DECK_LEN, 0.14, 3.0), plankMat);
  deck.add(planks);
  for (let i = 0; i < 9; i++) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.02, 3.0), stdMat(0x2a160c));
    b.position.set(-DECK_LEN / 2 + 0.15 + i * (DECK_LEN / 9) * 1.02, 0.075, 0);
    deck.add(b);
  }
  for (const sz of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(DECK_LEN, 0.12, 0.1), stdMat(0x7a4a2c));
    rail.position.set(0, 0.42, sz * 1.45);
    deck.add(rail);
    for (let k = 0; k < 4; k++) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.4, 0.09), stdMat(0x5a3720));
      p.position.set(-DECK_LEN / 2 + 0.1 + (k * (DECK_LEN - 0.2)) / 3, 0.25, sz * 1.45);
      deck.add(p);
    }
    const sn = new THREE.Mesh(new THREE.BoxGeometry(DECK_LEN * 0.95, 0.04, 0.12), stdMat(0xeaf2ff));
    sn.position.set(0, 0.5, sz * 1.45);
    deck.add(sn);
  }
  const eye = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.025, 6, 10), brassMat());
  eye.position.set(-DECK_LEN / 2, 0.15, 0);
  eye.rotation.y = Math.PI / 2;
  deck.add(eye);
  deckPivot.add(deck);
  const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 3.2, 8), brassMat());
  hinge.rotation.x = Math.PI / 2;
  deckPivot.add(hinge);
  root.add(deckPivot);
  shadowify(deckPivot, true, true);

  // mât à poulie + corde de transmission
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 4.4, 8), stdMat(0x5a3a22));
  mast.position.set(2.3, 2.2, -17.9);
  root.add(mast);
  const mastGear = new THREE.Mesh(gearGeometry(14, 0.5, 0.4, 0.1, 0.1, 5), brassMat());
  mastGear.position.set(2.3, 4.25, -17.78);
  root.add(mastGear);
  const mastTop = new THREE.Vector3(2.3, 4.25, -17.8);
  const wheelC = new THREE.Vector3(5.05, 1.55, -20.2);
  const ropePos = new Float32Array(9);
  const ropeGeo = new THREE.BufferGeometry();
  ropeGeo.setAttribute('position', new THREE.BufferAttribute(ropePos, 3));
  const rope = new THREE.Line(ropeGeo, new THREE.LineBasicMaterial({ color: 0x3a2412 }));
  rope.frustumCulled = false;
  root.add(rope);
  ropePos.set([wheelC.x, wheelC.y, wheelC.z, mastTop.x, mastTop.y, mastTop.z, 1, 1, RZ]);

  // ---------- moulin à eau ----------
  const mill = makeChalet({ w: 3.4, d: 3.0, h: 2.6, roofH: 1.7, wall: 0x9b7650, roof: 0x5a2f22, windows: 1, chimney: false, door: true });
  mill.position.set(2.9, 0, -20.2);
  root.add(mill);
  world.addBox(2.9, -20.2, 1.9, 1.7, 0);
  const wheelOuter = new THREE.Group();
  wheelOuter.position.copy(wheelC);
  wheelOuter.rotation.y = Math.PI / 2;
  const wheelInner = new THREE.Group();
  wheelOuter.add(wheelInner);
  const wm = stdMat(0x6a4426);
  for (const z of [-0.38, 0.38]) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.07, 8, 28), wm);
    rim.position.z = z;
    wheelInner.add(rim);
  }
  for (let i = 0; i < 8; i++) {
    const sp = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.9, 0.08), wm);
    sp.rotation.z = (i / 8) * Math.PI;
    sp.position.z = 0.38;
    const sp2 = sp.clone();
    sp2.position.z = -0.38;
    wheelInner.add(sp, sp2);
  }
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    const pd = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.07, 0.86), stdMat(0x8a5a30));
    pd.position.set(Math.cos(a) * 1.45, Math.sin(a) * 1.45, 0);
    pd.rotation.z = a + 0.4;
    wheelInner.add(pd);
  }
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 1.0, 10), brassMat());
  hub.rotation.x = Math.PI / 2;
  wheelInner.add(hub);
  const hubGear = new THREE.Mesh(gearGeometry(12, 0.6, 0.48, 0.1, 0.12, 4), brassMat());
  hubGear.position.z = 0.55;
  wheelInner.add(hubGear);
  shadowify(wheelOuter, true, false);
  root.add(wheelOuter);
  markDynamic(wheelInner, mastGear, deckPivot);
  compactGroupMeshes(wheelInner);
  compactGroupMeshes(deck);
  world.addCircle(5.05, -20.2, 1.0);
  // glaçons suspendus sous le moulin
  for (let i = 0; i < 6; i++) {
    const ic = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.35 + (i % 3) * 0.1, 5), shardMat);
    ic.rotation.x = Math.PI;
    ic.position.set(1.5 + i * 0.5, 2.5, -18.6);
    root.add(ic);
  }

  // ---------- levier-sceau ----------
  const leverBase = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.5, 0.6), stone);
  leverBase.position.set(5.15, 0.25, -14.5);
  const handlePivot = new THREE.Group();
  handlePivot.position.set(5.15, 0.55, -14.5);
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.3, 8), brassMat());
  handle.position.y = 0.65;
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), glowMat(0xff4a3a, 1.8));
  knob.position.y = 1.35;
  handlePivot.add(handle, knob);
  handlePivot.rotation.z = 0.6;
  const leverGear = new THREE.Mesh(gearGeometry(10, 0.28, 0.22, 0.06, 0.05, 0), brassMat());
  leverGear.position.set(5.15, 0.45, -14.18);
  root.add(leverBase, handlePivot, leverGear);
  shadowify(root, true, true);
  markDynamic(handlePivot);
  world.addCircle(5.15, -14.5, 0.45);

  // ---------- entités temporelles ----------
  const millEnt = new TemporalEntity({
    id: 'mill',
    label: 'Moulin',
    quarter: 'north',
    t0: 0.55,
    fixedAnchor: wheelC.clone(),
    describe: (s) => (s.lowered ? 'pont abaissé' : 'pont levé'),
    evaluateState: (t) => {
      const deckAngle = DEG80 * clamp((t - 0.2) / 0.7, 0, 1);
      return { pos: wheelC, wheel: -t * Math.PI * 6, deckAngle, lowered: deckAngle < LOWERED_ANGLE };
    },
    apply: (s) => {
      wheelInner.rotation.z = s.wheel;
      mastGear.rotation.z = s.wheel * 0.8;
      deckPivot.rotation.z = -s.deckAngle;
      bridge.lowered = s.lowered;
      bridge.angle = s.deckAngle;
      const ex = CRACK1 - DECK_LEN * Math.cos(s.deckAngle);
      const ey = 0.22 + 0.15 + DECK_LEN * Math.sin(s.deckAngle);
      ropePos[6] = ex;
      ropePos[7] = ey;
      ropePos[8] = RZ;
      ropeGeo.attributes.position.needsUpdate = true;
    },
  });

  const fig = makeFigure({ scale: 0.8, coat: 0xd24a3a, hat: 'bobble', hatColor: 0xf2c14e, scarf: 0x3a7bd5, skates: true });
  root.add(fig);
  markDynamic(fig);
  compactFigure(fig, { legsAnimated: true });
  let wasFalling = false;
  const skater = new TemporalEntity({
    id: 'skater',
    label: 'Patineur',
    quarter: 'north',
    t0: 0.7,
    mobile: true,
    speed: 0.85,
    dependsOn: ['mill'],
    describe: (s) => (s.failed ? 'tombe dans la fissure' : s.leverHit ? 'a atteint le levier' : 'patine vers le pont'),
    evaluateState: (t, inp) => skaterAt(t, inp.mill),
    apply: (s, e) => {
      fig.position.copy(s.pos);
      fig.rotation.y = s.heading;
      if (world.isAlive(s.pos.x, s.pos.z) && s.leverHit) {
        fig.rotation.y = Math.PI * 0.15;
        applause(fig, world.time, 1.1);
        return;
      }
      const sw = Math.sin(e.t * 78);
      if (s.failed) {
        const f = s.fall;
        poseFigure(fig, { lArm: [-2.7, -0.7], rArm: [-2.7, 0.7], lLeg: 0.5, rLeg: -0.4, lean: -0.3 - f * 0.9, roll: f * 0.5 });
        fig.rotation.z = f * 0.25;
      } else if (s.leverHit) {
        poseFigure(fig, { lArm: [-3.0, -0.35], rArm: [-3.0, 0.35], lean: -0.1, lift: 0.05 });
        fig.rotation.z = 0;
      } else {
        poseFigure(fig, {
          lArm: [0.9 - sw * 0.3, -0.45],
          rArm: [-0.4 + sw * 0.3, 0.45],
          lLeg: sw * 0.45 - 0.1,
          rLeg: -sw * 0.45 + 0.35,
          lean: 0.42,
        });
        fig.rotation.z = 0;
      }
      if (e.t !== e.prevT && !s.failed) {
        world.sparks.emitColor(s.pos.x - 0.2, s.pos.y + 0.05, s.pos.z + (Math.random() - 0.5) * 0.3, -1.2 * Math.sign(e.t - e.prevT), 0.8, (Math.random() - 0.5) * 0.6, 0.5, 0.12, 0xd6f0ff, 0.9);
      }
      if (s.failed && s.fall > 0.35 && !wasFalling) {
        world.sparks.burst(s.pos.x, 0.1, s.pos.z, 26, 3.2, 0.9, 0.14, 0xbfe6ff, 0.9);
        world.hooks.splash && world.hooks.splash();
      }
      wasFalling = s.failed && s.fall > 0.35;
      // le levier suit l'état
      const target = s.leverHit ? -0.95 : 0.6;
      handlePivot.rotation.z = lerp(handlePivot.rotation.z, target, 0.25);
      knob.material = s.leverHit ? goldKnob : redKnob;
    },
  });
  const redKnob = glowMat(0xff4a3a, 1.8);
  const goldKnob = glowMat(0xffd25a, 2.6);

  world.temporal.register(millEnt);
  world.temporal.register(skater);
  q.entities = [millEnt, skater];

  // ---------- sol : tablier abaissé = praticable ; crevasse sinon = infranchissable ----------
  world.heightFns.push((x, z) => {
    if (x > CRACK0 - 0.35 && x < CRACK1 + 0.35 && Math.abs(z - RZ) < 1.6 && bridge.lowered) {
      const cx = clamp(x, CRACK0, CRACK1);
      return 0.29 + (CRACK1 - cx) * Math.tan(bridge.angle);
    }
    return null;
  });
  world.blockers.push((x, z) => {
    if (x < CRACK0 - 0.2 || x > CRACK1 + 0.2 || z < -17.6 || z > -12.4) return false;
    if (bridge.lowered && x > CRACK0 - 0.2 && x < CRACK1 + 0.2 && Math.abs(z - RZ) < 1.55) return false;
    return true;
  });

  // ---------- décor de la rive ----------
  const rng = world.rng;
  for (const [x, z, s] of [[-12, -20, 1.0], [-14.5, -17.8, 0.8], [9.5, -19.2, 1.1], [13.5, -18, 0.8], [-9.5, -21.3, 0.9]]) {
    if (Math.hypot(x, z) > 22.5) continue;
    const t = makeFir(4.6 * s, 1.5 * s, { rng, tiers: 4 });
    t.position.set(x, 0, z);
    root.add(t);
    world.addCircle(x, z, 0.5 * s + 0.3);
  }
  const lamp = makeLamp({ beam: false, height: 2.8 });
  lamp.position.set(0.1, 0, -18.4);
  root.add(lamp);
  world.addCircle(0.1, -18.4, 0.3);
  world.lamps.push({ pos: new THREE.Vector3(0.1, 3.1, -18.4) });

  // pêcheur sur la glace (figé)
  const fisher = makeFigure({ scale: 0.95, coat: 0x4a6a3a, hat: 'fur', hatColor: 0x6a5a4a, scarf: 0xc84a3a });
  fisher.position.set(-9.5, 0.04, -14.2);
  fisher.rotation.y = 0.5;
  root.add(fisher);
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.02, 1.9, 5), stdMat(0x7a5a3a));
  rod.position.set(0.5, 1.1, 0.5);
  rod.rotation.set(-0.8, 0, -0.3);
  fisher.add(rod);
  const hole = new THREE.Mesh(new THREE.CircleGeometry(0.45, 14), crackMat);
  hole.rotation.x = -Math.PI / 2;
  hole.position.set(-8.6, 0.05, -13.4);
  root.add(hole);
  world.addVillager(fisher, { lArm: [-0.9, -0.2], rArm: [-1.0, 0.2], lean: 0.12, headX: 0.25 }, 2.1);

  const watcher = makeFigure({ scale: 0.95, coat: 0x7a3a6a, hat: 'hood', scarf: 0xf2c14e });
  watcher.position.set(9.6, 0, -16.4);
  watcher.rotation.y = -1.2;
  root.add(watcher);
  world.addVillager(watcher, { lArm: [-1.9, -0.5], rArm: [-0.3, 0.3], lean: -0.08, headX: -0.1 }, 0.7);

  q.update = () => {
    if (!q.solved && skater.state && skater.state.leverHit && skater.state.lowered) {
      q.solved = true;
      millEnt.done = true;
      skater.done = true;
    }
  };
  q.restoreSolved = () => {
    q.solved = true;
    q.announced = true;
    millEnt.t = 0.2;
    skater.t = 1;
    millEnt.done = true;
    skater.done = true;
    world.temporal.evaluateAll(0);
    handlePivot.rotation.z = -0.95;
    knob.material = goldKnob;
  };
  return q;
}
