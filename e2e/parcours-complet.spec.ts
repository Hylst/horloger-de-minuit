import { expect, test, type Page } from "@playwright/test";

// Parcours complet de L'Horloger de Minuit avec les seules commandes du joueur :
// clic sur le sol pour marcher, Espace pour la Bulle Chronos, Q / D pour rembobiner ou
// avancer, Maj pour le reglage fin, F pour le Sablier d'Ancre et E pour la console.
// L'API de debug (window.__hm) sert uniquement a lire l'etat et a projeter un point du
// sol a l'ecran pour le clic ; aucune entite, aucun drapeau n'est ecrit directement.

interface Snapshot {
  state: string;
  avatar: { x: number; y: number; z: number };
  hourglass: boolean;
  flags: boolean[];
  quarters: boolean[];
  consoleReady: boolean;
  solved: string[];
  entities: Record<string, EntitySnap>;
}

interface EntitySnap {
  t: number;
  done: boolean;
  anchored: boolean;
  inBubble: boolean;
  ax: number;
  ay: number;
  az: number;
  lowered: boolean;
  leverHit: boolean;
  k: number;
  delivered: boolean;
  safe: boolean;
  crashed: boolean;
  extinguish: number;
  leverPresent: boolean;
}

const ENTITY_IDS = [
  "mill",
  "skater",
  "catAwning",
  "gift1",
  "gift2",
  "gift3",
  "father",
  "snowball",
  "auto1",
  "auto2",
  "auto3",
];

async function snapshot(page: Page): Promise<Snapshot> {
  return page.evaluate((ids) => {
    const api = (window as unknown as { __hm: Record<string, any> }).__hm;
    const entities: Record<string, any> = {};
    for (const id of ids) {
      const e = api.temporal.get(id);
      const s = e.state || {};
      entities[id] = {
        t: Number(e.t),
        done: Boolean(e.done),
        anchored: Boolean(e.anchored),
        inBubble: Boolean(e.inBubble),
        ax: Number(e.anchor.x),
        ay: Number(e.anchor.y),
        az: Number(e.anchor.z),
        lowered: Boolean(s.lowered),
        leverHit: Boolean(s.leverHit),
        k: Number(s.k ?? 0),
        delivered: Boolean(s.delivered),
        safe: Boolean(s.safe),
        crashed: Boolean(s.crashed),
        extinguish: Number(s.extinguish ?? 0),
        leverPresent: Boolean(s.ladderPresent),
      };
    }
    let solved: string[] = [];
    try {
      const raw = JSON.parse(window.localStorage.getItem("horloger-de-minuit-v1") || "{}");
      if (Array.isArray(raw.solved)) solved = raw.solved;
    } catch {
      solved = [];
    }
    return {
      state: String(api.state),
      avatar: { x: Number(api.avatar.pos.x), y: Number(api.avatar.pos.y), z: Number(api.avatar.pos.z) },
      hourglass: Boolean(api.temporal.hourglass),
      flags: api.solvedFlags.map(Boolean),
      quarters: api.world.quarters.map((q: { solved: boolean }) => Boolean(q.solved)),
      consoleReady: Boolean(api.world.tower.consoleReady),
      solved,
      entities,
    };
  }, ENTITY_IDS);
}

// Distance entre l'ancre d'une entite et le centre de la bulle (pieds + 1,1 m).
function bubbleDistance(s: Snapshot, id: string): number {
  const e = s.entities[id];
  return Math.hypot(e.ax - s.avatar.x, e.ay - (s.avatar.y + 1.1), e.az - s.avatar.z);
}

const BUBBLE_RADIUS = 5.5;

async function waitPlaying(page: Page, timeout = 90_000) {
  await expect.poll(async () => (await snapshot(page)).state, { timeout }).toBe("PLAYING");
}

async function holdUntil(
  page: Page,
  keys: string[],
  label: string,
  check: (s: Snapshot) => boolean,
  timeout = 90_000,
): Promise<Snapshot> {
  const down: string[] = [];
  for (const key of keys) {
    await page.keyboard.down(key);
    down.push(key);
  }
  const started = Date.now();
  try {
    let snap = await snapshot(page);
    while (!check(snap)) {
      if (Date.now() - started > timeout) {
        throw new Error(`Delai depasse (${label}) : ${JSON.stringify(snap.entities)}`);
      }
      await page.waitForTimeout(35);
      snap = await snapshot(page);
    }
    return snap;
  } finally {
    for (const key of down.reverse()) await page.keyboard.up(key);
  }
}

// Planifie un chemin sur la grille du monde avec world.walkable (lecture seule),
// puis le simplifie en segments directs verifies.
async function planPath(page: Page, tx: number, tz: number): Promise<Array<{ x: number; z: number }>> {
  return page.evaluate(
    ([goalX, goalZ]) => {
      const api = (window as unknown as { __hm: Record<string, any> }).__hm;
      const W = api.world;
      const step = 0.3;
      const lim = 23.1;
      const count = Math.round((2 * lim) / step) + 1;
      const toI = (v: number) => Math.max(0, Math.min(count - 1, Math.round((v + lim) / step)));
      const toV = (i: number) => -lim + i * step;
      const height = (x: number, z: number) => W.heightAt(x, z);
      const walkable = (x: number, z: number, y: number, r = 0.42) => Boolean(W.walkable(x, z, y, r));
      const idx = (ix: number, iz: number) => iz * count + ix;
      const start = toI(api.avatar.pos.x) + toI(api.avatar.pos.z) * count;
      const goal = toI(goalX) + toI(goalZ) * count;
      const prev = new Int32Array(count * count).fill(-2);
      const queue = new Int32Array(count * count);
      let head = 0;
      let tail = 0;
      queue[tail++] = start;
      prev[start] = -1;
      const dirs = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ];
      while (head < tail) {
        const cur = queue[head++];
        if (cur === goal) break;
        const cx = cur % count;
        const cz = Math.floor(cur / count);
        const px = toV(cx);
        const pz = toV(cz);
        const py = height(px, pz);
        for (const [dx, dz] of dirs) {
          const nx = cx + dx;
          const nz = cz + dz;
          if (nx < 0 || nz < 0 || nx >= count || nz >= count) continue;
          const ni = idx(nx, nz);
          if (prev[ni] !== -2) continue;
          const wx = toV(nx);
          const wz = toV(nz);
          const wy = height(wx, wz);
          if (wy - py > 0.5) continue;
          if (!walkable(wx, wz, py)) continue;
          prev[ni] = cur;
          queue[tail++] = ni;
        }
      }
      if (prev[goal] === -2) throw new Error("Chemin introuvable vers " + goalX + ", " + goalZ);
      const cells: Array<[number, number]> = [];
      let at = goal;
      while (at !== -1) {
        cells.push([toV(at % count), toV(Math.floor(at / count))]);
        at = prev[at];
      }
      cells.reverse();
      // Verification d'un segment direct, echantillonne, avec les hauteurs reelles.
      const segmentOk = (ax: number, az: number, bx: number, bz: number) => {
        const len = Math.hypot(bx - ax, bz - az);
        const n = Math.max(1, Math.ceil(len / 0.04));
        let y = height(ax, az);
        for (let i = 1; i <= n; i++) {
          const u = i / n;
          const x = ax + (bx - ax) * u;
          const z = az + (bz - az) * u;
          // Marge de 4 cm au-dela du rayon du joueur pour les coins rases.
          if (!walkable(x, z, y, 0.46)) return false;
          const ny = height(x, z);
          if (ny - y > 0.5) return false;
          y = ny;
        }
        return true;
      };
      const points = [...cells];
      const first = points[0];
      points[0] = [api.avatar.pos.x, api.avatar.pos.z];
      void first;
      const out: Array<{ x: number; z: number }> = [];
      let i = 0;
      while (i < points.length - 1) {
        let j = points.length - 1;
        while (j > i + 1 && !segmentOk(points[i][0], points[i][1], points[j][0], points[j][1])) j--;
        out.push({ x: points[j][0], z: points[j][1] });
        i = j;
      }
      if (!out.length) out.push({ x: goalX, z: goalZ });
      // Dernier point cale sur la cible exacte si elle est accessible.
      const last = out[out.length - 1];
      if (Math.hypot(last.x - goalX, last.z - goalZ) < 0.45 && segmentOk(last.x, last.z, goalX, goalZ)) {
        last.x = goalX;
        last.z = goalZ;
      }
      return out;
    },
    [tx, tz],
  );
}

async function avatarPos(page: Page): Promise<{ x: number; z: number }> {
  return page.evaluate(() => {
    const api = (window as unknown as { __hm: Record<string, any> }).__hm;
    return { x: Number(api.avatar.pos.x), z: Number(api.avatar.pos.z) };
  });
}

// Deplacement au clavier (ZQSD), avec la camera restee au nord. A chaque pas,
// le test lit le monde et choisit la direction ZQSD la plus directe encore
// praticable, ce qui contourne les collants de decor comme le ferait un joueur.
const KEY_DIRS: Array<{ keys: string[]; dx: number; dz: number }> = [
  { keys: ["w"], dx: 0, dz: -1 },
  { keys: ["d"], dx: 1, dz: 0 },
  { keys: ["s"], dx: 0, dz: 1 },
  { keys: ["q"], dx: -1, dz: 0 },
  { keys: ["w", "d"], dx: 1, dz: -1 },
  { keys: ["w", "q"], dx: -1, dz: -1 },
  { keys: ["s", "q"], dx: -1, dz: 1 },
  { keys: ["s", "d"], dx: 1, dz: 1 },
];

async function keyboardStep(page: Page, tx: number, tz: number): Promise<{ done: boolean; keys: string[] }> {
  return page.evaluate(
    ([gx, gz, dirs]) => {
      const api = (window as unknown as { __hm: Record<string, any> }).__hm;
      const W = api.world;
      const p = api.avatar.pos;
      const dx = gx - p.x;
      const dz = gz - p.z;
      const dist = Math.hypot(dx, dz);
      if (dist <= 0.4) return { done: true, keys: [] as string[] };
      const ux = dx / dist;
      const uz = dz / dist;
      let best: { keys: string[]; gain: number } | null = null;
      for (const stepLen of [0.34, 0.18]) {
        for (const dir of dirs) {
          const len = Math.hypot(dir.dx, dir.dz);
          const sx = (dir.dx / len) * stepLen;
          const sz = (dir.dz / len) * stepLen;
          if (!W.walkable(p.x + sx, p.z + sz, p.y, 0.42)) continue;
          if (dir.dx !== 0 && dir.dz !== 0) {
            if (!W.walkable(p.x + sx, p.z, p.y, 0.42)) continue;
            if (!W.walkable(p.x, p.z + sz, p.y, 0.42)) continue;
          }
          const gain = ((dir.dx / len) * ux + (dir.dz / len) * uz) * (stepLen > 0.3 ? 1 : 0.9);
          if (!best || gain > best.gain + 1e-6) best = { keys: dir.keys, gain };
        }
        if (best) break;
      }
      return { done: false, keys: best ? best.keys : [] as string[] };
    },
    [tx, tz, KEY_DIRS],
  );
}

async function keyboardMoveTo(page: Page, x: number, z: number) {
  const held = new Set<string>();
  const setKeys = async (wanted: string[]) => {
    for (const key of [...held]) {
      if (!wanted.includes(key)) {
        held.delete(key);
        await page.keyboard.up(key);
      }
    }
    for (const key of wanted) {
      if (!held.has(key)) {
        held.add(key);
        await page.keyboard.down(key);
      }
    }
  };
  const started = Date.now();
  try {
    let last = await avatarPos(page);
    while (Math.hypot(last.x - x, last.z - z) > 0.4) {
      if (Date.now() - started > 120_000) {
        throw new Error(`Clavier : avatar bloque avant (${x}, ${z}), arrive a (${last.x.toFixed(2)}, ${last.z.toFixed(2)})`);
      }
      const step = await keyboardStep(page, x, z);
      if (step.done) break;
      await setKeys(step.keys);
      await page.waitForTimeout(45);
      last = await avatarPos(page);
    }
  } finally {
    for (const key of [...held]) await page.keyboard.up(key);
  }
}

// Projection d'un point du sol (y = 0) a l'ecran : le clic touche le plan y = 0
// exactement a cet endroit, comme un clic du joueur sur le sol. Si l'interface
// recouvre ce point, le test marche avec ZQSD, autre commande reelle du joueur.
async function clickMoveTo(page: Page, x: number, z: number) {
  const target = await page.evaluate(
    ([wx, wz]) => {
      const api = (window as unknown as { __hm: Record<string, any> }).__hm;
      api.camera.updateMatrixWorld();
      const v = api.avatar.pos.clone().set(wx, 0, wz).project(api.camera);
      const rect = api.canvas.getBoundingClientRect();
      const sx = rect.left + ((v.x + 1) / 2) * rect.width;
      const sy = rect.top + ((1 - v.y) / 2) * rect.height;
      const el = document.elementFromPoint(sx, sy);
      // Le personnage projete : un clic trop proche touche l'Horloger et ouvre la Bulle.
      const a = api.avatar.pos.clone().add({ x: 0, y: 0.8, z: 0 }).project(api.camera);
      const ax = rect.left + ((a.x + 1) / 2) * rect.width;
      const ay = rect.top + ((1 - a.y) / 2) * rect.height;
      const awayFromAvatar = Math.hypot(sx - ax, sy - ay) > 55;
      return { sx, sy, hitsCanvas: el === api.canvas && awayFromAvatar };
    },
    [x, z],
  );
  if (!target.hitsCanvas) {
    await keyboardMoveTo(page, x, z);
    return;
  }
  await page.mouse.click(target.sx, target.sy);
  const started = Date.now();
  let last = { x: Number.NaN, z: Number.NaN };
  let lastDist = Number.POSITIVE_INFINITY;
  let lastProgress = Date.now();
  while (Date.now() - started < 8_000) {
    last = await avatarPos(page);
    const dist = Math.hypot(last.x - x, last.z - z);
    if (dist <= 0.4) return;
    if (dist < lastDist - 0.05) {
      lastDist = dist;
      lastProgress = Date.now();
    } else if (Date.now() - lastProgress > 2500) {
      break;
    }
    await page.waitForTimeout(80);
  }
  // Repli fiable sous WebGL logiciel lent : la camera peut encore bouger apres
  // une cinematique et decaler le clic, ou l'interface recouvrir le sol.
  await keyboardMoveTo(page, x, z);
}

async function settleCamera(page: Page) {
  const started = Date.now();
  while (Date.now() - started < 120_000) {
    const cam = await page.evaluate(() => {
      const api = (window as unknown as { __hm: Record<string, any> }).__hm;
      return { intro: Number(api.intro ?? 1), focus: Number(api.focusW ?? 0) };
    });
    if (cam.intro >= 0.995 && cam.focus <= 0.02) return;
    await page.waitForTimeout(120);
  }
}

async function walkTo(page: Page, x: number, z: number) {
  await settleCamera(page);
  const path = await planPath(page, x, z);
  let from = await avatarPos(page);
  for (const point of path) {
    const dx = point.x - from.x;
    const dz = point.z - from.z;
    const dist = Math.hypot(dx, dz);
    const parts = Math.max(1, Math.ceil(dist / 4));
    for (let i = 1; i <= parts; i++) {
      await clickMoveTo(page, from.x + (dx * i) / parts, from.z + (dz * i) / parts);
    }
    from = point;
  }
}

test("parcours complet : les quatre enigmes et la finale par les seules commandes", async ({ browser }) => {
  test.setTimeout(1_800_000);
  const context = await browser.newContext({
    baseURL: test.info().project.use.baseURL,
    viewport: { width: 820, height: 360 },
  });
  const page = await context.newPage();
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

  await page.goto("./?debug=1");
  await page.getByRole("button", { name: /ENTRER DANS L'INSTANT/i }).click();
  await waitPlaying(page);
  // Qualite Basse par le panneau Reglages pour un rendu fluide sous WebGL logiciel.
  await page.locator("#hm-settings-btn").click();
  await page.locator('.hm-qbtn[data-quality="low"]').click();
  await page.locator("#hm-settings-close").click();

  // ---------- 1. Le Pont du Patineur (Nord) ----------
  // Assez pres de la roue pour l'ancrer, assez loin du levier pour ne pas
  // retenir aussi le patineur a l'arrivee.
  await walkTo(page, 6.2, -19.2);
  let snap = await snapshot(page);
  expect(snap.entities.mill.t).toBeCloseTo(0.55, 2);
  expect(snap.entities.mill.lowered).toBe(false);
  // Le panneau des objets rembobinables nomme le moulin et son etat.
  await page.keyboard.down("Space");
  await expect(page.locator("#hm-bubble-panel")).toBeVisible();
  await expect(page.locator("#hm-bubble-list")).toContainText("Moulin");
  await expect(page.locator("#hm-bubble-list")).toContainText("pont levé");
  await page.keyboard.up("Space");
  await expect(page.locator("#hm-bubble-panel")).toBeHidden();
  // Rembobiner le moulin avec la Bulle (Espace + Q) jusqu'au pont abaisse.
  snap = await holdUntil(page, ["Space", "q"], "rembobiner le moulin", (s) => s.entities.mill.t <= 0.205);
  expect(snap.entities.mill.lowered).toBe(true);
  expect(snap.entities.mill.anchored).toBe(false);
  // Poser le Sablier d'Ancre au pied de l'Horloger pour figer le moulin.
  await page.keyboard.press("f");
  await expect.poll(async () => (await snapshot(page)).entities.mill.anchored).toBe(true);
  snap = await snapshot(page);
  expect(snap.hourglass).toBe(true);
  expect(snap.entities.skater.anchored).toBe(false);
  // Gagner le tablier du pont abaisse : la bulle couvre tout le trajet du patineur.
  await walkTo(page, 2.4, -14.9);
  snap = await snapshot(page);
  expect(bubbleDistance(snap, "skater")).toBeLessThan(BUBBLE_RADIUS);
  snap = await holdUntil(page, ["Space", "d"], "avancer le patineur", (s) => s.flags[0]);
  expect(snap.quarters[0]).toBe(true);
  expect(snap.entities.mill.t).toBeLessThan(0.21);
  expect(snap.entities.mill.lowered).toBe(true);
  await waitPlaying(page);
  snap = await snapshot(page);
  expect(snap.solved).toEqual(["north"]);
  expect(snap.entities.mill.done).toBe(true);
  expect(snap.entities.skater.done).toBe(true);

  // ---------- 2. La Cascade de Cadeaux (Est) ----------
  await walkTo(page, 12.4, 2.0);
  snap = await snapshot(page);
  expect(snap.entities.catAwning.t).toBeCloseTo(0.2, 2);
  // Avancer le chat jusqu'a la toile tendue (t autour de 0,5), presents encore en vol.
  snap = await holdUntil(page, ["Space", "d"], "tendre la toile", (s) => s.entities.catAwning.t >= 0.49);
  expect(snap.entities.catAwning.t).toBeLessThan(0.57);
  expect(snap.entities.gift1.delivered).toBe(false);
  expect(snap.entities.gift2.delivered).toBe(false);
  expect(snap.entities.gift3.delivered).toBe(false);
  // Figer le chat et la toile avec le Sablier.
  await page.keyboard.press("f");
  await expect.poll(async () => (await snapshot(page)).entities.catAwning.anchored).toBe(true);
  // Se placer pres de la chemisee : la bulle couvre le depart du cadeau 1
  // (encore suspendu haut) comme l'arrivee des trois presents.
  await walkTo(page, 15.2, 0.0);
  snap = await snapshot(page);
  expect(snap.entities.gift1.t).toBeCloseTo(0.2, 2);
  expect(bubbleDistance(snap, "gift1")).toBeLessThan(BUBBLE_RADIUS);
  expect(bubbleDistance(snap, "gift2")).toBeLessThan(BUBBLE_RADIUS);
  expect(bubbleDistance(snap, "gift3")).toBeLessThan(BUBBLE_RADIUS);
  snap = await holdUntil(page, ["Space", "d"], "livrer les cadeaux", (s) => s.flags[1]);
  expect(snap.entities.gift1.done).toBe(true);
  expect(snap.entities.gift2.done).toBe(true);
  expect(snap.entities.gift3.done).toBe(true);
  await waitPlaying(page);
  snap = await snapshot(page);
  expect(snap.solved).toEqual(["north", "east"]);

  // ---------- 3. L'Avalanche et l'Etoile du Sapin (Sud) ----------
  // Point d'ancrage de la boule choisi loin de l'echelle : le Sablier ne doit pas
  // retenir le pere quand il redescend avant d'avoir range l'echelle.
  await walkTo(page, -1.2, 14.4);
  // Le Sablier d'Ancre est pose pres de la boule de neige, sans ouvrir la bulle.
  await page.keyboard.press("f");
  await expect.poll(async () => (await snapshot(page)).entities.snowball.anchored).toBe(true);
  snap = await snapshot(page);
  expect(snap.hourglass).toBe(true);
  const frozenSnow = snap.entities.snowball.t;
  expect(frozenSnow).toBeCloseTo(0.52, 2);
  // Avancer le pere de famille jusqu'a ce que l'etoile soit posee et l'echelle rangee.
  await walkTo(page, 2.8, 15.3);
  snap = await holdUntil(page, ["Space", "d"], "poser l'etoile", (s) => s.entities.father.t >= 0.99);
  expect(snap.entities.father.safe).toBe(true);
  expect(snap.entities.father.leverPresent).toBe(false);
  expect(snap.entities.snowball.t).toBeCloseTo(frozenSnow, 5);
  expect(snap.entities.snowball.crashed).toBe(false);
  // Revenir pres du Sablier pour le reprendre : la boule se libere.
  await walkTo(page, -1.2, 14.4);
  await page.keyboard.press("f");
  await expect.poll(async () => (await snapshot(page)).entities.snowball.anchored).toBe(false);
  snap = await snapshot(page);
  expect(snap.hourglass).toBe(false);
  // Premier temps : la boule descend la pente et grimpe le tremplin.
  await walkTo(page, 1.0, 14.5);
  snap = await holdUntil(page, ["Space", "d"], "lancer la boule", (s) => s.entities.snowball.t >= 0.70);
  expect(snap.entities.snowball.crashed).toBe(false);
  // Deplacement de la bulle vers le brasero, puis fin de la trajectoire.
  await walkTo(page, 10.0, 12.2);
  snap = await snapshot(page);
  expect(bubbleDistance(snap, "snowball")).toBeLessThan(BUBBLE_RADIUS);
  snap = await holdUntil(page, ["Space", "d"], "eteindre le brasero", (s) => s.flags[2]);
  expect(snap.entities.snowball.crashed).toBe(false);
  expect(snap.entities.snowball.extinguish).toBeGreaterThan(0.98);
  await waitPlaying(page);
  snap = await snapshot(page);
  expect(snap.solved).toEqual(["north", "east", "south"]);

  // ---------- 4. Le Carillon des Automates (Ouest) ----------
  // Desaccordage un a un avec Maj (reglage fin), chaque automate etant seul dans la bulle.
  await walkTo(page, -17.3, 1.6);
  snap = await snapshot(page);
  expect(bubbleDistance(snap, "auto1")).toBeLessThan(BUBBLE_RADIUS);
  expect(bubbleDistance(snap, "auto2")).toBeGreaterThan(BUBBLE_RADIUS);
  expect(bubbleDistance(snap, "auto3")).toBeGreaterThan(BUBBLE_RADIUS);
  // Forme non coloree du premier automate : rond.
  await page.keyboard.down("Space");
  await expect(page.locator("#hm-bubble-list")).toContainText("Automate Bleu (rond)");
  await expect(page.locator("#hm-bubble-list")).toContainText("marteau levé");
  await page.keyboard.up("Space");
  await expect(page.locator("#hm-bubble-panel")).toBeHidden();
  snap = await holdUntil(page, ["Shift", "Space", "d"], "accorder l'automate bleu", (s) => s.entities.auto1.t >= 0.48);
  expect(snap.entities.auto1.t).toBeLessThan(0.5);
  expect(snap.entities.auto2.t).toBeCloseTo(0.47, 2);
  expect(snap.entities.auto3.t).toBeCloseTo(0.41, 2);

  await walkTo(page, -13.5, -4.8);
  snap = await snapshot(page);
  expect(bubbleDistance(snap, "auto1")).toBeGreaterThan(BUBBLE_RADIUS);
  expect(bubbleDistance(snap, "auto2")).toBeLessThan(BUBBLE_RADIUS);
  expect(bubbleDistance(snap, "auto3")).toBeGreaterThan(BUBBLE_RADIUS);
  snap = await holdUntil(page, ["Shift", "Space", "q"], "accorder l'automate or", (s) => s.entities.auto2.t <= 0.46);
  expect(snap.entities.auto2.t).toBeGreaterThan(0.44);
  expect(snap.entities.auto3.t).toBeCloseTo(0.41, 2);

  await walkTo(page, -9.3, 1.6);
  snap = await snapshot(page);
  expect(bubbleDistance(snap, "auto1")).toBeGreaterThan(BUBBLE_RADIUS);
  expect(bubbleDistance(snap, "auto2")).toBeGreaterThan(BUBBLE_RADIUS);
  expect(bubbleDistance(snap, "auto3")).toBeLessThan(BUBBLE_RADIUS);
  // Forme non coloree du troisieme automate : triangle.
  await page.keyboard.down("Space");
  await expect(page.locator("#hm-bubble-list")).toContainText("Automate Rouge (triangle)");
  await page.keyboard.up("Space");
  await expect(page.locator("#hm-bubble-panel")).toBeHidden();
  snap = await holdUntil(page, ["Shift", "Space", "d"], "accorder l'automate rouge", (s) => s.entities.auto3.t >= 0.42);
  expect(snap.entities.auto3.t).toBeLessThan(0.5);
  const ordered = snap.entities;
  expect(ordered.auto1.t).toBeGreaterThan(ordered.auto2.t);
  expect(ordered.auto2.t).toBeGreaterThan(ordered.auto3.t);

  // Sous le kiosque, les trois automates chantent ensemble dans l'ordre bleu, or, rouge.
  await walkTo(page, -13.5, 1.4);
  snap = await snapshot(page);
  expect(bubbleDistance(snap, "auto1")).toBeLessThan(BUBBLE_RADIUS);
  expect(bubbleDistance(snap, "auto2")).toBeLessThan(BUBBLE_RADIUS);
  expect(bubbleDistance(snap, "auto3")).toBeLessThan(BUBBLE_RADIUS);
  snap = await holdUntil(page, ["Space", "d"], "carillon des automates", (s) => s.flags[3]);
  await waitPlaying(page);
  snap = await snapshot(page);
  expect(snap.consoleReady).toBe(true);
  expect(snap.solved).toEqual(["north", "east", "south", "west"]);
  expect(snap.flags).toEqual([true, true, true, true]);

  // ---------- Finale : monter l'escalier de la tour et presser E ----------
  await walkTo(page, 0, 8.8);
  await walkTo(page, 0, 5.8);
  snap = await snapshot(page);
  expect(snap.avatar.y).toBeGreaterThan(0.5);
  await expect(page.locator("#hm-prompt")).toHaveClass(/show/);
  await page.keyboard.press("e");
  await expect.poll(async () => (await snapshot(page)).state, { timeout: 30_000 }).toBe("MIDNIGHT_FINALE");
  await expect(page.locator("#hm-finale")).toHaveClass(/on/);
  expect(errors).toEqual([]);
  expect(external).toEqual([]);
  await context.close();
});
