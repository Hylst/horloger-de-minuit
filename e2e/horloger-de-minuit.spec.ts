import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

interface EngineState {
  state: string;
  entities: number;
  hourglass: boolean;
  firstT: number;
  firstDone: boolean;
}

async function engineState(page: Page): Promise<EngineState> {
  return page.evaluate(() => {
    const api = (window as unknown as { __hm?: Record<string, any> }).__hm;
    if (!api) throw new Error("API de debug absente");
    const entity = api.temporal.entities.find((item: { done: boolean }) => !item.done) ?? api.temporal.entities[0];
    return {
      state: String(api.state),
      entities: api.temporal.entities.length,
      hourglass: Boolean(api.temporal.hourglass),
      firstT: Number(entity?.t ?? 0),
      firstDone: Boolean(entity?.done),
    };
  });
}

function trackErrors(page: Page) {
  const errors: string[] = [];
  const external: string[] = [];
  const base = test.info().project.use.baseURL;
  const allowed = base ? new URL(base).origin : "http://127.0.0.1:4177";
  page.on("pageerror", (error) => errors.push(String(error)));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  page.on("request", (request) => {
    const url = request.url();
    if (!/^https?:/i.test(url)) return;
    try {
      if (new URL(url).origin !== allowed) external.push(url);
    } catch {
      external.push(url);
    }
  });
  return { errors, external };
}

async function expectAxeClean(page: Page, label: string) {
  const results = await new AxeBuilder({ page }).analyze();
  const summary = results.violations.map(
    (violation) => `${violation.id} [${violation.impact}] ${violation.nodes.map((node) => node.target.join(" ")).join(" | ")}`,
  );
  expect(summary, `${label} : ${summary.join(" ; ")}`).toEqual([]);
}

test("accueil, credits, polices locales et accessibilite", async ({ page }) => {
  test.slow();
  const tracked = trackErrors(page);
  await page.goto("./");
  await expect(page).toHaveTitle(/L'Horloger de Minuit/);
  await expect(page.getByRole("button", { name: /ENTRER DANS L'INSTANT/i })).toBeVisible();
  await expect(page.locator(".hm-credits").first()).toContainText("Geoffroy Streit (Hylst)");
  await expect(page.locator(".hm-credits").first()).toContainText("Graphismes générés par IA");
  await expectAxeClean(page, "accueil 1440 x 900");
  expect(tracked.errors).toEqual([]);
  expect(tracked.external).toEqual([]);
});

test("partie, bulle Chronos, sablier et fin", async ({ page }) => {
  test.slow();
  const tracked = trackErrors(page);
  await page.goto("./?debug=1");
  await page.getByRole("button", { name: /ENTRER DANS L'INSTANT/i }).click();
  await expect.poll(async () => (await engineState(page)).state, { timeout: 30_000 }).toBe("PLAYING");
  const started = await engineState(page);
  expect(started.entities).toBeGreaterThan(0);

  // Qualite Basse par le panneau Reglages : le rendu logiciel de la CI est tres lent.
  await page.locator("#hm-settings-btn").click();
  await page.locator('.hm-qbtn[data-quality="low"]').click();
  await page.locator("#hm-settings-close").click();

  const mute = page.locator("#hm-mute");
  await expect(mute).toHaveAttribute("aria-label", "Couper le son");
  await mute.click();
  await expect(mute).toHaveAttribute("aria-label", "Activer le son");
  await mute.click();
  await expect(mute).toHaveAttribute("aria-label", "Couper le son");

  await page.locator("#hm-hint").click();
  await expect(page.locator("#hm-hintcard")).toContainText(/Temps|scène|observe/i);

  await page.locator("#hm-helphint").click();
  await expect(page.locator("#hm-help")).toHaveClass(/show/);
  await page.locator("#hm-helphint").click();
  await expect(page.locator("#hm-help")).not.toHaveClass(/show/);

  await page.evaluate(() => {
    const api = (window as unknown as { __hm: Record<string, any> }).__hm;
    const entity = api.temporal.entities.find((item: { done: boolean }) => !item.done);
    api.avatar.pos.set(entity.anchor.x, 0, entity.anchor.z);
    api.avatar.setTarget(null);
  });
  await page.waitForTimeout(250);
  const before = await engineState(page);
  await page.keyboard.down("Space");
  await page.keyboard.down("KeyD");
  // Balayage complet de la fenetre temporelle par la vraie mecanique de la bulle.
  await expect.poll(async () => (await engineState(page)).firstT, { timeout: 150_000 }).toBeGreaterThanOrEqual(0.99);
  await page.keyboard.up("KeyD");
  await page.keyboard.up("Space");
  const after = await engineState(page);
  expect(after.firstT).toBeGreaterThanOrEqual(0.99);
  expect(after.firstT).toBeGreaterThan(before.firstT);

  // Panneau des objets rembobinables : nom et etat lisible dans la bulle.
  await page.keyboard.down("Space");
  await expect(page.locator("#hm-bubble-panel")).toBeVisible();
  await expect(page.locator("#hm-bubble-list")).toContainText("Moulin");
  await expect(page.locator("#hm-bubble-list")).toContainText(/pont (levé|abaissé)/);
  await expectAxeClean(page, "partie avec objets rembobinables");
  await page.keyboard.up("Space");
  await expect(page.locator("#hm-bubble-panel")).toBeHidden();

  await page.keyboard.press("KeyF");
  await expect.poll(async () => (await engineState(page)).hourglass).toBe(true);
  await page.keyboard.press("KeyF");
  await expect.poll(async () => (await engineState(page)).hourglass).toBe(false);

  await expectAxeClean(page, "partie 1440 x 900");

  // Limite assumee : les quatre enigmes de quartier ne sont pas resolues par
  // l'automatisation. L'API de debug scelle les quartiers pour verifier la
  // finale de minuit, pas le parcours complet.
  await page.evaluate(() => {
    const api = (window as unknown as { __hm: Record<string, any> }).__hm;
    api.solvedFlags = [true, true, true, true];
    api.avatar.pos.copy(api.world.tower.consolePos);
    api.avatar.setTarget(null);
  });
  await page.waitForTimeout(300);
  await page.keyboard.press("KeyE");
  await expect.poll(async () => (await engineState(page)).state, { timeout: 10_000 }).toBe("MIDNIGHT_FINALE");
  await expect(page.locator("#hm-finale")).toHaveClass(/on/);
  expect(tracked.errors).toEqual([]);
  expect(tracked.external).toEqual([]);
});

test("mobile 390 x 844 : commandes tactiles et aucun debordement", async ({ browser }) => {
  test.slow();
  const context = await browser.newContext({
    baseURL: test.info().project.use.baseURL,
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 2,
  });
  const page = await context.newPage();
  const tracked = trackErrors(page);
  await page.goto("./?debug=1");
  const overflowTitle = await page.evaluate(() => ({
    sw: document.documentElement.scrollWidth,
    cw: document.documentElement.clientWidth,
  }));
  expect(overflowTitle.sw).toBeLessThanOrEqual(overflowTitle.cw + 1);
  await expect(page.locator(".hm-controls-touch")).toBeVisible();
  await expect(page.locator(".hm-credits").first()).toBeVisible();
  await expectAxeClean(page, "accueil 390 x 844");

  await page.locator("#hm-enter").tap();
  await expect.poll(async () => (await engineState(page)).state, { timeout: 30_000 }).toBe("PLAYING");
  const bubble = page.locator("#hm-touch-bubble");
  await expect(bubble).toBeVisible();
  await bubble.tap();
  await expect(bubble).toHaveAttribute("aria-pressed", "true");
  await bubble.tap();
  await expect(bubble).toHaveAttribute("aria-pressed", "false");

  const box = await page.evaluate(() => {
    const item = document.querySelector("#hm-touch-advance");
    if (!item) return null;
    const rect = item.getBoundingClientRect();
    return { w: rect.width, h: rect.height };
  });
  expect(box).not.toBeNull();
  expect(box!.w).toBeGreaterThanOrEqual(44);
  expect(box!.h).toBeGreaterThanOrEqual(44);

  // Commandes du bandeau superieur (indice et son) : cibles de 44 px minimum.
  await expect(page.locator("#hm-helphint")).toBeHidden();
  for (const selector of ["#hm-mute", "#hm-hint"]) {
    const box = await page.locator(selector).boundingBox();
    expect(box, `${selector} : cible absente`).not.toBeNull();
    expect(box!.width, `${selector} : largeur`).toBeGreaterThanOrEqual(44);
    expect(box!.height, `${selector} : hauteur`).toBeGreaterThanOrEqual(44);
  }

  // Camera tactile : quatre boutons de 44 px qui orbitent et zooment.
  const camSizes = await page.evaluate(() =>
    [...document.querySelectorAll(".hm-cam-btn")].map((item) => {
      const rect = item.getBoundingClientRect();
      return { w: rect.width, h: rect.height };
    }),
  );
  expect(camSizes).toHaveLength(4);
  for (const item of camSizes) {
    expect(item.w).toBeGreaterThanOrEqual(44);
    expect(item.h).toBeGreaterThanOrEqual(44);
  }
  const camBefore = await page.evaluate(() => {
    const api = (window as unknown as { __hm: Record<string, any> }).__hm;
    return { yaw: Number(api.cam.tYaw), dist: Number(api.cam.tDist) };
  });
  await page.locator('.hm-cam-btn[data-cam="left"]').tap();
  await expect
    .poll(async () =>
      page.evaluate(() => Number((window as unknown as { __hm: Record<string, any> }).__hm.cam.tYaw)),
    )
    .toBeGreaterThan(camBefore.yaw);
  await page.locator('.hm-cam-btn[data-cam="in"]').tap();
  await expect
    .poll(async () =>
      page.evaluate(() => Number((window as unknown as { __hm: Record<string, any> }).__hm.cam.tDist)),
    )
    .toBeLessThan(camBefore.dist);

  // Reglages au doigt : panneau sans debordement et nomme.
  const settingsButton = await page.locator("#hm-settings-btn").boundingBox();
  expect(settingsButton).not.toBeNull();
  expect(settingsButton!.width).toBeGreaterThanOrEqual(44);
  expect(settingsButton!.height).toBeGreaterThanOrEqual(44);
  await page.locator("#hm-settings-btn").tap();
  await expect(page.locator("#hm-settings")).toBeVisible();
  await expectAxeClean(page, "reglages 390 x 844");
  await page.locator("#hm-settings-close").tap();
  await expect(page.locator("#hm-settings")).toBeHidden();

  const overflowGame = await page.evaluate(() => ({
    sw: document.documentElement.scrollWidth,
    cw: document.documentElement.clientWidth,
  }));
  expect(overflowGame.sw).toBeLessThanOrEqual(overflowGame.cw + 1);
  expect(tracked.errors).toEqual([]);
  expect(tracked.external).toEqual([]);
  await context.close();
});

test("reglages : volumes separes, qualite graphique et persistance", async ({ page }) => {
  test.slow();
  const tracked = trackErrors(page);
  await page.goto("./?debug=1");
  await page.getByRole("button", { name: /ENTRER DANS L'INSTANT/i }).click();
  await expect.poll(async () => (await engineState(page)).state, { timeout: 30_000 }).toBe("PLAYING");
  await page.locator("#hm-settings-btn").click();
  await expect(page.locator("#hm-settings")).toBeVisible();
  await expectAxeClean(page, "reglages 1440 x 900");
  const setRange = async (selector: string, value: number) => {
    await page.locator(selector).evaluate((el, v) => {
      const input = el as HTMLInputElement;
      input.value = String(v);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    }, value);
  };
  await setRange("#hm-music-volume", 30);
  await setRange("#hm-sfx-volume", 50);
  await page.locator('.hm-qbtn[data-quality="low"]').click();
  await expect(page.locator('.hm-qbtn[data-quality="low"]')).toHaveAttribute("aria-pressed", "true");
  const low = await page.evaluate(() => {
    const api = (window as unknown as { __hm: Record<string, any> }).__hm;
    const save = JSON.parse(window.localStorage.getItem("horloger-de-minuit-v1") || "{}");
    return {
      music: Number(api.audio.musicVolume),
      sfx: Number(api.audio.sfxVolume),
      shadows: Boolean(api.renderer.shadowMap.enabled),
      bloom: Boolean(api.bloom.enabled),
      quality: save?.settings?.quality,
      saveMusic: Number(save?.settings?.music),
      saveSfx: Number(save?.settings?.sfx),
    };
  });
  expect(low.music).toBeCloseTo(0.3, 5);
  expect(low.sfx).toBeCloseTo(0.5, 5);
  expect(low.shadows).toBe(false);
  expect(low.bloom).toBe(false);
  expect(low.quality).toBe("low");
  expect(low.saveMusic).toBeCloseTo(0.3, 5);
  expect(low.saveSfx).toBeCloseTo(0.5, 5);
  await page.locator('.hm-qbtn[data-quality="high"]').click();
  await expect
    .poll(async () =>
      page.evaluate(() => Boolean((window as unknown as { __hm: Record<string, any> }).__hm.bloom.enabled)),
    )
    .toBe(true);
  await page.locator("#hm-mute").click();
  await expect(page.locator("#hm-mute")).toHaveAttribute("aria-label", "Activer le son");
  await page.locator("#hm-settings-close").click();
  await expect(page.locator("#hm-settings")).toBeHidden();

  await page.reload();
  await expect(page.locator("#hm-settings-title")).toBeVisible();
  await page.locator("#hm-settings-title").click();
  await expect(page.locator("#hm-music-volume")).toHaveValue("30");
  await expect(page.locator("#hm-sfx-volume")).toHaveValue("50");
  await page.locator("#hm-settings-close").click();
  await page.getByRole("button", { name: /ENTRER DANS L'INSTANT/i }).click();
  await expect.poll(async () => (await engineState(page)).state, { timeout: 30_000 }).toBe("PLAYING");
  const restored = await page.evaluate(() => {
    const api = (window as unknown as { __hm: Record<string, any> }).__hm;
    return {
      music: Number(api.audio.musicVolume),
      sfx: Number(api.audio.sfxVolume),
      muted: Boolean(api.audio.muted),
      shadows: Boolean(api.renderer.shadowMap.enabled),
      bloom: Boolean(api.bloom.enabled),
    };
  });
  expect(restored.music).toBeCloseTo(0.3, 5);
  expect(restored.sfx).toBeCloseTo(0.5, 5);
  expect(restored.muted).toBe(true);
  expect(restored.shadows).toBe(true);
  expect(restored.bloom).toBe(true);
  await expect(page.locator("#hm-mute")).toHaveAttribute("aria-label", "Activer le son");
  expect(tracked.errors).toEqual([]);
  expect(tracked.external).toEqual([]);
});

test("sauvegarde : quartier resolu par sa mecanique, reprise et Minuit libre", async ({ browser }) => {
  test.slow();
  const context = await browser.newContext({
    baseURL: test.info().project.use.baseURL,
    viewport: { width: 900, height: 560 },
  });
  const page = await context.newPage();
  const tracked = trackErrors(page);
  await page.goto("./?debug=1");
  await page.getByRole("button", { name: /ENTRER DANS L'INSTANT/i }).click();
  await expect.poll(async () => (await engineState(page)).state, { timeout: 30_000 }).toBe("PLAYING");
  // Qualite basse pour garder un rendu fluide sous SwiftShader pendant la cinematique.
  await page.locator("#hm-settings-btn").click();
  await page.locator('.hm-qbtn[data-quality="low"]').click();
  await page.locator("#hm-settings-close").click();

  // Scenario de test : l'etat solutionne du Pont est place, puis la condition
  // reelle de QuarterNorth (patineur au levier sur le pont abaisse) declenche
  // la cinematique et l'ecriture de la sauvegarde, sans ecrire solvedFlags.
  await page.evaluate(() => {
    const api = (window as unknown as { __hm: Record<string, any> }).__hm;
    api.temporal.get("mill").t = 0.2;
    api.temporal.get("skater").t = 1;
  });
  await expect
    .poll(async () => (await engineState(page)).state, { timeout: 10_000 })
    .toBe("PUZZLE_SOLVED_CUTSCENE");
  await expect
    .poll(async () =>
      page.evaluate(() => JSON.parse(window.localStorage.getItem("horloger-de-minuit-v1") || "{}")?.solved),
    )
    .toEqual(["north"]);
  // La sauvegarde est ecrite des la resolution, avant la fin de la cinematique :
  // on recharge aussitot pour verifier la reprise.
  await page.reload();
  await page.getByRole("button", { name: /ENTRER DANS L'INSTANT/i }).click();
  await expect.poll(async () => (await engineState(page)).state, { timeout: 30_000 }).toBe("PLAYING");
  const resumed = await page.evaluate(() => {
    const api = (window as unknown as { __hm: Record<string, any> }).__hm;
    return {
      flags: [...api.solvedFlags],
      quarterSolved: Boolean(api.world.quarters[0].solved),
      sealBroken: Boolean(api.world.tower.seals[0].broken),
      saveSolved: JSON.parse(window.localStorage.getItem("horloger-de-minuit-v1") || "{}")?.solved,
    };
  });
  expect(resumed).toEqual({
    flags: [true, false, false, false],
    quarterSolved: true,
    sealBroken: true,
    saveSolved: ["north"],
  });
  await expectAxeClean(page, "reprise 900 x 560");

  // Minuit libre : une sauvegarde terminee debloque le bouton et restaure les quatre quartiers.
  await page.evaluate(() => {
    window.localStorage.setItem(
      "horloger-de-minuit-v1",
      JSON.stringify({
        version: 1,
        solved: ["north", "east", "south", "west"],
        finished: true,
        settings: { music: 0.7, sfx: 0.85, muted: false, quality: "auto" },
      }),
    );
  });
  await page.reload();
  await expect(page.locator("#hm-enter-free")).toBeVisible();
  await page.locator("#hm-enter-free").click();
  await expect.poll(async () => (await engineState(page)).state, { timeout: 30_000 }).toBe("PLAYING");
  const free = await page.evaluate(() => {
    const api = (window as unknown as { __hm: Record<string, any> }).__hm;
    return {
      flags: [...api.solvedFlags],
      quarters: api.world.quarters.map((q: { solved: boolean }) => Boolean(q.solved)),
      seals: api.world.tower.seals.map((s: { broken: boolean }) => Boolean(s.broken)),
      consoleReady: Boolean(api.world.tower.consoleReady),
    };
  });
  expect(free.flags).toEqual([true, true, true, true]);
  expect(free.quarters).toEqual([true, true, true, true]);
  expect(free.seals).toEqual([true, true, true, true]);
  expect(free.consoleReady).toBe(true);
  expect(tracked.errors).toEqual([]);
  expect(tracked.external).toEqual([]);
  await context.close();
});

test("mobile 320 x 568 : camera tactile, reglages et sauvegarde abimee", async ({ browser }) => {
  test.slow();
  const context = await browser.newContext({
    baseURL: test.info().project.use.baseURL,
    viewport: { width: 320, height: 568 },
    hasTouch: true,
    isMobile: true,
    deviceScaleFactor: 2,
  });
  const page = await context.newPage();
  const tracked = trackErrors(page);
  await page.goto("./?debug=1");
  const overflowing = await page.evaluate(() => ({
    sw: document.documentElement.scrollWidth,
    cw: document.documentElement.clientWidth,
  }));
  expect(overflowing.sw).toBeLessThanOrEqual(overflowing.cw + 1);
  // Une sauvegarde abimee ne bloque pas l'accueil et retombe sur les reglages par defaut.
  await page.evaluate(() => window.localStorage.setItem("horloger-de-minuit-v1", "{broken"));
  await page.reload();
  await expect(page.getByRole("button", { name: /ENTRER DANS L'INSTANT/i })).toBeVisible();
  await page.locator("#hm-settings-title").tap();
  await expect(page.locator("#hm-music-volume")).toHaveValue("70");
  await expectAxeClean(page, "reglages 320 x 568");
  await page.locator("#hm-settings-close").tap();
  await page.locator("#hm-enter").tap();
  await expect.poll(async () => (await engineState(page)).state, { timeout: 30_000 }).toBe("PLAYING");
  const sizes = await page.evaluate(() =>
    [...document.querySelectorAll(".hm-cam-btn, #hm-settings-btn")].map((item) => {
      const rect = item.getBoundingClientRect();
      return { w: rect.width, h: rect.height };
    }),
  );
  for (const item of sizes) {
    expect(item.w).toBeGreaterThanOrEqual(44);
    expect(item.h).toBeGreaterThanOrEqual(44);
  }
  const overflowGame = await page.evaluate(() => ({
    sw: document.documentElement.scrollWidth,
    cw: document.documentElement.clientWidth,
  }));
  expect(overflowGame.sw).toBeLessThanOrEqual(overflowGame.cw + 1);
  expect(tracked.errors).toEqual([]);
  expect(tracked.external).toEqual([]);
  await context.close();
});


test("mouvement reduit : attribut pose, camera de titre fixe, aucune erreur", async ({ page }) => {
  test.slow();
  await page.emulateMedia({ reducedMotion: "reduce" });
  const tracked = trackErrors(page);
  await page.goto("./?debug=1");
  await expect(page.locator('[data-reduced-motion="true"]')).toHaveCount(1);
  const camAt = () =>
    page.evaluate(() => {
      const camera = (window as unknown as { __hm: { camera: { position: { x: number; y: number; z: number } } } }).__hm.camera;
      return [camera.position.x, camera.position.y, camera.position.z];
    });
  const cam1 = await camAt();
  await page.waitForTimeout(700);
  const cam2 = await camAt();
  expect(Math.hypot(cam2[0] - cam1[0], cam2[1] - cam1[1], cam2[2] - cam1[2])).toBeLessThan(0.005);
  await expectAxeClean(page, "accueil mouvement reduit");
  await page.getByRole("button", { name: /ENTRER DANS L'INSTANT/i }).click();
  await expect.poll(async () => (await engineState(page)).state, { timeout: 30_000 }).toBe("PLAYING");
  await expectAxeClean(page, "partie mouvement reduit");
  expect(tracked.errors).toEqual([]);
  expect(tracked.external).toEqual([]);
});
