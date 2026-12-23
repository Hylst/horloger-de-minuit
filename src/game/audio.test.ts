// @ts-nocheck
import { describe, expect, it } from "vitest";
import { musicStepSeconds, quarterToneFrequency, QUARTER_TONES } from "./ProceduralAudioSynth.js";

describe("musique procedurale", () => {
  it("accelere le pas de melodie quand les sceaux se brisent", () => {
    expect(musicStepSeconds(0, 1)).toBeCloseTo(0.22, 6);
    expect(musicStepSeconds(4, 1)).toBeLessThan(musicStepSeconds(2, 1));
    expect(musicStepSeconds(2, 1)).toBeLessThan(musicStepSeconds(0, 1));
    expect(musicStepSeconds(2, 0.5)).toBeCloseTo(musicStepSeconds(2, 1) * 2, 6);
    expect(musicStepSeconds(99, 1)).toBeCloseTo(0.22 / 1.28, 6);
    expect(musicStepSeconds("x", 0.1)).toBeCloseTo(0.22 / 0.25, 6);
  });

  it("donne une note d'ambiance par quartier", () => {
    expect(quarterToneFrequency("north")).toBe(QUARTER_TONES.north);
    expect(quarterToneFrequency("inconnu")).toBe(QUARTER_TONES.center);
    expect(new Set(Object.values(QUARTER_TONES)).size).toBe(5);
  });
});
