// @ts-nocheck
// Systèmes de particules CPU (fumée, étincelles, éclats de glace…) rendus par un unique ShaderMaterial.
import * as THREE from 'three';

/** Uniform partagé : conversion taille monde → pixels (mis à jour au resize). */
export const pointScale = { value: 900 };

const vs = /* glsl */ `
attribute float aSize; attribute float aAlpha; attribute vec3 aColor;
uniform float uScale; varying float vA; varying vec3 vC;
void main(){
  vA = aAlpha; vC = aColor;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = max(aSize * uScale / max(0.1, -mv.z), 0.0);
  gl_Position = projectionMatrix * mv;
}`;
const fs = /* glsl */ `
varying float vA; varying vec3 vC;
void main(){
  vec2 d = gl_PointCoord - 0.5; float r = length(d);
  if (r > 0.5) discard;
  float a = smoothstep(0.5, 0.0, r);
  gl_FragColor = vec4(vC, a * a * vA);
}`;

export class ParticleSystem {
  constructor(scene, max = 200, { additive = true } = {}) {
    this.max = max;
    this.cursor = 0;
    this.pos = new Float32Array(max * 3);
    this.vel = new Float32Array(max * 3);
    this.col = new Float32Array(max * 3);
    this.size = new Float32Array(max);
    this.alpha = new Float32Array(max);
    this.s0 = new Float32Array(max);
    this.a0 = new Float32Array(max);
    this.life = new Float32Array(max);
    this.maxLife = new Float32Array(max);
    this.grow = new Float32Array(max);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aColor', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    this.geometry = g;
    this.points = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        uniforms: { uScale: pointScale },
        vertexShader: vs,
        fragmentShader: fs,
        transparent: true,
        depthWrite: false,
        blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      })
    );
    this.points.frustumCulled = false;
    this.points.renderOrder = 8;
    scene.add(this.points);
    this.activeCount = 0;
  }

  emit(x, y, z, vx, vy, vz, life, size, r, g, b, alpha = 1, grow = 0) {
    const i = this.cursor;
    this.cursor = (i + 1) % this.max;
    const k = i * 3;
    this.pos[k] = x;
    this.pos[k + 1] = y;
    this.pos[k + 2] = z;
    this.vel[k] = vx;
    this.vel[k + 1] = vy;
    this.vel[k + 2] = vz;
    this.col[k] = r;
    this.col[k + 1] = g;
    this.col[k + 2] = b;
    this.life[i] = life;
    this.maxLife[i] = life;
    this.s0[i] = size;
    this.a0[i] = alpha;
    this.size[i] = size;
    this.alpha[i] = alpha;
    this.grow[i] = grow;
  }

  emitColor(x, y, z, vx, vy, vz, life, size, color, alpha = 1, grow = 0) {
    const c = _c.set(color);
    this.emit(x, y, z, vx, vy, vz, life, size, c.r, c.g, c.b, alpha, grow);
  }

  burst(x, y, z, n, speed, life, size, color, alpha = 1) {
    for (let i = 0; i < n; i++) {
      const u = Math.random() * 2 - 1;
      const a = Math.random() * Math.PI * 2;
      const s = Math.sqrt(1 - u * u);
      const v = speed * (0.4 + Math.random() * 0.8);
      this.emitColor(x, y, z, Math.cos(a) * s * v, u * v, Math.sin(a) * s * v, life * (0.6 + Math.random() * 0.7), size * (0.6 + Math.random() * 0.8), color, alpha);
    }
  }

  update(dt, gravity = 0, drag = 0) {
    let any = false;
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      const k = i * 3;
      if (this.life[i] <= 0) {
        this.alpha[i] = 0;
        this.size[i] = 0;
        continue;
      }
      any = true;
      this.vel[k + 1] += gravity * dt;
      const d = Math.max(0, 1 - drag * dt);
      this.vel[k] *= d;
      this.vel[k + 1] *= d;
      this.vel[k + 2] *= d;
      this.pos[k] += this.vel[k] * dt;
      this.pos[k + 1] += this.vel[k + 1] * dt;
      this.pos[k + 2] += this.vel[k + 2] * dt;
      const f = this.life[i] / this.maxLife[i];
      this.alpha[i] = this.a0[i] * Math.min(1, f * 2.2) * Math.min(1, (1 - f) * 12 + 0.15);
      this.size[i] = this.s0[i] * (1 + this.grow[i] * (1 - f));
    }
    if (any || this.activeCount) {
      const a = this.geometry.attributes;
      a.position.needsUpdate = true;
      a.aSize.needsUpdate = true;
      a.aAlpha.needsUpdate = true;
      a.aColor.needsUpdate = true;
    }
    this.activeCount = any ? 1 : 0;
  }
}

const _c = new THREE.Color();
