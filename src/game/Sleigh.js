// @ts-nocheck
// Le Traîneau du Père Noël : modèle procédural, vol en spirale au-dessus du village et traînée d'étincelles.
import * as THREE from 'three';
import { stdMat, glowMat, brassMat, shadowify, glowSprite } from './Procedural.js';
import { makeFigure, makeGiftBox } from './Characters.js';
import { smoothstep } from './Config.js';

function makeReindeer(lead) {
  const g = new THREE.Group();
  const fur = stdMat(0x8a5a34);
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 0.9, 4, 10), fur);
  body.rotation.x = Math.PI / 2;
  body.position.y = 1.15;
  g.add(body);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 0.7, 8), fur);
  neck.position.set(0, 1.55, 0.7);
  neck.rotation.x = 0.7;
  g.add(neck);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 8), fur);
  head.position.set(0, 1.85, 1.0);
  g.add(head);
  const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), stdMat(0x5a3a22));
  muzzle.position.set(0, 1.78, 1.2);
  g.add(muzzle);
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 6), lead ? glowMat(0xff2a2a, 3.5) : stdMat(0x2a1a10));
  nose.position.set(0, 1.8, 1.3);
  g.add(nose);
  if (lead) {
    const glow = glowSprite(0xff3a2a, 1.6, 0.9);
    glow.position.copy(nose.position);
    g.add(glow);
  }
  for (const sx of [-1, 1]) {
    const ant = new THREE.Group();
    ant.position.set(sx * 0.12, 2.0, 0.95);
    const main = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.025, 0.7, 5), stdMat(0xd8c8a0));
    main.position.y = 0.3;
    main.rotation.z = -sx * 0.35;
    ant.add(main);
    for (let k = 0; k < 3; k++) {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.015, 0.3, 4), stdMat(0xd8c8a0));
      b.position.set(-sx * (0.1 + k * 0.03) * -1, 0.2 + k * 0.17, 0);
      b.rotation.z = sx * 0.9;
      ant.add(b);
    }
    g.add(ant);
  }
  g.userData.legs = [];
  for (const [lx, lz] of [[-0.18, 0.5], [0.18, 0.5], [-0.18, -0.5], [0.18, -0.5]]) {
    const p = new THREE.Group();
    p.position.set(lx, 1.0, lz);
    const l = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.04, 1.0, 6), fur);
    l.position.y = -0.5;
    p.add(l);
    g.add(p);
    g.userData.legs.push(p);
  }
  shadowify(g, true, false);
  return g;
}

export class Sleigh {
  constructor(scene, sparks) {
    this.sparks = sparks;
    this.group = new THREE.Group();
    this.group.visible = false;
    scene.add(this.group);
    this.inner = new THREE.Group();
    this.group.add(this.inner);
    const red = stdMat(0xb02222, { roughness: 0.5 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.6, 2.4), red);
    body.position.y = 0.85;
    const prow = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 0.6, 12, 1, false, 0, Math.PI), red);
    prow.rotation.set(Math.PI / 2, 0, -Math.PI / 2);
    prow.position.set(0, 0.85, 1.2);
    prow.rotation.set(0, 0, 0);
    prow.rotation.z = 0;
    const back = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.1, 0.2), red);
    back.position.set(0, 1.2, -1.2);
    const trim = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.08, 2.5), brassMat());
    trim.position.y = 1.18;
    this.inner.add(body, back, trim);
    for (const sx of [-1, 1]) {
      const run = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.05, 6, 16, Math.PI * 1.1), brassMat());
      run.rotation.set(0, Math.PI / 2, Math.PI * 0.95);
      run.position.set(sx * 0.55, 0.45, 0.3);
      run.scale.set(1, 1.0, 1.3);
      this.inner.add(run);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.5, 5), brassMat());
      post.position.set(sx * 0.55, 0.65, 0.1);
      this.inner.add(post);
    }
    const sack = new THREE.Mesh(new THREE.SphereGeometry(0.62, 12, 10), stdMat(0x7a5a34));
    sack.scale.set(1, 0.9, 1);
    sack.position.set(0, 1.45, -0.55);
    this.inner.add(sack);
    for (let i = 0; i < 4; i++) {
      const gb = makeGiftBox([0xcc2b2b, 0x2e8a52, 0x2f62c4, 0xf2c14e][i], 0xf2f2f2, 0.34);
      gb.position.set(-0.35 + (i % 2) * 0.7, 1.55 + (i > 1 ? 0.35 : 0), 0.2 - (i % 2) * 0.1 - 0.5);
      gb.rotation.y = i;
      this.inner.add(gb);
    }
    const santa = makeFigure({ scale: 0.9, coat: 0xd22a2a, pants: 0xd22a2a, hat: 'bobble', hatColor: 0xd22a2a, scarf: 0xffffff, beard: true });
    santa.position.set(0, 0.95, 0.35);
    santa.userData.parts.legL.rotation.x = -1.3;
    santa.userData.parts.legR.rotation.x = -1.3;
    santa.userData.parts.armL.rotation.set(-1.0, 0, -0.1);
    santa.userData.parts.armR.rotation.set(-1.0, 0, 0.1);
    this.inner.add(santa);
    this.santa = santa;
    // rennes
    this.deer = [];
    const lines = [];
    for (let i = 0; i < 4; i++) {
      const d = makeReindeer(i === 3);
      const row = Math.floor(i / 2);
      d.position.set(i % 2 ? 0.7 : -0.7, 0, 3.4 + row * 2.6 + (i === 3 || i === 2 ? 0 : 0));
      this.inner.add(d);
      this.deer.push(d);
    }
    // harnais
    const hm = new THREE.MeshBasicMaterial({ color: 0xf2c14e });
    for (const sx of [-0.7, 0.7]) {
      const h = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 5.6), hm);
      h.position.set(sx, 1.15, 3.1);
      this.inner.add(h);
    }
    const glow = glowSprite(0xffcf80, 6, 0.5);
    glow.position.set(0, 1.3, 1.5);
    this.inner.add(glow);
    shadowify(this.inner, false, false);
    this.inner.scale.setScalar(1.35);
    this.clock = 0;
    this.pos = new THREE.Vector3();
    this._tail = new THREE.Vector3();
    this._axis = new THREE.Vector3(0, 1, 0);
  }

  start() {
    this.group.visible = true;
    this.clock = 0;
  }

  update(dt, time) {
    if (!this.group.visible) return;
    this.clock += dt;
    const c = this.clock;
    // approche depuis l'horizon puis vol circulaire autour du village (rayon qui se resserre)
    const radius = 31 + 44 * (1 - smoothstep(0, 9, c));
    const theta = -2.4 + c * 0.26;
    const y = 20 + 3.2 * Math.sin(c * 0.7) + 14 * (1 - smoothstep(0, 9, c));
    const x = Math.cos(theta) * radius;
    const z = Math.sin(theta) * radius;
    const tx = -Math.sin(theta);
    const tz = Math.cos(theta);
    this.group.position.set(x, y, z);
    this.group.rotation.y = Math.atan2(tx, tz);
    this.inner.rotation.z = Math.sin(c * 1.3) * 0.06;
    this.inner.rotation.x = -0.08 + Math.sin(c * 0.9) * 0.05;
    for (let i = 0; i < this.deer.length; i++) {
      const legs = this.deer[i].userData.legs;
      legs.forEach((l, k) => (l.rotation.x = Math.sin(c * 7 + i * 0.7 + (k % 2) * Math.PI) * 0.7));
      this.deer[i].position.y = Math.sin(c * 3.5 + i) * 0.12;
    }
    this.santa.userData.parts.armR.rotation.x = -1.0 + Math.sin(c * 4) * 0.2;
    // traînée d'étincelles
    const tail = this._tail.set(0, 1.0, -1.8).multiplyScalar(1.35).applyAxisAngle(this._axis, this.group.rotation.y);
    for (let k = 0; k < 4; k++) {
      this.sparks.emitColor(
        x + tail.x + (Math.random() - 0.5) * 0.9,
        y + tail.y + (Math.random() - 0.5) * 0.7,
        z + tail.z + (Math.random() - 0.5) * 0.9,
        -tx * 2 + (Math.random() - 0.5) * 1.6,
        -0.4 + (Math.random() - 0.5) * 1.2,
        -tz * 2 + (Math.random() - 0.5) * 1.6,
        2.4,
        0.5 + Math.random() * 0.35,
        Math.random() < 0.5 ? 0xffd36a : Math.random() < 0.5 ? 0xfff0c0 : 0xff9a4a,
        0.95
      );
    }
    void time;
  }
}
