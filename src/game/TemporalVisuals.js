// @ts-nocheck
// Rendu diégétique des pouvoirs temporels : Bulle Chronos, Sablier d'Ancre et trajectoires fantômes.
import * as THREE from 'three';
import { WORLD, clamp, damp, smoothstep } from './Config.js';
import { gearGeometry, glowTexture, glowSprite, brassMat } from './Procedural.js';

const FVS = /* glsl */ `
varying vec3 vN; varying vec3 vV; varying vec3 vO;
void main(){
  vO = normalize(position);
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal);
  vV = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;
const FFS = /* glsl */ `
uniform vec3 uColor; uniform float uTime; uniform float uFlow; uniform float uOpacity; uniform float uPower;
varying vec3 vN; varying vec3 vV; varying vec3 vO;
void main(){
  float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), uPower);
  float ang = atan(vO.x, vO.z) + uFlow;
  float mer = pow(abs(sin(ang * 6.0)), 30.0) * 0.22;
  float lat = pow(abs(sin(vO.y * 9.0 + uTime * 0.2)), 40.0) * 0.16;
  float a = (0.045 + f * 0.8 + mer + lat) * uOpacity;
  vec3 c = uColor * (0.4 + f * 1.8) + vec3(1.0, 0.9, 0.6) * (mer + lat) * 1.4;
  gl_FragColor = vec4(c, a);
}`;

function fresnelMaterial(color, power = 2.6) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uTime: { value: 0 },
      uFlow: { value: 0 },
      uOpacity: { value: 1 },
      uPower: { value: power },
    },
    vertexShader: FVS,
    fragmentShader: FFS,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
}

/* ------------------------------------------------------------------ */
/*  BULLE CHRONOS                                                      */
/* ------------------------------------------------------------------ */
export class ChronosBubbleFX {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.visible = false;
    scene.add(this.group);
    this.level = 0;
    this.flow = 0;
    this.phase = 0;
    const R = WORLD.BUBBLE_RADIUS;

    this.mat = fresnelMaterial(0xffb347, 2.6);
    this.sphere = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), this.mat);
    this.sphere.position.y = 1.1;
    this.sphere.renderOrder = 6;
    this.group.add(this.sphere);

    // Anneau d'engrenages lumineux au sol
    this.gearRing = new THREE.Group();
    this.gearRing.position.y = 0.34;
    this.group.add(this.gearRing);
    this.gears = [];
    const gm = new THREE.MeshStandardMaterial({
      color: 0xffc861,
      emissive: 0xff9a2e,
      emissiveIntensity: 1.5,
      metalness: 0.7,
      roughness: 0.35,
    });
    const N = 16;
    const big = gearGeometry(14, 0.95, 0.77, 0.12, 0.22, 5);
    const small = gearGeometry(9, 0.66, 0.5, 0.12, 0.16, 0);
    for (let i = 0; i < N; i++) {
      const isBig = i % 2 === 0;
      const a = (i / N) * Math.PI * 2;
      const wrap = new THREE.Group();
      wrap.position.set(Math.cos(a) * R * 0.97, 0, Math.sin(a) * R * 0.97);
      wrap.rotation.x = -Math.PI / 2;
      const mesh = new THREE.Mesh(isBig ? big : small, gm);
      wrap.add(mesh);
      this.gearRing.add(wrap);
      this.gears.push({ mesh, dir: isBig ? 1 : -1, k: isBig ? 0.55 : 0.8, off: i });
    }
    const rm = new THREE.MeshBasicMaterial({
      color: 0xffb54d,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    const rr = new THREE.Mesh(new THREE.RingGeometry(R * 0.97 - 0.06, R * 0.97 + 0.06, 96), rm);
    rr.rotation.x = -Math.PI / 2;
    this.gearRing.add(rr);
    const rr2 = new THREE.Mesh(new THREE.RingGeometry(R * 0.75, R * 0.752, 96), rm);
    rr2.rotation.x = -Math.PI / 2;
    this.gearRing.add(rr2);

    // Halo armillaire
    this.halo = new THREE.Mesh(
      new THREE.TorusGeometry(R * 0.995, 0.03, 8, 128),
      new THREE.MeshBasicMaterial({ color: 0xffd48a, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    this.halo.rotation.x = Math.PI / 2;
    this.halo.position.y = 1.1;
    this.group.add(this.halo);
    this.halo2 = this.halo.clone();
    this.halo2.scale.setScalar(0.995);
    this.group.add(this.halo2);

    // Poussières d'or
    const ND = 260;
    this.nd = ND;
    this.dTheta = new Float32Array(ND);
    this.dRad = new Float32Array(ND);
    this.dY = new Float32Array(ND);
    this.dPh = new Float32Array(ND);
    this.dPos = new Float32Array(ND * 3);
    for (let i = 0; i < ND; i++) {
      this.dTheta[i] = Math.random() * Math.PI * 2;
      this.dRad[i] = 0.7 + Math.sqrt(Math.random()) * (R - 1.0);
      this.dY[i] = 0.15 + Math.random() * 4.2;
      this.dPh[i] = Math.random() * 6.28;
    }
    const dg = new THREE.BufferGeometry();
    dg.setAttribute('position', new THREE.BufferAttribute(this.dPos, 3).setUsage(THREE.DynamicDrawUsage));
    this.dust = new THREE.Points(
      dg,
      new THREE.PointsMaterial({
        map: glowTexture(),
        color: 0xffd27a,
        size: 0.3,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        sizeAttenuation: true,
      })
    );
    this.dust.frustumCulled = false;
    this.group.add(this.dust);
  }

  /**
   * @param flow  -1 (rembobinage) … +1 (avance), 0 = repos
   */
  update(dt, time, feet, flow, active) {
    this.level = damp(this.level, active ? 1 : 0, active ? 10 : 7, dt);
    if (this.level < 0.01) {
      this.group.visible = false;
      return;
    }
    this.group.visible = true;
    this.group.position.copy(feet);
    this.flow = damp(this.flow, flow, 8, dt);
    this.phase += this.flow * dt * 2.4;
    const R = WORLD.BUBBLE_RADIUS;
    const lv = this.level;
    const pulse = 1 + Math.sin(time * 3.1) * 0.006;
    this.sphere.scale.setScalar(R * lv * pulse);
    this.mat.uniforms.uTime.value = time;
    this.mat.uniforms.uFlow.value = this.phase;
    this.mat.uniforms.uOpacity.value = lv * (0.9 + Math.abs(this.flow) * 0.5);
    this.gearRing.scale.setScalar(Math.max(0.01, lv));
    const base = 0.25;
    for (const g of this.gears) {
      g.mesh.rotation.z = g.off + (this.phase * g.k * 2.6 + time * base) * g.dir;
    }
    this.halo.scale.setScalar(Math.max(0.01, lv));
    this.halo2.scale.setScalar(Math.max(0.01, lv) * 0.99);
    this.halo.rotation.z = this.phase * 0.5 + time * 0.12;
    this.halo2.rotation.set(Math.PI / 2 + 0.5, 0, -this.phase * 0.35 + time * 0.1);

    // poussières : horaire quand on avance, antihoraire en rembobinant
    const pos = this.dPos;
    for (let i = 0; i < this.nd; i++) {
      const r = this.dRad[i];
      const w = (0.12 + this.flow * (1.5 + 2.2 / (0.8 + r * 0.45))) * 1.0;
      this.dTheta[i] += w * dt;
      const a = this.dTheta[i];
      const y = this.dY[i] + Math.sin(time * 1.3 + this.dPh[i]) * 0.22 + Math.abs(this.flow) * Math.sin(a * 2 + this.dPh[i]) * 0.2;
      const rr = r * lv;
      pos[i * 3] = Math.cos(a) * rr;
      pos[i * 3 + 1] = y * lv;
      pos[i * 3 + 2] = Math.sin(a) * rr;
    }
    this.dust.geometry.attributes.position.needsUpdate = true;
    this.dust.material.opacity = lv;
  }
}

/* ------------------------------------------------------------------ */
/*  SABLIER D'ANCRE                                                    */
/* ------------------------------------------------------------------ */
function easeOutBounce(x) {
  const n1 = 7.5625;
  const d1 = 2.75;
  if (x < 1 / d1) return n1 * x * x;
  if (x < 2 / d1) return n1 * (x -= 1.5 / d1) * x + 0.75;
  if (x < 2.5 / d1) return n1 * (x -= 2.25 / d1) * x + 0.9375;
  return n1 * (x -= 2.625 / d1) * x + 0.984375;
}

export class HourglassFX {
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.visible = false;
    scene.add(this.group);
    this.active = false;
    this.level = 0;
    this.drop = 1;
    this.pos = new THREE.Vector3();
    this.center = new THREE.Vector3();

    const model = new THREE.Group();
    this.model = model;
    this.group.add(model);
    const gold = brassMat({ emissiveIntensity: 1.1 });
    const plate = (y) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.48, 0.08, 18), gold);
      m.position.y = y;
      model.add(m);
    };
    plate(0.04);
    plate(1.22);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const p = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.2, 6), gold);
      p.position.set(Math.cos(a) * 0.36, 0.63, Math.sin(a) * 0.36);
      model.add(p);
    }
    const prof = [
      [0.36, 0.08],
      [0.34, 0.22],
      [0.22, 0.46],
      [0.04, 0.62],
      [0.22, 0.78],
      [0.34, 1.02],
      [0.36, 1.18],
    ].map((p) => new THREE.Vector2(p[0], p[1]));
    const glass = new THREE.Mesh(
      new THREE.LatheGeometry(prof, 24),
      new THREE.MeshStandardMaterial({
        color: 0xcfe6ff,
        transparent: true,
        opacity: 0.3,
        roughness: 0.05,
        metalness: 0.1,
        emissive: 0x2a4466,
        emissiveIntensity: 0.6,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    model.add(glass);
    const sandMat = new THREE.MeshStandardMaterial({ color: 0xffc15a, emissive: 0xff9a22, emissiveIntensity: 1.2, roughness: 0.9 });
    const pile = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.3, 14), sandMat);
    pile.position.y = 0.24;
    const top = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.22, 14), sandMat);
    top.rotation.x = Math.PI;
    top.position.y = 0.92;
    const stream = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.38, 6), sandMat);
    stream.position.y = 0.55;
    model.add(pile, top, stream);
    this.sand = [pile, top];
    const gs = glowSprite(0xffb050, 2.2, 0.8);
    gs.position.y = 0.65;
    model.add(gs);
    // la lumière reste toujours dans la scène (intensité 0 au repos) : pas de recompilation de shaders
    this.light = new THREE.PointLight(0xffaa44, 0, 9, 2);
    scene.add(this.light);

    this.bubbleMat = fresnelMaterial(0x9fcfff, 2.2);
    this.bubble = new THREE.Mesh(new THREE.SphereGeometry(1, 36, 24), this.bubbleMat);
    this.bubble.position.y = 0.5;
    this.bubble.renderOrder = 5;
    this.group.add(this.bubble);

    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xaed8ff,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    });
    this.ground = new THREE.Mesh(new THREE.RingGeometry(WORLD.ANCHOR_RADIUS - 0.07, WORLD.ANCHOR_RADIUS, 72), ringMat);
    this.ground.rotation.x = -Math.PI / 2;
    this.ground.position.y = 0.3;
    this.group.add(this.ground);
    model.traverse((o) => {
      if (o.isMesh) o.castShadow = true;
    });
  }

  place(pos) {
    this.pos.copy(pos);
    this.center.set(pos.x, pos.y + 0.5, pos.z);
    this.light.position.set(pos.x, pos.y + 0.9, pos.z);
    this.group.position.copy(pos);
    this.active = true;
    this.drop = 0;
    this.group.visible = true;
  }

  remove() {
    this.active = false;
  }

  update(dt, time) {
    this.level = damp(this.level, this.active ? 1 : 0, this.active ? 8 : 6, dt);
    if (this.level < 0.01 && !this.active) {
      this.group.visible = false;
      this.light.intensity = 0;
      return;
    }
    this.group.visible = true;
    this.drop = Math.min(1, this.drop + dt / 0.85);
    const lv = this.level;
    this.model.position.y = 2.8 * (1 - easeOutBounce(this.drop));
    this.model.scale.setScalar(Math.max(0.01, lv));
    this.model.rotation.y = time * 0.6;
    const ripple = smoothstep(0.35, 1, this.drop);
    this.bubble.scale.setScalar(Math.max(0.01, WORLD.ANCHOR_RADIUS * lv * (0.2 + 0.8 * ripple)));
    this.bubbleMat.uniforms.uTime.value = time;
    this.bubbleMat.uniforms.uFlow.value = time * 0.25;
    this.bubbleMat.uniforms.uOpacity.value = 0.75 * lv;
    this.ground.scale.setScalar(Math.max(0.01, lv * (0.2 + 0.8 * ripple)));
    this.ground.material.opacity = 0.5 * lv;
    // le sable s'écoule lentement
    const s = 0.5 + 0.5 * Math.sin(time * 0.35);
    this.sand[0].scale.setScalar(0.6 + 0.5 * s);
    this.sand[1].scale.setScalar(1.1 - 0.5 * s);
    this.light.intensity = 6 * lv;
  }
}

/* ------------------------------------------------------------------ */
/*  TRAJECTOIRES FANTÔMES                                              */
/* ------------------------------------------------------------------ */
const GOLD = new THREE.Color(0xffd27a);
const EMBER = new THREE.Color(0xff7a55);

export class GhostTrajectories {
  constructor(scene, samples = 96) {
    this.scene = scene;
    this.N = samples;
    this.items = new Map();
  }

  ensure(e) {
    let it = this.items.get(e.id);
    if (it) return it;
    const N = this.N;
    const group = new THREE.Group();
    group.visible = false;
    const lp = new Float32Array((N + 1) * 3);
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.BufferAttribute(lp, 3).setUsage(THREE.DynamicDrawUsage));
    const line = new THREE.Line(
      lg,
      new THREE.LineDashedMaterial({
        color: 0xffd27a,
        dashSize: 0.24,
        gapSize: 0.16,
        transparent: true,
        opacity: 0.9,
        depthTest: false,
        depthWrite: false,
      })
    );
    line.frustumCulled = false;
    line.renderOrder = 20;
    group.add(line);
    const tp = new Float32Array(11 * 3);
    const tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.BufferAttribute(tp, 3).setUsage(THREE.DynamicDrawUsage));
    const ticks = new THREE.Points(
      tg,
      new THREE.PointsMaterial({
        map: glowTexture(),
        color: 0xffe9b0,
        size: 0.34,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    ticks.frustumCulled = false;
    ticks.renderOrder = 21;
    group.add(ticks);
    const marker = new THREE.Group();
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(0.13, 12, 10),
      new THREE.MeshBasicMaterial({ color: 0xfff1c0, depthTest: false, transparent: true })
    );
    core.renderOrder = 23;
    const halo = glowSprite(0xffc266, 1.5, 0.95);
    halo.material.depthTest = false;
    halo.renderOrder = 22;
    marker.add(core, halo);
    group.add(marker);
    this.scene.add(group);
    it = { group, line, ticks, marker, halo, core, level: 0, lp, tp };
    this.items.set(e.id, it);
    return it;
  }

  update(entities, engine, dt, time) {
    for (const e of entities) {
      if (!e.mobile) continue;
      const it = this.ensure(e);
      let target = 0;
      if (e.inBubble && !e.done) target = 1;
      else if (e.causalPulse > 0 && !e.done) target = 0.55 * Math.min(1, e.causalPulse);
      it.level = damp(it.level, target, 9, dt);
      if (it.level < 0.02) {
        it.group.visible = false;
        continue;
      }
      it.group.visible = true;
      const N = this.N;
      let failed = false;
      for (let i = 0; i <= N; i++) {
        const st = engine.sampleState(e, i / N);
        const p = st.pos;
        it.lp[i * 3] = p.x;
        it.lp[i * 3 + 1] = p.y;
        it.lp[i * 3 + 2] = p.z;
        if (i === N) failed = !!(st.failed || st.crashed);
      }
      for (let k = 0; k <= 10; k++) {
        const st = engine.sampleState(e, k / 10);
        it.tp[k * 3] = st.pos.x;
        it.tp[k * 3 + 1] = st.pos.y;
        it.tp[k * 3 + 2] = st.pos.z;
      }
      it.line.geometry.attributes.position.needsUpdate = true;
      it.line.computeLineDistances();
      it.ticks.geometry.attributes.position.needsUpdate = true;
      const col = failed ? EMBER : GOLD;
      it.line.material.color.copy(col);
      it.line.material.opacity = 0.9 * it.level;
      it.ticks.material.opacity = it.level;
      it.ticks.material.color.copy(col).lerp(new THREE.Color(0xffffff), 0.45);
      const cur = e.state.pos;
      it.marker.position.set(cur.x, cur.y, cur.z);
      const pulse = 1 + 0.18 * Math.sin(time * 6);
      it.halo.scale.setScalar(1.5 * pulse * (0.5 + 0.5 * it.level));
      it.halo.material.opacity = 0.95 * it.level;
      it.halo.material.color.copy(col);
      it.core.material.opacity = it.level;
    }
  }
}
