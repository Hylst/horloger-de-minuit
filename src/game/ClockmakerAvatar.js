// @ts-nocheck
// L'Horloger : manteau de velours bleu nuit, écharpe dorée flottante, monocle de laiton lumineux
// et Sceptre-Astrolabe dont les anneaux tournent selon le flux temporel.
import * as THREE from 'three';
import { clamp, damp, dampAngle, lerp } from './Config.js';
import { stdMat, glowMat, brassMat, glowSprite, glowTexture } from './Procedural.js';
import { compactGroupMeshes } from './merge.js';

export class ClockmakerAvatar {
  constructor(scene, world) {
    this.world = world;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.pos = new THREE.Vector3(0, 0, 10.2);
    this.heading = Math.PI; // regarde vers le nord (-z)
    this.vel = new THREE.Vector3();
    this.phase = 0;
    this.lastStepSign = 1;
    this.cast = 0;
    this.speedNow = 0;
    this.target = null;
    this.stuckT = 0;
    this.stuckPos = new THREE.Vector3();
    this.onStep = null;
    this.radius = 0.42;
    this.scarfWave = 0;
    this.ringSpin = 0;
    this.build();
    this.group.position.copy(this.pos);
    this.group.rotation.y = this.heading;
  }

  build() {
    const body = (this.body = new THREE.Group());
    this.group.add(body);
    const velvet = new THREE.MeshPhysicalMaterial({
      color: 0x16277a,
      roughness: 0.95,
      sheen: 1,
      sheenColor: new THREE.Color(0x6d86ff),
      sheenRoughness: 0.4,
    });
    const gold = brassMat();
    const pants = stdMat(0x14142a);

    // jambes
    const mkLeg = (x) => {
      const p = new THREE.Group();
      p.position.set(x, 0.62, 0);
      const l = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.075, 0.62, 8), pants);
      l.position.y = -0.31;
      const boot = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.1, 0.28), stdMat(0x1c0f0a, { roughness: 0.4 }));
      boot.position.set(0, -0.64, 0.05);
      p.add(l, boot);
      body.add(p);
      return p;
    };
    this.legL = mkLeg(-0.1);
    this.legR = mkLeg(0.1);

    // manteau (lathe évasé)
    const pts = [
      [0.001, 0.46],
      [0.34, 0.46],
      [0.36, 0.5],
      [0.32, 0.8],
      [0.25, 1.05],
      [0.23, 1.2],
      [0.16, 1.33],
      [0.001, 1.34],
    ].map((p) => new THREE.Vector2(p[0], p[1]));
    const coat = new THREE.Mesh(new THREE.LatheGeometry(pts, 20), velvet);
    body.add(coat);
    const trim = new THREE.Mesh(new THREE.TorusGeometry(0.352, 0.02, 6, 24), gold);
    trim.rotation.x = Math.PI / 2;
    trim.position.y = 0.49;
    body.add(trim);
    for (let i = 0; i < 4; i++) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), glowMat(0xf2c14e, 0.8));
      b.position.set(0, 0.62 + i * 0.16, 0.3 - i * 0.038);
      body.add(b);
    }

    // tête
    const head = (this.head = new THREE.Group());
    head.position.y = 1.5;
    body.add(head);
    head.add(new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 12), stdMat(0xf0c9a2)));
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.07, 6), stdMat(0xe8b78e));
    nose.rotation.x = Math.PI / 2;
    nose.position.set(0, -0.01, 0.17);
    head.add(nose);
    const mus = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.14, 3, 6), stdMat(0xcfcfd8));
    mus.rotation.z = Math.PI / 2;
    mus.position.set(0, -0.07, 0.15);
    head.add(mus);
    for (const sx of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 5), stdMat(0x111111));
      eye.position.set(sx * 0.06, 0.03, 0.146);
      head.add(eye);
      const side = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), stdMat(0xcfcfd8));
      side.position.set(sx * 0.14, -0.02, -0.01);
      head.add(side);
    }
    // chapeau haut-de-forme
    const hatMat = stdMat(0x0b1238, { roughness: 0.5 });
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.03, 20), hatMat);
    brim.position.y = 0.13;
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.38, 20), hatMat);
    crown.position.y = 0.32;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.183, 0.185, 0.06, 20), gold);
    band.position.y = 0.17;
    head.add(brim, crown, band);
    // monocle lumineux
    const mono = new THREE.Group();
    mono.position.set(0.062, 0.03, 0.152);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.009, 6, 20), glowMat(0xffc861, 2.4));
    const lens = new THREE.Mesh(
      new THREE.CircleGeometry(0.048, 16),
      new THREE.MeshBasicMaterial({ color: 0xffe2a0, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    mono.add(rim, lens);
    head.add(mono);
    this.monoGlow = glowSprite(0xffc266, 0.5, 0.9);
    this.monoGlow.position.copy(mono.position);
    head.add(this.monoGlow);
    for (let i = 0; i < 5; i++) {
      const c = new THREE.Mesh(new THREE.SphereGeometry(0.008, 4, 3), gold);
      c.position.set(0.07 + i * 0.004, -0.02 - i * 0.045, 0.15 - i * 0.015);
      head.add(c);
    }

    // écharpe dorée + queue flottante
    const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.058, 8, 18), glowMat(0xe8b53a, 0.35, { roughness: 0.7 }));
    scarf.rotation.x = Math.PI / 2;
    scarf.position.y = 1.33;
    body.add(scarf);
    this.scarfSegs = [];
    let parent = new THREE.Group();
    parent.position.set(-0.1, 1.3, -0.14);
    body.add(parent);
    for (let i = 0; i < 8; i++) {
      const seg = new THREE.Mesh(new THREE.BoxGeometry(0.13 - i * 0.004, 0.018, 0.14), glowMat(i % 2 ? 0xe8b53a : 0xf5cf6a, 0.3, { roughness: 0.7 }));
      seg.position.z = -0.07;
      const piv = new THREE.Group();
      piv.add(seg);
      const next = new THREE.Group();
      next.position.z = -0.14;
      piv.add(next);
      parent.add(piv);
      this.scarfSegs.push(piv);
      parent = next;
    }

    // bras
    const mkArm = (x) => {
      const p = new THREE.Group();
      p.position.set(x, 1.22, 0);
      const a = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.055, 0.5, 8), velvet);
      a.position.y = -0.25;
      const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.014, 6, 12), gold);
      cuff.rotation.x = Math.PI / 2;
      cuff.position.y = -0.48;
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), stdMat(0xf0c9a2));
      hand.position.y = -0.54;
      p.add(a, cuff, hand);
      body.add(p);
      return p;
    };
    this.armL = mkArm(-0.28);
    this.armR = mkArm(0.28);

    // Sceptre-Astrolabe
    const scepter = (this.scepter = new THREE.Group());
    scepter.position.set(0, -0.54, 0.02);
    const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 1.5, 8), gold);
    staff.position.y = 0.45;
    scepter.add(staff);
    const astro = (this.astro = new THREE.Group());
    astro.position.y = 1.32;
    const ringMat = glowMat(0xffd27a, 1.5, { metalness: 0.8, roughness: 0.3 });
    this.rings = [0.23, 0.17, 0.12].map((r) => {
      const m = new THREE.Mesh(new THREE.TorusGeometry(r, 0.01, 6, 36), ringMat);
      astro.add(m);
      return m;
    });
    this.orb = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 10), glowMat(0xffa23a, 3.0));
    astro.add(this.orb);
    this.orbGlow = glowSprite(0xffa845, 1.1, 0.9);
    astro.add(this.orbGlow);
    scepter.add(astro);
    this.armR.add(scepter);

    // Ombre douce au sol (la shadow map statique ne contient plus l'avatar).
    const blobMat = new THREE.MeshBasicMaterial({
      map: glowTexture(),
      color: 0x000000,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
    });
    const blob = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.3), blobMat);
    blob.rotation.x = -Math.PI / 2;
    blob.position.y = 0.045;
    blob.renderOrder = 1;
    this.group.add(blob);
    this.blob = blob;

    // Compactage des parties rigides (tete, jambes) en couleurs de sommets.
    compactGroupMeshes(this.head);
    compactGroupMeshes(this.legL);
    compactGroupMeshes(this.legR);
  }

  /** Centre de la bulle (poitrine). */
  get center() {
    return this._c || (this._c = new THREE.Vector3());
  }

  setTarget(v) {
    this.target = v ? v.clone() : null;
    this.stuckT = 0;
    this.stuckPos.copy(this.pos);
  }

  /**
   * @param input { mx, mz, speedMul, cast, flow, enabled }  (mx,mz : direction monde, norme ≤ 1)
   */
  update(dt, time, input) {
    const W = this.world;
    let mx = input.mx;
    let mz = input.mz;
    let len = Math.hypot(mx, mz);
    if (!input.enabled) {
      mx = mz = len = 0;
      this.target = null;
    }
    if (len > 0.01) this.target = null; // le clavier reprend la main
    if (this.target && len < 0.01) {
      const dx = this.target.x - this.pos.x;
      const dz = this.target.z - this.pos.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.25) this.target = null;
      else {
        mx = dx / d;
        mz = dz / d;
        len = Math.min(1, d / 0.8);
        this.stuckT += dt;
        if (this.stuckT > 0.5) {
          if (this.pos.distanceTo(this.stuckPos) < 0.12) this.target = null;
          this.stuckT = 0;
          this.stuckPos.copy(this.pos);
        }
      }
    }
    const maxSpeed = 4.3 * (input.speedMul ?? 1) * (input.cast ? 0.8 : 1);
    const wantX = len > 0.01 ? (mx / Math.max(1, len)) * maxSpeed * Math.min(1, len) : 0;
    const wantZ = len > 0.01 ? (mz / Math.max(1, len)) * maxSpeed * Math.min(1, len) : 0;
    this.vel.x = damp(this.vel.x, wantX, 12, dt);
    this.vel.z = damp(this.vel.z, wantZ, 12, dt);
    const sx = this.vel.x * dt;
    const sz = this.vel.z * dt;
    if (Math.abs(sx) > 1e-5 && W.walkable(this.pos.x + sx, this.pos.z, this.pos.y, this.radius)) this.pos.x += sx;
    if (Math.abs(sz) > 1e-5 && W.walkable(this.pos.x, this.pos.z + sz, this.pos.y, this.radius)) this.pos.z += sz;
    const gy = W.heightAt(this.pos.x, this.pos.z);
    this.pos.y = damp(this.pos.y, Math.max(gy, -1), 18, dt);
    const speed = Math.hypot(this.vel.x, this.vel.z);
    this.speedNow = speed;
    if (speed > 0.25) {
      const targetH = Math.atan2(this.vel.x, this.vel.z);
      this.heading = dampAngle(this.heading, targetH, 11, dt);
    } else if (input.faceTo) {
      this.heading = dampAngle(this.heading, input.faceTo, 6, dt);
    }
    this.group.position.copy(this.pos);
    this.group.rotation.y = this.heading;

    // ----- animation procédurale -----
    this.phase += speed * dt * 2.35;
    const sw = Math.sin(this.phase);
    const moving = clamp(speed / 3, 0, 1);
    if (moving > 0.3 && Math.sign(sw) !== this.lastStepSign) {
      this.lastStepSign = Math.sign(sw);
      if (this.onStep) this.onStep();
    }
    this.cast = damp(this.cast, input.cast ? 1 : 0, 10, dt);
    const c = this.cast;
    this.legL.rotation.x = sw * 0.7 * moving;
    this.legR.rotation.x = -sw * 0.7 * moving;
    this.body.position.y = Math.abs(Math.cos(this.phase)) * 0.05 * moving + Math.sin(time * 1.8) * 0.006;
    this.body.rotation.x = 0.08 * moving - 0.1 * c;
    const idle = Math.sin(time * 1.5) * 0.03;
    this.armL.rotation.x = lerp(-sw * 0.6 * moving + idle, -0.45, c);
    this.armL.rotation.z = lerp(-0.1, -0.55, c);
    this.armR.rotation.x = lerp(sw * 0.6 * moving - idle, -1.2, c);
    this.armR.rotation.z = lerp(0.1, 0.12, c);
    this.scepter.rotation.x = -this.armR.rotation.x + lerp(0.08, 0.5, c);
    this.head.rotation.x = -0.06 * c + Math.sin(time * 1.1) * 0.02;

    // sceptre : les anneaux tournent selon le flux temporel
    const flow = input.flow || 0;
    this.ringSpin += (0.5 + c * 1.2 + flow * 7) * dt;
    this.rings[0].rotation.set(this.ringSpin, 0, 0.2);
    this.rings[1].rotation.set(0.5, -this.ringSpin * 1.35, 0);
    this.rings[2].rotation.set(Math.PI / 2, 0.3, this.ringSpin * 1.8);
    this.astro.rotation.y += dt * (0.4 + flow * 2);
    const pulse = 0.5 + 0.5 * Math.sin(time * 4);
    this.orbGlow.scale.setScalar(1 + c * 0.7 + pulse * 0.12);

    // écharpe flottante
    this.scarfWave += dt * (4 + speed * 2.2);
    const flutter = 0.18 + moving * 0.3;
    for (let i = 0; i < this.scarfSegs.length; i++) {
      this.scarfSegs[i].rotation.x = -0.12 + Math.sin(this.scarfWave - i * 0.75) * flutter * 0.55 - moving * 0.1;
      this.scarfSegs[i].rotation.y = Math.sin(this.scarfWave * 0.6 - i * 0.6) * flutter * 0.5;
    }
    this.monoGlow.material.opacity = 0.7 + 0.25 * Math.sin(time * 2.7);
    this.center.set(this.pos.x, this.pos.y + 1.1, this.pos.z);
  }

  /** Position monde de l'astrolabe (pour effets). */
  astroWorld(out) {
    return this.astro.getWorldPosition(out);
  }
}
