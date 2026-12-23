// @ts-nocheck
// Petites figurines procédurales (habitants, enfant patineur, père de famille), chat et cadeaux.
import * as THREE from 'three';
import { stdMat, glowMat, shadowify } from './Procedural.js';

export function makeFigure({
  scale = 1,
  coat = 0x8a3a2a,
  pants = 0x2b2b44,
  skin = 0xf0c8a0,
  hat = 'none',
  hatColor = 0xcc3333,
  scarf = 0xe8c24a,
  skates = false,
  beard = false,
  hair = 0x3a2a1a,
} = {}) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const parts = {};

  const mkLeg = (x) => {
    const p = new THREE.Group();
    p.position.set(x, 0.58, 0);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.068, 0.56, 8), stdMat(pants));
    leg.position.y = -0.28;
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.08, 0.24), stdMat(0x2a1a14));
    shoe.position.set(0, -0.58, 0.04);
    p.add(leg, shoe);
    if (skates) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.035, 0.34), stdMat(0xd8e4f0, { metalness: 0.9, roughness: 0.2 }));
      blade.position.set(0, -0.65, 0.04);
      p.add(blade);
    }
    body.add(p);
    return p;
  };
  parts.legL = mkLeg(-0.09);
  parts.legR = mkLeg(0.09);

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.22, 0.56, 10), stdMat(coat));
  torso.position.y = 0.84;
  body.add(torso);
  const belt = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.018, 6, 14), stdMat(0x2a1a14));
  belt.rotation.x = Math.PI / 2;
  belt.position.y = 0.72;
  body.add(belt);
  const sc = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.05, 8, 14), stdMat(scarf));
  sc.rotation.x = Math.PI / 2;
  sc.position.y = 1.12;
  body.add(sc);

  const mkArm = (x) => {
    const p = new THREE.Group();
    p.position.set(x, 1.06, 0);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.046, 0.46, 8), stdMat(coat));
    arm.position.y = -0.23;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.058, 8, 6), stdMat(skin));
    hand.position.y = -0.48;
    p.add(arm, hand);
    body.add(p);
    return p;
  };
  parts.armL = mkArm(-0.23);
  parts.armR = mkArm(0.23);

  const head = new THREE.Group();
  head.position.y = 1.28;
  body.add(head);
  head.add(new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 10), stdMat(skin)));
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.05, 6), stdMat(skin));
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, -0.005, 0.15);
  head.add(nose);
  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.017, 6, 5), stdMat(0x1a1a1a));
    eye.position.set(sx * 0.05, 0.03, 0.125);
    head.add(eye);
  }
  if (beard) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 8, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.5), stdMat(0xe8e4dc));
    b.position.set(0, -0.045, 0.035);
    head.add(b);
  }
  const hatMat = stdMat(hatColor);
  if (hat === 'bobble') {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.27, 10), hatMat);
    cone.position.y = 0.2;
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), stdMat(0xf5f5f5));
    pom.position.y = 0.36;
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.03, 6, 14), stdMat(0xf0f0f0));
    band.rotation.x = Math.PI / 2;
    band.position.y = 0.09;
    head.add(cone, pom, band);
  } else if (hat === 'cap') {
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), hatMat);
    dome.position.y = 0.035;
    const brim = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.014, 0.12), hatMat);
    brim.position.set(0, 0.05, 0.15);
    head.add(dome, brim);
  } else if (hat === 'hood') {
    const hood = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 9, 0, Math.PI * 2, 0, 2.1), stdMat(coat));
    hood.position.set(0, 0.01, -0.02);
    head.add(hood);
  } else if (hat === 'tophat') {
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.02, 14), hatMat);
    brim.position.y = 0.12;
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.12, 0.24, 14), hatMat);
    crown.position.y = 0.25;
    head.add(brim, crown);
  } else if (hat === 'fur') {
    const f = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 7, 0, Math.PI * 2, 0, Math.PI / 2), stdMat(hatColor, { roughness: 1 }));
    f.position.y = 0.03;
    head.add(f);
  } else {
    const h = new THREE.Mesh(new THREE.SphereGeometry(0.147, 12, 7, 0, Math.PI * 2, 0, Math.PI * 0.42), stdMat(hair));
    h.position.set(0, 0.01, -0.012);
    head.add(h);
  }
  parts.head = head;
  parts.body = body;
  root.scale.setScalar(scale);
  shadowify(root, true, false);
  root.userData.parts = parts;
  root.userData.body = body;
  return root;
}

/** Applique une pose : bras [rx, rz], jambes rx, inclinaison, soulèvement… */
export function poseFigure(fig, p = {}) {
  const P = fig.userData.parts;
  const l = p.lArm || [0, -0.12];
  const r = p.rArm || [0, 0.12];
  P.armL.rotation.set(l[0], 0, l[1]);
  P.armR.rotation.set(r[0], 0, r[1]);
  P.legL.rotation.x = p.lLeg || 0;
  P.legR.rotation.x = p.rLeg || 0;
  P.body.rotation.set(p.lean || 0, p.twist || 0, p.roll || 0);
  P.body.position.y = p.lift || 0;
  P.head.rotation.set(p.headX || 0, 0, p.headZ || 0);
}

/** Applaudissements : mains qui claquent devant la poitrine. */
export function applause(fig, time, phase = 0, strength = 1) {
  const s = Math.sin(time * 11 + phase) * 0.5 + 0.5;
  poseFigure(fig, {
    lArm: [-1.25, 0.12 + 0.34 * s],
    rArm: [-1.25, -(0.12 + 0.34 * s)],
    lean: -0.04,
    lift: Math.max(0, Math.sin(time * 5.5 + phase)) * 0.06 * strength,
    headX: -0.08,
  });
}

export function makeCat() {
  const g = new THREE.Group();
  const fur = stdMat(0xe0883a);
  const dark = stdMat(0x9a5320);
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.32, 4, 10), fur);
  body.rotation.x = Math.PI / 2;
  body.position.y = 0.2;
  g.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 8), fur);
  head.position.set(0, 0.28, 0.27);
  g.add(head);
  for (const sx of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.09, 4), dark);
    ear.position.set(sx * 0.07, 0.4, 0.27);
    g.add(ear);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.016, 6, 5), glowMat(0x9cff7a, 1.2));
    eye.position.set(sx * 0.045, 0.3, 0.375);
    g.add(eye);
    for (const sz of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.03, 0.2, 6), fur);
      leg.position.set(sx * 0.08, 0.1, sz * 0.17);
      g.add(leg);
    }
  }
  const tail = new THREE.Group();
  tail.position.set(0, 0.24, -0.3);
  const tl = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 0.38, 6), dark);
  tl.position.set(0, 0.17, -0.06);
  tl.rotation.x = -0.5;
  tail.add(tl);
  g.add(tail);
  for (let i = 0; i < 3; i++) {
    const s = new THREE.Mesh(new THREE.BoxGeometry(0.262, 0.018, 0.04), dark);
    s.position.set(0, 0.2 + i * 0.002, -0.08 + i * 0.1);
    g.add(s);
    s.scale.set(1.0 - i * 0.05, 1, 1);
    s.position.y = 0.325 - Math.abs(i - 1) * 0.015;
  }
  shadowify(g, true, false);
  g.userData.tail = tail;
  g.scale.setScalar(1.35);
  return g;
}

export function makeGiftBox(color = 0xcc2b2b, ribbon = 0xf2c14e, size = 0.5) {
  const g = new THREE.Group();
  const box = new THREE.Mesh(new THREE.BoxGeometry(size, size, size), stdMat(color, { roughness: 0.55 }));
  const rm = glowMat(ribbon, 0.5);
  const r1 = new THREE.Mesh(new THREE.BoxGeometry(size * 1.04, size * 1.04, size * 0.16), rm);
  const r2 = new THREE.Mesh(new THREE.BoxGeometry(size * 0.16, size * 1.04, size * 1.04), rm);
  g.add(box, r1, r2);
  for (const s of [-1, 1]) {
    const bow = new THREE.Mesh(new THREE.TorusGeometry(size * 0.12, size * 0.04, 6, 10), rm);
    bow.position.set(s * size * 0.12, size * 0.56, 0);
    bow.rotation.set(0.4, s * 0.4, s * 0.8);
    g.add(bow);
  }
  shadowify(g, true, false);
  return g;
}
