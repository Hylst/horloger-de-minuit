// @ts-nocheck
// Constantes globales, états du jeu et petites fonctions mathématiques partagées.

export const GameState = Object.freeze({
  TITLE_MACRO: 'TITLE_MACRO',
  PLAYING: 'PLAYING',
  PUZZLE_SOLVED_CUTSCENE: 'PUZZLE_SOLVED_CUTSCENE',
  MIDNIGHT_FINALE: 'MIDNIGHT_FINALE',
});

export const WORLD = Object.freeze({
  BASE_RADIUS: 24,
  APOTHEM: 24 * Math.cos(Math.PI / 8),
  BUBBLE_RADIUS: 5.5,
  ANCHOR_RADIUS: 3.5,
  TIME_RATE: 0.22, // fraction de la fenêtre de 10 s parcourue par seconde réelle
  FINE_MULT: 0.3, // multiplicateur quand Maj est maintenu
  PLATFORM_R: 5.2,
  PLATFORM_H: 0.8,
  TOWER_R: 3.35,
});

// Murmure du temps : le premier indice d'un quartier est disponible tout de suite,
// les suivants demandent une courte observation de 20 secondes.
export const HINT_COOLDOWN = 20;

export function hintReady(stage, elapsed) {
  if (!Number.isFinite(elapsed)) return false;
  return stage === 0 || elapsed >= HINT_COOLDOWN;
}

export function hintWaitSeconds(stage, elapsed) {
  if (hintReady(stage, elapsed)) return 0;
  const safeElapsed = Number.isFinite(elapsed) ? elapsed : 0;
  return Math.max(1, Math.ceil(HINT_COOLDOWN - safeElapsed));
}

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const wrapPi = (a) => {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
};
export const dampAngle = (a, b, k, dt) => a + wrapPi(b - a) * (1 - Math.exp(-k * dt));

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Normales des 8 arêtes de l'octogone (sommets sur les axes).
export const OCT_NORMALS = Array.from({ length: 8 }, (_, k) => {
  const a = ((k + 0.5) * Math.PI) / 4;
  return [Math.sin(a), Math.cos(a)];
});

/** Distance (>0 = à l'intérieur) entre un point et le bord de l'octogone. */
export function octagonMargin(x, z) {
  let m = Infinity;
  for (let i = 0; i < 8; i++) {
    const n = OCT_NORMALS[i];
    const d = WORLD.APOTHEM - (x * n[0] + z * n[1]);
    if (d < m) m = d;
  }
  return m;
}

/** t local ∈ [0,1]  →  fenêtre 23:59:50.00 → 00:00:00.00 */
export function formatLocalTime(t) {
  const s = 50 + clamp(t, 0, 1) * 10;
  if (s >= 59.995) return '00:00:00.00';
  return '23:59:' + s.toFixed(2).padStart(5, '0');
}

export const QUARTER_COLORS = {
  blue: 0x4aa3ff,
  gold: 0xffcc44,
  red: 0xff4a4a,
};
