// @ts-nocheck
import { describe, expect, it } from "vitest";
import {
  SAVE_KEY,
  SAVE_VERSION,
  clearProgress,
  defaultSave,
  normalizeSave,
  parseSave,
  readSave,
  serializeSave,
  updateSettings,
  withSolved,
  writeSave,
} from "./storage.js";

function memoryStorage(initial: Record<string, string> = {}) {
  const data = { ...initial };
  return {
    data,
    getItem: (key: string) => (key in data ? data[key] : null),
    setItem: (key: string, value: string) => {
      data[key] = String(value);
    },
    removeItem: (key: string) => {
      delete data[key];
    },
  };
}

describe("sauvegarde de L'Horloger", () => {
  it("retombe sur des valeurs saines sans sauvegarde", () => {
    const save = defaultSave();
    expect(save.version).toBe(SAVE_VERSION);
    expect(save.solved).toEqual([]);
    expect(save.finished).toBe(false);
    expect(save.settings).toEqual({ music: 0.7, sfx: 0.85, muted: false, quality: "auto", tiltBlur: true });
    expect(parseSave(null)).toEqual(save);
    expect(parseSave("")).toEqual(save);
  });

  it("tolere un JSON abime ou un type inattendu", () => {
    expect(parseSave("{broken")).toEqual(defaultSave());
    expect(parseSave("null")).toEqual(defaultSave());
    expect(parseSave("[]")).toEqual(defaultSave());
    expect(parseSave(JSON.stringify({ version: 99, solved: ["north"] }))).toEqual(defaultSave());
  });

  it("filtre les quartiers inconnus, les doublons et les valeurs hors bornes", () => {
    const save = normalizeSave({
      version: 1,
      solved: ["west", "north", "north", "inconnu", 42],
      finished: "oui",
      settings: { music: 3, sfx: -2, muted: 1, quality: "ultra" },
    });
    expect(save.solved).toEqual(["north", "west"]);
    expect(save.finished).toBe(false);
    expect(save.settings).toEqual({ music: 1, sfx: 0, muted: false, quality: "auto", tiltBlur: true });
  });

  it("conserve le reglage du flou de miniature et l'active par defaut sur une ancienne sauvegarde", () => {
    const old = normalizeSave({
      version: 1,
      solved: [],
      finished: false,
      settings: { music: 0.5, sfx: 0.5, muted: false, quality: "high" },
    });
    expect(old.settings.tiltBlur).toBe(true);
    const off = normalizeSave({
      version: 1,
      solved: [],
      finished: false,
      settings: { music: 0.5, sfx: 0.5, muted: false, quality: "high", tiltBlur: false },
    });
    expect(off.settings.tiltBlur).toBe(false);
    const weird = normalizeSave({
      version: 1,
      solved: [],
      finished: false,
      settings: { tiltBlur: "non" },
    });
    expect(weird.settings.tiltBlur).toBe(true);
  });

  it("ajoute un quartier sans muter la sauvegarde d'origine", () => {
    const before = defaultSave();
    const after = withSolved(before, "east");
    expect(before.solved).toEqual([]);
    expect(after.solved).toEqual(["east"]);
    expect(withSolved(after, "east").solved).toEqual(["east"]);
    expect(withSolved(after, "inconnu").solved).toEqual(["east"]);
  });

  it("conserve les reglages quand on efface la progression", () => {
    const save = updateSettings(withSolved({ ...defaultSave(), finished: true }, "north"), {
      music: 0.25,
      sfx: 0.5,
      muted: true,
      quality: "low",
      tiltBlur: false,
    });
    const cleared = clearProgress(save);
    expect(cleared.solved).toEqual([]);
    expect(cleared.finished).toBe(false);
    expect(cleared.settings).toEqual(save.settings);
    expect(cleared.settings.tiltBlur).toBe(false);
  });

  it("ecrit et relit une sauvegarde versionnee", () => {
    const storage = memoryStorage();
    const written = writeSave(updateSettings(withSolved(defaultSave(), "south"), { music: 0.1 }), storage);
    expect(written.version).toBe(1);
    const raw = JSON.parse(storage.data[SAVE_KEY]);
    expect(raw.version).toBe(1);
    expect(raw.solved).toEqual(["south"]);
    expect(raw.settings.music).toBe(0.1);
    expect(readSave(storage)).toEqual(written);
    expect(serializeSave(written)).toBe(JSON.stringify(written));
  });

  it("survit a un stockage qui leve ou renvoie des donnees abimees", () => {
    const broken = {
      getItem: () => {
        throw new Error("refuse");
      },
      setItem: () => {
        throw new Error("quota");
      },
    };
    expect(readSave(broken)).toEqual(defaultSave());
    expect(writeSave(defaultSave(), broken)).toEqual(defaultSave());
    const corrupt = memoryStorage({ [SAVE_KEY]: "{broken" });
    expect(readSave(corrupt)).toEqual(defaultSave());
  });
});
