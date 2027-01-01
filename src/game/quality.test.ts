// @ts-nocheck
import { describe, expect, it } from "vitest";
import {
  AUTO_MIN_FPS,
  AUTO_WARMUP_MS,
  AUTO_WINDOW_MS,
  QUALITY_PRESETS,
  createAutoState,
  feedAutoQuality,
  resolveQuality,
} from "./quality.js";

function run(state, frameMs, count, opts) {
  let current = state;
  let last = { state, downgraded: false };
  for (let i = 0; i < count; i++) {
    last = feedAutoQuality(current, frameMs, opts);
    current = last.state;
  }
  return last;
}

describe("qualite graphique", () => {
  it("expose deux modes explicites et un mode auto", () => {
    expect(QUALITY_PRESETS.low.pixelRatioCap).toBe(1);
    expect(QUALITY_PRESETS.low.shadows).toBe(false);
    expect(QUALITY_PRESETS.low.bloom).toBe(false);
    expect(QUALITY_PRESETS.low.post).toBe(false);
    expect(QUALITY_PRESETS.low.tilt).toBe(false);
    expect(QUALITY_PRESETS.low.msaaSamples).toBe(0);
    expect(QUALITY_PRESETS.low.blurScale).toBe(0);
    expect(QUALITY_PRESETS.high.pixelRatioCap).toBeGreaterThan(1);
    expect(QUALITY_PRESETS.high.pixelRatioCap).toBeLessThanOrEqual(1.5);
    expect(QUALITY_PRESETS.high.shadows).toBe(true);
    expect(QUALITY_PRESETS.high.bloom).toBe(true);
    expect(QUALITY_PRESETS.high.post).toBe(true);
    expect(QUALITY_PRESETS.high.tilt).toBe(true);
    expect(QUALITY_PRESETS.high.msaaSamples).toBe(2);
    expect(QUALITY_PRESETS.high.blurScale).toBe(1);
  });

  it("respecte un choix explicite", () => {
    expect(resolveQuality("low", { hardwareConcurrency: 16, deviceMemory: 16 }).mode).toBe("low");
    expect(resolveQuality("high", { hardwareConcurrency: 2, deviceMemory: 2, saveData: true }).mode).toBe("high");
  });

  it("choisit bas sur un appareil modeste ou tactile et haut ailleurs", () => {
    expect(resolveQuality("auto", { hardwareConcurrency: 4, deviceMemory: 8 }).mode).toBe("low");
    expect(resolveQuality("auto", { hardwareConcurrency: 8, deviceMemory: 4 }).mode).toBe("low");
    expect(resolveQuality("auto", { hardwareConcurrency: 8, deviceMemory: 8, saveData: true }).mode).toBe("low");
    expect(resolveQuality("auto", { hardwareConcurrency: 8, deviceMemory: 8, coarsePointer: true }).mode).toBe("low");
    expect(resolveQuality("auto", { hardwareConcurrency: 8, deviceMemory: 8 }).mode).toBe("high");
    expect(resolveQuality("auto", {}).mode).toBe("high");
  });

  it("expose des constantes d'adaptation raisonnables", () => {
    expect(AUTO_MIN_FPS).toBeGreaterThanOrEqual(30);
    expect(AUTO_MIN_FPS).toBeLessThanOrEqual(40);
    expect(AUTO_WARMUP_MS).toBeGreaterThanOrEqual(1500);
    expect(AUTO_WINDOW_MS).toBeGreaterThanOrEqual(800);
  });

  it("ignore les images de chauffe puis retrograde apres deux fenetres lentes", () => {
    const opts = { minFps: 34, windowMs: 1000 };
    let state = createAutoState("high", 2500);
    // 1 s de chauffe : aucune decision
    let result = run(state, 100, 10, opts);
    state = result.state;
    expect(state.mode).toBe("high");
    expect(result.downgraded).toBe(false);
    // fin de la chauffe (15 images de 100 ms restantes), toujours rien
    result = run(state, 100, 15, opts);
    state = result.state;
    expect(state.mode).toBe("high");
    expect(state.warmupLeft).toBe(0);
    // premiere fenetre lente (10 x 100 ms) : un avertissement, pas de bascule
    result = run(state, 100, 10, opts);
    state = result.state;
    expect(state.mode).toBe("high");
    expect(state.slowWindows).toBe(1);
    expect(result.downgraded).toBe(false);
    // deuxieme fenetre lente consecutive : bascule en Basse
    result = run(state, 100, 10, opts);
    expect(result.state.mode).toBe("low");
    expect(result.downgraded).toBe(true);
  });

  it("annule l'avertissement quand une fenetre revient dans les temps", () => {
    const opts = { minFps: 34, windowMs: 1000 };
    let state = createAutoState("high", 0);
    state = run(state, 100, 10, opts).state;
    expect(state.slowWindows).toBe(1);
    // 100 images a 10 ms = fenetre rapide
    state = run(state, 10, 100, opts).state;
    expect(state.slowWindows).toBe(0);
    expect(state.mode).toBe("high");
    // une nouvelle fenetre lente ne suffit pas
    const result = run(state, 100, 10, opts);
    expect(result.state.mode).toBe("high");
    expect(result.state.slowWindows).toBe(1);
  });

  it("ne retrograde jamais sous Basse et ignore les pauses longues", () => {
    let state = createAutoState("low", 0);
    let result = run(state, 100, 40, { minFps: 34, windowMs: 1000 });
    expect(result.state.mode).toBe("low");
    expect(result.downgraded).toBe(false);

    state = createAutoState("high", 0);
    // une image tres longue (onglet en arriere-plan) est ignoree
    result = feedAutoQuality(state, 4000, { minFps: 34, windowMs: 1000 });
    expect(result.state.windowTime).toBe(0);
    expect(result.state.slowWindows).toBe(0);
    expect(result.downgraded).toBe(false);
    // images invalides ignorees
    expect(feedAutoQuality(state, 0).state.windowTime).toBe(0);
    expect(feedAutoQuality(state, Number.NaN).state.windowTime).toBe(0);
  });
});
