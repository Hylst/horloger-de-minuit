// @ts-nocheck
// L'Horloge Centrale : tour, quatre cadrans bloqués à 23:59, quatre verrous de glace temporelle,
// faisceaux dorés de libération, console du mécanisme et séquence de minuit.
import * as THREE from 'three';
import { clamp, damp, lerp, smoothstep, WORLD } from './Config.js';
import { stdMat, glowMat, brassMat, gearGeometry, bellGeometry, clockFaceTexture, shadowify, glowSprite } from './Procedural.js';
import { compactGroupMeshes, markDynamic } from './merge.js';

const SEAL_POS = [
  new THREE.Vector3(0, 7.9, -5.1), // nord
  new THREE.Vector3(5.1, 7.9, 0), // est
  new THREE.Vector3(0, 7.9, 5.1), // sud
  new THREE.Vector3(-5.1, 7.9, 0), // ouest
];

const BEAM_VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const BEAM_FS = `
uniform float uTime; uniform float uProg; uniform float uFade; varying vec2 vUv;
void main(){
  if (vUv.x > uProg) discard;
  float pulse = 0.55 + 0.45 * sin(vUv.x * 70.0 - uTime * 16.0);
  float head = smoothstep(uProg - 0.07, uProg, vUv.x);
  vec3 c = mix(vec3(1.0, 0.66, 0.2), vec3(1.0, 0.96, 0.75), head);
  float edge = 0.6 + 0.4 * sin(vUv.y * 6.2831);
  gl_FragColor = vec4(c * (0.7 + pulse * 0.9 + head * 2.2) * edge, 0.95 * uFade);
}`;

export class ClockTower {
  constructor(world) {
    this.world = world;
    this.group = new THREE.Group();
    world.add(this.group);
    this.beams = [];
    this.seals = [];
    this.gears = [];
    this.faces = [];
    this.handAnim = { minute: -(59 / 60) * Math.PI * 2, hour: -((11 + 59 / 60) / 12) * Math.PI * 2, target: null, t: 0 };
    this.bellSwing = 0;
    this.bellPhase = 0;
    this.consoleReady = false;
    this.pendulum = null;
    this.build();
  }

  build() {
    const g = this.group;
    const stone = stdMat(0x59627f, { roughness: 0.92 });
    const stoneDark = stdMat(0x3c445e, { roughness: 0.92 });
    const snow = stdMat(0xf1f6ff, { roughness: 0.95 });
    const brass = brassMat();
    const R = WORLD.PLATFORM_R;
    const H = WORLD.PLATFORM_H;

    // ---------- plate-forme & escalier ----------
    const plat = new THREE.Mesh(new THREE.CylinderGeometry(R, R + 0.3, H, 32), stone);
    plat.position.y = H / 2;
    g.add(plat);
    const topInlay = new THREE.Mesh(new THREE.RingGeometry(R - 0.5, R - 0.35, 64), glowMat(0xc99a3a, 0.5, { side: THREE.DoubleSide }));
    topInlay.rotation.x = -Math.PI / 2;
    topInlay.position.y = H + 0.012;
    g.add(topInlay);
    const topSnow = new THREE.Mesh(new THREE.RingGeometry(R - 0.3, R, 48), snow);
    topSnow.rotation.x = -Math.PI / 2;
    topSnow.position.y = H + 0.01;
    g.add(topSnow);
    for (let i = 0; i < 4; i++) {
      const h = 0.2 * (i + 1);
      const s = new THREE.Mesh(new THREE.BoxGeometry(3.2, h, 0.6), stone);
      s.position.set(0, h / 2, 7.1 - i * 0.6);
      g.add(s);
      const sn = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.03, 0.55), snow);
      sn.position.set(0, h + 0.012, 7.1 - i * 0.6);
      g.add(sn);
    }
    for (const sx of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 2.6), brass);
      rail.position.set(sx * 1.7, 0.85, 6.2);
      rail.rotation.x = 0.3;
      g.add(rail);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.8, 8), brass);
      post.position.set(sx * 1.7, 0.4, 7.4);
      g.add(post);
    }

    // ---------- corps de la tour ----------
    const body = new THREE.Mesh(new THREE.CylinderGeometry(3.3, 3.7, 5.4, 8), stone);
    body.rotation.y = Math.PI / 8;
    body.position.y = H + 2.7;
    g.add(body);
    const ledge = new THREE.Mesh(new THREE.CylinderGeometry(3.6, 3.4, 0.35, 8), stoneDark);
    ledge.rotation.y = Math.PI / 8;
    ledge.position.y = H + 5.55;
    g.add(ledge);
    const baseRing = new THREE.Mesh(new THREE.CylinderGeometry(3.85, 3.95, 0.5, 8), stoneDark);
    baseRing.rotation.y = Math.PI / 8;
    baseRing.position.y = H + 0.25;
    g.add(baseRing);
    // fenêtres ambrées
    for (let k = 0; k < 8; k++) {
      const a = k * (Math.PI / 4);
      const rr = 3.5 * Math.cos(Math.PI / 8) - 0.0;
      const w = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 1.2), glowMat(0xffaa44, 2.0));
      w.position.set(Math.sin(a) * rr * 0.97, H + 3.1, Math.cos(a) * rr * 0.97);
      w.rotation.y = a;
      // légèrement en avant de la face
      w.translateZ(0.12);
      g.add(w);
      const arch = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.35, 0.08), stdMat(0x2a2236));
      arch.position.copy(w.position);
      arch.rotation.y = a;
      arch.translateZ(-0.07);
      g.add(arch);
    }
    // engrenages décoratifs sur les faces cardinales
    for (let k = 0; k < 4; k++) {
      const a = k * (Math.PI / 2);
      const gear = new THREE.Mesh(gearGeometry(18, 1.15, 0.95, 0.14, 0.18, 6), brass);
      gear.position.set(Math.sin(a) * 3.25, H + 4.2, Math.cos(a) * 3.25);
      gear.rotation.y = a;
      gear.translateX(1.7);
      gear.translateZ(0.05);
      g.add(gear);
      this.gears.push({ mesh: gear, dir: k % 2 ? 1 : -1 });
    }

    // ---------- bloc des cadrans ----------
    const topY = H + 5.75;
    const block = new THREE.Mesh(new THREE.BoxGeometry(5.1, 5.3, 5.1), stdMat(0x4c5572, { roughness: 0.9 }));
    block.position.y = topY + 2.65;
    g.add(block);
    const faceTex = clockFaceTexture();
    const faceMat = new THREE.MeshStandardMaterial({ map: faceTex, roughness: 0.35, metalness: 0.2, emissive: 0xffffff, emissiveMap: faceTex, emissiveIntensity: 0.28 });
    const cy = topY + 2.8;
    for (let k = 0; k < 4; k++) {
      const a = k * (Math.PI / 2);
      const f = new THREE.Group();
      f.position.set(Math.sin(a) * 2.58, cy, Math.cos(a) * 2.58);
      f.rotation.y = a;
      const disc = new THREE.Mesh(new THREE.CircleGeometry(2.1, 64), faceMat);
      const bez = new THREE.Mesh(new THREE.TorusGeometry(2.15, 0.13, 10, 64), brass);
      bez.position.z = 0.02;
      f.add(disc, bez);
      const hourP = new THREE.Group();
      hourP.position.z = 0.1;
      const hm = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.15, 0.05), glowMat(0xe8b648, 0.8));
      hm.position.y = 0.5;
      hourP.add(hm);
      const minP = new THREE.Group();
      minP.position.z = 0.16;
      const mm = new THREE.Mesh(new THREE.BoxGeometry(0.13, 1.8, 0.05), glowMat(0xf5cf6a, 1.0));
      mm.position.y = 0.82;
      minP.add(mm);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), brass);
      cap.position.z = 0.2;
      f.add(hourP, minP, cap);
      g.add(f);
      this.faces.push({ hourP, minP });
    }
    this.applyHands(this.handAnim.minute, this.handAnim.hour);
    // corniche & beffroi
    const cornice = new THREE.Mesh(new THREE.BoxGeometry(5.7, 0.4, 5.7), stoneDark);
    cornice.position.y = topY + 5.5;
    g.add(cornice);
    const corniceSnow = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.12, 5.5), snow);
    corniceSnow.position.y = topY + 5.75;
    g.add(corniceSnow);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 2.4, 8), stone);
      p.position.set(sx * 2.0, topY + 6.9, sz * 2.0);
      g.add(p);
    }
    this.bellPivot = new THREE.Group();
    this.bellPivot.position.set(0, topY + 8.0, 0);
    const bell = new THREE.Mesh(bellGeometry(1.9), new THREE.MeshStandardMaterial({ color: 0xd5a33a, metalness: 0.9, roughness: 0.28, emissive: 0x4a2a00, emissiveIntensity: 0.6, side: THREE.DoubleSide }));
    bell.position.y = -1.7;
    this.bellPivot.add(bell);
    const yoke = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.12, 0.2), stdMat(0x3a2418));
    this.bellPivot.add(yoke);
    g.add(this.bellPivot);
    const roofCap = new THREE.Mesh(new THREE.ConeGeometry(4.1, 3.4, 4), stdMat(0x1c3a6a, { metalness: 0.45, roughness: 0.5 }));
    roofCap.rotation.y = Math.PI / 4;
    roofCap.position.y = topY + 9.45;
    g.add(roofCap);
    const roofSnow = new THREE.Mesh(new THREE.ConeGeometry(3.6, 2.4, 4), snow);
    roofSnow.rotation.y = Math.PI / 4;
    roofSnow.position.y = topY + 9.95;
    g.add(roofSnow);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), glowMat(0xffd25a, 2.0));
    ball.position.y = topY + 11.35;
    g.add(ball);
    this.vane = new THREE.Group();
    this.vane.position.y = topY + 11.9;
    const arrow = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.07, 0.07), brass);
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.3, 4), brass);
    tip.rotation.z = -Math.PI / 2;
    tip.position.x = 0.65;
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.45, 0.3), brass);
    tail.position.x = -0.5;
    this.vane.add(arrow, tip, tail);
    g.add(this.vane);
    shadowify(g, true, true);

    // pendule visible dans une niche, face sud
    const niche = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.6, 0.2), stdMat(0x0b0b16));
    niche.position.set(0, H + 2.2, 3.25);
    g.add(niche);
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 2.4), new THREE.MeshStandardMaterial({ color: 0x9fc8ff, transparent: true, opacity: 0.2, roughness: 0.05 }));
    glass.position.set(0, H + 2.2, 3.38);
    g.add(glass);
    this.pendulum = new THREE.Group();
    this.pendulum.position.set(0, H + 3.35, 3.3);
    const rod = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.7, 0.04), brass);
    rod.position.y = -0.85;
    const bob = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.07, 20), glowMat(0xf2c14e, 0.9, { metalness: 0.8 }));
    bob.rotation.x = Math.PI / 2;
    bob.position.set(0, -1.7, 0.02);
    this.pendulum.add(rod, bob);
    g.add(this.pendulum);

    // lumière ambrée du beffroi
    this.light = new THREE.PointLight(0xffaa44, 14, 22, 2);
    this.light.position.set(0, topY + 2.8, 4.0);
    g.add(this.light);
    const halo = glowSprite(0xffaa44, 14, 0.12);
    halo.position.set(0, topY + 2.8, 0);
    g.add(halo);

    // ---------- verrous de glace temporelle ----------
    const iceMat = new THREE.MeshPhysicalMaterial({
      color: 0xbfe9ff,
      roughness: 0.06,
      metalness: 0.0,
      transparent: true,
      opacity: 0.78,
      emissive: 0x2f8fff,
      emissiveIntensity: 0.55,
      clearcoat: 1,
    });
    for (let i = 0; i < 4; i++) {
      const home = SEAL_POS[i].clone();
      const s = new THREE.Group();
      s.position.copy(home);
      const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.8, 0), iceMat);
      crystal.scale.set(0.85, 1.7, 0.85);
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(crystal.geometry), new THREE.LineBasicMaterial({ color: 0xe8f8ff, transparent: true, opacity: 0.8 }));
      edges.scale.copy(crystal.scale);
      const cage = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.045, 6, 36), glowMat(0xc99a3a, 0.7, { metalness: 0.9 }));
      cage.rotation.x = Math.PI / 2;
      const cage2 = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.035, 6, 36), glowMat(0xc99a3a, 0.7, { metalness: 0.9 }));
      const glow = glowSprite(0x6fc8ff, 4.2, 0.55);
      s.add(crystal, edges, cage, cage2, glow);
      g.add(s);
      // chaîne vers la tour
      const dirV = new THREE.Vector3(-home.x, 0, -home.z).normalize();
      const anchor = home.clone().add(dirV.clone().multiplyScalar(1.9));
      anchor.y = home.y - 1.4;
      const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, home.distanceTo(anchor), 6), stdMat(0xb0c0d8, { metalness: 0.9, roughness: 0.3 }));
      chain.position.copy(home).lerp(anchor, 0.5);
      chain.lookAt(anchor);
      chain.rotateX(Math.PI / 2);
      g.add(chain);
      this.seals.push({ group: s, crystal, edges, cage, cage2, glow, chain, home, broken: false, brokenT: 0 });
    }

    // ---------- console du mécanisme (face sud) ----------
    const cons = new THREE.Group();
    cons.position.set(0, H, 4.35);
    const cb = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.95, 0.7), stdMat(0x3a2418));
    cb.position.y = 0.475;
    const cp = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.1, 0.6), brass);
    cp.position.y = 1.0;
    cp.rotation.x = -0.35;
    const key = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), glowMat(0x8899aa, 0.3));
    key.position.set(0, 1.12, 0.05);
    this.consoleKey = key;
    const lever = new THREE.Group();
    lever.position.set(0.3, 1.05, 0);
    const lh = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.5, 6), brass);
    lh.position.y = 0.25;
    const lk = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), glowMat(0xff4a3a, 1.2));
    lk.position.y = 0.52;
    lever.add(lh, lk);
    lever.rotation.z = 0.5;
    this.lever = lever;
    cons.add(cb, cp, key, lever);
    g.add(cons);
    this.consolePos = new THREE.Vector3(0, H, 4.35);
    this.consoleGlow = glowSprite(0xffd25a, 2.2, 0.0);
    this.consoleGlow.position.set(0, H + 1.4, 4.35);
    g.add(this.consoleGlow);
    // Parties animees : conservees hors fusion statique ; les autres maillages
    // de la tour sont regroupes par matiere par mergeStaticWorld.
    markDynamic(
      ...this.gears.map((gr) => gr.mesh),
      ...this.faces.flatMap((f) => [f.hourP, f.minP]),
      this.bellPivot,
      this.vane,
      this.pendulum,
      ...this.seals.flatMap((s) => [s.group, s.chain]),
      this.lever,
      this.consoleGlow
    );
    compactGroupMeshes(this.bellPivot);
    compactGroupMeshes(this.vane);
    this.world.addCircle(0, 0, 3.8);
    this.world.addCircle(0, 4.35, 0.5);
    this.world.heightFns.push((x, z) => {
      const r = Math.hypot(x, z);
      let h = r < R ? H : null;
      if (Math.abs(x) < 1.6 && z > 5.0 && z < 7.4) {
        const idx = Math.min(3, Math.floor((7.4 - z) / 0.6));
        h = Math.max(h || 0, 0.2 * (idx + 1));
      }
      return h;
    });
  }

  applyHands(minuteAngle, hourAngle) {
    for (const f of this.faces) {
      f.minP.rotation.z = minuteAngle;
      f.hourP.rotation.z = hourAngle;
    }
  }

  /** Faisceau doré courbe depuis la source du quartier vers le verrou de glace. */
  launchBeam(i, from, onArrive, dur = 2.3) {
    const to = this.seals[i].home.clone();
    const mid = from.clone().lerp(to, 0.5);
    mid.y += 6 + from.distanceTo(to) * 0.22;
    const curve = new THREE.QuadraticBezierCurve3(from.clone(), mid, to);
    const geo = new THREE.TubeGeometry(curve, 72, 0.12, 8, false);
    const mat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uProg: { value: 0 }, uFade: { value: 1 } },
      vertexShader: BEAM_VS,
      fragmentShader: BEAM_FS,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = 10;
    this.world.scene.add(mesh);
    const head = glowSprite(0xffe2a0, 2.4, 1);
    this.world.scene.add(head);
    this.beams.push({ mesh, mat, curve, t: 0, dur, i, onArrive, arrived: false, head, fade: 1 });
    return this.beams[this.beams.length - 1];
  }

  beamHeadPosition() {
    const b = this.beams.find((x) => !x.arrived);
    if (!b) return null;
    return b.curve.getPoint(clamp(b.t / b.dur, 0, 1));
  }

  breakSeal(i, silent = false) {
    const s = this.seals[i];
    if (s.broken) return;
    s.broken = true;
    s.brokenT = 0;
    const p = s.home;
    if (!silent) {
      this.world.sparks.burst(p.x, p.y, p.z, 70, 6, 1.6, 0.22, 0xcdeeff, 1);
      this.world.sparks.burst(p.x, p.y, p.z, 50, 4, 1.8, 0.24, 0xffd36a, 1);
    }
    s.crystal.visible = false;
    s.edges.visible = false;
    s.chain.visible = false;
    s.glow.material.color.set(0xffc866);
    s.cage.material = glowMat(0xffd25a, 2.2, { metalness: 0.9 });
    s.cage2.material = s.cage.material;
  }

  allBroken() {
    return this.seals.every((s) => s.broken);
  }

  /** Active la console lorsque les 4 sceaux sont brisés. */
  setConsoleReady(v) {
    this.consoleReady = v;
  }

  startMidnight() {
    this.handAnim.target = { minute: -Math.PI * 2, hour: -Math.PI * 2 };
    this.handAnim.t = 0;
    this.handAnim.from = { minute: this.handAnim.minute, hour: this.handAnim.hour };
  }

  strikeBell() {
    this.bellSwing = 1;
  }

  update(dt, time, finale) {
    // balancier lent
    this.pendulum.rotation.z = Math.sin(time * (finale.active ? 2.4 : 0.55)) * (finale.active ? 0.5 : 0.35);
    this.light.intensity = 14 + Math.sin(time * 5) * 0.6;
    // verrous
    for (let i = 0; i < 4; i++) {
      const s = this.seals[i];
      const bob = Math.sin(time * 1.2 + i * 1.7) * 0.18;
      s.group.position.y = s.home.y + bob;
      s.crystal.rotation.y = time * 0.5 + i;
      s.edges.rotation.y = s.crystal.rotation.y;
      s.cage.rotation.z = time * 0.6 * (i % 2 ? 1 : -1);
      s.cage2.rotation.y = time * 0.8;
      if (s.broken) {
        s.brokenT += dt;
        s.glow.material.opacity = 0.35 + 0.15 * Math.sin(time * 3 + i);
        s.cage.rotation.z = time * 1.6;
      } else {
        s.glow.material.opacity = 0.45 + 0.15 * Math.sin(time * 2.2 + i);
      }
    }
    // faisceaux
    for (let k = this.beams.length - 1; k >= 0; k--) {
      const b = this.beams[k];
      b.t += dt;
      const p = clamp(b.t / b.dur, 0, 1);
      b.mat.uniforms.uTime.value = time;
      b.mat.uniforms.uProg.value = p;
      const hp = b.curve.getPoint(p);
      b.head.position.copy(hp);
      b.head.scale.setScalar(2.2 + Math.sin(time * 30) * 0.4);
      this.world.sparks.emitColor(hp.x, hp.y, hp.z, (Math.random() - 0.5) * 1.5, (Math.random() - 0.3) * 1.5, (Math.random() - 0.5) * 1.5, 0.8, 0.18, 0xffd27a, 0.9);
      if (p >= 1 && !b.arrived) {
        b.arrived = true;
        b.onArrive && b.onArrive();
      }
      if (b.arrived) {
        b.fade = Math.max(0, b.fade - dt * 1.4);
        b.mat.uniforms.uFade.value = b.fade;
        b.head.material.opacity = b.fade;
        if (b.fade <= 0) {
          this.world.scene.remove(b.mesh);
          this.world.scene.remove(b.head);
          b.mesh.geometry.dispose();
          b.mat.dispose();
          this.beams.splice(k, 1);
        }
      }
    }
    // mains de l'horloge (saut sur 12)
    const ha = this.handAnim;
    if (ha.target) {
      ha.t += dt;
      const u = clamp(ha.t / 0.55, 0, 1);
      const e = 1 - Math.pow(1 - u, 3);
      const over = Math.sin(u * Math.PI) * 0.12;
      ha.minute = lerp(ha.from.minute, ha.target.minute, e) - over;
      ha.hour = lerp(ha.from.hour, ha.target.hour, e) - over * 0.3;
      this.applyHands(ha.minute, ha.hour);
      if (u >= 1) {
        ha.target = null;
        this.applyHands(0, 0);
      }
    }
    // cloche du beffroi
    this.bellSwing = damp(this.bellSwing, 0, 0.9, dt);
    this.bellPhase += dt * 7;
    this.bellPivot.rotation.z = Math.sin(this.bellPhase) * 0.5 * this.bellSwing;
    // engrenages & girouette (vivants après minuit)
    const live = finale.active ? 1 : 0;
    for (const gr of this.gears) gr.mesh.rotation.z += dt * 0.5 * live * gr.dir;
    this.vane.rotation.y += dt * (0.1 + live * 0.8);
    // console
    const ready = this.consoleReady && !finale.active;
    this.consoleKey.material.emissive.set(ready ? 0xffd25a : 0x556677);
    this.consoleKey.material.emissiveIntensity = ready ? 2.2 + Math.sin(time * 5) * 0.8 : 0.25;
    this.consoleGlow.material.opacity = ready ? 0.45 + Math.sin(time * 4) * 0.2 : 0;
    this.lever.rotation.z = finale.active ? damp(this.lever.rotation.z, -0.6, 6, dt) : 0.5;
  }
}
