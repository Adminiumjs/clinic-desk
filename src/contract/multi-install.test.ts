/**
 * TWO PRACTICES ON ONE SERVER, ONE A RELEASE BEHIND (V9).
 *
 * On each engine's server: the app installed twice, each on a database of its
 * own, both from the last release as it shipped (0.3.5, the published package
 * from downloads.adminium.dev held to RELEASES.json, `CONTRACT_LAST_TARBALL`)
 * with Rowan Health's sample; then one of them updated in place to this build
 * (packed as the next number while its manifest still says 0.3.5), the other
 * left on 0.3.5. What a page may offer each one is what that install's own
 * served config says it can take:
 *
 *   - each install keeps its own version, and both are handed this build's
 *     patients' pages (a server serves the newest build of an app's pages):
 *     so the pages read each install's config for what it may send and read;
 *   - the updated install's public settings carry the practice's logo, line
 *     and accent pair (this build's new served fields); the other's don't,
 *     and this build's pages read that practice as its own look, with nothing
 *     missing: the same visit types, clinicians and hours on both;
 *   - this build writes one field 0.3.5 doesn't take (the version of the
 *     legal texts shown at a booking), and only where the install's config
 *     names it: the updated install's booking doors take it and its config
 *     says so; the one behind takes it nowhere and its config names none;
 *   - a practice's own skin is worn only by the install whose build speaks the
 *     contract it was written for: attached to the one on 0.3.5, it is never
 *     handed out;
 *   - in a real browser both draw with no error: the practice a release
 *     behind in its own look, the updated one in its skin.
 *
 * It runs where a built Adminium is, after `npm run build:surface`, with the
 * released package beside it.
 */
import { existsSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { createPublicClient } from "@adminiumjs/public-client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { Catalogue } from "../data/ports.ts";
import { publicPatientsPort } from "../data/publicPatients.ts";
import { DEMO_START, DEMO_ZONE } from "../lib/clock.ts";
import { VERSION } from "../manifest/build.ts";
import { resolveSurfaceConfig } from "../publicConfig.ts";
import { appBundle, boot, Caller, ENGINES, LAST_TARBALL, missing, ok, releasedBundle, skinBundle, until, type Engine, type Server } from "../testing/contract-harness.ts";

const REPO = fileURLToPath(new URL("../..", import.meta.url));
const built = existsSync(join(REPO, "dist-surface", "clinic", "customer", "skin-contract.json"));
const why =
  missing() ??
  (built ? null : "no built patients' side (npm run build:surface)") ??
  (LAST_TARBALL === "" ? "CONTRACT_LAST_TARBALL is not set (the published package of the last release)" : existsSync(LAST_TARBALL) ? null : `no package at ${LAST_TARBALL}`);
if (why !== null && process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1") throw new Error(`the two-install contract must run here, and cannot: ${why}`);
// Its own ports inside the lane's hundred (`CONTRACT_PORT_BASE` + 42…53).
const PORT_BASE = Number(process.env["CONTRACT_PORT_BASE"] ?? 4941) + 42;
const SUFFIX = process.env["CONTRACT_DB_SUFFIX"] ?? "";
const ADMIN = { email: process.env["E2E_ADMIN_EMAIL"] ?? "e2e@adminium.local", password: process.env["E2E_ADMIN_PASSWORD"] ?? "adminium-e2e-password" };

/** The last release: one install stays on it. */
const RELEASED = "0.3.5";
/** This build: the release after the last. */
const NEXT: string = VERSION;
/**
 * The columns this build's patients' pages may read that the release behind serves none of: the practice's own look,
 * whether it asks for reviews and its page on a review site, and whether its pages show reviews and how they go out.
 */
const NEW_SERVED: Record<string, string[]> = { settings: ["accent", "accent_dark", "eu_on", "logo", "look", "review_link", "reviews_on", "reviews_public", "reviews_publish", "tagline"] };
/**
 * What this build may write that the release behind takes nowhere: the version of the legal texts shown at a booking,
 * and the patient's "Don't send me a review request after my visit".
 */
const NEW_WRITTEN = ["legal_version", "no_review_request"];

type Which = "next" | "last";
type Served = { publishableKey: string; publicKeys?: Record<string, string>; tables?: Record<string, string>; skin?: { key: string } };
type Refs = Record<string, { expose?: string[]; writable?: string[]; children?: Record<string, { writable?: string[] }> }>;

describe.skipIf(why !== null)(`two practices on one server, one a release behind${why === null ? "" : ` — skipped: ${why}`}`, () => {
  ENGINES.forEach(([engine, available], index) => {
    describe.skipIf(!available)(`on ${engine} (this build packed as ${NEXT})`, () => {
      let server: Server;
      let staff: Caller;
      const db: Record<Which, string> = { next: "", last: "" };
      const mount: Record<Which, string> = { next: "", last: "" };
      const files: string[] = [];

      const served = async (which: Which) => ok(await new Caller(server.base).get<Served>(`${mount[which]}surface-config.json`));
      /**
       * Every door this install's browser keys open, by the app's table it reads (`settings`, `appointments`: a door is
       * named by its table's real name, a second one on the same table with a number after it): what each may read
       * and write, all its doors together.
       */
      const refsOf = async (which: Which): Promise<Refs> => {
        const doc = await served(which);
        const shortOf = (ref: string) => Object.entries(doc.tables ?? {}).find(([, real]) => ref === real || new RegExp(`^${real}_\\d+$`).test(ref))?.[0] ?? ref;
        const out: Refs = {};
        for (const key of [doc.publishableKey, ...Object.values(doc.publicKeys ?? {})]) {
          const config = ok(await new Caller(server.base, { origin: server.base, authorization: `Bearer ${key}` }).get<{ data: { refs: Refs } }>("/api/v1/public/config"));
          for (const [name, spec] of Object.entries(config.data.refs)) {
            const ref = shortOf(name);
            const had = out[ref];
            out[ref] = had === undefined ? spec : { expose: [...(had.expose ?? []), ...(spec.expose ?? [])], writable: [...(had.writable ?? []), ...(spec.writable ?? [])], children: { ...had.children, ...spec.children } };
          }
        }
        return out;
      };
      /** This build's patients' pages on an install, as a fresh tab boots them from that install's own config. */
      const catalogue = async (which: Which): Promise<Catalogue> => {
        const config = await resolveSurfaceConfig({ baked: {}, hostedCustomer: true, base: `${server.base}${mount[which]}`, origin: server.base });
        if (config === null) throw new Error(`${which}: the patients' pages were served no key`);
        const asBrowser: typeof fetch = (input, init) => fetch(input, { ...init, headers: { ...(init?.headers as Record<string, string>), origin: server.base } });
        const client = createPublicClient({ baseUrl: config.baseUrl, publishableKey: config.publishableKey, humanCheck: true, fetch: asBrowser });
        return (await publicPatientsPort(client!, config.tables ?? {})).catalogue();
      };

      beforeAll(async () => {
        server = await boot(engine as Engine, PORT_BASE + index * 4, DEMO_START, `cd_two_${engine}${SUFFIX}`);
        staff = new Caller(server.base, { origin: server.base });
        await staff.signIn(ADMIN.email, ADMIN.password);
        const released = releasedBundle(LAST_TARBALL);
        expect(released.version).toBe(RELEASED);
        ok(await staff.post(`/api/v1/apps/upload?expectedSha512=${encodeURIComponent(released.integrity)}`, released.buffer));
        for (const which of ["next", "last"] as const) {
          const file = join(tmpdir(), `clinic-two-${engine}-${which}-${String(PORT_BASE)}${SUFFIX}.db`);
          rmSync(file, { force: true });
          writeFileSync(file, "");
          files.push(file);
          db[which] = ok(await staff.post<{ id: string }>("/api/v1/connections", { name: `practice-${which}`, engine: "sqlite", dsn: `sqlite:${file}` }), 201).id;
          ok(await staff.patch(`/api/v1/connections/${db[which]}`, { timezone: DEMO_ZONE, currency: "GBP" }));
          const body = { key: "clinic", version: RELEASED, connectionId: db[which] };
          const plan = ok(await staff.post<{ plan: { checksum: string; installable: boolean } }>("/api/v1/apps/plan", body)).plan;
          if (!plan.installable) throw new Error(`${which}: not installable: ${JSON.stringify(plan).slice(0, 2000)}`);
          ok(await staff.post("/api/v1/apps/install", { ...body, planChecksum: plan.checksum, addOns: [] }));
          const on = `?connectionId=${encodeURIComponent(db[which])}`;
          const added = await staff.post(`/api/v1/apps/clinic/sample-data${on}`);
          if (![200, 202].includes(added.status)) throw new Error(`${which}: the sample: ${JSON.stringify(added.body).slice(0, 1500)}`);
          await until(async () => (ok(await staff.get<{ loaded: boolean }>(`/api/v1/apps/clinic/sample-data${on}`)).loaded ? true : undefined), `${which}'s sample`, 600_000);
        }
        ok(await staff.put("/api/v1/public-api", { enabled: true }));
        ok(await staff.put("/api/v1/settings/email", { publicOrigin: server.base }));
        const apps = ok(await staff.get<{ apps: { key: string; slug?: string; connectionName?: string | null }[] }>("/api/v1/apps")).apps.filter((a) => a.key === "clinic");
        for (const which of ["next", "last"] as const) {
          const slug = apps.find((a) => a.connectionName === `practice-${which}`)?.slug ?? "";
          mount[which] = slug === "" ? "/apps/clinic/customer/" : `/apps/clinic/${slug}/customer/`;
        }
        expect(mount.next).not.toBe(mount.last);
        // This build, as the next release: updated in place on one practice only.
        const build = appBundle(undefined, { surfaces: true, version: NEXT });
        ok(await staff.post(`/api/v1/apps/upload?expectedSha512=${encodeURIComponent(build.integrity)}`, build.buffer));
        const plan = ok(await staff.post<{ plan: { checksum: string; installable: boolean } }>("/api/v1/apps/plan", { key: "clinic", version: NEXT, connectionId: db.next })).plan;
        expect(plan.installable, JSON.stringify(plan).slice(0, 2000)).toBe(true);
        const updated = ok(
          await staff.post<{ from: string; to: string }>(`/api/v1/apps/clinic/update?connectionId=${encodeURIComponent(db.next)}`, { planChecksum: plan.checksum, publicAccess: true, roleGrants: true, publicWider: true, roleTables: true }),
        );
        expect([updated.from, updated.to]).toEqual([RELEASED, NEXT]);
      }, 1_200_000);

      afterAll(async () => {
        await server?.stop();
        for (const file of files) rmSync(file, { force: true });
      });

      it("keeps each practice on its own version, and hands both this build's patients' pages: why the pages ask each config", async () => {
        const apps = ok(await staff.get<{ apps: { key: string; version: string; connectionName?: string | null }[] }>("/api/v1/apps")).apps.filter((a) => a.key === "clinic");
        expect(apps.map((a) => [a.connectionName, a.version]).sort()).toEqual([
          ["practice-last", RELEASED],
          ["practice-next", NEXT],
        ]);
        const page = async (which: Which, path: string) => (await fetch(`${server.base}${mount[which]}${path}`)).text();
        const own = await page("next", "");
        expect(await page("last", "")).toBe(own);
        for (const which of ["next", "last"] as const) expect((JSON.parse(await page(which, "skin-contract.json")) as { contract: string }).contract, which).toBe("1.4");
      });

      it("serves the practice's look only where the install takes it, and reads the one behind as its own look", async () => {
        const [n, l] = [await refsOf("next"), await refsOf("last")];
        for (const [ref, columns] of Object.entries(NEW_SERVED)) {
          for (const column of columns) {
            expect(n[ref]?.expose ?? [], `next ${ref}.${column}`).toContain(column);
            expect(l[ref]?.expose ?? [], `last ${ref}.${column}`).not.toContain(column);
          }
        }
        // This build writes one field the release behind doesn't take, and sends it only where the config names it.
        const writes = (refs: Refs, but: string[] = []) =>
          Object.fromEntries(Object.entries(refs).filter(([, s]) => (s.writable ?? []).length > 0).map(([ref, s]) => [ref, [...new Set(s.writable)].filter((c) => !but.includes(c)).sort()]));
        expect(writes(l)).toEqual(writes(n, NEW_WRITTEN));
        for (const [ref, spec] of Object.entries(l)) for (const column of NEW_WRITTEN) expect(spec.writable ?? [], `last ${ref}`).not.toContain(column);
        expect(Object.values(n).some((spec) => (spec.writable ?? []).includes("legal_version"))).toBe(true);
        const legalOf = async (which: Which) => {
          const doc = await served(which);
          return ok(await new Caller(server.base, { origin: server.base, authorization: `Bearer ${doc.publishableKey}` }).get<{ data: { legal?: { legalVersion?: Record<string, string> } } }>("/api/v1/public/config")).data.legal;
        };
        expect(Object.values((await legalOf("next"))?.legalVersion ?? {})).toContain("legal_version");
        expect(await legalOf("last")).toBeUndefined();
        const [fresh, behind] = [await catalogue("next"), await catalogue("last")];
        for (const column of NEW_SERVED["settings"]!) expect(behind.settings !== null && column in behind.settings, column).toBe(false);
        expect(behind.settings?.practice_name).toBe(fresh.settings?.practice_name);
        expect(behind.visitTypes.length).toBe(fresh.visitTypes.length);
        expect(behind.clinicians.length).toBe(fresh.clinicians.length);
        expect(behind.hours.length).toBe(fresh.hours.length);
      });

      it("hands a practice's own skin only to the install whose build speaks its contract", async () => {
        for (const which of ["next", "last"] as const) {
          const key = `local-${which}-skin`;
          const skin = skinBundle("skins/fernlight", (f) => {
            const m = JSON.parse((f["manifest.json"] as Buffer).toString("utf8")) as Record<string, unknown>;
            f["manifest.json"] = Buffer.from(JSON.stringify({ ...m, key, name: which }));
          });
          ok(await staff.post(`/api/v1/add-ons/upload?expectedSha512=${encodeURIComponent(skin.integrity)}`, skin.buffer));
          const attached = await staff.post("/api/v1/add-ons", { key, version: "1.0.0", attachTo: ["clinic"], connectionId: db[which] });
          if (attached.status !== 200) {
            // 0.3.5 speaks no skin contract: refused at attach, by name.
            expect(which).toBe("last");
            expect(JSON.stringify(attached.body)).toContain("SKIN_CONTRACT");
            continue;
          }
          const state = ok(await staff.get<{ shops: { wears: boolean }[] }>(`/api/v1/add-ons/${key}/skin`));
          expect(state.shops[0]?.wears, which).toBe(which === "next");
        }
        expect((await served("next")).skin?.key).toBe("local-next-skin");
        expect((await served("last")).skin).toBeUndefined();
      });

      it("draws both in a real browser with no error: the one behind in its own look, the updated one in its skin", async () => {
        const { chromium } = await import("@playwright/test");
        const browser = await chromium.launch();
        try {
          const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, locale: "en-US", timezoneId: DEMO_ZONE });
          await page.clock.install({ time: new Date(DEMO_START) });
          page.setDefaultTimeout(45_000);
          const errors: string[] = [];
          page.on("pageerror", (e) => errors.push(String(e)));
          await page.goto(`${server.base}${mount.last}`);
          await page.waitForSelector("main#main h1", { timeout: 30_000 });
          expect(await page.locator("header").first().innerText()).toContain("Rowan Health");
          expect(await page.getAttribute("html", "data-kit-skin")).toBeNull();
          await page.goto(`${server.base}${mount.next}`);
          await page.waitForSelector('[data-kit-slot="header"]', { timeout: 30_000 });
          expect(await page.getAttribute("html", "data-kit-skin")).toBe("local-next-skin");
          expect(await page.locator('[data-kit-slot="header"]').textContent()).toContain("Rowan Health");
          await page.waitForSelector("main#main h1", { timeout: 30_000 });
          expect(errors).toEqual([]);
        } finally {
          await browser.close();
        }
      }, 300_000);
    });
  });
});
