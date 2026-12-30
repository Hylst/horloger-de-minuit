import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

async function enterGame(page: Page) {
  await page.goto("./?debug=1");
  await page.getByRole("button", { name: /ENTRER DANS L'INSTANT/i }).click();
  await expect
    .poll(async () => page.evaluate(() => String((window as unknown as { __hm?: Record<string, any> }).__hm?.state ?? "")), {
      timeout: 30_000,
    })
    .toBe("PLAYING");
  await page.locator("#hm-settings-btn").click();
  await page.locator('.hm-qbtn[data-quality="low"]').click();
  await page.locator("#hm-settings-close").click();
}

async function expectAxeClean(page: Page, label: string) {
  const results = await new AxeBuilder({ page }).analyze();
  const summary = results.violations.map(
    (violation) => `${violation.id} [${violation.impact}] ${violation.nodes.map((node) => node.target.join(" ")).join(" | ")}`,
  );
  expect(summary, `${label} : ${summary.join(" ; ")}`).toEqual([]);
}

test("clavier : WASD/ZQSD physiques, camera Q/E et AZERTY sans conflit", async ({ page }) => {
  test.setTimeout(180_000);
  await enterGame(page);
  const spot = await page.evaluate(() => {
    const api = (window as unknown as { __hm: Record<string, any> }).__hm;
    for (let x = -6; x <= 6; x += 0.5) {
      for (let z = -6; z <= 6; z += 0.5) {
        if (
          api.world.walkable(x, z, 0, 0.5) &&
          api.world.walkable(x - 2, z, 0, 0.5) &&
          api.world.walkable(x + 2, z, 0, 0.5)
        ) {
          return { x, z };
        }
      }
    }
    return null;
  });
  expect(spot).not.toBeNull();
  const reset = async () => {
    await page.evaluate(({ x, z }) => {
      const api = (window as unknown as { __hm: Record<string, any> }).__hm;
      api.avatar.pos.set(x, 0, z);
      api.avatar.vel?.set(0, 0, 0);
      api.avatar.setTarget(null);
      api.cam.tYaw = 0;
      api.cam.yaw = 0;
    }, spot!);
    await page.waitForTimeout(250);
  };
  const read = () =>
    page.evaluate(() => {
      const api = (window as unknown as { __hm: Record<string, any> }).__hm;
      return { x: Number(api.avatar.pos.x), z: Number(api.avatar.pos.z), yaw: Number(api.cam.tYaw) };
    });

  await reset();
  const beforeA = await read();
  await page.keyboard.down("a");
  await expect.poll(async () => (await read()).x, { timeout: 8000 }).toBeLessThan(beforeA.x - 0.08);
  await page.keyboard.up("a");
  await page.waitForTimeout(120);
  const afterA = await read();
  expect(Math.abs(afterA.yaw - beforeA.yaw)).toBeLessThan(0.01);

  await reset();
  const beforeQ = await read();
  await page.keyboard.down("q");
  await expect
    .poll(async () => Math.abs((await read()).yaw - beforeQ.yaw), { timeout: 8000 })
    .toBeGreaterThan(0.05);
  await page.keyboard.up("q");
  await page.waitForTimeout(120);
  const afterQ = await read();
  expect(Math.abs(afterQ.x - beforeQ.x)).toBeLessThan(0.05);

  await reset();
  const beforeE = await read();
  await page.keyboard.down("e");
  await expect
    .poll(async () => Math.abs((await read()).yaw - beforeE.yaw), { timeout: 8000 })
    .toBeGreaterThan(0.05);
  await page.keyboard.up("e");
  await page.waitForTimeout(120);
  const afterE = await read();
  expect(Math.abs(afterE.yaw - beforeE.yaw)).toBeGreaterThan(0.05);

  // Clavier AZERTY simule : la touche physique KeyA porte le 'q' francais et doit
  // deplacer a gauche ; la touche physique KeyQ porte le 'a' francais et tourne la camera.
  await reset();
  const beforeAzerty = await read();
  await page.evaluate(() => {
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "q", code: "KeyA", bubbles: true }));
  });
  await expect.poll(async () => (await read()).x, { timeout: 8000 }).toBeLessThan(beforeAzerty.x - 0.05);
  await page.evaluate(() => {
    window.dispatchEvent(new KeyboardEvent("keyup", { key: "q", code: "KeyA", bubbles: true }));
  });
  await page.waitForTimeout(120);
  const afterAzerty = await read();
  expect(Math.abs(afterAzerty.yaw - beforeAzerty.yaw)).toBeLessThan(0.01);
  await page.evaluate(() => {
    const api = (window as unknown as { __hm: Record<string, any> }).__hm;
    api.avatar.vel?.set(0, 0, 0);
  });
  await page.waitForTimeout(120);
  const beforeAzertyCam = await read();
  await page.evaluate(() => {
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "a", code: "KeyQ", bubbles: true }));
  });
  await expect
    .poll(async () => Math.abs((await read()).yaw - beforeAzertyCam.yaw), { timeout: 8000 })
    .toBeGreaterThan(0.05);
  await page.evaluate(() => {
    window.dispatchEvent(new KeyboardEvent("keyup", { key: "a", code: "KeyQ", bubbles: true }));
  });
  await page.waitForTimeout(120);
  const afterAzertyCam = await read();
  expect(Math.abs(afterAzertyCam.x - beforeAzertyCam.x)).toBeLessThan(0.05);
});

test("reglages : les fleches pilotent les curseurs sans bouger le jeu", async ({ page }) => {
  test.setTimeout(180_000);
  await enterGame(page);
  const before = await page.evaluate(() => {
    const api = (window as unknown as { __hm: Record<string, any> }).__hm;
    return { x: Number(api.avatar.pos.x), z: Number(api.avatar.pos.z) };
  });
  await page.locator("#hm-settings-btn").click();
  await page.locator("#hm-music-volume").focus();
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  await expect(page.locator("#hm-music-volume")).toHaveValue("60");
  await expect(page.locator("#hm-music-out")).toHaveText("60 %");
  const savedMusic = await page.evaluate(
    () => JSON.parse(window.localStorage.getItem("horloger-de-minuit-v1") || "{}")?.settings?.music,
  );
  expect(savedMusic).toBeCloseTo(0.6, 5);

  // Pendant que les reglages sont ouverts, le clavier ne doit ni ouvrir la bulle
  // ni deplacer l'Horloger.
  await page.keyboard.down("Space");
  await page.keyboard.down("w");
  await page.waitForTimeout(350);
  await expect(page.locator("#hm-bubble-panel")).toBeHidden();
  await page.keyboard.up("w");
  await page.keyboard.up("Space");
  const during = await page.evaluate(() => {
    const api = (window as unknown as { __hm: Record<string, any> }).__hm;
    return { x: Number(api.avatar.pos.x), z: Number(api.avatar.pos.z) };
  });
  expect(during).toEqual(before);

  await page.locator("#hm-settings-close").click();
  const focusedCanvas = await page.evaluate(
    () => document.activeElement === (window as unknown as { __hm: Record<string, any> }).__hm.canvas,
  );
  expect(focusedCanvas).toBe(true);
});

test("indice : premier murmure immediat puis delai de 20 s", async ({ page }) => {
  test.setTimeout(180_000);
  await enterGame(page);
  const hints = await page.evaluate(() => {
    const api = (window as unknown as { __hm: Record<string, any> }).__hm;
    const q = api.world.quarters[0];
    api.avatar.pos.set(q.center.x, 0, q.center.z);
    api.avatar.setTarget(null);
    return [...q.hints];
  });
  await page.waitForTimeout(400);
  await page.locator("#hm-hint").click();
  await expect(page.locator("#hm-hintcard")).toHaveText(hints[0]);
  await page.locator("#hm-hint").click();
  await expect(page.locator("#hm-hintcard")).toContainText(/Le Temps se tait encore/);
  await expect(page.locator("#hm-hintcard")).toContainText(/\d+ s/);
  await page.evaluate(() => {
    const api = (window as unknown as { __hm: Record<string, any> }).__hm;
    api.stuck.north = 25;
  });
  await page.waitForTimeout(200);
  await expect(page.locator("#hm-hint")).toHaveClass(/ready/);
  await page.locator("#hm-hint").click();
  await expect(page.locator("#hm-hintcard")).toHaveText(hints[1]);
});

test("objectif, progression, aria-live et confirmation avant effacement", async ({ page }) => {
  test.setTimeout(180_000);
  await page.addInitScript(() => {
    try {
      if (localStorage.getItem("horloger-de-minuit-v1")) return;
      localStorage.setItem(
        "horloger-de-minuit-v1",
        JSON.stringify({
          version: 1,
          solved: ["north"],
          finished: true,
          settings: { music: 0.6, sfx: 0.85, muted: false, quality: "low" },
        }),
      );
    } catch {
      // stockage indisponible : le test verifie le parcours normal sans sauvegarde
    }
  });
  await page.goto("./?debug=1");
  await expect(page.locator("#hm-title")).toContainText(/quatre sceaux/i);
  await expectAxeClean(page, "accueil objectif");
  await page.getByRole("button", { name: /ENTRER DANS L'INSTANT/i }).click();
  await expect
    .poll(async () => page.evaluate(() => String((window as unknown as { __hm?: Record<string, any> }).__hm?.state ?? "")), {
      timeout: 30_000,
    })
    .toBe("PLAYING");
  await expect(page.locator("#hm-dlabel")).toContainText("1/4 sceaux");
  await expect(page.locator("#hm-hintcard")).toHaveAttribute("aria-live", "polite");
  await expect(page.locator("#hm-toast")).toHaveAttribute("aria-live", "polite");
  await expect(page.locator("#hm-narr")).toHaveAttribute("aria-live", "polite");
  await page.locator("#hm-helphint").click();
  await expect(page.locator("#hm-help")).toContainText(/But/i);
  await expect(page.locator("#hm-help")).toContainText(/quatre sceaux|4 sceaux/i);

  await page.evaluate(() => {
    const api = (window as unknown as { __hm: Record<string, any> }).__hm;
    api.solvedFlags = [true, true, false, false];
  });
  await page.waitForTimeout(200);
  await expect(page.locator("#hm-dlabel")).toContainText("2/4 sceaux");
  await page.evaluate(() => {
    const api = (window as unknown as { __hm: Record<string, any> }).__hm;
    api.solvedFlags = [true, true, true, true];
  });
  await page.waitForTimeout(200);
  await expect(page.locator("#hm-dlabel")).toContainText(/4\/4 sceaux.*tour/i);

  // Ecran de fin : le premier clic arme la confirmation, le second efface.
  await page.evaluate(() => {
    const api = (window as unknown as { __hm: Record<string, any> }).__hm;
    api.startFinale();
    api.ui.finaleEnd();
  });
  await expect(page.locator("#hm-finale")).toHaveClass(/on/);
  const replay = page.locator("#hm-replay");
  await replay.click();
  await expect(replay).toContainText(/confirmer/i);
  const stillSaved = await page.evaluate(
    () => JSON.parse(window.localStorage.getItem("horloger-de-minuit-v1") || "{}")?.solved,
  );
  expect(stillSaved).toEqual(["north"]);
  await Promise.all([page.waitForNavigation({ waitUntil: "domcontentloaded" }), replay.click()]);
  await expect(page.locator("#hm-enter")).toBeVisible();
  const cleared = await page.evaluate(() => JSON.parse(window.localStorage.getItem("horloger-de-minuit-v1") || "{}"));
  expect(cleared.solved).toEqual([]);
  expect(cleared.finished).toBe(false);
  expect(cleared.settings.music).toBeCloseTo(0.6, 5);
  expect(cleared.settings.quality).toBe("low");
});
