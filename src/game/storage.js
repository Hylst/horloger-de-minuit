// @ts-nocheck
// Sauvegarde locale versionnee de L'Horloger de Minuit : quartiers resolus, fin
// atteinte et reglages (volumes separes, sourdine, qualite graphique).
// Toute donnee abimee ou d'une version inconnue retombe sur l'etat initial.

export const SAVE_KEY = 'horloger-de-minuit-v1';
export const SAVE_VERSION = 1;
export const QUARTER_IDS = Object.freeze(['north', 'east', 'south', 'west']);
export const QUALITY_VALUES = Object.freeze(['auto', 'low', 'high']);

const DEFAULT_SETTINGS = Object.freeze({
  music: 0.7,
  sfx: 0.85,
  muted: false,
  quality: 'auto',
  tiltBlur: true,
});

export function defaultSave() {
  return { version: SAVE_VERSION, solved: [], finished: false, settings: { ...DEFAULT_SETTINGS } };
}

function clamp01(value, fallback) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(1, Math.max(0, value));
}

export function normalizeSettings(raw) {
  const source = raw && typeof raw === 'object' ? raw : {};
  return {
    music: clamp01(source.music, DEFAULT_SETTINGS.music),
    sfx: clamp01(source.sfx, DEFAULT_SETTINGS.sfx),
    muted: source.muted === true,
    quality: QUALITY_VALUES.includes(source.quality) ? source.quality : DEFAULT_SETTINGS.quality,
    tiltBlur: source.tiltBlur !== false,
  };
}

export function normalizeSave(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || raw.version !== SAVE_VERSION) return defaultSave();
  const solved = Array.isArray(raw.solved) ? QUARTER_IDS.filter((id) => raw.solved.includes(id)) : [];
  return {
    version: SAVE_VERSION,
    solved,
    finished: raw.finished === true,
    settings: normalizeSettings(raw.settings),
  };
}

export function parseSave(text) {
  if (typeof text !== 'string' || !text) return defaultSave();
  try {
    return normalizeSave(JSON.parse(text));
  } catch {
    return defaultSave();
  }
}

export function serializeSave(save) {
  return JSON.stringify(normalizeSave(save));
}

function resolveStorage(storage) {
  if (storage) return storage;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function readSave(storage) {
  const store = resolveStorage(storage);
  if (!store) return defaultSave();
  try {
    return parseSave(store.getItem(SAVE_KEY));
  } catch {
    return defaultSave();
  }
}

export function writeSave(save, storage) {
  const clean = normalizeSave(save);
  const store = resolveStorage(storage);
  if (store) {
    try {
      store.setItem(SAVE_KEY, JSON.stringify(clean));
    } catch {
      // quota ou stockage coupe : la partie reste jouable en memoire
    }
  }
  return clean;
}

export function withSolved(save, id) {
  const clean = normalizeSave(save);
  if (!QUARTER_IDS.includes(id) || clean.solved.includes(id)) return clean;
  return { ...clean, solved: QUARTER_IDS.filter((q) => clean.solved.includes(q) || q === id) };
}

export function updateSettings(save, patch) {
  const clean = normalizeSave(save);
  return { ...clean, settings: normalizeSettings({ ...clean.settings, ...(patch || {}) }) };
}

export function clearProgress(save) {
  const clean = normalizeSave(save);
  return { ...clean, solved: [], finished: false };
}
