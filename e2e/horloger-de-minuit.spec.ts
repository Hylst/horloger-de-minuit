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
  await page.waitForTimeout(900);
  await page.keyboard.up("KeyD");
  await page.keyboard.up("Space");
  const after = await engineState(page);
  expect(after.firstT).toBeGreaterThan(before.firstT + 0.01);

  await page.keyboard.press("KeyF");
  await expect.poll(async () => (await engineState(page)).hourglass).toBe(true);
  await page.keyboard.press("KeyF");
  await expect.poll(async () => (await engineState(page)).hourglass).toBe(false);

  await expectAxeClean(page, "partie 1440 x 900");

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
  const overflowGame = await page.evaluate(() => ({
    sw: document.documentElement.scrollWidth,
    cw: document.documentElement.clientWidth,
  }));
  expect(overflowGame.sw).toBeLessThanOrEqual(overflowGame.cw + 1);
  expect(tracked.errors).toEqual([]);
  expect(tracked.external).toEqual([]);
  await context.close();
});
