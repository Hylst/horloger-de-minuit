// @ts-nocheck
import { describe, expect, it } from "vitest";
import {
  GameState,
  HINT_COOLDOWN,
  WORLD,
  clamp,
  dampAngle,
  formatLocalTime,
  hintReady,
  hintWaitSeconds,
  lerp,
  mulberry32,
  octagonMargin,
  smoothstep,
  wrapPi,
} from "./Config.js";
import { skaterAt } from "./QuarterNorth.js";

describe("Config", () => {
  it("borne et interpole les valeurs", () => {
    expect(clamp(12, 0, 10)).toBe(10);
    expect(clamp(-4, 0, 10)).toBe(0);
    expect(lerp(2, 8, 0.25)).toBe(3.5);
    expect(smoothstep(0, 1, 0.5)).toBeCloseTo(0.5, 6);
    expect(smoothstep(0, 1, -2)).toBe(0);
    expect(smoothstep(0, 1, 3)).toBe(1);
  });

  it("ramene les angles dans [-pi, pi]", () => {
    expect(wrapPi(Math.PI * 2 + 0.2)).toBeCloseTo(0.2, 6);
    expect(wrapPi(-Math.PI * 2 - 0.3)).toBeCloseTo(-0.3, 6);
    const angle = dampAngle(3.1, -3.1, 10, 0.1);
    expect(Math.abs(angle)).toBeGreaterThan(3.1);
  });

  it("formate la fenetre 23:59:50 vers 00:00:00", () => {
    expect(formatLocalTime(0)).toBe("23:59:50.00");
    expect(formatLocalTime(0.5)).toBe("23:59:55.00");
    expect(formatLocalTime(1)).toBe("00:00:00.00");
    expect(formatLocalTime(-1)).toBe("23:59:50.00");
    expect(formatLocalTime(2)).toBe("00:00:00.00");
  });

  it("produit une suite pseudo-aleatoire deterministe", () => {
    const a = mulberry32(1225);
    const b = mulberry32(1225);
    const values = Array.from({ length: 6 }, () => a());
    expect(values).toEqual(Array.from({ length: 6 }, () => b()));
    expect(new Set(values).size).toBeGreaterThan(3);
    for (const value of values) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });

  it("connait la marge de l'octogone", () => {
    expect(octagonMargin(0, 0)).toBeCloseTo(WORLD.APOTHEM, 5);
    const n = [Math.sin(Math.PI / 8), Math.cos(Math.PI / 8)];
    expect(octagonMargin(WORLD.APOTHEM * n[0], WORLD.APOTHEM * n[1])).toBeCloseTo(0, 5);
    expect(octagonMargin(0, -WORLD.BASE_RADIUS - 2)).toBeLessThan(0);
  });

  it("expose des etats figes", () => {
    expect(Object.isFrozen(GameState)).toBe(true);
    expect(GameState.PLAYING).toBe("PLAYING");
    expect(GameState.MIDNIGHT_FINALE).toBe("MIDNIGHT_FINALE");
  });

  it("accorde le premier murmure tout de suite puis respecte le delai de 20 s", () => {
    expect(HINT_COOLDOWN).toBe(20);
    expect(hintReady(0, 0)).toBe(true);
    expect(hintReady(1, 0)).toBe(false);
    expect(hintReady(1, 19.9)).toBe(false);
    expect(hintReady(1, 20)).toBe(true);
    expect(hintReady(2, 20)).toBe(true);
    expect(hintWaitSeconds(0, 0)).toBe(0);
    expect(hintWaitSeconds(1, 0)).toBe(20);
    expect(hintWaitSeconds(1, 4.2)).toBe(16);
    expect(hintWaitSeconds(1, 20)).toBe(0);
  });
});

describe("Pont du Patineur", () => {
  it("fait tomber le patineur si le pont n'est pas abaisse", () => {
    const state = skaterAt(0.82, { lowered: false, deckAngle: 0 });
    expect(state.failed).toBe(true);
    expect(state.pos.y).toBeLessThan(0);
    expect(state.leverHit).toBe(false);
  });

  it("laisse le patineur traverser le pont abaisse", () => {
    const state = skaterAt(0.9, { lowered: true, deckAngle: 0.14 });
    expect(state.failed).toBe(false);
    expect(state.pos.x).toBeGreaterThan(1);
    expect(state.pos.x).toBeLessThan(3.6);
    expect(state.pos.y).toBeGreaterThan(0.04);
  });

  it("atteint le levier a la fin de la course pont abaisse", () => {
    const state = skaterAt(1, { lowered: true, deckAngle: 0.14 });
    expect(state.failed).toBe(false);
    expect(state.leverHit).toBe(true);
    expect(state.pos.x).toBeLessThanOrEqual(4.85);
  });

  it("garde le patineur sur la glace avant le pont", () => {
    const state = skaterAt(0.2, { lowered: false, deckAngle: 0 });
    expect(state.failed).toBe(false);
    expect(state.leverHit).toBe(false);
    expect(state.pos.x).toBeLessThan(0);
  });
});
