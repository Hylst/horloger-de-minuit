// @ts-nocheck
import { describe, expect, it } from "vitest";
import { QUALITY_PRESETS, resolveQuality } from "./quality.js";

describe("qualite graphique", () => {
  it("expose deux modes explicites et un mode auto", () => {
    expect(QUALITY_PRESETS.low.pixelRatioCap).toBe(1);
    expect(QUALITY_PRESETS.low.shadows).toBe(false);
    expect(QUALITY_PRESETS.low.bloom).toBe(false);
    expect(QUALITY_PRESETS.high.pixelRatioCap).toBeGreaterThan(1);
    expect(QUALITY_PRESETS.high.shadows).toBe(true);
    expect(QUALITY_PRESETS.high.bloom).toBe(true);
  });

  it("respecte un choix explicite", () => {
    expect(resolveQuality("low", { hardwareConcurrency: 16, deviceMemory: 16 }).mode).toBe("low");
    expect(resolveQuality("high", { hardwareConcurrency: 2, deviceMemory: 2, saveData: true }).mode).toBe("high");
  });

  it("choisit bas sur un appareil modeste et haut ailleurs", () => {
    expect(resolveQuality("auto", { hardwareConcurrency: 4, deviceMemory: 8 }).mode).toBe("low");
    expect(resolveQuality("auto", { hardwareConcurrency: 8, deviceMemory: 4 }).mode).toBe("low");
    expect(resolveQuality("auto", { hardwareConcurrency: 8, deviceMemory: 8, saveData: true }).mode).toBe("low");
    expect(resolveQuality("auto", { hardwareConcurrency: 8, deviceMemory: 8 }).mode).toBe("high");
    expect(resolveQuality("auto", {}).mode).toBe("high");
  });
});
