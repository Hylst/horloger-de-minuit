// @ts-nocheck
import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { stdMat, glowMat, brassMat } from "./Procedural.js";
import { makeFigure, poseFigure } from "./Characters.js";
import {
  batchStaticSprites,
  compactFigure,
  compactGroupMeshes,
  isMatteMaterial,
  markDynamic,
  mergeStaticWorld,
} from "./merge.js";

function countMeshes(root) {
  let n = 0;
  root.traverse((o) => {
    if (o.isMesh) n++;
  });
  return n;
}

function boxMesh(material, x = 0, cast = false, receive = false) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), material);
  m.position.x = x;
  m.castShadow = cast;
  m.receiveShadow = receive;
  return m;
}

describe("fusion statique", () => {
  it("reconnait les materiaux mats fusionnables", () => {
    expect(isMatteMaterial(stdMat(0xb08a5a))).toBe(true);
    expect(isMatteMaterial(stdMat(0xf1f6ff, { roughness: 0.95 }))).toBe(true);
    expect(isMatteMaterial(glowMat(0xffaa44, 2.1))).toBe(false);
    expect(isMatteMaterial(brassMat())).toBe(false);
    const mapped = new THREE.MeshStandardMaterial({ map: new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1) });
    expect(isMatteMaterial(mapped)).toBe(false);
    const glass = new THREE.MeshStandardMaterial({ transparent: true, opacity: 0.3 });
    expect(isMatteMaterial(glass)).toBe(false);
    const double = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide });
    expect(isMatteMaterial(double)).toBe(false);
    expect(isMatteMaterial(new THREE.MeshBasicMaterial())).toBe(false);
  });

  it("fusionne les maillages statiques par materiau et par ombre sans toucher aux dynamiques", () => {
    const root = new THREE.Group();
    const wall = stdMat(0xb08a5a);
    const roof = stdMat(0x6b3a2a);
    const glow = glowMat(0xffaa44, 2.1);
    root.add(boxMesh(wall, 0, true, true), boxMesh(roof, 2, true, true), boxMesh(wall, 4, true, true));
    root.add(boxMesh(glow, 6, false, false), boxMesh(glow, 8, false, false));
    const dynamic = new THREE.Group();
    markDynamic(dynamic);
    const moving = boxMesh(wall, 10, true, false);
    dynamic.add(moving);
    root.add(dynamic);

    const stats = mergeStaticWorld(root);
    expect(stats.before).toBeGreaterThan(stats.after);
    expect(stats.matteMeshes).toBe(1);

    const meshes = [];
    root.traverse((o) => {
      if (o.isMesh) meshes.push(o);
    });
    // 1 matiere vertex-color (3 boites) + 1 lueur fusionnee (2 boites) + 1 maillage dynamique
    expect(meshes.length).toBe(3);
    const vertex = meshes.find((m) => m.material.vertexColors === true);
    expect(vertex).toBeTruthy();
    expect(vertex.geometry.attributes.position.count).toBe(3 * 36);
    expect(vertex.geometry.attributes.color.count).toBe(3 * 36);
    expect(vertex.castShadow).toBe(true);
    expect(vertex.receiveShadow).toBe(true);
    const glowing = meshes.find((m) => m.material === glow);
    expect(glowing.geometry.attributes.position.count).toBe(2 * 36);
    // le maillage dynamique reste en place, avec ses ombres coupees pour la shadow map statique
    expect(moving.parent).toBe(dynamic);
    expect(moving.castShadow).toBe(false);
  });

  it("separe les porteurs d'ombre des autres", () => {
    const root = new THREE.Group();
    const mat = stdMat(0x123456);
    root.add(boxMesh(mat, 0, true, true), boxMesh(mat, 2, false, false));
    mergeStaticWorld(root);
    const meshes = [];
    root.traverse((o) => {
      if (o.isMesh) meshes.push(o);
    });
    expect(meshes.length).toBe(2);
    expect(meshes.filter((m) => m.castShadow).length).toBe(1);
    expect(meshes.filter((m) => !m.castShadow).length).toBe(1);
    expect(meshes.every((m) => m.material.vertexColors === true)).toBe(true);
  });

  it("regroupe les halos statiques en un seul maillage et laisse les dynamiques", () => {
    const root = new THREE.Group();
    const map = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
    map.needsUpdate = true;
    const makeSprite = (x, color) => {
      const s = new THREE.Sprite(
        new THREE.SpriteMaterial({ map, color, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false })
      );
      s.position.set(x, 1, 0);
      s.scale.set(3, 3, 1);
      return s;
    };
    const a = makeSprite(0, 0xffaa44);
    const b = makeSprite(2, 0x88aaff);
    root.add(a, b);
    const dyn = new THREE.Group();
    markDynamic(dyn);
    const moving = makeSprite(4, 0xffffff);
    dyn.add(moving);
    root.add(dyn);

    const stats = batchStaticSprites(root);
    expect(stats.merged).toBe(2);
    expect(a.parent).toBeNull();
    expect(b.parent).toBeNull();
    expect(moving.parent).toBe(dyn);
    const batch = root.children.find((o) => o.isMesh);
    expect(batch).toBeTruthy();
    expect(batch.material.isShaderMaterial).toBe(true);
    expect(batch.material.uniforms.uMap.value).toBe(map);
    // 2 quads = 8 sommets, 12 indices
    expect(batch.geometry.attributes.position.count).toBe(8);
    expect(batch.geometry.index.count).toBe(12);
  });
});

describe("compaction des figures et groupes dynamiques", () => {
  it("compacte une figurine animee sans casser ses parties", () => {
    const fig = makeFigure({ coat: 0x8a3a2a, hat: "tophat", hatColor: 0x1a1a2a, scarf: 0xf2c14e });
    poseFigure(fig, { lArm: [-1, -0.2], rArm: [-1, 0.2], lLeg: 0.4, rLeg: -0.3, lift: 0.04, roll: 0.1 });
    const before = countMeshes(fig);
    expect(before).toBeGreaterThan(12);
    const stats = compactFigure(fig, { legsAnimated: false });
    expect(stats.before).toBe(before);
    // corps + jambes fusionnes, tete, deux bras
    expect(countMeshes(fig)).toBe(4);
    const parts = fig.userData.parts;
    expect(parts.head.parent).toBe(parts.body);
    expect(parts.armL.parent).toBe(parts.body);
    expect(parts.armR.parent).toBe(parts.body);
    expect(parts.legL.parent).toBeNull();
    expect(parts.legR.parent).toBeNull();
    // la pose reste applicable sans erreur
    expect(() => poseFigure(fig, { lArm: [0, 0.1], rArm: [0, -0.1], lLeg: 0, rLeg: 0 })).not.toThrow();
    const merged = parts.body.children.filter((o) => o.isMesh);
    expect(merged.length).toBe(1);
    expect(merged[0].geometry.attributes.color).toBeTruthy();
  });

  it("garde les jambes separees pour un personnage dont la course change", () => {
    const fig = makeFigure({ coat: 0x3a5a8a, hat: "cap", hatColor: 0x8a2a2a, scarf: 0xc83a3a });
    compactFigure(fig, { legsAnimated: true });
    const parts = fig.userData.parts;
    expect(countMeshes(fig)).toBe(6);
    expect(parts.legL.parent).toBe(parts.body);
    expect(parts.legR.parent).toBe(parts.body);
  });

  it("fusionne les maillages directs d'un groupe mobile par matiere", () => {
    const group = new THREE.Group();
    const a = boxMesh(stdMat(0xff0000), 1);
    const b = boxMesh(stdMat(0x00ff00), 3);
    const glow = glowMat(0xffaa44, 2);
    const c = boxMesh(glow, 5);
    const d = boxMesh(glow, 7);
    const inner = new THREE.Group();
    inner.position.x = 9;
    const kept = boxMesh(stdMat(0x123456), 0);
    inner.add(kept);
    group.add(a, b, c, d, inner);
    const stats = compactGroupMeshes(group);
    expect(stats.before).toBe(4);
    expect(stats.after).toBe(2);
    const meshes = group.children.filter((o) => o.isMesh);
    expect(meshes.length).toBe(2);
    expect(meshes.some((m) => m.material === glow)).toBe(true);
    expect(meshes.some((m) => m.material.vertexColors === true)).toBe(true);
    // le sous-groupe n'est pas touche
    expect(inner.children).toContain(kept);
  });
});
