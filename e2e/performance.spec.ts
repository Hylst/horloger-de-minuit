import { expect, test, type Page } from "@playwright/test";

async function enterGame(page: Page) {
  await page.goto("./?debug=1");
  await page.getByRole("button", { name: /ENTRER DANS L'INSTANT/i }).click();
  await expect
    .poll(async () => page.evaluate(() => String((window as unknown as { __hm?: Record<string, any> }).__hm?.state ?? "")), {
      timeout: 30_000,
    })
    .toBe("PLAYING");
}

function trackErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(String(error)));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  return errors;
}

test("performance : Basse en rendu direct, Haute avec post et ombres statiques, bascule a chaud", async ({ page }) => {
  test.setTimeout(180_000);
  const errors = trackErrors(page);
  await enterGame(page);

  await page.locator("#hm-settings-btn").click();
  await page.locator('.hm-qbtn[data-quality="low"]').click();
  await page.locator("#hm-settings-close").click();
  const low = await page.evaluate(() => {
    const api = (window as unknown as { __hm: Record<string, any> }).__hm;
    return {
      post: Boolean(api.usePost),
      shadows: Boolean(api.renderer.shadowMap.enabled),
      autoUpdate: Boolean(api.renderer.shadowMap.autoUpdate),
      bloom: Boolean(api.bloom.enabled),
      ratio: Number(api.renderer.getPixelRatio()),
      shadowSize: Number(api.world.moon.shadow.mapSize.x),
      lights: api.scene.children.filter((o: { isLight?: boolean }) => o.isLight).length,
      calls: Number(api.perf?.drawCalls ?? 0),
    };
  });
  expect(low.post).toBe(false);
  expect(low.shadows).toBe(false);
  expect(low.autoUpdate).toBe(false);
  expect(low.bloom).toBe(false);
  expect(low.ratio).toBe(1);
  expect(low.shadowSize).toBeLessThanOrEqual(1024);
  expect(low.lights).toBeLessThanOrEqual(6);
  await expect.poll(async () => page.evaluate(() => Number((window as unknown as { __hm: Record<string, any> }).__hm.perf.drawCalls)), { timeout: 30_000 }).toBeGreaterThan(0);
  const lowCalls = await page.evaluate(() => Number((window as unknown as { __hm: Record<string, any> }).__hm.perf.drawCalls));
  expect(lowCalls).toBeLessThan(600);

  // Bascule a chaud vers Haute, sans rechargement.
  await page.locator("#hm-settings-btn").click();
  await page.locator('.hm-qbtn[data-quality="high"]').click();
  await page.locator("#hm-settings-close").click();
  await expect
    .poll(
      async () =>
        page.evaluate(() => {
          const api = (window as unknown as { __hm: Record<string, any> }).__hm;
          return {
            post: Boolean(api.usePost),
            shadows: Boolean(api.renderer.shadowMap.enabled),
            bloom: Boolean(api.bloom.enabled),
            tilt: Boolean(api.tilt.enabled),
          };
        }),
      { timeout: 30_000 }
    )
    .toEqual({ post: true, shadows: true, bloom: true, tilt: true });
  await expect
    .poll(async () => page.evaluate(() => Number((window as unknown as { __hm: Record<string, any> }).__hm.perf.drawCalls)), { timeout: 30_000 })
    .toBeGreaterThan(0);
  const high = await page.evaluate(() => {
    const api = (window as unknown as { __hm: Record<string, any> }).__hm;
    return {
      ratio: Number(api.renderer.getPixelRatio()),
      autoUpdate: Boolean(api.renderer.shadowMap.autoUpdate),
      calls: Number(api.perf.drawCalls),
      samples: Number(api.composer.renderTarget1.samples),
      caption: String(document.querySelector("#hm-perf")?.textContent ?? ""),
    };
  });
  expect(high.autoUpdate).toBe(false);
  expect(high.ratio).toBeLessThanOrEqual(1.5);
  expect(high.samples).toBeLessThanOrEqual(2);
  expect(high.calls).toBeLessThan(600);
  expect(high.caption).toMatch(/FPS.*appels/);
  expect(errors).toEqual([]);
});

test("flou de miniature : case a cocher, effet a chaud et persistance", async ({ page }) => {
  test.setTimeout(180_000);
  const errors = trackErrors(page);
  await enterGame(page);
  await page.locator("#hm-settings-btn").click();
  await page.locator('.hm-qbtn[data-quality="high"]').click();
  const blur = page.locator("#hm-tilt-blur");
  await expect(blur).toBeChecked();
  await page.locator("#hm-settings-close").click();
  await expect
    .poll(async () => page.evaluate(() => Number((window as unknown as { __hm: Record<string, any> }).__hm.tilt.uniforms.uBlur.value)), {
      timeout: 30_000,
    })
    .toBeGreaterThan(0.05);

  await page.locator("#hm-settings-btn").click();
  await blur.uncheck();
  await page.locator("#hm-settings-close").click();
  const off = await page.evaluate(() => {
    const api = (window as unknown as { __hm: Record<string, any> }).__hm;
    const save = JSON.parse(window.localStorage.getItem("horloger-de-minuit-v1") || "{}");
    return { tiltBlur: api.tiltBlur, saved: save?.settings?.tiltBlur };
  });
  expect(off).toEqual({ tiltBlur: false, saved: false });
  await expect
    .poll(async () => page.evaluate(() => Number((window as unknown as { __hm: Record<string, any> }).__hm.tilt.uniforms.uBlur.value)), {
      timeout: 30_000,
    })
    .toBe(0);

  await page.reload();
  await expect(page.locator("#hm-settings-title")).toBeVisible({ timeout: 30_000 });
  await page.locator("#hm-settings-title").click();
  await expect(page.locator("#hm-tilt-blur")).not.toBeChecked();
  await page.locator("#hm-tilt-blur").check();
  const saved = await page.evaluate(() => JSON.parse(window.localStorage.getItem("horloger-de-minuit-v1") || "{}")?.settings?.tiltBlur);
  expect(saved).toBe(true);
  expect(errors).toEqual([]);
});

test("chargement : ecran d'attente, titre, compteur de perf seulement en mode debug", async ({ page }) => {
  test.setTimeout(180_000);
  const errors = trackErrors(page);
  await page.goto("./?debug=1", { waitUntil: "domcontentloaded" });
  await expect(page.locator("#hm-boot")).toBeVisible();
  await expect(page.getByRole("button", { name: /ENTRER DANS L'INSTANT/i })).toBeVisible({ timeout: 30_000 });
  await expect(page.locator("#hm-boot")).toHaveCount(0);
  await expect(page.locator("#hm-perf")).toBeVisible();
  await expect.poll(async () => String(await page.locator("#hm-perf").textContent()), { timeout: 30_000 }).toMatch(/FPS.*appels/);
  await page.goto("./");
  await expect(page.getByRole("button", { name: /ENTRER DANS L'INSTANT/i })).toBeVisible({ timeout: 30_000 });
  await expect(page.locator("#hm-boot")).toHaveCount(0);
  await expect(page.locator("#hm-perf")).toHaveCount(0);
  expect(errors).toEqual([]);
});
