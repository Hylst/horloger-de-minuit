// @ts-nocheck
// Fusion statique du diorama : regroupe les maillages immuables par matiere
// (couleur bakee en sommets pour les mats), compacte les figures animees et
// regroupe les halos additifs en un seul maillage. Les objets marques
// `userData.dynamic` gardent leur geometrie et leurs transformations.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const MATTE_VERTEX_MATERIAL = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.85,
  metalness: 0,
});
MATTE_VERTEX_MATERIAL.name = 'hm-matte-vertex';

const KEEP_ATTRIBUTES = new Set(['position', 'normal', 'uv']);

export function markDynamic(...objects) {
  for (const obj of objects) {
    if (obj && obj.userData) obj.userData.dynamic = true;
  }
  return objects.length === 1 ? objects[0] : objects;
}

export function isDynamicNode(obj) {
  return !!(obj && obj.userData && obj.userData.dynamic === true);
}

function emissiveSum(m) {
  if (!m || !m.emissive) return 0;
  return Math.abs(m.emissive.r) + Math.abs(m.emissive.g) + Math.abs(m.emissive.b);
}

/** Materiau couleur unie sans carte : peut etre bake en couleurs de sommets. */
export function isMatteMaterial(m) {
  if (!m || !m.isMeshStandardMaterial || m.isMeshPhysicalMaterial) return false;
  if (m.transparent || m.opacity < 1) return false;
  if (m.map || m.emissiveMap || m.alphaMap || m.normalMap || m.roughnessMap || m.metalnessMap || m.aoMap || m.lightMap || m.envMap) return false;
  if (m.vertexColors) return false;
  if (m.side !== THREE.FrontSide) return false;
  if (m.metalness > 0.25) return false;
  if (emissiveSum(m) > 0.001) return false;
  return true;
}

/** Materiau couleur unie (metal ou rugosite libres) pour la compaction de groupes. */
function isPlainColorMaterial(m) {
  if (!m || !m.isMeshStandardMaterial || m.isMeshPhysicalMaterial) return false;
  if (m.transparent || m.opacity < 1) return false;
  if (m.map || m.emissiveMap || m.alphaMap || m.normalMap || m.roughnessMap || m.metalnessMap || m.aoMap || m.lightMap || m.envMap) return false;
  if (m.vertexColors) return false;
  if (m.side !== THREE.FrontSide) return false;
  if (emissiveSum(m) > 0.001) return false;
  return true;
}

function canMergeMesh(mesh) {
  if (!mesh || !mesh.isMesh) return false;
  if (mesh.isInstancedMesh || mesh.isSkinnedMesh || mesh.isBatchedMesh) return false;
  if (Array.isArray(mesh.material) || !mesh.material) return false;
  const m = mesh.material;
  if (m.isShaderMaterial || m.isMeshPhysicalMaterial) return false;
  if (m.transparent || m.opacity < 1) return false;
  if (!m.isMeshStandardMaterial && !m.isMeshBasicMaterial) return false;
  if (!mesh.geometry || !mesh.geometry.attributes || !mesh.geometry.attributes.position) return false;
  if (mesh.geometry.morphAttributes && Object.keys(mesh.geometry.morphAttributes).length > 0) return false;
  return true;
}

function bakeGeometry(mesh, matrix, color) {
  const src = mesh.geometry;
  let geo;
  try {
    geo = src.index ? src.toNonIndexed() : src.clone();
  } catch {
    return null;
  }
  for (const name of Object.keys(geo.attributes)) {
    if (!KEEP_ATTRIBUTES.has(name)) geo.deleteAttribute(name);
  }
  const count = geo.attributes.position.count;
  if (!geo.attributes.normal) {
    geo.computeVertexNormals();
    if (!geo.attributes.normal) geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  }
  if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  if (color) {
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      colors[i * 3] = color.r;
      colors[i * 3 + 1] = color.g;
      colors[i * 3 + 2] = color.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  }
  geo.morphAttributes = {};
  geo.clearGroups();
  if (matrix) geo.applyMatrix4(matrix);
  return geo;
}

function buildMergedMesh(geos, material, castShadow, receiveShadow) {
  if (!geos.length) return null;
  let merged = geos.length === 1 ? geos[0] : mergeGeometries(geos, false);
  if (!merged) return null;
  merged.computeBoundingSphere();
  merged.computeBoundingBox();
  const mesh = new THREE.Mesh(merged, material);
  mesh.castShadow = !!castShadow;
  mesh.receiveShadow = !!receiveShadow;
  mesh.matrixAutoUpdate = false;
  mesh.updateMatrix();
  return mesh;
}

function countMeshes(root) {
  let n = 0;
  root.traverse((o) => {
    if (o.isMesh) n++;
  });
  return n;
}

function disableDynamicShadows(node) {
  node.traverse((o) => {
    if (o.isMesh) o.castShadow = false;
  });
}

function bucketKey(prefix, material, cast, receive) {
  return `${prefix}:${material.uuid}:${cast ? 1 : 0}:${receive ? 1 : 0}`;
}

/**
 * Fusionne tous les maillages statiques de `root` en quelques maillages par
 * matiere (et deux a quatre sommets colores pour les mats). Coupe castShadow
 * sur les sous-arbres dynamiques pour garder une shadow map statique.
 */
export function mergeStaticWorld(root) {
  const before = countMeshes(root);
  root.updateWorldMatrix(true, true);
  const rootInverse = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const buckets = new Map();
  const collected = [];

  const visit = (node, inheritedDynamic) => {
    const dynamic = inheritedDynamic || isDynamicNode(node);
    if (dynamic) {
      disableDynamicShadows(node);
      return;
    }
    if (node.isMesh) {
      if (canMergeMesh(node)) {
        node.updateWorldMatrix(true, false);
        const matrix = new THREE.Matrix4().multiplyMatrices(rootInverse, node.matrixWorld);
        if (matrix.determinant() >= 0) {
          const m = node.material;
          const matte = isMatteMaterial(m);
          const cast = !!node.castShadow;
          const receive = !!node.receiveShadow;
          const key = matte ? bucketKey('v', MATTE_VERTEX_MATERIAL, cast, receive) : bucketKey('m', m, cast, receive);
          let bucket = buckets.get(key);
          if (!bucket) {
            bucket = { matte, material: matte ? MATTE_VERTEX_MATERIAL : m, cast, receive, geos: [], sources: [] };
            buckets.set(key, bucket);
          }
          const geo = bakeGeometry(node, matrix, matte ? m.color : null);
          if (geo) {
            bucket.geos.push(geo);
            bucket.sources.push(node);
            collected.push(node);
          }
        }
      }
      return;
    }
    for (const child of node.children.slice()) visit(child, dynamic);
  };

  for (const child of root.children.slice()) visit(child, false);

  for (const mesh of collected) {
    if (mesh.parent) mesh.parent.remove(mesh);
  }
  let matteMeshes = 0;
  let mergedGroups = 0;
  for (const bucket of buckets.values()) {
    const mesh = buildMergedMesh(bucket.geos, bucket.material, bucket.cast, bucket.receive);
    if (!mesh) continue;
    root.add(mesh);
    mergedGroups++;
    if (bucket.matte) matteMeshes++;
  }
  const after = countMeshes(root);
  return { before, after, matteMeshes, mergedGroups };
}

/**
 * Compacte les maillages enfants directs d'un groupe mobile (rotation,
 * translation) sans toucher aux sous-groupes : couleurs unies bakees en
 * sommets, autres materiaux fusionnes par matiere.
 */
export function compactGroupMeshes(group) {
  const before = group.children.filter((o) => o.isMesh).length;
  const buckets = new Map();
  const collected = [];
  for (const child of group.children.slice()) {
    if (!canMergeMesh(child)) continue;
    child.updateMatrix();
    if (child.matrix.determinant() < 0) continue;
    const m = child.material;
    const cast = !!child.castShadow;
    const receive = !!child.receiveShadow;
    const plain = isPlainColorMaterial(m);
    const key = plain
      ? bucketKey('v', MATTE_VERTEX_MATERIAL, cast, receive)
      : bucketKey('m', m, cast, receive);
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = { matte: plain, material: plain ? MATTE_VERTEX_MATERIAL : m, cast, receive, geos: [], sources: [] };
      buckets.set(key, bucket);
    }
    const geo = bakeGeometry(child, child.matrix, plain ? m.color : null);
    if (geo) {
      bucket.geos.push(geo);
      bucket.sources.push(child);
      collected.push(child);
    }
  }
  for (const mesh of collected) {
    if (mesh.parent) mesh.parent.remove(mesh);
  }
  let added = 0;
  for (const bucket of buckets.values()) {
    const mesh = buildMergedMesh(bucket.geos, bucket.material, bucket.cast, bucket.receive);
    if (!mesh) continue;
    group.add(mesh);
    added++;
  }
  return { before, after: group.children.filter((o) => o.isMesh).length, added };
}

/* ----------------------- figures animees ----------------------- */

function relativeMatrix(baseInverse, mesh) {
  mesh.updateWorldMatrix(true, false);
  return new THREE.Matrix4().multiplyMatrices(baseInverse, mesh.matrixWorld);
}

/**
 * Compacte une figurine (makeFigure) en gardant ses groupes de parties
 * (body, head, armL, armR, legL, legR) pour la pose et les applaudissements.
 * Avec legsAnimated=false (villageois), les jambes sont bakees dans le corps.
 */
export function compactFigure(fig, { legsAnimated = false } = {}) {
  const parts = fig.userData && fig.userData.parts;
  if (!parts) return { before: countMeshes(fig), after: countMeshes(fig) };
  const before = countMeshes(fig);
  fig.updateWorldMatrix(true, true);

  const bakeList = (meshes, baseInverse, defaultMatrix = null) => {
    const geos = [];
    const sources = [];
    for (const mesh of meshes) {
      if (!mesh || !mesh.isMesh || Array.isArray(mesh.material)) continue;
      if (!isPlainColorMaterial(mesh.material)) continue;
      const matrix = defaultMatrix || relativeMatrix(baseInverse, mesh);
      const geo = bakeGeometry(mesh, matrix, mesh.material.color);
      if (geo) {
        geos.push(geo);
        sources.push(mesh);
      }
    }
    if (!geos.length) return false;
    const merged = buildMergedMesh(geos, MATTE_VERTEX_MATERIAL, false, false);
    if (!merged) return false;
    for (const mesh of sources) {
      if (mesh.parent) mesh.parent.remove(mesh);
    }
    return merged;
  };

  const mergeGroupChildren = (group) => {
    if (!group) return;
    group.updateWorldMatrix(true, true);
    const inv = new THREE.Matrix4().copy(group.matrixWorld).invert();
    const direct = group.children.filter((o) => o.isMesh);
    if (!direct.length) return;
    const merged = bakeList(direct, inv);
    if (merged) group.add(merged);
  };

  // Corps : maillages directs + jambes bakees si elles ne sont jamais posees seules.
  const body = parts.body;
  body.updateWorldMatrix(true, true);
  const invBody = new THREE.Matrix4().copy(body.matrixWorld).invert();
  const bodyMeshes = body.children.filter((o) => o.isMesh);
  const legGroups = [parts.legL, parts.legR].filter(Boolean);
  if (!legsAnimated) {
    for (const leg of legGroups) {
      for (const mesh of leg.children.filter((o) => o.isMesh)) bodyMeshes.push(mesh);
    }
  }
  const bodyMerged = bakeList(bodyMeshes, invBody);
  if (bodyMerged) body.add(bodyMerged);
  if (!legsAnimated) {
    for (const leg of legGroups) {
      if (leg.parent) leg.parent.remove(leg);
    }
  } else {
    for (const leg of legGroups) mergeGroupChildren(leg);
  }

  mergeGroupChildren(parts.head);
  mergeGroupChildren(parts.armL);
  mergeGroupChildren(parts.armR);

  // Extra uniquement sur la racine (lanterne, panier, traîneau, canne…).
  const figInv = new THREE.Matrix4().copy(fig.matrixWorld).invert();
  const rootMeshes = fig.children.filter((o) => o.isMesh);
  if (rootMeshes.length) {
    const rootMerged = bakeList(rootMeshes, figInv);
    if (rootMerged) fig.add(rootMerged);
  }

  return { before, after: countMeshes(fig) };
}

/* ----------------------- halos statiques ----------------------- */

const SPRITE_VS = `
attribute vec2 aCorner; attribute float aSize; attribute vec3 aColor; attribute float aAlpha;
varying vec2 vUv; varying vec3 vColor; varying float vAlpha;
void main() {
  vUv = aCorner + 0.5;
  vColor = aColor;
  vAlpha = aAlpha;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  mv.xy += aCorner * aSize;
  gl_Position = projectionMatrix * mv;
}`;
const SPRITE_FS = `
uniform sampler2D uMap;
varying vec2 vUv; varying vec3 vColor; varying float vAlpha;
void main() {
  vec4 t = texture2D(uMap, vUv);
  gl_FragColor = vec4(vColor * t.rgb, t.a * vAlpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/**
 * Regroupe les Sprite additifs statiques (halos de lampes, fenetres, lune…)
 * en un seul maillage de quads orientes camera, par texture.
 */
export function batchStaticSprites(root) {
  root.updateWorldMatrix(true, true);
  const groups = new Map();
  const removed = [];

  const visit = (node, inheritedDynamic) => {
    const dynamic = inheritedDynamic || isDynamicNode(node);
    if (dynamic) return;
    if (node.isSprite) {
      const m = node.material;
      if (m && m.isSpriteMaterial && m.map && m.transparent && m.blending === THREE.AdditiveBlending) {
        let list = groups.get(m.map.uuid);
        if (!list) {
          list = { map: m.map, sprites: [] };
          groups.set(m.map.uuid, list);
        }
        list.sprites.push(node);
      }
      return;
    }
    for (const child of node.children.slice()) visit(child, dynamic);
  };
  for (const child of root.children.slice()) visit(child, false);

  let mergedCount = 0;
  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const scl = new THREE.Vector3();
  const corners = [-0.5, -0.5, 0.5, -0.5, 0.5, 0.5, -0.5, 0.5];
  for (const list of groups.values()) {
    const sprites = list.sprites.filter((s) => s.parent);
    if (sprites.length < 2) continue;
    const n = sprites.length;
    const positions = new Float32Array(n * 4 * 3);
    const cornerAttr = new Float32Array(n * 4 * 2);
    const sizes = new Float32Array(n * 4);
    const colors = new Float32Array(n * 4 * 3);
    const alphas = new Float32Array(n * 4);
    const index = [];
    for (let i = 0; i < n; i++) {
      const sprite = sprites[i];
      sprite.updateWorldMatrix(true, false);
      sprite.matrixWorld.decompose(pos, quat, scl);
      const size = Math.max(Math.abs(scl.x), Math.abs(scl.y));
      const c = sprite.material.color;
      for (let k = 0; k < 4; k++) {
        const v = i * 4 + k;
        positions[v * 3] = pos.x;
        positions[v * 3 + 1] = pos.y;
        positions[v * 3 + 2] = pos.z;
        cornerAttr[v * 2] = corners[k * 2];
        cornerAttr[v * 2 + 1] = corners[k * 2 + 1];
        sizes[v] = size;
        colors[v * 3] = c.r;
        colors[v * 3 + 1] = c.g;
        colors[v * 3 + 2] = c.b;
        alphas[v] = sprite.material.opacity;
      }
      const o = i * 4;
      index.push(o, o + 1, o + 2, o, o + 2, o + 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('aCorner', new THREE.BufferAttribute(cornerAttr, 2));
    geo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    geo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
    geo.setAttribute('aAlpha', new THREE.BufferAttribute(alphas, 1));
    geo.setIndex(index);
    geo.computeBoundingSphere();
    const mat = new THREE.ShaderMaterial({
      uniforms: { uMap: { value: list.map } },
      vertexShader: SPRITE_VS,
      fragmentShader: SPRITE_FS,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: true,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    root.add(mesh);
    for (const sprite of sprites) {
      if (sprite.parent) sprite.parent.remove(sprite);
      removed.push(sprite);
    }
    mergedCount += sprites.length;
  }
  return { merged: mergedCount, removed };
}
