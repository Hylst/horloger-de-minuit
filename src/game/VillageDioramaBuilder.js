// @ts-nocheck
// Construction 100 % procédurale du diorama : socle d'acajou, ciel étoilé & aurores, village en 4 quartiers,
// habitants figés, flocons suspendus, fumées, onde de minuit et traîneau.
import * as THREE from 'three';
import { WORLD, clamp, damp, lerp, smoothstep, mulberry32, octagonMargin } from './Config.js';
import { stdMat, glowMat, brassMat, woodTexture, snowTexture, cobbleTexture, gearGeometry, glowSprite, shadowify, glowTexture } from './Procedural.js';
import { ParticleSystem, pointScale } from './Particles.js';
import { makeChalet, makeFir, makeLamp, makeBench } from './Architecture.js';
import { makeFigure, poseFigure, applause } from './Characters.js';
import { ClockTower } from './ClockTower.js';
import { Sleigh } from './Sleigh.js';
import { buildNorthQuarter, flatPoly } from './QuarterNorth.js';
import { buildEastQuarter } from './QuarterEast.js';
import { buildSouthQuarter } from './QuarterSouth.js';
import { buildWestQuarter } from './QuarterWest.js';
import { batchStaticSprites, compactFigure, markDynamic, mergeStaticWorld } from './merge.js';

export const TITLE_LAMP = new THREE.Vector3(3.0, 0, 8.3);

const SKY_VS = 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const SKY_FS = `
varying vec3 vDir;
void main(){
  float h = vDir.y * 0.5 + 0.5;
  vec3 top = vec3(0.006, 0.012, 0.045);
  vec3 mid = vec3(0.018, 0.03, 0.095);
  vec3 low = vec3(0.03, 0.04, 0.12);
  vec3 c = mix(low, mid, smoothstep(0.0, 0.5, h));
  c = mix(c, top, smoothstep(0.5, 1.0, h));
  c += vec3(0.04, 0.02, 0.07) * pow(max(0.0, 1.0 - abs(vDir.y) * 2.2), 3.0);
  gl_FragColor = vec4(c, 1.0);
}`;
const STAR_VS = `
attribute float aSize; attribute float aPh; uniform float uTime; uniform float uDpr; varying float vA;
void main(){
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  float tw = 0.6 + 0.4 * sin(uTime * (0.6 + aPh * 1.4) + aPh * 40.0);
  vA = tw;
  gl_PointSize = aSize * uDpr * (0.8 + 0.4 * tw);
}`;
const STAR_FS = 'varying float vA; void main(){ vec2 d = gl_PointCoord - 0.5; float r = length(d); if (r > 0.5) discard; float a = smoothstep(0.5, 0.0, r); gl_FragColor = vec4(vec3(0.85, 0.92, 1.0) * (0.6 + vA * 0.6), a * vA); }';
const AUR_VS = `
uniform float uTime; uniform float uA0; uniform float uA1; uniform float uBase; uniform float uHeight; uniform float uPhase; varying vec2 vUv;
void main(){
  vUv = uv;
  float ang = mix(uA0, uA1, uv.x);
  float R = 230.0 + 25.0 * sin(uv.x * 6.0 + uPhase + uTime * 0.15);
  float h = uBase + uv.y * uHeight * (0.85 + 0.2 * sin(uv.x * 9.0 + uTime * 0.3 + uPhase));
  vec3 p = vec3(sin(ang) * R, h, -cos(ang) * R);
  p.x += sin(uv.y * 3.0 + uTime * 0.4 + uv.x * 12.0) * 7.0;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;
const AUR_FS = `
uniform float uTime; uniform vec3 uC1; uniform vec3 uC2; uniform float uIntensity; uniform float uPhase; varying vec2 vUv;
void main(){
  float curtain = 0.55 + 0.45 * sin(vUv.x * 38.0 + uTime * 0.6 + uPhase + sin(vUv.x * 7.0 + uTime * 0.2) * 2.0);
  float vert = pow(sin(3.14159 * vUv.y), 1.4);
  float edge = smoothstep(0.0, 0.12, vUv.x) * (1.0 - smoothstep(0.88, 1.0, vUv.x));
  float a = curtain * vert * edge * uIntensity;
  vec3 c = mix(uC1, uC2, vUv.y);
  gl_FragColor = vec4(c * a * 1.4, a * 0.45);
}`;
const FLAKE_VS = `
attribute float aSeed; attribute float aSize;
uniform float uClock; uniform float uWaveSpeed; uniform float uTime; uniform float uScale; uniform float uRange; uniform vec3 uOrigin;
varying float vA;
void main(){
  vec3 p = position;
  float dist = length(p.xz + uOrigin.xz);
  float act = max(0.0, uClock - dist / uWaveSpeed);
  float fall = act * (0.7 + aSeed * 0.8);
  p.y = mod(p.y - fall, uRange);
  float s1 = smoothstep(0.0, 2.0, act);
  p.x += (sin(act * 0.9 + aSeed * 40.0) * 0.9 + sin(act * 2.3 + aSeed * 17.0) * 0.25) * s1;
  p.z += (cos(act * 0.8 + aSeed * 31.0) * 0.9 + cos(act * 2.1 + aSeed * 9.0) * 0.25) * s1;
  p += uOrigin;
  float tw = 0.7 + 0.3 * sin(uTime * 2.0 + aSeed * 50.0);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_PointSize = aSize * uScale / max(0.1, -mv.z);
  vA = tw * smoothstep(0.0, 0.8, p.y - uOrigin.y) * (1.0 - smoothstep(uRange * 0.8, uRange, p.y - uOrigin.y));
  gl_Position = projectionMatrix * mv;
}`;
const FLAKE_FS = 'uniform vec3 uColor; uniform float uAlpha; varying float vA; void main(){ vec2 d = gl_PointCoord - 0.5; float r = length(d); if (r > 0.5) discard; float a = smoothstep(0.5, 0.05, r); gl_FragColor = vec4(uColor, a * vA * uAlpha); }';

export class VillageDioramaBuilder {
  constructor(scene, temporal, hooks) {
    this.scene = scene;
    this.temporal = temporal;
    this.hooks = hooks;
    this.root = new THREE.Group();
    scene.add(this.root);
    this.colliders = [];
    this.heightFns = [];
    this.blockers = [];
    this.lamps = [];
    this.chimneys = [];
    this.villagers = [];
    this.quarters = [];
    this.flakeMats = [];
    this.rng = mulberry32(20241224);
    this.time = 0;
    this.finale = { active: false, clock: 0, waveR: 0, bells: 0, gap: 1.35, started: false, sleigh: false };
    this.sparks = new ParticleSystem(scene, 900, { additive: true });
    this.smoke = new ParticleSystem(scene, 520, { additive: false });
    this.skyU = { uTime: { value: 0 }, uDpr: { value: 1 } };
    this.auroraMats = [];
    this.smokeAcc = [];
    this.build();
  }

  /* ----------------------- API monde ----------------------- */
  add(o) {
    this.root.add(o);
    return o;
  }
  addCircle(x, z, r) {
    this.colliders.push({ type: 'c', x, z, r });
  }
  addBox(x, z, hw, hd, rot = 0) {
    this.colliders.push({ type: 'b', x, z, hw, hd, cos: Math.cos(rot), sin: Math.sin(rot) });
  }
  addVillager(fig, pose, phase = 0) {
    poseFigure(fig, pose);
    markDynamic(fig);
    compactFigure(fig, { legsAnimated: false });
    this.villagers.push({ fig, pose, phase, alive: false });
  }
  isAlive(x, z) {
    return this.finale.active && Math.hypot(x, z) < this.finale.waveR;
  }
  heightAt(x, z) {
    let h = 0;
    for (const f of this.heightFns) {
      const v = f(x, z);
      if (v != null && v > h) h = v;
    }
    return h;
  }
  walkable(x, z, y, r = 0.4) {
    if (octagonMargin(x, z) < r + 0.35) return false;
    for (const b of this.blockers) if (b(x, z)) return false;
    for (const c of this.colliders) {
      const dx = x - c.x;
      const dz = z - c.z;
      if (c.type === 'c') {
        const rr = c.r + r;
        if (dx * dx + dz * dz < rr * rr) return false;
      } else {
        const lx = dx * c.cos - dz * c.sin;
        const lz = dx * c.sin + dz * c.cos;
        const ex = Math.max(Math.abs(lx) - c.hw, 0);
        const ez = Math.max(Math.abs(lz) - c.hd, 0);
        if (ex * ex + ez * ez < r * r) return false;
      }
    }
    return this.heightAt(x, z) - y <= 0.5;
  }

  /* ----------------------- construction ----------------------- */
  build() {
    this.buildSky();
    this.buildLights();
    this.buildBase();
    this.buildGround();
    this.tower = new ClockTower(this);
    this.quarters = [buildNorthQuarter(this), buildEastQuarter(this), buildSouthQuarter(this), buildWestQuarter(this)];
    this.buildDecor();
    this.buildVillagers();
    this.buildFlakes();
    this.buildFinaleFX();
    this.sleigh = new Sleigh(this.scene, this.sparks);
    this.temporal.evaluateAll(0);
    // Lampadaires : halo emissif et flaque de lumiere au sol, sans PointLight
    // (les deux seules PointLights restantes sont la tour et le brasero).
    const L = [TITLE_LAMP, new THREE.Vector3(-3.0, 0, 8.3), new THREE.Vector3(-8.2, 0, -3.8), new THREE.Vector3(3.1, 0, -8.5)];
    for (const p of L) {
      const lamp = makeLamp({ beam: true, height: 3.1 });
      lamp.position.copy(p);
      this.add(lamp);
      this.addCircle(p.x, p.z, 0.3);
    }
    this.buildLampPools(L);
    // Fusion statique : tous les decors immuables par matiere, halos compris.
    this.mergeStats = mergeStaticWorld(this.root);
    this.spriteStats = batchStaticSprites(this.root);
  }

  buildLampPools(points) {
    const size = 9;
    const positions = new Float32Array(points.length * 4 * 3);
    const uvs = new Float32Array(points.length * 4 * 2);
    const index = [];
    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      const o = i * 4;
      const h = size / 2;
      const y = 0.06;
      positions.set([p.x - h, y, p.z - h, p.x + h, y, p.z - h, p.x + h, y, p.z + h, p.x - h, y, p.z + h], o * 3);
      uvs.set([0, 0, 1, 0, 1, 1, 0, 1], o * 2);
      index.push(o, o + 1, o + 2, o, o + 2, o + 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(index);
    geo.computeBoundingSphere();
    const mat = new THREE.MeshBasicMaterial({
      map: glowTexture(),
      color: 0xffaa44,
      transparent: true,
      opacity: 0.3,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.lampPool = new THREE.Mesh(geo, mat);
    this.lampPool.frustumCulled = false;
    this.lampPool.renderOrder = 2;
    this.root.add(this.lampPool);
  }

  buildSky() {
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(450, 32, 18),
      new THREE.ShaderMaterial({ vertexShader: SKY_VS, fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false, fog: false })
    );
    sky.renderOrder = -20;
    this.scene.add(sky);
    this.sky = sky;
    // étoiles sur toute la sphère (le diorama flotte au cœur de la nuit)
    const N = 2600;
    const pos = new Float32Array(N * 3);
    const size = new Float32Array(N);
    const ph = new Float32Array(N);
    const rng = mulberry32(7);
    for (let i = 0; i < N; i++) {
      const u = rng() * 2 - 1;
      const a = rng() * Math.PI * 2;
      const s = Math.sqrt(1 - u * u);
      const r = 420;
      pos[i * 3] = Math.cos(a) * s * r;
      pos[i * 3 + 1] = u * r;
      pos[i * 3 + 2] = Math.sin(a) * s * r;
      size[i] = 1.2 + Math.pow(rng(), 6) * 4.2;
      ph[i] = rng();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
    g.setAttribute('aPh', new THREE.BufferAttribute(ph, 1));
    const stars = new THREE.Points(
      g,
      new THREE.ShaderMaterial({ uniforms: this.skyU, vertexShader: STAR_VS, fragmentShader: STAR_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })
    );
    stars.frustumCulled = false;
    stars.renderOrder = -19;
    this.scene.add(stars);
    // lune
    const moon = new THREE.Mesh(new THREE.SphereGeometry(16, 24, 16), new THREE.MeshBasicMaterial({ color: 0xdfe8ff, fog: false }));
    const mdir = new THREE.Vector3(-30, 42, 26).normalize();
    moon.position.copy(mdir).multiplyScalar(380);
    this.scene.add(moon);
    const mg = glowSprite(0x7a9cff, 190, 0.55);
    mg.position.copy(moon.position);
    this.scene.add(mg);
    // aurores boréales discrètes (rideaux sur la sphère céleste)
    const defs = [
      { a0: -1.9, a1: 0.5, base: -70, h: 190, c1: [0.1, 1.0, 0.55], c2: [0.3, 0.45, 1.0], ph: 0 },
      { a0: 0.2, a1: 2.6, base: -90, h: 200, c1: [0.2, 0.9, 0.9], c2: [0.7, 0.3, 1.0], ph: 2.1 },
      { a0: 2.7, a1: 5.0, base: -60, h: 170, c1: [0.35, 1.0, 0.5], c2: [0.55, 0.35, 0.95], ph: 4.0 },
    ];
    for (const d of defs) {
      const m = new THREE.ShaderMaterial({
        uniforms: {
          uTime: { value: 0 },
          uA0: { value: d.a0 },
          uA1: { value: d.a1 },
          uBase: { value: d.base },
          uHeight: { value: d.h },
          uPhase: { value: d.ph },
          uC1: { value: new THREE.Vector3(...d.c1) },
          uC2: { value: new THREE.Vector3(...d.c2) },
          uIntensity: { value: 0.28 },
        },
        vertexShader: AUR_VS,
        fragmentShader: AUR_FS,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 140, 14), m);
      mesh.frustumCulled = false;
      mesh.renderOrder = -18;
      this.scene.add(mesh);
      this.auroraMats.push(m);
    }
  }

  buildLights() {
    this.scene.add(new THREE.HemisphereLight(0x4a5cb8, 0x1c1430, 0.85));
    this.scene.add(new THREE.AmbientLight(0x2c3a70, 0.45));
    const moon = new THREE.DirectionalLight(0x6a8cff, 2.6);
    moon.position.set(-30, 42, 26);
    moon.castShadow = true;
    moon.shadow.mapSize.set(1024, 1024);
    const sc = moon.shadow.camera;
    sc.left = -32;
    sc.right = 32;
    sc.top = 32;
    sc.bottom = -32;
    sc.near = 5;
    sc.far = 130;
    moon.shadow.bias = -0.0004;
    moon.shadow.normalBias = 0.05;
    moon.shadow.radius = 3;
    this.scene.add(moon);
    this.scene.add(moon.target);
    this.moon = moon;
    // contre-jour chaud très doux depuis le nord-est (liseré)
    const rim = new THREE.DirectionalLight(0xffa860, 0.35);
    rim.position.set(25, 12, -30);
    this.scene.add(rim);
  }

  buildBase() {
    const g = new THREE.Group();
    this.root.add(g);
    const R = WORLD.BASE_RADIUS;
    const A = WORLD.APOTHEM;
    const wood = new THREE.MeshStandardMaterial({ map: woodTexture(), color: 0xe6a58f, roughness: 0.5, metalness: 0.06, emissive: 0x1a0504, emissiveIntensity: 0.5 });
    const woodDark = new THREE.MeshStandardMaterial({ map: woodTexture(), color: 0xb87a66, roughness: 0.55, metalness: 0.05 });
    const gold = brassMat();
    const top = new THREE.Mesh(new THREE.CylinderGeometry(R, R, 0.4, 8), new THREE.MeshStandardMaterial({ map: snowTexture(), color: 0xdce7ff, roughness: 0.95 }));
    top.position.y = -0.2;
    top.receiveShadow = true;
    g.add(top);
    // liseré sculpté
    const L = 2 * R * Math.sin(Math.PI / 8);
    for (let k = 0; k < 8; k++) {
      const th = (k + 0.5) * (Math.PI / 4);
      const rim = new THREE.Mesh(new THREE.BoxGeometry(L + 0.2, 0.62, 0.8), wood);
      rim.position.set(Math.sin(th) * (A + 0.05), 0.1, Math.cos(th) * (A + 0.05));
      rim.rotation.y = th;
      rim.castShadow = true;
      g.add(rim);
      const inlay = new THREE.Mesh(new THREE.BoxGeometry(L - 0.8, 0.05, 0.12), gold);
      inlay.position.set(Math.sin(th) * (A - 0.15), 0.43, Math.cos(th) * (A - 0.15));
      inlay.rotation.y = th;
      g.add(inlay);
      // cartouche dorée sur le flanc
      const plate = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.95, 0.12), gold);
      plate.position.set(Math.sin(th) * (A - 1.0), -1.78, Math.cos(th) * (A - 1.0));
      plate.rotation.set(0, th, 0);
      plate.rotateX(0.9);
      g.add(plate);
      const gm = new THREE.Mesh(gearGeometry(14, 0.5, 0.4, 0.08, 0.08, 0), glowMat(0xffd27a, 0.6, { metalness: 0.9 }));
      gm.position.copy(plate.position);
      gm.quaternion.copy(plate.quaternion);
      gm.translateZ(0.1);
      g.add(gm);
      this.baseGears = this.baseGears || [];
      this.baseGears.push(gm);
    }
    for (let k = 0; k < 8; k++) {
      const th = k * (Math.PI / 4);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.7, 1.3, 10), wood);
      post.position.set(Math.sin(th) * R, 0.1, Math.cos(th) * R);
      post.castShadow = true;
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), glowMat(0xc99a3a, 0.7, { metalness: 0.9 }));
      cap.position.set(Math.sin(th) * R, 0.95, Math.cos(th) * R);
      g.add(post, cap);
    }
    const tier = (r0, r1, h, y, m) => {
      const t = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, 8), m);
      t.position.y = y;
      t.castShadow = true;
      g.add(t);
      return t;
    };
    tier(R + 0.55, R, 0.55, -0.675, wood);
    tier(R + 0.15, R + 0.15, 0.12, -1.0, gold);
    tier(R, 22.0, 1.4, -1.75, wood);
    tier(22.0, 16.5, 2.2, -3.55, woodDark);
    tier(16.5, 9, 1.8, -5.55, wood);
    const big = new THREE.Mesh(gearGeometry(30, 8.5, 7.4, 0.5, 1.4, 8), brassMat());
    big.rotation.x = Math.PI / 2;
    big.position.y = -7.0;
    g.add(big);
    this.baseBigGear = big;
    markDynamic(this.baseBigGear, ...(this.baseGears || []));
  }

  buildGround() {
    const cob = new THREE.MeshStandardMaterial({ map: cobbleTexture(), color: 0xaebbe6, roughness: 0.9 });
    const plaza = new THREE.Mesh(new THREE.CircleGeometry(8.4, 56), cob);
    plaza.rotation.x = -Math.PI / 2;
    plaza.position.y = 0.02;
    plaza.receiveShadow = true;
    this.add(plaza);
    const ring = new THREE.Mesh(new THREE.RingGeometry(8.0, 8.14, 72), glowMat(0xc99a3a, 0.5, { side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.03;
    this.add(ring);
    const ring2 = new THREE.Mesh(new THREE.RingGeometry(6.4, 6.46, 72), glowMat(0xc99a3a, 0.4, { side: THREE.DoubleSide }));
    ring2.rotation.x = -Math.PI / 2;
    ring2.position.y = 0.03;
    this.add(ring2);
    const paths = [
      [[-1.3, -14], [1.3, -14], [1.3, -7.8], [-1.3, -7.8]],
      [[-1.5, 7.8], [1.5, 7.8], [1.5, 12], [-1.5, 12]],
      [[-14, -1.3], [-7.8, -1.3], [-7.8, 1.3], [-14, 1.3]],
    ];
    for (const p of paths) this.add(flatPoly(p, cob, 0.015));
    // congères
    const sm = stdMat(0xeaf2ff, { roughness: 0.95 });
    for (let i = 0; i < 70; i++) {
      const a = this.rng() * Math.PI * 2;
      const r = 9 + this.rng() * 14;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      if (octagonMargin(x, z) < 1.2) continue;
      if (Math.abs(z + 15) < 3.5 || Math.hypot(x + 4.5, z - 14.8) < 7.5) continue;
      if (Math.abs(z) < 3.8 && x > 10 && x < 22) continue;
      if (Math.hypot(x + 13.5, z) < 6) continue;
      if (Math.hypot(x - 3, z - 14) < 6) continue;
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.4 + this.rng() * 0.7, 8, 6), sm);
      m.scale.set(1.4, 0.35, 1);
      m.position.set(x, 0.04, z);
      m.rotation.y = this.rng() * 3;
      m.receiveShadow = true;
      this.add(m);
    }
  }

  buildDecor() {
    const houses = [
      { x: -9, z: -9.9, w: 4.2, d: 3.4, h: 2.6, rot: 0.15, wall: 0xb59468, roof: 0x6b3a2a },
      { x: 9.6, z: -9.6, w: 3.8, d: 3.4, h: 2.4, rot: -0.2, wall: 0xa6805a, roof: 0x4a3a5a },
      { x: 11.6, z: 6.8, w: 3.6, d: 3.2, h: 2.4, rot: -0.5, wall: 0xc2a070, roof: 0x7a3a28 },
      { x: -14.8, z: 10.6, w: 3.6, d: 3.4, h: 2.4, rot: 0.5, wall: 0x9a8260, roof: 0x3a4a6a },
      { x: -17.2, z: -10.4, w: 3.2, d: 3.0, h: 2.3, rot: 0.3, wall: 0xb08a5a, roof: 0x6b3a2a },
      { x: -7.0, z: -18.8, w: 3.2, d: 2.8, h: 2.4, rot: 0.0, wall: 0xa58a62, roof: 0x5a3a3a },
    ];
    for (const hs of houses) {
      const c = makeChalet({ w: hs.w, d: hs.d, h: hs.h, roofH: 1.4, wall: hs.wall, roof: hs.roof, windows: 2 });
      c.position.set(hs.x, 0, hs.z);
      c.rotation.y = hs.rot;
      this.add(c);
      this.addBox(hs.x, hs.z, hs.w / 2 + 0.25, hs.d / 2 + 0.25, hs.rot);
      const ct = c.userData.chimneyTop;
      if (ct) {
        const w = ct.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), hs.rot).add(new THREE.Vector3(hs.x, 0, hs.z));
        this.chimneys.push(w);
      }
      this.lamps.push({ pos: new THREE.Vector3(hs.x, hs.h * 0.55, hs.z + 0.0) });
    }
    // sapins
    for (const [x, z, s] of [[-19.4, -3.2, 1.1], [14.6, -11.5, 1.0], [-3.4, -10.8, 0.7], [18, 9.6, 1.0], [-19.5, 5.6, 1.0], [6.4, 10.6, 0.65]]) {
      if (octagonMargin(x, z) < 1.5) continue;
      const f = makeFir(5 * s, 1.7 * s, { rng: this.rng });
      f.position.set(x, 0, z);
      this.add(f);
      this.addCircle(x, z, 0.5 * s + 0.35);
    }
    // bancs & luciole de la place
    for (const [x, z, r] of [[-6.4, -5.6, 2.2], [6.8, 5.8, -0.9]]) {
      const b = makeBench();
      b.position.set(x, 0, z);
      b.rotation.y = r;
      this.add(b);
      this.addBox(x, z, 0.85, 0.4, r);
    }
    // les "lampes" fenêtres : léger halo
    for (const l of this.lamps) {
      const s = glowSprite(0xffaa44, 3.2, 0.14);
      s.position.copy(l.pos);
      this.add(s);
    }
  }

  buildVillagers() {
    const v = (cfg, x, z, ry, pose, phase, y = 0) => {
      const f = makeFigure(cfg);
      f.position.set(x, y, z);
      f.rotation.y = ry;
      this.add(f);
      this.addVillager(f, pose, phase);
      this.addCircle(x, z, 0.35);
      return f;
    };
    // couple dansant
    v({ coat: 0x8a3a6a, hair: 0x2a1a10, scarf: 0xf2c14e }, -4.6, 6.4, 0.5, { lArm: [-1.3, -0.2], rArm: [-1.0, 0.9], lLeg: 0.4, rLeg: -0.2, lift: 0.04, roll: 0.1 }, 0);
    v({ coat: 0x3a4a8a, hat: 'tophat', hatColor: 0x1a1a2a, scarf: 0xc83a3a }, -3.7, 6.9, 3.6, { lArm: [-1.1, -0.9], rArm: [-1.2, 0.3], lLeg: -0.3, rLeg: 0.35, roll: -0.1 }, 0.4);
    // vieil homme à la lanterne
    const old = v({ coat: 0x5a4a3a, hat: 'fur', hatColor: 0x6a5a4a, beard: true, scarf: 0x8a3a3a }, 6.4, 6.9, -2.2, { lArm: [-1.2, -0.1], rArm: [0.1, 0.2], lean: 0.1 }, 1.2);
    const lan = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.2, 0.16), glowMat(0xffaa44, 2.6));
    lan.position.set(-0.24, 0.62, 0.45);
    old.add(lan);
    // enfant en plein saut (flocons suspendus autour)
    v({ coat: 0xd24a3a, hat: 'bobble', hatColor: 0xf2c14e, scarf: 0x3a7bd5, scale: 0.72 }, 6.8, -5.4, 1.2, { lArm: [-2.9, -0.6], rArm: [-2.9, 0.6], lLeg: 0.7, rLeg: -0.5, lift: 0.9, lean: -0.12 }, 0.5);
    // femme au panier courant vers la boulangerie
    const woman = v({ coat: 0x3a8a6a, hat: 'hood', scarf: 0xf2c14e }, 9.6, 2.4, 1.5, { lArm: [0.8, -0.2], rArm: [-1.0, 0.45], lLeg: 0.7, rLeg: -0.7, lean: 0.35, lift: 0.1 }, 0.9);
    const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.1, 0.12, 8), stdMat(0x9a6a3a));
    basket.position.set(0.3, 0.56, 0.5);
    woman.add(basket);
    // enfant tirant une luge
    const kid = v({ coat: 0x3a7bd5, hat: 'bobble', hatColor: 0xd24a3a, scarf: 0xf2c14e, scale: 0.7 }, -6.6, -6.7, -0.9, { lArm: [-0.9, -0.2], rArm: [-0.3, 0.2], lLeg: 0.5, rLeg: -0.4, lean: 0.35, lift: 0.03 }, 1.7);
    const sled = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.05, 0.9), stdMat(0xa02828));
    sled.position.set(-0.4, 0.12, -0.9);
    kid.add(sled);
    // bataille de boules de neige
    v({ coat: 0x7a3a6a, hat: 'bobble', hatColor: 0x3a7bd5, scale: 0.75 }, -8.2, 6.2, 0.2, { rArm: [-2.4, 0.3], lArm: [0.4, -0.5], lean: -0.3 }, 2.4);
    v({ coat: 0x3a8a5a, hat: 'cap', hatColor: 0x2a2a44, scale: 0.8 }, -9.3, 8.0, 3.4, { lArm: [-2.6, -0.5], rArm: [-2.2, 0.5], lean: 0.25, lLeg: 0.4 }, 3.1);
    // gardien de la place, bras levés vers l'horloge
    v({ coat: 0x2a3a6a, hat: 'tophat', hatColor: 0x1a1a2a, scarf: 0xf2c14e, beard: true }, 3.4, 10.8, 3.1, { lArm: [-2.9, -0.4], rArm: [-2.9, 0.4], headX: -0.5, lean: -0.1 }, 0.2);
  }

  makeFlakeMat(color, range, size, alpha = 1, origin = new THREE.Vector3()) {
    return new THREE.ShaderMaterial({
      uniforms: {
        uClock: { value: -1 },
        uWaveSpeed: { value: 7 },
        uTime: { value: 0 },
        uScale: pointScale,
        uRange: { value: range },
        uOrigin: { value: origin },
        uColor: { value: new THREE.Color(color) },
        uAlpha: { value: alpha },
      },
      vertexShader: FLAKE_VS,
      fragmentShader: FLAKE_FS,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
  }

  buildFlakes() {
    const make = (n, gen, mat, sizeFn) => {
      const pos = new Float32Array(n * 3);
      const seed = new Float32Array(n);
      const sz = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const p = gen(i);
        pos[i * 3] = p[0];
        pos[i * 3 + 1] = p[1];
        pos[i * 3 + 2] = p[2];
        seed[i] = this.rng();
        sz[i] = sizeFn(seed[i]);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
      g.setAttribute('aSize', new THREE.BufferAttribute(sz, 1));
      const p = new THREE.Points(g, mat);
      p.frustumCulled = false;
      p.renderOrder = 7;
      this.add(p);
      this.flakeMats.push(mat);
      return p;
    };
    const mat = this.makeFlakeMat(0xdbe8ff, 26, 1, 0.9);
    make(
      2800,
      () => {
        const a = this.rng() * Math.PI * 2;
        const r = Math.sqrt(this.rng()) * 23.5;
        return [Math.cos(a) * r, 0.3 + this.rng() * 25, Math.sin(a) * r];
      },
      mat,
      (s) => 0.09 + s * 0.12
    );
    // flocons suspendus dans le faisceau du réverbère du titre
    const origin = new THREE.Vector3(TITLE_LAMP.x, 0, TITLE_LAMP.z);
    const lm = this.makeFlakeMat(0xffd9a0, 3.4, 1, 1.0, origin);
    make(
      260,
      () => {
        const y = this.rng() * 3.3;
        const rr = (0.25 + (1 - y / 3.5) * 1.7) * Math.sqrt(this.rng());
        const a = this.rng() * Math.PI * 2;
        return [Math.cos(a) * rr, y, Math.sin(a) * rr];
      },
      lm,
      (s) => 0.07 + s * 0.12
    );
    // la distance à l'origine pour l'onde utilise (x,z) locaux + origin ; on laisse l'effet global
  }

  buildFinaleFX() {
    const waveMat = new THREE.ShaderMaterial({
      uniforms: { uFade: { value: 1 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform float uFade; varying vec2 vUv; void main(){ float v = sin(3.14159 * vUv.y); float edge = pow(vUv.y, 0.6); gl_FragColor = vec4(vec3(1.0, 0.78, 0.35) * (0.5 + edge), edge * v * 0.55 * uFade); }',
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    this.wave = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 18, 96, 1, true), waveMat);
    this.wave.position.y = 6;
    this.wave.visible = false;
    this.wave.frustumCulled = false;
    this.wave.renderOrder = 12;
    this.scene.add(this.wave);
    this.waveRing = new THREE.Mesh(
      new THREE.RingGeometry(0.97, 1.0, 128),
      new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })
    );
    this.waveRing.rotation.x = -Math.PI / 2;
    this.waveRing.position.y = 0.45;
    this.waveRing.visible = false;
    this.scene.add(this.waveRing);
  }

  /* ----------------------- fonctions de jeu ----------------------- */
  startFinale() {
    const f = this.finale;
    f.active = true;
    f.clock = 0;
    f.bells = 0;
    f.started = false;
    this.tower.startMidnight();
  }

  /** Quartier le plus proche de la position (ou null). */
  quarterAt(p) {
    let best = null;
    let bd = Infinity;
    for (const q of this.quarters) {
      const d = Math.hypot(p.x - q.center.x, p.z - q.center.z);
      if (d < q.zone && d < bd) {
        bd = d;
        best = q;
      }
    }
    return best;
  }

  update(dt, time, ctx) {
    this.time = time;
    this.skyU.uTime.value = time;
    const f = this.finale;
    const aur = f.active ? 0.62 : 0.3 + 0.05 * Math.sin(time * 0.3);
    for (const m of this.auroraMats) {
      m.uniforms.uTime.value = time;
      m.uniforms.uIntensity.value = damp(m.uniforms.uIntensity.value, aur, 0.8, dt);
    }
    for (const q of this.quarters) q.update(dt, time);

    // ---- finale ----
    if (f.active) {
      f.clock += dt;
      const c = f.clock;
      while (f.bells < 12 && c >= 0.35 + f.bells * f.gap) {
        f.bells++;
        this.tower.strikeBell();
        const bp = new THREE.Vector3(0, WORLD.PLATFORM_H + 13.6, 0);
        this.sparks.burst(bp.x, bp.y, bp.z, 26, 5, 1.6, 0.26, 0xffd36a, 1);
        this.hooks.towerBell && this.hooks.towerBell(f.bells);
        if (f.bells === 1) {
          f.started = true;
          this.wave.visible = true;
          this.waveRing.visible = true;
        }
      }
      if (f.started) {
        const wc = c - 0.35;
        f.waveR = wc * 7.0;
        const R = Math.max(0.01, f.waveR);
        this.wave.scale.set(R, 1, R);
        this.waveRing.scale.set(R, R, 1);
        const fade = 1 - smoothstep(34, 52, R);
        this.wave.material.uniforms.uFade.value = fade;
        this.waveRing.material.opacity = 0.9 * fade;
        if (fade <= 0) {
          this.wave.visible = false;
          this.waveRing.visible = false;
        }
        for (const m of this.flakeMats) m.uniforms.uClock.value = wc;
        // sparks along the wave
        if (fade > 0.05) {
          for (let k = 0; k < 6; k++) {
            const a = Math.random() * Math.PI * 2;
            this.sparks.emitColor(Math.cos(a) * R, 0.5 + Math.random() * 4, Math.sin(a) * R, 0, 1 + Math.random(), 0, 1.2, 0.22, 0xffd27a, 0.9);
          }
        }
      }
      if (c > 10.5 && !f.sleigh) {
        f.sleigh = true;
        this.sleigh.start();
        this.hooks.sleigh && this.hooks.sleigh();
      }
      if (c > 0.35 + 12 * f.gap && !f.done) {
        f.done = true;
        this.hooks.finaleDone && this.hooks.finaleDone();
      }
    }
    this.sleigh.update(dt, time);

    // ---- habitants ----
    for (const v of this.villagers) {
      const alive = this.isAlive(v.fig.position.x, v.fig.position.z);
      if (alive) applause(v.fig, time, v.phase, 1);
      else if (v.alive) poseFigure(v.fig, v.pose);
      v.alive = alive;
    }

    // ---- tour & socle ----
    this.tower.update(dt, time, f);
    if (this.baseBigGear) this.baseBigGear.rotation.z += dt * (f.active ? 0.25 : 0.0) + (ctx ? ctx.flow * dt * 0.8 : 0);
    if (this.baseGears) for (const g of this.baseGears) g.rotation.z += dt * (f.active ? 0.6 : 0) + (ctx ? ctx.flow * dt * 1.2 : 0);
    // flocons : léger scintillement
    for (const m of this.flakeMats) m.uniforms.uTime.value = time;
    // flaque de lumiere des lampadaires (remplace les anciennes PointLights)
    if (this.lampPool) this.lampPool.material.opacity = 0.29 + 0.03 * Math.sin(time * 3);

    // ---- fumées des cheminées après minuit ----
    if (f.active) {
      while (this.smokeAcc.length < this.chimneys.length) this.smokeAcc.push(Math.random());
      for (let i = 0; i < this.chimneys.length; i++) {
        const p = this.chimneys[i];
        if (!this.isAlive(p.x, p.z)) continue;
        this.smokeAcc[i] += dt;
        if (this.smokeAcc[i] > 0.16) {
          this.smokeAcc[i] = 0;
          this.smoke.emitColor(p.x + (Math.random() - 0.5) * 0.25, p.y, p.z + (Math.random() - 0.5) * 0.25, 0.25 + Math.random() * 0.2, 0.9 + Math.random() * 0.5, (Math.random() - 0.5) * 0.2, 4.2, 0.55, 0xaab4d0, 0.45, 2.8);
        }
      }
    }
    this.sparks.update(dt, -2.2, 0.35);
    this.smoke.update(dt, 0.05, 0.25);
  }
}
