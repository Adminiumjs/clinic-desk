/**
 * A PRACTICE'S OWN SKIN, ON A BUILT ADMINIUM.
 *
 * One server, the app on two databases (two practices), and two different
 * `local-…-skin` packages uploaded as an owner uploads them (Fernlight, and
 * the same renamed Moss):
 *  - each install's config hands out its own skin, and each file route serves
 *    only its own files at its own pin; Studio says which practice wears which;
 *  - the hostile packages never reach a patient: a catalogue key under another
 *    publisher, a script, an SVG, a path out of the package, a file over its
 *    size, a link to `javascript:` or to another host, an input field, a prop
 *    the page never gives, a slot inside a screen's main, a legal slot, a skin
 *    for another major; a second skin attached to a practice that wears one is
 *    kept aside (one per customer surface);
 *  - in a real browser the skin draws its header and footer with the page's
 *    own controls whole and visible, and steps aside where it must: every
 *    screen is a rules screen (tier B), so the main content is the practice's
 *    own in its own face, finding a time and the booking form among them; the
 *    booking's press is the kit's, outside every slot, in its locked face and
 *    words, in the worn skin's accent; its dark accent wins; at 390 its
 *    `@container practice` rules apply; the footer's link to the earlier-time
 *    list is that page's own address; `?skin=off` draws the practice's own
 *    look; a skin that hides the theme switch gets the practice's own header;
 *    CSS that tries to leave its slot is left out.
 *
 * It runs where a built Adminium is, and after `npm run build:surface` (the
 * patients' build carries the contract and the kit).
 */
import { existsSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { HOSTILE_CSS, filterInBrowser } from "@adminiumjs/skin-kit/testing";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { DEMO_START, DEMO_ZONE } from "../lib/clock.ts";
import { appBundle, boot, Caller, ENGINES, missing, ok, skinBundle, until, type Bundle, type Engine, type Server } from "../testing/contract-harness.ts";

const REPO = fileURLToPath(new URL("../..", import.meta.url));
const built = existsSync(join(REPO, "dist-surface", "clinic", "customer", "skin-contract.json"));
const why = missing() ?? (built ? null : "no built patients' side with its skin contract (npm run build:surface)");
if (why !== null && process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1") throw new Error(`the skins contract must run here, and cannot: ${why}`);
// Its own ports inside the lane's hundred (`CONTRACT_PORT_BASE` + 30…41: after the update's, before the texts'):
// another lane's servers start at the next hundred.
const PORT_BASE = Number(process.env["CONTRACT_PORT_BASE"] ?? 4941) + 30;
const SUFFIX = process.env["CONTRACT_DB_SUFFIX"] ?? "";
const ADMIN = { email: process.env["E2E_ADMIN_EMAIL"] ?? "e2e@adminium.local", password: process.env["E2E_ADMIN_PASSWORD"] ?? "adminium-e2e-password" };

type Json = Record<string, unknown>;
type Apps = { apps: { key: string; slug?: string; connectionName?: string | null }[] };
type SkinState = { shops: { wears: boolean; slug: string; problems: { path: string; message: string }[] }[] };
const edit = (files: Record<string, Buffer>, path: string, change: (doc: Json) => void) => {
  const doc = JSON.parse((files[path] as Buffer).toString("utf8")) as Json;
  change(doc);
  files[path] = Buffer.from(JSON.stringify(doc));
};
/** Fernlight under another key and name: another practice's own skin. */
const renamed = (key: string, name: string) => (files: Record<string, Buffer>) => {
  edit(files, "manifest.json", (m) => {
    m["key"] = key;
    m["name"] = name;
  });
  edit(files, "skin.json", (s) => {
    s["name"] = name;
  });
};
const assets = (m: Json) => ((m["addOn"] as Json)["skin"] as { assets: string[] }).assets;
type Block = { t: string; c?: Block[] } & Json;
const slotOf = (s: Json, slot: string) => (s["slots"] as Record<string, Block>)[slot]!;
/** Fernlight's accent, light and dark (`skins/fernlight/skin.json`). */
const FERN = { accent: "#1f4b36", accentRgb: "rgb(31, 75, 54)", dark: "#d2bc8e" };

describe.skipIf(why !== null)(`a practice's own skin on a built Adminium${why === null ? "" : ` — skipped: ${why}`}`, () => {
  ENGINES.forEach(([engine, available], index) => {
    describe.skipIf(!available)(`on ${engine}`, () => {
      let server: Server;
      let staff: Caller;
      let app: Bundle;
      const db: Record<string, string> = {};
      const slugs: Record<string, string> = {};
      const files: string[] = [];

      const upload = async (bundle: { buffer: Buffer; integrity: string }) => staff.post(`/api/v1/add-ons/upload?expectedSha512=${encodeURIComponent(bundle.integrity)}`, bundle.buffer);
      const installSkin = (key: string, connectionId: string) => staff.post("/api/v1/add-ons", { key, version: "1.0.0", attachTo: ["clinic"], connectionId });
      const skinState = async (key: string) => ok(await staff.get<SkinState>(`/api/v1/add-ons/${key}/skin`));

      /** The app on a database of its own (a file), named `name`; its address's slug. */
      async function practice(name: string): Promise<string> {
        const file = join(tmpdir(), `clinic-skins-${engine}-${name}-${String(PORT_BASE)}${SUFFIX}.db`);
        rmSync(file, { force: true });
        writeFileSync(file, "");
        files.push(file);
        db[name] = ok(await staff.post<{ id: string }>("/api/v1/connections", { name, engine: "sqlite", dsn: `sqlite:${file}` }), 201).id;
        ok(await staff.patch(`/api/v1/connections/${db[name]!}`, { timezone: DEMO_ZONE, currency: "GBP" }));
        const body = { key: app.key, version: app.version, connectionId: db[name] };
        const plan = ok(await staff.post<{ plan: { checksum: string; installable: boolean } }>("/api/v1/apps/plan", body)).plan;
        if (!plan.installable) throw new Error(`not installable: ${JSON.stringify(plan).slice(0, 2000)}`);
        ok(await staff.post("/api/v1/apps/install", { ...body, planChecksum: plan.checksum, addOns: [] }));
        slugs[name] = ok(await staff.get<Apps>("/api/v1/apps")).apps.find((a) => a.key === "clinic" && a.connectionName === name)?.slug ?? "";
        return slugs[name]!;
      }
      const at = (name: string) => (slugs[name] === "" ? "/apps/clinic/customer/" : `/apps/clinic/${slugs[name]!}/customer/`);
      const config = async (path: string) => ok(await new Caller(server.base).get<{ skin?: { key: string; base: string } }>(path));

      beforeAll(async () => {
        server = await boot(engine as Engine, PORT_BASE + index * 4, DEMO_START, `cd_skins_${engine}${SUFFIX}`);
        staff = new Caller(server.base, { origin: server.base });
        await staff.signIn(ADMIN.email, ADMIN.password);
        app = appBundle(undefined, { surfaces: true });
        const staged = await staff.post(`/api/v1/apps/upload?expectedSha512=${encodeURIComponent(app.integrity)}`, app.buffer);
        if (![200, 201].includes(staged.status)) throw new Error(`upload: ${JSON.stringify(staged.body).slice(0, 1500)}`);
        await practice("fern");
        // Rowan Health's sample in the first practice, so Find a time draws its visit types and times.
        const on = `?connectionId=${encodeURIComponent(db["fern"]!)}`;
        const added = await staff.post<{ jobId?: string }>(`/api/v1/apps/clinic/sample-data${on}`);
        if (![200, 202].includes(added.status)) throw new Error(`the sample: ${JSON.stringify(added.body).slice(0, 1500)}`);
        await until(async () => (ok(await staff.get<{ loaded: boolean }>(`/api/v1/apps/clinic/sample-data${on}`)).loaded ? true : undefined), "the sample to be added", 600_000);
        await practice("moss");
        ok(await staff.put("/api/v1/public-api", { enabled: true }));
        ok(await staff.put("/api/v1/settings/email", { publicOrigin: server.base }));
        ok(await upload(skinBundle("skins/fernlight")));
        ok(await upload(skinBundle("skins/fernlight", renamed("local-moss-skin", "Moss"))));
        ok(await installSkin("local-fernlight-skin", db["fern"]!));
        ok(await installSkin("local-moss-skin", db["moss"]!));
      }, 900_000);

      afterAll(async () => {
        await server?.stop();
        for (const file of files) rmSync(file, { force: true });
      });

      it("hands each practice's patients' pages its own skin, and serves each only its own files", async () => {
        const fern = (await config(`${at("fern")}surface-config.json`)).skin;
        const moss = (await config(`${at("moss")}surface-config.json`)).skin;
        expect(fern?.key).toBe("local-fernlight-skin");
        expect(moss?.key).toBe("local-moss-skin");
        const read = async (url: string) => fetch(`${server.base}${url}`);
        expect(((await (await read(`${fern!.base}skin.json`)).json()) as Json)["name"]).toBe("Fernlight");
        expect(((await (await read(`${moss!.base}skin.json`)).json()) as Json)["name"]).toBe("Moss");
        const font = await read(`${fern!.base}fonts/archivo.woff2`);
        expect([font.status, font.headers.get("content-type"), font.headers.get("x-content-type-options")]).toEqual([200, "font/woff2", "nosniff"]);
        const css = await read(`${fern!.base}css/header.css`);
        expect([css.status, css.headers.get("content-type")?.split(";")[0]]).toEqual([200, "text/css"]);
        // One practice's pin on the other's path, and a file the package doesn't serve: nothing.
        expect((await read(`${at("moss")}_skin/${fern!.base.split("/_skin/")[1]!}skin.json`)).status).toBe(404);
        expect((await read(`${fern!.base}manifest.json`)).status).toBe(404);
        // The patients' build carries the contract Adminium read it from.
        const contract = (await (await read(`${at("fern")}skin-contract.json`)).json()) as Json;
        expect([contract["app"], contract["contract"], contract["container"]]).toEqual(["clinic", "1.4", "practice"]);
      });

      it("says in Studio which practice wears which skin", async () => {
        expect((await skinState("local-fernlight-skin")).shops).toEqual([expect.objectContaining({ wears: true, slug: slugs["fern"] })]);
        expect((await skinState("local-moss-skin")).shops).toEqual([expect.objectContaining({ wears: true, slug: slugs["moss"] })]);
      });

      it("never lets a hostile package reach a patient", async () => {
        // A catalogue key under Adminium's name, from a file: refused, nothing kept. (Not Forms & surveys': this server
        // trusts a local Forms, the reviews' add-on packed from its checkout.)
        const squat = await upload(
          skinBundle("skins/fernlight", (f) =>
            edit(f, "manifest.json", (m) => {
              m["key"] = "pages";
              m["publisher"] = { id: "adminium", name: "Adminium" };
            }),
          ),
        );
        expect([squat.status, squat.details["reason"]]).toEqual([422, "UPLOAD_NOT_LOCAL"]);
        // A script, an SVG, a path out of the package, a file over its cap: the package is refused, or never worn.
        const refusedPackages: [string, (f: Record<string, Buffer>) => void][] = [
          ["script", (f) => ((f["js/app.js"] = Buffer.from("alert(1)")), edit(f, "manifest.json", (m) => assets(m).push("js/app.js")))],
          ["svg", (f) => ((f["img/logo.svg"] = Buffer.from("<svg onload=alert(1)/>")), edit(f, "manifest.json", (m) => assets(m).push("img/logo.svg")))],
          ["climb", (f) => edit(f, "manifest.json", (m) => assets(m).push("../manifest.json"))],
          ["huge", (f) => (f["css/header.css"] = Buffer.from(`${(f["css/header.css"] as Buffer).toString("utf8")}\n/*${"x".repeat(70 * 1024)}*/\n`))],
        ];
        for (const [name, change] of refusedPackages) {
          const reply = await upload(
            skinBundle("skins/fernlight", (f) => {
              renamed(`local-${name}-skin`, name)(f);
              change(f);
            }),
          );
          if (reply.status === 422) continue;
          await practice(name);
          ok(reply);
          ok(await installSkin(`local-${name}-skin`, db[name]!));
          expect((await config(`${at(name)}surface-config.json`)).skin, name).toBeUndefined();
          expect((await skinState(`local-${name}-skin`)).shops[0]?.problems.length, name).toBeGreaterThan(0);
        }
        // A second skin on a practice that wears one: attached, and the practice keeps wearing the first.
        ok(await upload(skinBundle("skins/fernlight", renamed("local-second-skin", "Second"))));
        expect((await installSkin("local-second-skin", db["fern"]!)).status).toBe(200);
        expect((await config(`${at("fern")}surface-config.json`)).skin?.key).toBe("local-fernlight-skin");
        // A skin for another major: refused at attach, by the contract the patients' pages speak.
        await practice("future");
        ok(
          await upload(
            skinBundle("skins/fernlight", (f) => {
              renamed("local-future-skin", "Future")(f);
              edit(f, "manifest.json", (m) => {
                ((m["addOn"] as Json)["skin"] as Json)["of"] = { app: "clinic", contract: "2.0" };
              });
            }),
          ),
        );
        const future = await installSkin("local-future-skin", db["future"]!);
        expect(future.status).toBe(422);
        expect(JSON.stringify(future.body)).toContain("SKIN_CONTRACT");
        // What skin.json may not hold: the package installs, the patients' pages never wear it, and Studio says where.
        const breaks: [string, (s: Json) => void, string][] = [
          ["input", (s) => slotOf(s, "header").c!.push({ t: "input", name: "card" }), 'block type "input"'],
          ["script-link", (s) => slotOf(s, "footer").c!.push({ t: "link", to: "javascript:alert(1)", text: "{brand.name}" }), "javascript:alert(1)"],
          ["far-link", (s) => slotOf(s, "footer").c!.push({ t: "link", to: "//evil.example/x", text: "{brand.name}" }), "//evil.example/x"],
          ["unknown-prop", (s) => slotOf(s, "footer").c!.push({ t: "text", text: "{brand.email}" }), "email"],
          ["rules-slot", (s) => ((s["slots"] as Json)["details"] = { t: "stack", c: [] }), "details"],
          ["legal-slot", (s) => ((s["slots"] as Json)["legal"] = { t: "stack", c: [] }), "legal"],
        ];
        for (const [name, change, said] of breaks) {
          ok(await upload(skinBundle("skins/fernlight", (f) => (renamed(`local-${name}-skin`, name)(f), edit(f, "skin.json", change)))));
          const shop = `b${name.replace(/-/g, "")}`;
          await practice(shop);
          ok(await installSkin(`local-${name}-skin`, db[shop]!));
          expect((await config(`${at(shop)}surface-config.json`)).skin, name).toBeUndefined();
          const state = await skinState(`local-${name}-skin`);
          expect(state.shops[0]?.wears, name).toBe(false);
          expect((state.shops[0]?.problems ?? []).map((q) => `${q.path} ${q.message}`).join(" | "), name).toContain(said);
        }
      }, 900_000);

      it("leaves out every rule of CSS that tries to leave its slot, in a real browser's parser", async () => {
        const slots = Object.fromEntries(HOSTILE_CSS.map((h, i) => [`header-${String(i)}`, h.css]));
        const { kept } = await filterInBrowser(slots, { container: "practice", appColors: ["--accent-soft"] });
        HOSTILE_CSS.forEach((h, i) => {
          const text = JSON.stringify(kept[`header-${String(i)}`] ?? []);
          for (const bad of h.mustNotKeep) expect(text, `${h.name}: ${bad}`).not.toContain(bad);
        });
      }, 120_000);

      it("draws the skin in a real browser, keeps the page's controls whole, and steps aside where it must", async () => {
        const { chromium } = await import("@playwright/test");
        const browser = await chromium.launch();
        try {
          const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, locale: "en-US", timezoneId: DEMO_ZONE });
          // The patient's browser on the practice's clock, as the server's runs: it runs on from the demo's moment.
          await page.clock.install({ time: new Date(DEMO_START) });
          page.setDefaultTimeout(45_000);
          const part = (name: string) => console.info(`[skins, ${engine}] ${name}`);
          const errors: string[] = [];
          const said: string[] = [];
          page.on("pageerror", (e) => errors.push(String(e)));
          page.on("console", (m) => said.push(`${m.type()}: ${m.text()}`));
          const explain = async (e: unknown) => {
            throw new Error(`${String(e)}\nconsole: ${said.join(" | ").slice(0, 2000)}\nerrors: ${errors.join(" | ")}\nmain: ${(await page.locator("body").innerText().catch(() => "")).slice(0, 1500)}`);
          };
          const open = async (who: string, path: string, selector: string) => {
            await page.goto(`${server.base}${at(who)}${path}`);
            await page.waitForSelector(selector, { timeout: 30_000 }).catch(explain);
          };
          const face = (selector: string) => page.locator(selector).first().evaluate((el) => getComputedStyle(el).fontFamily);
          const box = (selector: string) =>
            page.locator(selector).first().evaluate((el) => {
              const r = el.getBoundingClientRect();
              return { display: getComputedStyle(el).display, height: r.height, width: r.width };
            });
          const otherSlots = '[data-kit-slot]:not([data-kit-slot="header"]):not([data-kit-slot="footer"])';

          part("find a time");
          // Find a time: the skin's header and footer round the practice's own main, a rules screen in its own face.
          await open("fern", "", '[data-kit-slot="header"]');
          expect(await page.getAttribute("html", "data-kit-skin")).toBe("local-fernlight-skin");
          await page.waitForSelector('[data-kit-slot="footer"]', { timeout: 20_000 }).catch(explain);
          await page.waitForSelector("main#main[data-kit-rules-main] h1", { timeout: 30_000 }).catch(explain);
          expect(await page.locator(otherSlots).count()).toBe(0);
          // The page's own controls, placed by the skin, each a real box a patient can see and press.
          for (const host of ["nav", "theme"]) {
            const where = `[data-kit-slot="header"] .kit-host[data-kit-host="${host}"]`;
            expect(await page.locator(where).getAttribute("data-kit-host-off"), host).toBeNull();
            expect(await page.locator(where).isVisible(), host).toBe(true);
            const b = await box(where);
            expect([b.display, b.height >= 24, b.width >= 24], host).toEqual(["block", true, true]);
          }
          expect(await page.locator('[data-kit-slot="header"] nav button').count()).toBe(4);
          // The skin's colours and faces reached the page; the main stays in the practice's face.
          expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--accent").trim())).toBe(FERN.accent);
          expect(await face('[data-kit-slot="header"] .kit-skin, [data-kit-slot="header"]')).toContain("Archivo");
          expect(await face("main#main")).toContain("Manrope");
          expect(await face("main#main h1")).toContain("Manrope");
          expect(await page.evaluate(() => getComputedStyle(document.querySelector('[data-kit-slot="header"]')!).contain)).toContain("paint");
          // The footer's link to the earlier-time list is that page's own address (N3: the router's, not the manifest's).
          const sooner = page.locator('[data-kit-slot="footer"] a', { hasText: /earlier/i }).first();
          expect(await sooner.getAttribute("href")).toBe(`${at("fern")}earlier-times`);

          part("dark");
          await page.locator('[data-kit-slot="header"] .kit-host[data-kit-host="theme"] button').click();
          await page.waitForFunction(() => document.documentElement.dataset["theme"] === "dark");
          expect(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--accent").trim())).toBe(FERN.dark);
          await page.locator('[data-kit-slot="header"] .kit-host[data-kit-host="theme"] button').click();
          await page.waitForFunction(() => document.documentElement.dataset["theme"] === "light");

          part("the booking form");
          // A time of the morning, then "Who is coming in?": the practice's own form, a rules screen; the press that
          // books a visit with a fee is the kit's, outside every slot, in its locked face and words, in the skin's accent.
          await page.getByRole("group", { name: "Morning", exact: true }).locator("button:enabled").first().click({ timeout: 30_000 }).catch(explain);
          await page.getByRole("button", { name: "Continue", exact: true }).first().click({ timeout: 20_000 }).catch(explain);
          await page.waitForSelector("main#main[data-kit-rules-main] h1", { timeout: 20_000 }).catch(explain);
          expect(await page.locator("main#main h1").textContent()).toBe("Who is coming in?");
          expect(await page.locator(otherSlots).count()).toBe(0);
          const press = page.locator("[data-kit-contract]").first();
          await press.waitFor({ timeout: 30_000 }).catch(explain);
          expect(await press.evaluate((el) => el.closest("[data-kit-slot], [data-slot]") === null)).toBe(true);
          expect(await press.evaluate((el) => getComputedStyle(el).fontFamily)).toContain("Manrope");
          expect(await press.evaluate((el) => el.classList.contains("kit-contract"))).toBe(true);
          expect(await press.textContent()).not.toMatch(/[$€£]|\d/);
          // The form's fields in the practice's own faces (a number field in its mono), never the skin's.
          expect(await face("main#main input")).not.toContain("Archivo");

          part("my visits");
          await open("fern", "my-visits", '[data-kit-slot="header"]');
          await page.waitForSelector("main#main[data-kit-rules-main] h1", { timeout: 20_000 }).catch(explain);
          expect(await page.locator(otherSlots).count()).toBe(0);
          expect(await face("main#main")).toContain("Manrope");

          part("legal pages");
          // Contract 1.1: the practice's legal pages, written in Studio and drawn by the practice on a rules screen (only
          // the header and the footer the skin's, the text in the practice's own face); the band after the footer,
          // outside every slot, linking each page written; the skin's footer repeating the links read-only.
          const on = `?connectionId=${encodeURIComponent(db["fern"]!)}`;
          for (const [kind, body] of Object.entries({ legal_notice: "Rowan Health Practice Partnership.", privacy: "We keep your name.", terms: "## Booking\nThe practice's terms." })) {
            ok(await staff.put(`/api/v1/legal/apps/clinic/drafts/${kind}${on}`, { body }));
          }
          ok(await staff.put(`/api/v1/legal/apps/clinic/identity${on}`, { name: "Rowan Health", profession: { title: "Doctor (general practice)", chamber: "Sample Medical Chamber" } }));
          ok(await staff.post(`/api/v1/legal/apps/clinic/publish${on}`, {}));
          await open("fern", "legal/legal-notice", "main#main[data-kit-rules-main] h1");
          expect(await page.locator(otherSlots).count()).toBe(0);
          expect(await page.locator("main#main h1").textContent()).toBe("Legal notice");
          expect(await face("main#main h1")).toContain("Manrope");
          expect(await page.locator('[data-legal="profession"]').textContent()).toContain("Sample Medical Chamber");
          const band = page.locator("[data-kit-band]");
          await band.waitFor({ timeout: 30_000 }).catch(explain);
          expect(await band.evaluate((el) => el.closest("[data-kit-slot], [data-slot]") === null)).toBe(true);
          expect(await band.locator("a").allTextContents()).toEqual(["Legal notice", "Terms and conditions", "Privacy"]);
          expect(await band.locator("a").first().getAttribute("href")).toBe(`${at("fern")}legal/legal-notice`);
          expect(await band.locator("a").first().getAttribute("aria-current")).toBe("page");
          expect(await page.locator('[data-kit-slot="footer"]').textContent()).toContain("Privacy");
          await band.locator("a", { hasText: "Privacy" }).click();
          await page.waitForSelector('[data-legal="health-basis"]', { timeout: 20_000 }).catch(explain);
          expect(page.url()).toBe(`${server.base}${at("fern")}legal/privacy`);
          await open("fern", "legal/terms", '[data-legal="contract-steps"]');
          expect(await page.locator('[data-legal="contract-steps"] h2').textContent()).toBe("How your contract is made");

          part("the earlier-time list");
          await open("fern", "earlier-times", '[data-kit-slot="footer"]');
          await page.waitForSelector("main#main[data-kit-rules-main] h1", { timeout: 20_000 }).catch(explain);
          expect(await page.locator(otherSlots).count()).toBe(0);

          part("390");
          // On a phone: the skin's header stays, the nav and the theme switch in it, its `@container practice` rules applied.
          await page.setViewportSize({ width: 390, height: 844 });
          await open("fern", "", '[data-kit-slot="footer"]');
          expect(await page.getAttribute("html", "data-kit-skin")).toBe("local-fernlight-skin");
          for (const host of ["nav", "theme"]) expect(await page.locator(`[data-kit-slot="header"] .kit-host[data-kit-host="${host}"]`).isVisible(), host).toBe(true);
          // The practice's name in the skin's footer (its class is the skin's, prefixed by the kit).
          expect(await page.locator('[data-kit-slot="footer"] [class*="name"]').first().evaluate((el) => getComputedStyle(el).fontSize)).toBe("32px");
          await page.setViewportSize({ width: 1280, height: 900 });

          part("skin off");
          await open("fern", "?skin=off", "main#main");
          await page.waitForSelector("header", { timeout: 20_000 });
          expect(await page.locator("[data-kit-slot]").count()).toBe(0);
          expect(await page.getAttribute("html", "data-kit-skin")).toBeNull();

          part("moss");
          await open("moss", "", '[data-kit-slot="header"]');
          expect(await page.getAttribute("html", "data-kit-skin")).toBe("local-moss-skin");

          part("a hiding skin");
          // A skin that hides the theme switch, and one that tries to cover the page: the practice's own header, and
          // the cover left out.
          await practice("hide");
          ok(
            await upload(
              skinBundle("skins/fernlight", (f) => {
                renamed("local-hide-skin", "Hide")(f);
                f["css/header.css"] = Buffer.from(`${(f["css/header.css"] as Buffer).toString("utf8")}\n.tools{display:none}\n`);
                f["css/footer.css"] = Buffer.from(`${(f["css/footer.css"] as Buffer).toString("utf8")}\n.ft ~ *{display:none}\nmain{display:none}\n.ft{position:fixed;inset:0;z-index:999}\n`);
              }),
            ),
          );
          ok(await installSkin("local-hide-skin", db["hide"]!));
          await open("hide", "", '[data-kit-slot="footer"]');
          expect(await page.getAttribute("html", "data-kit-skin")).toBe("local-hide-skin");
          expect(await page.locator('[data-kit-slot="header"]').count()).toBe(0);
          expect(await page.locator('header button[aria-label^="Switch to"]').first().isVisible()).toBe(true);
          expect(await page.locator("main#main").isVisible()).toBe(true);
          expect(await page.locator('[data-kit-slot="footer"]').evaluate((el) => getComputedStyle(el.firstElementChild ?? el).position)).not.toBe("fixed");
          expect(errors).toEqual([]);
        } finally {
          await browser.close();
        }
      }, 600_000);
    });
  });
});
