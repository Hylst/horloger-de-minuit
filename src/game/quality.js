// @ts-nocheck
// Pre-reglages de qualite graphique.
// Basse : rendu direct sans post-traitement ni ombres, pixel ratio 1.
// Haute : post-traitement allege (MSAA 2x, tilt-shift 8 taps), ombres statiques,
// pixel ratio plafonne a 1,25.
// Auto : choix prudent (tactile ou appareil modeste -> Basse) puis adaptation
// aux FPS reels : deux fenetres lentes consecutives font passer en Basse.

export const QUALITY_PRESETS = Object.freeze({
  low: Object.freeze({
    pixelRatioCap: 1,
    shadows: false,
    post: false,
    bloom: false,
    tilt: false,
    msaaSamples: 0,
    blurScale: 0,
    label: 'Basse',
  }),
  high: Object.freeze({
    pixelRatioCap: 1.25,
    shadows: true,
    post: true,
    bloom: true,
    tilt: true,
    msaaSamples: 2,
    blurScale: 1,
    label: 'Haute',
  }),
});

export const AUTO_MIN_FPS = 34;
export const AUTO_WINDOW_MS = 1200;
export const AUTO_WARMUP_MS = 2500;

export function resolveQuality(setting, env = {}) {
  if (setting === 'low' || setting === 'high') return { mode: setting, ...QUALITY_PRESETS[setting] };
  const cores = Number(env.hardwareConcurrency) || 8;
  const memory = Number(env.deviceMemory) || 8;
  const weak = env.saveData === true || env.coarsePointer === true || cores <= 4 || memory <= 4;
  const mode = weak ? 'low' : 'high';
  return { mode, ...QUALITY_PRESETS[mode] };
}

export function createAutoState(mode, warmupMs = AUTO_WARMUP_MS) {
  return {
    mode: mode === 'low' ? 'low' : 'high',
    warmupLeft: Math.max(0, Number(warmupMs) || 0),
    windowTime: 0,
    windowFrames: 0,
    windowMs: 0,
    slowWindows: 0,
  };
}

/**
 * Avance l'adaptation automatique d'une image.
 * Retourne { state, downgraded } sans muter l'etat precedent.
 */
export function feedAutoQuality(state, frameMs, opts = {}) {
  const minFps = Number(opts.minFps) > 0 ? Number(opts.minFps) : AUTO_MIN_FPS;
  const windowMs = Number(opts.windowMs) > 0 ? Number(opts.windowMs) : AUTO_WINDOW_MS;
  const next = { ...state };
  if (!Number.isFinite(frameMs) || frameMs <= 0 || frameMs > 2000) {
    return { state: next, downgraded: false };
  }
  if (next.warmupLeft > 0) {
    next.warmupLeft = Math.max(0, next.warmupLeft - frameMs);
    return { state: next, downgraded: false };
  }
  next.windowTime += frameMs;
  next.windowMs += frameMs;
  next.windowFrames += 1;
  if (next.windowTime < windowMs) return { state: next, downgraded: false };
  const avg = next.windowMs / Math.max(1, next.windowFrames);
  if (next.mode === 'high' && avg > 1000 / minFps) next.slowWindows += 1;
  else next.slowWindows = 0;
  next.windowTime = 0;
  next.windowMs = 0;
  next.windowFrames = 0;
  let downgraded = false;
  if (next.mode === 'high' && next.slowWindows >= 2) {
    next.mode = 'low';
    next.slowWindows = 0;
    downgraded = true;
  }
  return { state: next, downgraded };
}
