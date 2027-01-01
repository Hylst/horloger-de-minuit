// @ts-nocheck
// Moteur temporel déterministe à graphe de causalité.
//
// Chaque TemporalEntity possède un curseur local t ∈ [0,1] (fenêtre 23:59:50 → 00:00:00)
// et une fonction PURE  evaluateState(t, causalInputs)  où causalInputs = états courants
// de ses dépendances. Figer / déplacer un objet A modifie donc la courbe future de B
// (et sa ligne fantôme) instantanément.
import * as THREE from 'three';
import { WORLD, clamp } from './Config.js';
import { ChronosBubbleFX, HourglassFX, GhostTrajectories } from './TemporalVisuals.js';

export class TemporalEntity {
  constructor(cfg) {
    this.id = cfg.id;
    this.label = cfg.label || cfg.id;
    this.quarter = cfg.quarter || null;
    this.t = cfg.t0 ?? 0;
    this.t0 = this.t;
    this.prevT = this.t;
    this.dependsOn = cfg.dependsOn || [];
    this.mobile = !!cfg.mobile;
    this.speed = cfg.speed ?? 1;
    this.evaluateState = cfg.evaluateState;
    this.apply = cfg.apply || null;
    this.describe = cfg.describe || null;
    this.anchorMode = cfg.fixedAnchor ? 'fixed' : 'state';
    this.anchor = new THREE.Vector3();
    if (cfg.fixedAnchor) this.anchor.copy(cfg.fixedAnchor);
    this.state = null;
    this.inBubble = false;
    this.anchored = false; // verrouillé par le Sablier d'Ancre
    this.done = false; // quartier résolu : l'état est scellé
    this.causalPulse = 0;
    this.depSig = 0;
    this.sig = 0;
  }
}

export class TemporalCausalityEngine {
  constructor(scene) {
    this.scene = scene;
    this.entities = [];
    this.map = {};
    this.order = [];
    this.time = 0;
    this.flow = 0; // flux effectif (audio) : -1 / 0 / +1
    this.hourglass = null; // { pos, center }
    this.bubbleFX = new ChronosBubbleFX(scene);
    this.hourglassFX = new HourglassFX(scene);
    this.ghosts = new GhostTrajectories(scene);
    this._center = new THREE.Vector3();
  }

  register(entity) {
    this.entities.push(entity);
    this.map[entity.id] = entity;
    this._sort();
    return entity;
  }

  get(id) {
    return this.map[id];
  }

  _sort() {
    const out = [];
    const seen = new Set();
    const visit = (e) => {
      if (seen.has(e.id)) return;
      seen.add(e.id);
      for (const d of e.dependsOn) if (this.map[d]) visit(this.map[d]);
      out.push(e);
    };
    this.entities.forEach(visit);
    this.order = out;
  }

  inputsFor(e) {
    const inputs = e._inputs || (e._inputs = {});
    for (const d of e.dependsOn) inputs[d] = this.map[d] ? this.map[d].state : null;
    return inputs;
  }

  /** Évalue la trajectoire d'une entité à un t arbitraire, avec les entrées causales ACTUELLES. */
  sampleState(e, t) {
    return e.evaluateState(t, this.inputsFor(e));
  }

  evaluateAll(dt = 0) {
    for (const e of this.order) {
      const inputs = this.inputsFor(e);
      let depSig = 0;
      for (const d of e.dependsOn) if (this.map[d]) depSig += this.map[d].sig;
      if (Math.abs(depSig - e.depSig) > 1e-6 && e.state) e.causalPulse = 2.6;
      e.depSig = depSig;
      e.sig = e.t + depSig * 0.37;
      e.state = e.evaluateState(e.t, inputs);
      if (e.anchorMode === 'state' && e.state.pos) e.anchor.set(e.state.pos.x, e.state.pos.y, e.state.pos.z);
      if (e.apply) e.apply(e.state, e, this.map);
      if (e.causalPulse > 0) e.causalPulse = Math.max(0, e.causalPulse - dt);
    }
  }

  placeHourglass(pos) {
    this.hourglassFX.place(pos);
    this.hourglass = { pos: pos.clone(), center: this.hourglassFX.center };
  }

  pickHourglass() {
    this.hourglassFX.remove();
    this.hourglass = null;
  }

  /** F : ramasse si on est tout près, sinon (re)pose à l'endroit courant. Retourne 'placed' | 'picked'. */
  toggleHourglass(feet) {
    if (this.hourglass && this.hourglass.pos.distanceTo(feet) < 2.6) {
      this.pickHourglass();
      return 'picked';
    }
    this.placeHourglass(feet);
    return 'placed';
  }

  /**
   * @param ctx { bubbleActive, dir (-1..1), fine, feet:Vector3, enabled }
   */
  update(dt, ctx) {
    this.time += dt;
    const center = this._center.set(ctx.feet.x, ctx.feet.y + 1.1, ctx.feet.z);
    const R = WORLD.BUBBLE_RADIUS;
    const active = ctx.bubbleActive && ctx.enabled;
    let moving = 0;
    const rate = WORLD.TIME_RATE * (ctx.fine ? WORLD.FINE_MULT : 1);
    for (const e of this.entities) {
      e.inBubble = active && e.anchor.distanceTo(center) <= R;
      e.anchored = !!this.hourglass && e.anchor.distanceTo(this.hourglass.center) <= WORLD.ANCHOR_RADIUS;
      e.prevT = e.t;
      if (e.inBubble && !e.anchored && !e.done && ctx.dir !== 0) {
        e.t = clamp(e.t + ctx.dir * rate * e.speed * dt, 0, 1);
        if (e.t !== e.prevT) moving++;
      }
    }
    this.evaluateAll(dt);
    this.flow = moving > 0 ? Math.sign(ctx.dir) * Math.max(0.4, Math.abs(ctx.dir)) : 0;

    this.bubbleFX.update(dt, this.time, ctx.feet, ctx.dir, active);
    this.hourglassFX.update(dt, this.time);
    this.ghosts.update(this.entities, this, dt, this.time);
  }

  /** Entité (non scellée) la plus proche du centre de la bulle, pour la montre à gousset. */
  nearestInBubble() {
    let best = null;
    let bd = Infinity;
    for (const e of this.entities) {
      if (!e.inBubble) continue;
      const d = e.anchor.distanceTo(this._center);
      if (d < bd) {
        bd = d;
        best = e;
      }
    }
    return best;
  }

  countInBubble() {
    let n = 0;
    for (const e of this.entities) if (e.inBubble) n++;
    return n;
  }

  /** Objets rembobinables a portee, avec un etat lisible independant des couleurs. */
  bubbleEntities() {
    const out = [];
    for (const e of this.entities) {
      if (!e.inBubble || e.done) continue;
      out.push({
        id: e.id,
        label: e.label,
        state: e.describe && e.state ? e.describe(e.state) : '',
        anchored: !!e.anchored,
      });
    }
    return out;
  }
}
