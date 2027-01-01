// @ts-nocheck
// GameEngine : boucle principale (deltaTime borné), machine à états, entrées, caméra diorama,
// post-traitement Tilt-Shift, orchestration des énigmes, cinématiques et séquence de minuit.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { GameState, WORLD, clamp, damp, dampAngle, hintReady, hintWaitSeconds, lerp, smoothstep } from './Config.js';
import { TemporalCausalityEngine } from './TemporalCausalityEngine.js';
import { VillageDioramaBuilder, TITLE_LAMP } from './VillageDioramaBuilder.js';
import { ClockmakerAvatar } from './ClockmakerAvatar.js';
import { ProceduralAudioSynth } from './ProceduralAudioSynth.js';
import { UIManager } from './UIManager.js';
import { pointScale } from './Particles.js';
import { clearProgress, readSave, updateSettings as patchSaveSettings, withSolved, writeSave } from './storage.js';
import { QUALITY_PRESETS, AUTO_WARMUP_MS, createAutoState, feedAutoQuality, resolveQuality } from './quality.js';

/* ---------- Tilt-Shift + étalonnage chaleureux + vignettage ---------- */
const TiltShiftShader = {
  uniforms: {
    tDiffuse: { value: null },
    uResolution: { value: new THREE.Vector2(1, 1) },
    uFocus: { value: 0.5 },
    uBlur: { value: 1 },
    uTime: { value: 0 },
    uVignette: { value: 0.6 },
    uSat: { value: 1.16 },
    uWarm: { value: 0.07 },
    uFade: { value: 1 },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform vec2 uResolution; uniform float uFocus; uniform float uBlur; uniform float uTime;
    uniform float uVignette; uniform float uSat; uniform float uWarm; uniform float uFade;
    varying vec2 vUv;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main(){
      float d = abs(vUv.y - uFocus);
      float amt = smoothstep(0.14, 0.52, d);
      float radius = amt * uBlur * 11.0 * (uResolution.y / 1080.0);
      vec2 px = 1.0 / uResolution;
      vec3 col = texture2D(tDiffuse, vUv).rgb;
      if (radius > 0.35) {
        vec3 acc = col; float ws = 1.0;
        for (int i = 0; i < 8; i++) {
          float fi = float(i);
          float r = sqrt((fi + 0.5) / 8.0);
          float a = fi * 2.39996;
          acc += texture2D(tDiffuse, vUv + vec2(cos(a), sin(a)) * r * radius * px).rgb;
          ws += 1.0;
        }
        col = acc / ws;
      }
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(luma), col, uSat);
      vec3 shadowTint = vec3(0.94, 0.98, 1.08);
      vec3 hiTint = vec3(1.08, 1.0, 0.9);
      col *= mix(shadowTint, mix(vec3(1.0), hiTint, uWarm * 5.0), smoothstep(0.05, 0.9, luma));
      vec2 q = (vUv - 0.5) * vec2(1.05, 0.95);
      float v = smoothstep(0.38, 0.98, length(q));
      col *= 1.0 - v * uVignette;
      col *= 1.0 - smoothstep(0.34, 0.5, d) * 0.22; // haut et bas de l'écran assombris, flous
      col += (hash(gl_FragCoord.xy + uTime) - 0.5) * 0.012;
      gl_FragColor = vec4(col * uFade, 1.0);
    }`,
};

const ORD = ['premier', 'deuxième', 'troisième', 'quatrième'];
const CENTER_NARRATION = [
  "Quatre verrous de glace retiennent l'aiguille, une minute avant le jour nouveau…",
  "Un verrou s'est brisé. Trois quartiers murmurent encore…",
  "Deux verrous ont cédé. Le balancier semble plus attentif…",
  "Un seul verrou résiste. L'aiguille frémit sous le givre…",
  "Les quatre sceaux sont brisés. L'horloge n'attend plus qu'une main sur son mécanisme…",
];

export class GameEngine {
  constructor(container) {
    this.container = container;
    this.reducedMotion = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    container.dataset.reducedMotion = this.reducedMotion ? 'true' : 'false';
    this.state = GameState.TITLE_MACRO;
    this.time = 0;
    this.running = false;
    this.keys = new Set();
    this.shift = false;
    this.mouse = { bubble: false, startX: 0, offset: 0, orbit: false, lastX: 0, lastY: 0, click: null };
    this.touch = { bubble: false, dir: 0 };
    this.startToastTimer = 0;
    this.cam = { yaw: 0.0, pitch: 0.8, dist: 64, tYaw: 0.0, tPitch: 0.8, tDist: 64 };
    this.camTarget = new THREE.Vector3(0, 2, 0);
    this.camPos = new THREE.Vector3();
    this.intro = 0; // 0 titre → 1 jeu
    this.focusW = 0;
    this.focusPos = new THREE.Vector3();
    this.focusDist = 30;
    this.cut = null;
    this.solvedFlags = [false, false, false, false];
    this.stuck = { north: 0, east: 0, south: 0, west: 0 };
    this.hintStage = { north: 0, east: 0, south: 0, west: 0 };
    this.narrQuarter = null;
    this.narrTimer = 0;
    this.prevBubble = false;
    this.promptOn = false;
    this.finaleCinematic = 0;
    this.save = readSave();
    this.restored = false;
    this.blurScale = 1;
    this.tiltBlur = this.save.settings.tiltBlur !== false;
    this.qualitySetting = this.save.settings.quality;
    this.usePost = true;
    this.autoState = null;
    this.perf = { fps: 0, frameMs: 0, drawCalls: 0, triangles: 0 };
    this.lastQuarterId = null;
    this._desired = new THREE.Vector3();
    this._gamePos = new THREE.Vector3();
    this._titlePos = new THREE.Vector3();
    this._titleTgt = new THREE.Vector3();
    this._size = new THREE.Vector2();
    this._v = new THREE.Vector3();
    this._ray = new THREE.Raycaster();
    this._ndc = new THREE.Vector2();
    this._plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this.init();
  }

  /* ============================ INIT ============================ */
  init() {
    this.save = readSave();
    const host = this.container;
    host.classList.add('hm-root');
    const canvas = document.createElement('canvas');
    canvas.className = 'hm-canvas';
    canvas.tabIndex = 0;
    host.appendChild(canvas);
    this.canvas = canvas;

    const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, 1.75);
    renderer.setPixelRatio(this.pixelRatio);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.info.autoReset = false;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.setClearColor(0x03050f, 1);
    this.renderer = renderer;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(32, 1, 0.5, 1200);
    this.camera.position.set(0, 20, 40);

    // modules
    this.audio = new ProceduralAudioSynth();
    this.audio.setVolumes(this.save.settings.music, this.save.settings.sfx, this.save.settings.muted);
    this.audio.setProgress(this.save.solved.length);
    this.temporal = new TemporalCausalityEngine(this.scene);
    this.hooks = this.makeHooks();
    this.world = new VillageDioramaBuilder(this.scene, this.temporal, this.hooks);
    this.avatar = new ClockmakerAvatar(this.scene, this.world);
    this.avatar.onStep = () => this.audio.footstep();
    this.ui = new UIManager(host, {
      onStart: () => this.start(false),
      onStartFree: () => this.start(true),
      onHint: () => this.requestHint(),
      onMute: () => this.toggleMute(),
      onSettings: (patch) => this.applySettings(patch),
      onSettingsToggle: (open) => {
        if (open) {
          this.keys.clear();
          this.mouse.bubble = false;
          this.mouse.orbit = false;
          this.touch.bubble = false;
          this.touch.dir = 0;
          this.ui.setTouchBubble(false);
        } else {
          this.canvas.focus({ preventScroll: true });
        }
      },
      onCamera: (action) => this.touchCamera(action),
      onReplay: () => {
        this.save = clearProgress(this.save);
        writeSave(this.save);
        window.location.reload();
      },
      onTouchBubble: (on) => {
        if (!this.canUsePowers()) {
          this.touch.bubble = false;
          this.ui.setTouchBubble(false);
          return;
        }
        this.touch.bubble = !!on;
      },
      onTouchDir: (dir) => {
        this.touch.dir = dir;
      },
      onTouchHourglass: () => this.useHourglass(),
      onTouchAction: () => this.tryActivate(),
    });

    // post-traitement
    const size = new THREE.Vector2();
    renderer.getDrawingBufferSize(size);
    const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: QUALITY_PRESETS.high.msaaSamples });
    const composer = new EffectComposer(renderer, rt);
    composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), 0.5, 0.65, 1.0);
    composer.addPass(this.bloom);
    this.tilt = new ShaderPass(TiltShiftShader);
    composer.addPass(this.tilt);
    composer.addPass(new OutputPass());
    this.composer = composer;
    this.ui.setSettings(this.save.settings);
    this.ui.setFreeModeAvailable(this.save.finished);
    this.applyQuality(this.save.settings.quality, false);

    this.onResize = this.onResize.bind(this);
    window.addEventListener('resize', this.onResize);
    this.bindInput();
    this.onResize();
    this.world.tower.setConsoleReady(false);
    this.running = true;
    this.last = performance.now();
    this.loop = this.loop.bind(this);
    this.raf = requestAnimationFrame(this.loop);
  }

  makeHooks() {
    return {
      chime: (i) => this.audio.chime(i),
      splash: () => this.audio.sealShatter(),
      bell: (i) => this.audio.carillon(i),
      bellRev: (i) => this.audio.carillonReverse(i),
      discord: () => this.audio.discord(),
      msg: (t) => this.ui.toast(t, 3800),
      towerBell: (n) => this.ui.finaleCount(n),
      sleigh: () => {
        this.audio.sleighBells(9);
        this.ui.toast('Là-haut, un traîneau traverse la nuit étoilée…', 5000);
      },
      finaleDone: () => {
        this.save = { ...this.save, finished: true };
        writeSave(this.save);
        this.ui.setFreeModeAvailable(true);
        this.ui.finaleEnd();
        this.audio.celebration();
      },
    };
  }

  onResize() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.renderer.setPixelRatio(this.pixelRatio);
    this.renderer.setSize(w, h, false);
    if (this.quality && this.quality.post) {
      this.composer.setPixelRatio(this.pixelRatio);
      this.composer.setSize(w, h);
    }
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    const size = this._size || (this._size = new THREE.Vector2());
    this.renderer.getDrawingBufferSize(size);
    pointScale.value = size.y / (2 * Math.tan((this.camera.fov * Math.PI) / 360));
    this.tilt.uniforms.uResolution.value.set(size.x, size.y);
    this.world.skyU.uDpr.value = this.pixelRatio;
    this.bloom.resolution.set(size.x / 2, size.y / 2);
  }

  /* ============================ ENTRÉES ============================ */
  bindInput() {
    this.onKeyDown = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      const code = e.code || k;
      // Panneau de reglages ouvert : le clavier reste au service des curseurs,
      // de la fermeture par Echap et de la navigation, pas du jeu.
      if (this.ui.settingsOpen) {
        if (k === 'Escape') {
          e.preventDefault();
          this.ui.toggleSettings(false);
        }
        return;
      }
      const target = e.target;
      const tag = target && target.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      this.shift = e.shiftKey;
      if (k === ' ' || k.startsWith('Arrow')) e.preventDefault();
      this.keys.add(k);
      this.keys.add(code);
      if (e.repeat) return;
      if (this.state === GameState.TITLE_MACRO) {
        if (k === 'Enter') this.start(false);
        return;
      }
      if (k === 'f') this.useHourglass();
      else if (k === 'e') this.tryActivate();
      else if (k === 'h') this.ui.toggleHelp();
      else if (k === 'm') this.toggleMute();
    };
    this.onKeyUp = (e) => {
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      this.shift = e.shiftKey;
      this.keys.delete(k);
      if (e.code) this.keys.delete(e.code);
    };
    this.onBlur = () => {
      this.keys.clear();
      this.mouse.bubble = false;
      this.mouse.orbit = false;
      this.touch.bubble = false;
      this.touch.dir = 0;
      this.ui.setTouchBubble(false);
    };
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);

    const c = this.canvas;
    this.onContext = (e) => e.preventDefault();
    this.onPointerDown = (e) => {
      c.focus({ preventScroll: true });
      if (this.state === GameState.TITLE_MACRO || this.ui.settingsOpen) return;
      try {
        c.setPointerCapture(e.pointerId);
      } catch (err) {
        void err;
      }
      const m = this.mouse;
      m.lastX = e.clientX;
      m.lastY = e.clientY;
      if (e.button === 2) {
        m.orbit = true;
      } else if (e.button === 1) {
        e.preventDefault();
        this.useHourglass();
      } else if (e.button === 0) {
        if (this.canUsePowers() && this.hitAvatar(e)) {
          m.bubble = true;
          m.startX = e.clientX;
          m.offset = 0;
        } else {
          m.click = { x: e.clientX, y: e.clientY, t: performance.now() };
        }
      }
    };
    this.onPointerMove = (e) => {
      const m = this.mouse;
      if (m.orbit) {
        this.cam.tYaw -= (e.clientX - m.lastX) * 0.0062;
        this.cam.tPitch = clamp(this.cam.tPitch + (e.clientY - m.lastY) * 0.0045, 0.22, 1.35);
      }
      if (m.bubble) {
        const raw = (e.clientX - m.startX) / 110;
        const a = Math.abs(raw);
        m.offset = a < 0.12 ? 0 : Math.sign(raw) * Math.min(1, (a - 0.12) / 0.88);
      }
      m.lastX = e.clientX;
      m.lastY = e.clientY;
    };
    this.onPointerUp = (e) => {
      const m = this.mouse;
      if (e.button === 2) m.orbit = false;
      if (e.button === 0) {
        if (m.bubble) {
          m.bubble = false;
          m.offset = 0;
        } else if (m.click && this.state !== GameState.TITLE_MACRO) {
          const dx = e.clientX - m.click.x;
          const dy = e.clientY - m.click.y;
          if (Math.hypot(dx, dy) < 7 && performance.now() - m.click.t < 600) this.clickMove(e);
        }
        m.click = null;
      }
    };
    this.onWheel = (e) => {
      e.preventDefault();
      if (this.state === GameState.TITLE_MACRO || this.ui.settingsOpen) return;
      this.cam.tDist = clamp(this.cam.tDist * Math.exp(e.deltaY * 0.0012), 7, 72);
    };
    c.addEventListener('contextmenu', this.onContext);
    c.addEventListener('pointerdown', this.onPointerDown);
    c.addEventListener('pointermove', this.onPointerMove);
    c.addEventListener('pointerup', this.onPointerUp);
    c.addEventListener('pointercancel', this.onPointerUp);
    c.addEventListener('wheel', this.onWheel, { passive: false });
    c.addEventListener('auxclick', (e) => e.preventDefault());
  }

  setNdc(e) {
    const r = this.canvas.getBoundingClientRect();
    this._ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this._ray.setFromCamera(this._ndc, this.camera);
  }

  hitAvatar(e) {
    this.setNdc(e);
    return this._ray.intersectObject(this.avatar.group, true).length > 0;
  }

  clickMove(e) {
    if (this.state === GameState.PUZZLE_SOLVED_CUTSCENE || this.ui.settingsOpen) return;
    this.setNdc(e);
    const p = this._ray.ray.intersectPlane(this._plane, this._v);
    if (p) this.avatar.setTarget(p);
  }

  canUsePowers() {
    return this.state === GameState.PLAYING;
  }

  /* ============================ ACTIONS ============================ */
  async start(free = false) {
    if (this.state !== GameState.TITLE_MACRO) return;
    try {
      await this.audio.init();
    } catch (e) {
      void e;
    }
    this.state = GameState.PLAYING;
    this.touch.bubble = false;
    this.touch.dir = 0;
    this.ui.setTouchBubble(false);
    this.ui.hideTitle();
    this.canvas.focus({ preventScroll: true });
    this.cam.tDist = 66;
    if (!this.restored) {
      this.restored = true;
      const ids = free ? ['north', 'east', 'south', 'west'] : this.save.solved;
      if (ids.length) this.restoreSolved(ids);
      if (free) this.ui.toast('Minuit libre : le village danse déjà, flâne où tu veux.', 6000);
      else if (ids.length) {
        const n = ids.length;
        this.ui.toast(`Reprise : ${n} sceau${n > 1 ? 'x' : ''} déjà brisé${n > 1 ? 's' : ''}.`, 6000);
      }
    }
    clearTimeout(this.startToastTimer);
    this.startToastTimer = setTimeout(() => {
      if (this.state === GameState.PLAYING) {
        const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
        this.ui.toast(
          coarse
            ? "Active la Bulle, puis maintiens ◀ ou ▶ pour rembobiner ou avancer l'instant."
            : "Maintiens ESPACE ou active la Bulle : D avance l'instant, Q le rembobine.",
          7500
        );
      }
    }, 3200);
  }

  toggleMute() {
    this.applySettings({ muted: !this.save.settings.muted });
  }

  applySettings(patch) {
    const beforeQuality = this.save.settings.quality;
    this.save = patchSaveSettings(this.save, patch);
    writeSave(this.save);
    this.audio.setVolumes(this.save.settings.music, this.save.settings.sfx, this.save.settings.muted);
    this.ui.setSettings(this.save.settings);
    this.tiltBlur = this.save.settings.tiltBlur !== false;
    if (this.save.settings.quality !== beforeQuality) this.applyQuality(this.save.settings.quality);
  }

  applyQuality(quality, resize = true) {
    const nav = typeof navigator !== 'undefined' ? navigator : {};
    const connection = nav.connection || {};
    let coarsePointer = false;
    try {
      coarsePointer = typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    } catch (e) {
      void e;
    }
    const preset = resolveQuality(quality, {
      hardwareConcurrency: nav.hardwareConcurrency,
      deviceMemory: nav.deviceMemory,
      saveData: connection.saveData,
      coarsePointer,
    });
    this.qualitySetting = quality;
    this.autoState = quality === 'auto' ? createAutoState(preset.mode, AUTO_WARMUP_MS) : null;
    this.applyPreset(preset, resize);
  }

  /** Applique un preset resolu (qualite choisie ou repli adaptatif du mode Auto). */
  applyPreset(preset, resize = true) {
    const prev = this.quality;
    const shadowChanged = !prev || prev.shadows !== preset.shadows;
    this.quality = preset;
    this.usePost = !!preset.post;
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, preset.pixelRatioCap);
    this.blurScale = preset.blurScale;
    if (this.renderer) {
      this.renderer.shadowMap.enabled = !!preset.shadows;
      this.renderer.shadowMap.autoUpdate = false;
      if (preset.shadows) this.renderer.shadowMap.needsUpdate = true;
    }
    if (this.bloom) this.bloom.enabled = !!preset.bloom;
    if (this.tilt) this.tilt.enabled = !!preset.tilt;
    if (shadowChanged && this.scene) {
      // Les programmes dependent de l'activation des ombres : forcer leur
      // recompilation pour que le changement de qualite a chaud soit effectif.
      this.scene.traverse((o) => {
        if (!o.material) return;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) {
          if (m) m.needsUpdate = true;
        }
      });
    }
    if (resize) this.onResize();
  }

  restoreSolved(ids) {
    const order = ['north', 'east', 'south', 'west'];
    order.forEach((id, idx) => {
      if (!ids.includes(id)) return;
      const q = this.world.quarters[idx];
      if (q && q.restoreSolved) q.restoreSolved();
      this.solvedFlags[idx] = true;
      this.world.tower.breakSeal(idx, true);
    });
    const count = this.solvedFlags.filter(Boolean).length;
    this.audio.setProgress(count);
    if (this.allSolved()) this.world.tower.setConsoleReady(true);
  }

  touchCamera(action) {
    if (this.state === GameState.TITLE_MACRO) return;
    if (action === 'left') this.cam.tYaw += 0.35;
    else if (action === 'right') this.cam.tYaw -= 0.35;
    else if (action === 'in') this.cam.tDist = clamp(this.cam.tDist * 0.85, 7, 72);
    else if (action === 'out') this.cam.tDist = clamp(this.cam.tDist * 1.18, 7, 72);
    this.finaleCinematic = 0;
  }

  useHourglass() {
    if (!this.canUsePowers()) return;
    const r = this.temporal.toggleHourglass(this.avatar.pos);
    this.audio.hourglass(r === 'placed');
    this.ui.toast(r === 'placed' ? "Sablier d'Ancre posé : il retient l'instant autour de lui" : 'Sablier repris', 2600);
  }

  allSolved() {
    return this.solvedFlags.every(Boolean);
  }

  nearConsole() {
    const c = this.world.tower.consolePos;
    return Math.hypot(this.avatar.pos.x - c.x, this.avatar.pos.z - c.z) < 2.6 && this.avatar.pos.y > 0.5;
  }

  tryActivate() {
    if (this.state !== GameState.PLAYING) return;
    if (this.allSolved() && this.nearConsole()) this.startFinale();
  }

  startFinale() {
    this.state = GameState.MIDNIGHT_FINALE;
    this.touch.bubble = false;
    this.touch.dir = 0;
    this.ui.setTouchBubble(false);
    this.temporal.pickHourglass();
    this.ui.setPrompt(null);
    this.ui.setNarration(null);
    this.ui.finaleStart();
    this.world.startFinale();
    this.world.finale.gap = this.audio.finaleBells(12);
    this.finaleCinematic = 22;
    this.cam.tDist = 40;
    this.cam.tPitch = 0.62;
    this.avatar.setTarget(null);
  }

  requestHint() {
    if (this.state !== GameState.PLAYING) return;
    const q = this.currentQuarter();
    if (!q || q.solved) {
      this.ui.showHint("Approche-toi d'une scène figée : le Temps ne murmure qu'à ceux qui écoutent de près.", 6500);
      return;
    }
    const st = this.hintStage[q.id] ?? 0;
    if (hintReady(st, this.stuck[q.id])) {
      this.ui.showHint(q.hints[Math.min(st, q.hints.length - 1)], 13000);
      this.hintStage[q.id] = Math.min(q.hints.length - 1, st + 1);
      this.stuck[q.id] = 0;
      this.audio.chime(2);
    } else {
      const wait = hintWaitSeconds(st, this.stuck[q.id]);
      this.ui.showHint(`Le Temps se tait encore… observe ${wait} s de plus.`, 4500);
    }
  }

  currentQuarter() {
    const p = this.avatar.pos;
    if (Math.hypot(p.x, p.z) < 7.5) return null;
    return this.world.quarterAt(p);
  }

  /* ============================ ÉNIGMES ============================ */
  onQuarterSolved(q, idx) {
    q.announced = true;
    this.solvedFlags[idx] = true;
    this.save = withSolved(this.save, q.id);
    writeSave(this.save);
    this.audio.setProgress(this.save.solved.length);
    const count = this.solvedFlags.filter(Boolean).length;
    this.state = GameState.PUZZLE_SOLVED_CUTSCENE;
    this.mouse.bubble = false;
    this.touch.bubble = false;
    this.touch.dir = 0;
    this.ui.setTouchBubble(false);
    this.temporal.pickHourglass();
    this.avatar.setTarget(null);
    this.ui.setNarration(null);
    this.ui.cutscene(true, `Le ${ORD[count - 1]} sceau se brise`);
    this.audio.validation();
    this.cut = { t: 0, phase: 0, idx, q, count, endAt: 0 };
    this.focusPos.copy(q.sealSource);
    this.focusDist = 26;
  }

  updateCutscene(dt) {
    const c = this.cut;
    if (!c) return;
    c.t += dt;
    const tower = this.world.tower;
    if (c.phase === 0) {
      this.focusPos.lerp(c.q.sealSource, 0.1);
      if (c.t > 1.5) {
        c.phase = 1;
        tower.launchBeam(c.idx, c.q.sealSource, () => {
          tower.breakSeal(c.idx);
          this.audio.sealShatter();
          c.phase = 2;
          c.t = 0;
        });
      }
    } else if (c.phase === 1) {
      const hp = tower.beamHeadPosition();
      if (hp) this.focusPos.lerp(hp, 0.12);
    } else if (c.phase === 2) {
      this.focusPos.lerp(tower.seals[c.idx].home, 0.1);
      if (c.t > 2.2) {
        c.phase = 3;
        this.ui.cutscene(false);
        this.state = GameState.PLAYING;
        this.cut = null;
        if (this.allSolved()) {
          tower.setConsoleReady(true);
          this.ui.toast("Les quatre sceaux sont brisés. Monte les marches de l'Horloge.", 6000);
        }
      }
    }
  }

  /* ============================ BOUCLE ============================ */
  loop(now) {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.loop);
    const rawMs = Math.max(0, now - this.last);
    const dt = clamp(rawMs / 1000, 0, 1 / 20); // deltaTime borné
    this.last = now;
    this.update(dt);
    this.processAuto(rawMs);
    this.renderFrame();
    const perf = this.perf;
    perf.frameMs = perf.frameMs > 0 ? perf.frameMs * 0.9 + rawMs * 0.1 : rawMs;
    perf.fps = perf.frameMs > 0 ? 1000 / perf.frameMs : 0;
  }

  /** Adaptation du mode Auto : deux fenetres lentes consecutives -> Basse. */
  processAuto(frameMs) {
    if (!this.autoState) return;
    const result = feedAutoQuality(this.autoState, frameMs);
    this.autoState = result.state;
    if (result.downgraded) {
      const mode = result.state.mode;
      this.applyPreset({ mode, ...QUALITY_PRESETS[mode] }, true);
    }
  }

  renderFrame() {
    const info = this.renderer.info;
    info.reset();
    if (this.usePost) {
      this.composer.render();
    } else {
      this.renderer.setRenderTarget(null);
      this.renderer.render(this.scene, this.camera);
    }
    this.perf.drawCalls = info.render.calls;
    this.perf.triangles = info.render.triangles;
  }

  update(dt) {
    this.time += dt;
    const t = this.time;
    const playing = this.state === GameState.PLAYING;
    const finale = this.state === GameState.MIDNIGHT_FINALE;
    const blocked = !!this.ui.settingsOpen;
    const cam = this.cam;
    const keys = this.keys;
    const key = (k) => keys.has(k);

    // ---- entrées ----
    if ((!playing || blocked) && this.touch.bubble) {
      this.touch.bubble = false;
      this.ui.setTouchBubble(false);
    }
    const wantBubble = !blocked && (key(' ') || this.mouse.bubble || this.touch.bubble) && playing;
    let dir = 0;
    if (wantBubble) {
      if (key('d') || key('ArrowRight')) dir += 1;
      if (key('q') || key('ArrowLeft')) dir -= 1;
      if (this.mouse.bubble) dir += this.mouse.offset;
      dir += this.touch.dir;
      dir = clamp(dir, -1, 1);
    }
    let fwd = 0;
    let str = 0;
    if ((playing || finale) && !blocked) {
      // Deplacements physiques ZQSD / WASD : les codes de touche marchent sur
      // les deux dispositions sans conflit avec la rotation de camera.
      if (key('KeyW') || key('ArrowUp')) fwd += 1;
      if (key('KeyS') || key('ArrowDown')) fwd -= 1;
      if (!wantBubble) {
        if (key('KeyD') || key('ArrowRight')) str += 1;
        if (key('KeyA') || key('ArrowLeft')) str -= 1;
      }
    }
    // rotation orbitale au clavier : A/E sur AZERTY, Q/E sur QWERTY
    const eReserved = playing && this.allSolved() && this.nearConsole();
    const camLeft = !blocked && !wantBubble && key('KeyQ');
    const camRight = !blocked && !wantBubble && key('KeyE') && !eReserved;
    if (camLeft) cam.tYaw -= 1.7 * dt;
    if (camRight) cam.tYaw += 1.7 * dt;
    if (camLeft || camRight || this.mouse.orbit) this.finaleCinematic = 0;
    const fx = -Math.sin(cam.yaw);
    const fz = -Math.cos(cam.yaw);
    const rx = Math.cos(cam.yaw);
    const rz = -Math.sin(cam.yaw);
    const mx = fx * fwd + rx * str;
    const mz = fz * fwd + rz * str;

    // ---- avatar ----
    this.avatar.update(dt, t, {
      mx,
      mz,
      speedMul: 1,
      cast: wantBubble,
      flow: wantBubble ? this.temporal.flow || dir * 0.3 : 0,
      enabled: (playing || finale) && !blocked,
    });

    // ---- moteur temporel ----
    this.temporal.update(dt, { bubbleActive: wantBubble, dir, fine: this.shift, feet: this.avatar.pos, enabled: playing && !blocked });
    if (wantBubble !== this.prevBubble) {
      this.prevBubble = wantBubble;
      wantBubble ? this.audio.bubbleOpen() : this.audio.bubbleClose();
    }

    // ---- monde ----
    this.world.update(dt, t, { flow: this.temporal.flow });

    // ---- énigmes ----
    if (playing) {
      this.world.quarters.forEach((q, i) => {
        if (q.solved && !q.announced) this.onQuarterSolved(q, i);
      });
    }
    if (this.state === GameState.PUZZLE_SOLVED_CUTSCENE) this.updateCutscene(dt);

    // ---- ambiance du quartier ----
    const nearQuarter = playing ? this.currentQuarter() : null;
    const quarterId = nearQuarter ? nearQuarter.id : 'center';
    if (quarterId !== this.lastQuarterId) {
      this.lastQuarterId = quarterId;
      this.audio.setQuarter(quarterId);
    }

    // ---- narration / indices / invite ----
    this.updateNarration(dt);
    this.updatePrompt();

    // ---- audio ----
    this.audio.update(dt, playing ? this.temporal.flow : 0);

    // ---- UI ----
    const near = this.temporal.nearestInBubble();
    this.ui.update({
      bubble: wantBubble,
      localT: near ? near.t : null,
      label: near ? near.label : '',
      count: this.temporal.countInBubble(),
      entities: wantBubble ? this.temporal.bubbleEntities() : [],
      solved: this.solvedFlags,
      final: finale,
    });

    // ---- caméra & rendu ----
    this.updateCamera(dt);
    this.tilt.uniforms.uTime.value = t;
  }

  updateNarration(dt) {
    if (this.state === GameState.TITLE_MACRO || this.state === GameState.MIDNIGHT_FINALE || this.state === GameState.PUZZLE_SOLVED_CUTSCENE) return;
    const p = this.avatar.pos;
    const q = this.currentQuarter();
    // minuteurs d'« indice doux » : le joueur reste dans un quartier non résolu
    if (q && !q.solved && !this.ui.settingsOpen) {
      this.stuck[q.id] += dt;
    }
    const ready = !!(q && !q.solved && hintReady(this.hintStage[q.id] ?? 0, this.stuck[q.id]));
    this.ui.setHintReady(ready);

    let key = null;
    let text = null;
    if (Math.hypot(p.x, p.z) < 7.5) {
      key = 'center' + this.solvedFlags.filter(Boolean).length;
      text = CENTER_NARRATION[this.solvedFlags.filter(Boolean).length];
    } else if (q && !q.solved) {
      key = q.id;
      text = q.narration;
    }
    if (key !== this.narrQuarter) {
      this.narrQuarter = key;
      this.narrTimer = 0;
      this.ui.setNarration(text);
    } else if (key) {
      this.narrTimer += dt;
      if (this.narrTimer > 11) this.ui.setNarration(null);
    }
  }

  updatePrompt() {
    const canAct = this.state === GameState.PLAYING && this.allSolved() && this.nearConsole();
    if (canAct) {
      this.ui.setPrompt('<span class="hm-key">E</span> &nbsp;REMONTER LE MÉCANISME : MINUIT');
    } else this.ui.setPrompt(null);
    this.ui.setActionAvailable(canAct);
  }

  /* ============================ CAMÉRA ============================ */
  updateCamera(dt) {
    const cam = this.cam;
    const state = this.state;
    // lissage orbital
    cam.yaw = damp(cam.yaw, cam.tYaw, 10, dt);
    cam.pitch = damp(cam.pitch, cam.tPitch, 10, dt);
    cam.dist = damp(cam.dist, cam.tDist, 8, dt);

    if (this.finaleCinematic > 0 && state === GameState.MIDNIGHT_FINALE) {
      this.finaleCinematic -= dt;
      if (!this.reducedMotion) cam.tYaw += dt * 0.11;
      cam.tDist = Math.min(52, cam.tDist + dt * 0.5);
    }

    // intro : titre → jeu
    if (state !== GameState.TITLE_MACRO) this.intro = Math.min(1, this.intro + dt / 3.4);
    const ease = this.intro * this.intro * (3 - 2 * this.intro);

    // cible de caméra : centre du village (vue d'ensemble) → suit l'Horloger en gros plan
    const follow = smoothstep(42, 15, cam.dist);
    const av = this._v.set(this.avatar.pos.x, this.avatar.pos.y + 1.1, this.avatar.pos.z);
    const desired = this._desired.set(0, 4.0, 2.5).lerp(av, follow);
    this.focusW = damp(this.focusW, state === GameState.PUZZLE_SOLVED_CUTSCENE ? 1 : 0, 3, dt);
    if (this.focusW > 0.001) desired.lerp(this.focusPos, this.focusW * 0.9);
    this.camTarget.x = damp(this.camTarget.x, desired.x, 6, dt);
    this.camTarget.y = damp(this.camTarget.y, desired.y, 6, dt);
    this.camTarget.z = damp(this.camTarget.z, desired.z, 6, dt);
    const dist = lerp(cam.dist, this.focusDist, this.focusW * 0.7);
    const cp = Math.cos(cam.pitch);
    const gamePos = this._gamePos.set(
      this.camTarget.x + Math.sin(cam.yaw) * cp * dist,
      this.camTarget.y + Math.sin(cam.pitch) * dist,
      this.camTarget.z + Math.cos(cam.yaw) * cp * dist
    );
    // pose macro du titre : très bas, inclinée, flocons dans le faisceau du réverbère
    const ta = this.reducedMotion ? 0 : this.time * 0.06;
    const titlePos = this._titlePos.set(8.2 + Math.sin(ta) * 1.6, 2.7 + Math.sin(ta * 1.7) * 0.12, 21.5 + Math.cos(ta) * 0.7);
    const titleTgt = this._titleTgt.set(-0.6, 5.6, 1.0);
    const pos = titlePos.lerp(gamePos, ease);
    const tgt = titleTgt.lerp(this.camTarget, ease);
    this.camera.position.copy(pos);
    const roll = lerp(0.07, 0, ease);
    this.camera.up.set(Math.sin(roll), Math.cos(roll), 0);
    this.camera.lookAt(tgt);
    const fov = lerp(36, 32, ease);
    if (Math.abs(this.camera.fov - fov) > 0.01) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
      const h = this.renderer.getDrawingBufferSize(this._sz || (this._sz = new THREE.Vector2())).y;
      pointScale.value = h / (2 * Math.tan((fov * Math.PI) / 360));
    }
    // tilt-shift : plus marqué en macro ; le reglage Flou de miniature le coupe.
    const u = this.tilt.uniforms;
    const blurMul = this.tiltBlur === false ? 0 : 1;
    u.uBlur.value = lerp(1.35, lerp(1.25, 0.8, smoothstep(10, 52, cam.dist)), ease) * this.blurScale * blurMul;
    u.uFocus.value = lerp(0.46, 0.5, ease);
    u.uVignette.value = lerp(0.8, 0.6, ease);
  }

  destroy() {
    this.running = false;
    cancelAnimationFrame(this.raf);
    clearTimeout(this.startToastTimer);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    const c = this.canvas;
    if (c) {
      c.removeEventListener('contextmenu', this.onContext);
      c.removeEventListener('pointerdown', this.onPointerDown);
      c.removeEventListener('pointermove', this.onPointerMove);
      c.removeEventListener('pointerup', this.onPointerUp);
      c.removeEventListener('pointercancel', this.onPointerUp);
      c.removeEventListener('wheel', this.onWheel);
    }
    try {
      this.audio.dispose?.();
      this.renderer.dispose();
    } catch (e) {
      void e;
    }
    this.container.innerHTML = '';
    this.container.classList.remove('hm-root');
  }
}

export { TITLE_LAMP, WORLD };
