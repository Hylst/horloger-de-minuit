// @ts-nocheck
// Pre-reglages de qualite graphique : le mode auto choisit bas sur un appareil
// modeste (peu de coeurs, peu de memoire ou economie de donnees), haut sinon.

export const QUALITY_PRESETS = Object.freeze({
  low: Object.freeze({
    pixelRatioCap: 1,
    shadows: false,
    bloom: false,
    blurScale: 0.35,
    label: 'Basse',
  }),
  high: Object.freeze({
    pixelRatioCap: 1.75,
    shadows: true,
    bloom: true,
    blurScale: 1,
    label: 'Haute',
  }),
});

export function resolveQuality(setting, env = {}) {
  if (setting === 'low' || setting === 'high') return { mode: setting, ...QUALITY_PRESETS[setting] };
  const cores = Number(env.hardwareConcurrency) || 8;
  const memory = Number(env.deviceMemory) || 8;
  const weak = env.saveData === true || cores <= 4 || memory <= 4;
  const mode = weak ? 'low' : 'high';
  return { mode, ...QUALITY_PRESETS[mode] };
}
