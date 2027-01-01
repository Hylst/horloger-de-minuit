// @ts-nocheck
// QUARTIER 3 (Sud) : L'Avalanche & l'Étoile du Sapin : colline enneigée, père sur l'échelle, boule de neige, tremplin, brasero.
import * as THREE from 'three';
import { clamp, lerp, smoothstep } from './Config.js';
import { TemporalEntity } from './TemporalCausalityEngine.js';
import { stdMat, glowMat, brassMat, shadowify, snowTexture, starGeometry, glowSprite, woodTexture } from './Procedural.js';
import { makeFigure, poseFigure, applause } from './Characters.js';
import { makeFir, makeSnowman, makeCrateStack, makeBarrel } from './Architecture.js';
import { compactFigure, compactGroupMeshes, markDynamic } from './merge.js';

const HILL = { cx: -4.5, cz: 14.8, R: 6.3, H: 3.2 };
export const hillRel = (dx, dz) => {
  const r2 = (dx * dx + dz * dz) / (HILL.R * HILL.R);
  if (r2 >= 1) return 0;
  const q = 1 - r2;
  return HILL.H * q * q;
};
export const hillH = (x, z) => hillRel(x - HILL.cx, z - HILL.cz);

const P_TOP = new THREE.Vector3(-5.6, 0, 16.1);
const D = new THREE.Vector3(0.9706, 0, -0.2399);
const S_CONTACT = 8.0;
const S_RAMP0 = 11.4;
const S_RAMP1 = 13.4;
const RMAX = 1.25;
const BRAZIER = new THREE.Vector3(13.9, 0, 11.3);
const LADDER0 = new THREE.Vector3(3.14, 0, 13.94);
const LADDER1 = new THREE.Vector3(3.3, 6.1, 16.55);
const TREE = new THREE.Vector3(3.3, 0, 17.2);
const STAR_TOP = new THREE.Vector3(3.3, 7.85, 17.2);
const WALK_TO = new THREE.Vector3(5.7, 0, 15.9);

const pathXZ = (s) => [P_TOP.x + D.x * s, P_TOP.z + D.z * s];
const rad = (s) => 0.4 + 0.85 * Math.min(1, s / S_RAMP1);
const rampRise = (s) => clamp((s - S_RAMP0) / (S_RAMP1 - S_RAMP0), 0, 1) * 1.0;
function sOf(t) {
  if (t < 0.62) return 9.2 * Math.pow(t / 0.62, 1.5);
  if (t < 0.8) return 9.2 + (S_RAMP1 - 9.2) * ((t - 0.62) / 0.18);
  return S_RAMP1;
}

const _ballPos = new THREE.Vector3();
const _ballE = new THREE.Vector3();
const _ballB = new THREE.Vector3(BRAZIER.x, 2.05, BRAZIER.z);

function ballAt(t, father) {
  const safe = father ? father.safe : false;
  const raw = sOf(t);
  let s = raw;
  let crashed = false;
  let crashAmt = 0;
  if (!safe && raw > S_CONTACT) {
    crashed = true;
    s = S_CONTACT;
    crashAmt = clamp((raw - S_CONTACT) / 0.8, 0, 1);
  }
  const r = rad(s);
  const pos = _ballPos;
  let spin;
  if (t < 0.8 || crashed) {
    const [x, z] = pathXZ(s);
    pos.set(x, hillH(x, z) + rampRise(s) + r * (1 - 0.4 * crashAmt), z);
    spin = s / r;
  } else {
    const [ex, ez] = pathXZ(S_RAMP1);
    const u = (t - 0.8) / 0.2;
    _ballE.set(ex, 1.0 + RMAX, ez);
    pos.lerpVectors(_ballE, _ballB, u);
    pos.y += 4 * 2.4 * u * (1 - u);
    spin = S_RAMP1 / RMAX + u * 9;
  }
  return {
    pos,
    r: t < 0.8 || crashed ? r : RMAX,
    spin,
    crashed,
    crashAmt,
    failed: crashed,
    extinguish: crashed ? 0 : smoothstep(0.93, 1.0, t),
    s,
  };
}

const _ladderOffset = new THREE.Vector3(0, 0, -0.34);
const _fatherPos = new THREE.Vector3();
const _fatherTmp = new THREE.Vector3();
const ladderPos = (k, out = _fatherTmp) => out.copy(LADDER0).lerp(LADDER1, k).add(_ladderOffset);
const sm = (u) => u * u * (3 - 2 * u);

function fatherAt(t) {
  let pos;
  let k = 0;
  let phase = 'idle';
  let heading = 0;
  if (t < 0.5) {
    k = 0.1 + 0.8 * (t / 0.5);
    pos = _fatherPos.copy(ladderPos(k));
    phase = 'climb';
  } else if (t < 0.72) {
    k = 0.9 + 0.07 * ((t - 0.5) / 0.22);
    pos = _fatherPos.copy(ladderPos(k));
    phase = 'reach';
  } else if (t < 0.86) {
    k = 0.97 * (1 - sm((t - 0.72) / 0.14));
    pos = _fatherPos.copy(ladderPos(k));
    phase = 'descend';
  } else if (t < 0.92) {
    const u = sm((t - 0.86) / 0.06);
    pos = _fatherPos.copy(ladderPos(0)).lerp(WALK_TO, u);
    pos.y = 0;
    phase = 'walk';
    heading = Math.atan2(WALK_TO.x - LADDER0.x, WALK_TO.z - LADDER0.z);
  } else {
    pos = _fatherPos.copy(WALK_TO);
    phase = 'idle';
    heading = 0.3;
  }
  return { pos, k, phase, heading, starPlaced: t >= 0.72, safe: t >= 0.88, ladderPresent: t < 0.88 };
}

const _handPos = new THREE.Vector3();

export function buildSouthQuarter(world) {
  const root = new THREE.Group();
  world.add(root);
  const q = {
    id: 'south',
    name: "L'Avalanche & l'Étoile du Sapin",
    center: new THREE.Vector3(2.5, 0, 14),
    zone: 12.5,
    solved: false,
    announced: false,
    sealSource: new THREE.Vector3(BRAZIER.x, 2.4, BRAZIER.z),
    narration: "Une boule de neige grossit sa colère vers l'échelle d'un père qui n'a d'yeux que pour l'étoile…",
    hints: [
      "La neige n'a de colère que parce que le temps l'a lancée. Remonte-la jusqu'à son berceau.",
      "Une fois la neige retenue au sommet, le sablier la garde ; va aider le père à finir son ouvrage.",
      "Quand l'étoile brille et que l'échelle est rangée, libère le sablier : la boule rejoindra le brasero.",
    ],
  };

  // ---------- colline ----------
  const hillGeo = new THREE.RingGeometry(0.01, HILL.R, 72, 30);
  hillGeo.rotateX(-Math.PI / 2);
  const hp = hillGeo.attributes.position;
  for (let i = 0; i < hp.count; i++) hp.setY(i, hillRel(hp.getX(i), hp.getZ(i)));
  hillGeo.computeVertexNormals();
  const hill = new THREE.Mesh(hillGeo, new THREE.MeshStandardMaterial({ map: snowTexture(), color: 0xe6eeff, roughness: 0.95 }));
  hill.position.set(HILL.cx, 0.012, HILL.cz);
  hill.receiveShadow = true;
  hill.castShadow = true;
  root.add(hill);
  world.heightFns.push((x, z) => {
    const h = hillH(x, z);
    return h > 0 ? h : null;
  });

  // ---------- tremplin ----------
  const ramp = new THREE.Group();
  const [rx, rz] = pathXZ(S_RAMP0);
  ramp.position.set(rx, 0, rz);
  ramp.rotation.y = Math.atan2(D.x, D.z);
  const sh = new THREE.Shape();
  sh.moveTo(0, 0);
  sh.lineTo(S_RAMP1 - S_RAMP0, 0);
  sh.lineTo(S_RAMP1 - S_RAMP0, 1.0);
  sh.closePath();
  const wgeo = new THREE.ExtrudeGeometry(sh, { depth: 2.6, bevelEnabled: false });
  wgeo.translate(0, 0, -1.3);
  const wedge = new THREE.Mesh(wgeo, new THREE.MeshStandardMaterial({ map: woodTexture(), color: 0xd9a070, roughness: 0.85 }));
  wedge.rotation.y = -Math.PI / 2;
  ramp.add(wedge);
  const snowSlope = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.09, Math.hypot(2.0, 1.0)), stdMat(0xf1f6ff));
  snowSlope.position.set(0, 0.58, 1.0);
  snowSlope.rotation.x = -Math.atan2(1.0, 2.0);
  ramp.add(snowSlope);
  shadowify(ramp);
  root.add(ramp);

  // ---------- grand sapin ----------
  const tree = makeFir(7.4, 2.4, { baubles: true, tiers: 5, rng: world.rng });
  tree.position.copy(TREE);
  root.add(tree);
  world.addCircle(TREE.x, TREE.z, 1.3);
  const star = new THREE.Group();
  const starMesh = new THREE.Mesh(starGeometry(0.5, 0.22, 0.14), glowMat(0xffd25a, 2.6));
  const starHalo = glowSprite(0xffd36a, 3.0, 0.7);
  star.add(starMesh, starHalo);
  root.add(star);
  markDynamic(star);

  // échelle
  const ladder = new THREE.Group();
  ladder.position.copy(LADDER0);
  const ladderBody = new THREE.Group();
  const dir = LADDER1.clone().sub(LADDER0);
  const len = dir.length();
  ladderBody.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
  const lm = stdMat(0x9a6a3a);
  for (const sx of [-0.32, 0.32]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.07, len, 0.07), lm);
    rail.position.set(sx, len / 2, 0);
    ladderBody.add(rail);
  }
  for (let y = 0.4; y < len; y += 0.45) {
    const rung = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.66, 6), lm);
    rung.rotation.z = Math.PI / 2;
    rung.position.set(0, y, 0);
    ladderBody.add(rung);
  }
  ladder.add(ladderBody);
  shadowify(ladder);
  root.add(ladder);
  markDynamic(ladder);
  compactGroupMeshes(ladderBody);
  world.addCircle(LADDER0.x, LADDER0.z, 0.5);

  // ---------- brasero en surchauffe ----------
  const braz = new THREE.Group();
  braz.position.copy(BRAZIER);
  const iron = stdMat(0x23242f, { metalness: 0.7, roughness: 0.5 });
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 1.2, 6), iron);
    leg.position.set(Math.cos(a) * 0.38, 0.6, Math.sin(a) * 0.38);
    leg.rotation.set(Math.sin(a) * 0.18, 0, -Math.cos(a) * 0.18);
    braz.add(leg);
  }
  const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.75, 16, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x23242f, metalness: 0.7, roughness: 0.5, side: THREE.DoubleSide }));
  bowl.position.y = 1.7;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.05, 6, 20), brassMat());
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 1.7;
  const coals = new THREE.Mesh(new THREE.CircleGeometry(0.7, 14), glowMat(0xff4a12, 2.2));
  coals.rotation.x = -Math.PI / 2;
  coals.position.y = 1.55;
  braz.add(bowl, rim, coals);
  const flames = [];
  const flameCols = [0xff3a0a, 0xff7a1a, 0xffb02e, 0xffe08a];
  for (let i = 0; i < 4; i++) {
    const f = new THREE.Mesh(
      new THREE.ConeGeometry(0.55 - i * 0.1, 1.5 + i * 0.22, 9, 1, true),
      new THREE.MeshBasicMaterial({ color: flameCols[i], transparent: true, opacity: 0.8 - i * 0.08, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
    );
    f.position.y = 1.65 + (0.75 + i * 0.11);
    f.userData.base = f.position.y;
    braz.add(f);
    flames.push(f);
  }
  const fireLight = new THREE.PointLight(0xff7a2a, 22, 13, 2);
  fireLight.position.y = 2.6;
  braz.add(fireLight);
  const fireGlow = glowSprite(0xff7a2a, 4.2, 0.8);
  fireGlow.position.y = 2.4;
  braz.add(fireGlow);
  markDynamic(...flames, fireGlow);
  shadowify(braz, true, false);
  root.add(braz);
  world.addCircle(BRAZIER.x, BRAZIER.z, 0.8);
  // tas de bûches (l'incendie naissant)
  const woodPile = new THREE.Group();
  const logM = stdMat(0x5a3820);
  for (let i = 0; i < 9; i++) {
    const l = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.1, 7), logM);
    l.rotation.z = Math.PI / 2;
    l.position.set(0, 0.12 + Math.floor(i / 4) * 0.2, (i % 4) * 0.22 - 0.3);
    woodPile.add(l);
  }
  woodPile.position.set(15.5, 0, 12.4);
  woodPile.rotation.y = 0.5;
  shadowify(woodPile);
  root.add(woodPile);
  world.addCircle(15.5, 12.4, 0.7);
  const smallFlame = new THREE.Mesh(
    new THREE.ConeGeometry(0.3, 0.9, 8, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xff8a2a, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
  );
  smallFlame.position.set(15.5, 0.75, 12.4);
  root.add(smallFlame);
  markDynamic(smallFlame);
  let steamDone = false;

  // ---------- boule de neige ----------
  const ballGeo = new THREE.IcosahedronGeometry(1, 4);
  const bp = ballGeo.attributes.position;
  for (let i = 0; i < bp.count; i++) {
    const x = bp.getX(i);
    const y = bp.getY(i);
    const z = bp.getZ(i);
    const n = 1 + 0.045 * Math.sin(x * 7.1 + y * 3.3) * Math.cos(z * 6.3 - y * 2.1) + 0.03 * Math.sin(y * 13 + z * 9);
    bp.setXYZ(i, x * n, y * n, z * n);
  }
  ballGeo.computeVertexNormals();
  const ball = new THREE.Mesh(ballGeo, stdMat(0xf4f8ff, { roughness: 0.97 }));
  ball.castShadow = true;
  ball.receiveShadow = true;
  root.add(ball);
  markDynamic(ball);
  const rollAxis = new THREE.Vector3(D.z, 0, -D.x).normalize();

  // ---------- entités temporelles ----------
  const fig = makeFigure({ scale: 1.05, coat: 0x3a5a8a, pants: 0x2a2a3a, hat: 'cap', hatColor: 0x8a2a2a, scarf: 0xc83a3a });
  root.add(fig);
  markDynamic(fig);
  compactFigure(fig, { legsAnimated: true });
  const heldStarOffset = new THREE.Vector3();
  const father = new TemporalEntity({
    id: 'father',
    label: 'Père de famille',
    quarter: 'south',
    t0: 0.5,
    mobile: true,
    speed: 0.9,
    describe: (s) =>
      s.phase === 'climb'
        ? 'grimpe à l\'échelle'
        : s.phase === 'reach'
          ? 'pose l\'étoile'
          : s.phase === 'descend'
            ? 'redescend l\'échelle'
            : s.phase === 'walk'
              ? 's\'écarte de l\'échelle'
              : s.ladderPresent
                ? 'attend au pied de l\'échelle'
                : 'étoile posée, échelle rangée',
    evaluateState: (t) => fatherAt(t),
    apply: (s, e, map) => {
      const ballState = map.snowball && map.snowball.state;
      const crash = ballState && s.ladderPresent ? ballState.crashAmt : 0;
      fig.position.copy(s.pos);
      fig.rotation.set(0, s.heading, 0);
      ladder.visible = s.ladderPresent;
      ladder.rotation.z = -1.25 * crash;
      if (crash > 0) {
        fig.position.x += 1.6 * crash;
        fig.position.y = Math.max(0.1, s.pos.y * (1 - crash));
        fig.rotation.set(0, s.heading, -1.3 * crash);
      }
      const ph = e.t * 70;
      const sw = Math.sin(ph);
      if (crash > 0) poseFigure(fig, { lArm: [-2.6, -0.7], rArm: [-2.6, 0.7], lLeg: 0.4, rLeg: -0.4 });
      else if (s.phase === 'climb' || s.phase === 'descend') poseFigure(fig, { lArm: [-2.5 + sw * 0.4, -0.15], rArm: [-2.5 - sw * 0.4, 0.15], lLeg: sw * 0.5, rLeg: -sw * 0.5 });
      else if (s.phase === 'reach') poseFigure(fig, { lArm: [-2.5, -0.2], rArm: [-3.05, 0.1], lLeg: 0.1, rLeg: -0.1, lean: -0.05, headX: -0.5 });
      else if (s.phase === 'walk') poseFigure(fig, { lArm: [sw * 0.5, -0.1], rArm: [-sw * 0.5, 0.1], lLeg: sw * 0.6, rLeg: -sw * 0.6 });
      else if (world.isAlive(s.pos.x, s.pos.z)) applause(fig, world.time, 0.4);
      else poseFigure(fig, { rArm: [-2.7, 0.3 + Math.sin(world.time * 5) * 0.12], lArm: [0, -0.2], headX: -0.1 });
      // étoile : dans la main, puis au sommet du sapin
      heldStarOffset.set(0.2, 1.35 * 1.05, 0.25);
      const hand = _handPos.copy(s.pos).add(heldStarOffset);
      const m = smoothstep(0.5, 0.72, e.t);
      star.position.copy(hand).lerp(STAR_TOP, m);
      star.rotation.y = e.t * 12;
      star.scale.setScalar(lerp(0.45, 1.0, m));
      starHalo.material.opacity = lerp(0.25, 0.85, m);
    },
  });

  const snowball = new TemporalEntity({
    id: 'snowball',
    label: 'Boule de neige',
    quarter: 'south',
    t0: 0.52,
    mobile: true,
    speed: 0.62,
    dependsOn: ['father'],
    describe: (s) => (s.crashed ? 'boule fracassée' : s.extinguish > 0.5 ? 'boule dans le brasero' : 'boule sur la pente'),
    evaluateState: (t, inp) => ballAt(t, inp.father),
    apply: (s, e) => {
      ball.position.copy(s.pos);
      ball.scale.set(s.r, s.r * (1 - 0.4 * s.crashAmt), s.r);
      ball.quaternion.setFromAxisAngle(rollAxis, s.spin);
      if (e.t !== e.prevT && !s.crashed) {
        world.sparks.emitColor(s.pos.x - D.x * s.r, s.pos.y - s.r * 0.6, s.pos.z - D.z * s.r, (Math.random() - 0.5), 0.6 + Math.random(), (Math.random() - 0.5), 0.7, 0.2 + s.r * 0.12, 0xeaf3ff, 0.7);
      }
      if (s.crashAmt > 0 && e.t !== e.prevT) {
        world.smoke.emitColor(s.pos.x + D.x * s.r, s.pos.y + 0.4, s.pos.z + D.z * s.r, (Math.random() - 0.3) * 1.5, 1 + Math.random(), (Math.random() - 0.5) * 1.5, 1.0, 0.6, 0xeaf3ff, 0.55, 1.5);
      }
    },
  });
  world.temporal.register(father);
  world.temporal.register(snowball);
  q.entities = [father, snowball];

  // ---------- décor : famille, enfants, bonhomme de neige ----------
  const mother = makeFigure({ scale: 0.98, coat: 0x8a3a6a, hat: 'hood', scarf: 0xf2c14e });
  mother.position.set(4.3, 0, 15.5);
  mother.rotation.y = -2.6;
  root.add(mother);
  world.addVillager(mother, { lArm: [-1.5, -0.3], rArm: [-2.6, 0.4], headX: -0.55, lean: -0.1 }, 0.5);
  const kid1 = makeFigure({ scale: 0.7, coat: 0xd2823a, hat: 'bobble', hatColor: 0x3a7bd5, scarf: 0xffffff });
  kid1.position.set(-6.6, hillH(-6.6, 10.6), 10.6);
  kid1.rotation.y = 0.9;
  root.add(kid1);
  const flyBall = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), stdMat(0xffffff));
  flyBall.position.set(0.18, 1.6, 0.5);
  kid1.add(flyBall);
  world.addVillager(kid1, { rArm: [-2.2, 0.2], lArm: [0.5, -0.4], lean: -0.35, lift: 0.0 }, 1.3);
  const snowman = makeSnowman();
  snowman.position.set(-9.6, 0, 9.4);
  snowman.scale.setScalar(0.9);
  root.add(snowman);
  world.addCircle(-9.6, 9.4, 0.6);
  const kid2 = makeFigure({ scale: 0.68, coat: 0x4aa06a, hat: 'bobble', hatColor: 0xd24a3a, scarf: 0xf2c14e });
  kid2.position.set(-8.4, 0, 10.4);
  kid2.rotation.y = -0.6;
  root.add(kid2);
  world.addVillager(kid2, { lArm: [-2.0, -0.2], rArm: [-1.6, 0.3], lean: 0.2 }, 2.2);
  // luge abandonnée
  const sled = new THREE.Group();
  const sb = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.06, 1.3), stdMat(0xa02828));
  sb.position.y = 0.22;
  sled.add(sb);
  for (const sx of [-1, 1]) {
    const r = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.08, 1.5), brassMat());
    r.position.set(sx * 0.22, 0.1, 0);
    sled.add(r);
  }
  const sx0 = -3.2;
  const sz0 = 15.8;
  sled.position.set(sx0, hillH(sx0, sz0) + 0.02, sz0);
  sled.rotation.set(0.15, 0.7, 0);
  shadowify(sled);
  root.add(sled);
  const crates = makeCrateStack();
  crates.position.set(16.4, 0, 9.3);
  root.add(crates);
  world.addBox(16.6, 9.4, 0.9, 0.6, 0);
  const barrel = makeBarrel();
  barrel.position.set(12.2, 0, 13.6);
  root.add(barrel);
  world.addCircle(12.2, 13.6, 0.4);
  for (const [x, z, s] of [[-12.5, 15.5, 1.1], [-9.5, 19, 0.9], [9.5, 18.2, 1.0], [14, 15, 0.8]]) {
    const f = makeFir(5 * s, 1.7 * s, { rng: world.rng, tiers: 4 });
    f.position.set(x, 0, z);
    root.add(f);
    world.addCircle(x, z, 0.5 * s + 0.35);
  }
  world.lamps.push({ pos: new THREE.Vector3(BRAZIER.x, 2.6, BRAZIER.z) });

  // ---------- boucle ----------
  q.update = (dt, time) => {
    const bs = snowball.state;
    const ext = bs ? bs.extinguish : 0;
    const fire = 1 - ext;
    for (let i = 0; i < flames.length; i++) {
      const f = flames[i];
      const fl = 1 + 0.18 * Math.sin(time * (9 + i * 2.3) + i) + 0.1 * Math.sin(time * 17 + i * 4);
      f.scale.set((0.85 + 0.15 * fl) * fire + 0.001, fl * fire + 0.001, (0.85 + 0.15 * fl) * fire + 0.001);
      f.position.y = f.userData.base - (1 - fire) * 0.5;
      f.rotation.y += dt * (1.5 + i);
    }
    smallFlame.scale.set(0.6 + 0.5 * fire, (0.5 + 0.9 * fire) * (1 + 0.2 * Math.sin(time * 11)), 0.6 + 0.5 * fire);
    smallFlame.visible = fire > 0.02;
    coals.material.emissiveIntensity = 0.5 + 1.7 * fire;
    fireLight.intensity = (14 + 8 * Math.sin(time * 13) * Math.sin(time * 7.3)) * fire;
    fireGlow.material.opacity = 0.8 * fire;
    if (fire > 0.1 && Math.random() < 0.7) {
      world.sparks.emitColor(BRAZIER.x + (Math.random() - 0.5) * 0.7, 2.1, BRAZIER.z + (Math.random() - 0.5) * 0.7, (Math.random() - 0.5) * 1.2, 2 + Math.random() * 2.2, (Math.random() - 0.5) * 1.2, 1.3, 0.13, Math.random() < 0.5 ? 0xff9a3a : 0xffd070, 0.95);
    }
    if (ext > 0.45 && !steamDone) {
      steamDone = true;
      for (let i = 0; i < 40; i++) {
        world.smoke.emitColor(BRAZIER.x + (Math.random() - 0.5) * 1.2, 2.0 + Math.random() * 0.6, BRAZIER.z + (Math.random() - 0.5) * 1.2, (Math.random() - 0.5) * 0.8, 1.2 + Math.random() * 1.5, (Math.random() - 0.5) * 0.8, 2.6, 0.9 + Math.random() * 0.5, 0xe8f0ff, 0.6, 2.2);
      }
      world.hooks.splash && world.hooks.splash();
    }
    if (ext > 0.9) {
      ball.scale.multiplyScalar(0.999);
    }
    if (!q.solved && bs && !bs.crashed && ext >= 0.99) {
      q.solved = true;
      father.done = true;
      snowball.done = true;
    }
  };
  q.restoreSolved = () => {
    q.solved = true;
    q.announced = true;
    father.t = 1;
    snowball.t = 1;
    father.done = true;
    snowball.done = true;
    world.temporal.evaluateAll(0);
    steamDone = true;
  };
  return q;
}
