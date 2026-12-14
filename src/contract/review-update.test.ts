/**
 * THE LAST RELEASE (0.3.9) UPDATED IN PLACE TO HOW REVIEWS GO OUT.
 *
 * On SQLite, Postgres and MySQL, the released package (`CONTRACT_REVIEW_FROM`: the bytes from downloads.adminium.dev,
 * checked against RELEASES.json) installed with Forms & surveys and its sample at the demo's moment, asking for
 * reviews. Before the update, two visits booked online by patients on file and seen, their review e-mails sent at
 * their hour, and one of them reviewed. Then THIS build, as an operator updates it:
 *
 *   - Adminium asks the operator to allow the patients' pages' wider reads (the site switch and the mode, for the
 *     review page's promise), and moves nothing until they are allowed;
 *   - the practice's own settings row stays as it was, its name, letters, address and phone now allowed empty; it
 *     checks each new review first, and its Reviews screen offers the change once; nothing is seeded into it;
 *   - the review from before stays exactly as it was, with no note of why it waits, and no role of the app publishes
 *     it;
 *   - a review sent after the update, through a link sent before it, is taken as waiting, private for good: its patient
 *     could not say it may be shown;
 *   - and the site switch turns on only once the warning is ticked, keeping who ticked it and when.
 *
 * It runs where a built Adminium, the add-ons checkout and the released package are, and says why it skipped
 * otherwise (`ADMINIUM_REQUIRE_CONTRACT=1` makes that a failure). It takes twelve ports from `CONTRACT_PORT_BASE` + 124
 * (not + 120: that is 5061 by default, a port Node's fetch refuses).
 */
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";

import { createPublicClient } from "@adminiumjs/public-client";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { sessionDeskReads } from "../data/adminiumSource.ts";
import type { PatientsPort, SlotTime } from "../data/ports.ts";
import { instantOf, publicPatientsPort } from "../data/publicPatients.ts";
import { normalise } from "../data/rows.ts";
import { SessionPortError, type SessionTransport } from "@adminiumjs/app-kit/staff";
import type { TableRef } from "../data/types.ts";
import { addDays, venueDay } from "../data/venueTime.ts";
import { DEMO_START, DEMO_ZONE } from "../lib/clock.ts";
import { EMAIL_EN } from "../manifest/emails.ts";
import { resolveSurfaceConfig } from "../publicConfig.ts";
import { addOnBundle, appBundle, boot, Caller, ENGINES, missing, missingAddOn, ok, packedVersion, releasedBundle, until, type Engine, type Server } from "../testing/contract-harness.ts";

type Row = Record<string, unknown> & { id: number };

const FROM = process.env["CONTRACT_REVIEW_FROM"] ?? "";
const base = missing() ?? missingAddOn("forms");
const why = base ?? (FROM === "" ? "CONTRACT_REVIEW_FROM is not set (the published 0.3.9 package)" : existsSync(FROM) ? null : `no package at ${FROM}`);
if (why !== null && process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1") throw new Error(`the review update contract must run here, and cannot: ${why}`);
const PORT_BASE = Number(process.env["CONTRACT_REVIEW_UPDATE_PORT_BASE"] ?? Number(process.env["CONTRACT_PORT_BASE"] ?? 4941) + 124);
const SUFFIX = process.env["CONTRACT_DB_SUFFIX"] ?? "";
const ADMIN = { email: process.env["E2E_ADMIN_EMAIL"] ?? "e2e@adminium.local", password: process.env["E2E_ADMIN_PASSWORD"] ?? "adminium-e2e-password" };
const KINDS = ["review_request", "review_reminder"];
const PRACTICE_EMAIL = "desk@rowan-reviews.dev";
// A review request carries a stop link or is not sent, and Adminium makes one only on a public https address.
const PUBLIC_ORIGIN = "https://clinic.rowan-reviews.dev";

/**
 * THIS build as the next release: the version it is released under is set at the release, so until then the checkout
 * still says the last one's. Staged one patch on, as the release will be.
 */
const NEXT = (() => {
  if (why !== null) return "";
  const [major, minor, patch] = releasedBundle(FROM).version.split(".").map(Number) as [number, number, number];
  return `${String(major)}.${String(minor)}.${String(patch + 1)}`;
})();

/** The real clock, whatever `Date` is made to say. */
const realNow = () => performance.timeOrigin + performance.now();
/** 10:00 at the practice, `days` after the day of a moment. */
const tenAfter = (moment: unknown, days: number) => Date.parse(instantOf(addDays(venueDay(Date.parse(String(moment)), DEMO_ZONE), days), "10:00", DEMO_ZONE));

describe.skipIf(why !== null)(`0.3.9 updated to how reviews go out${why === null ? "" : ` — skipped: ${why}`}`, () => {
  ENGINES.forEach(([engine, available], index) => {
    describe.skipIf(!available)(`on ${engine}`, () => {
      let server: Server;
      let staff: Caller;
      let connectionId = "";
      let ids: Record<string, string> = {};
      let from = "";
      let clockAt = DEMO_START;
      let clockSetAt = 0;
      const serverNow = () => clockAt + (realNow() - clockSetAt);
      const address = (who: string) => `${who}.review-update.${engine}@rowan-reviews.dev`;

      const learnTables = async () => {
        const schema = ok(await staff.get<{ model: { tables: { id: string; name: string }[] } }>(`/api/v1/connections/${connectionId}/schema`));
        ids = Object.fromEntries(schema.model.tables.map((t) => [t.name, t.id]));
      };
      const data = (table: string) => `/api/v1/data/${connectionId}/${encodeURIComponent(ids[table]!)}`;
      const rows = async (table: string): Promise<Row[]> => {
        const out: Row[] = [];
        for (let offset = 0; ; offset += 200) {
          const page = ok(await staff.get<{ data: Record<string, unknown>[] }>(`${data(table)}?limit=200&offset=${String(offset)}`)).data;
          const ref = table.replace(/^clinic_/, "") as TableRef;
          out.push(...page.map((raw) => (table.startsWith("clinic_") ? { ...raw, ...normalise(ref, raw) } : raw) as Row));
          if (page.length < 200) return out;
        }
      };
      const visit = async (id: unknown): Promise<Row> => (await rows("clinic_appointments")).find((v) => String(v.id) === String(id))!;
      const settingsRows = () => rows("clinic_settings");
      const reviewMails = async (id: unknown): Promise<Row[]> => (await rows("clinic_messages")).filter((m) => KINDS.includes(String(m["kind"])) && String(m["appointment_id"]) === String(id));
      const sink = async (): Promise<{ to: string[]; subject: string; text: string; html: string }[]> => (await (await fetch(`${server.sink}/messages`)).json()) as never;
      const upload = async (kind: "add-ons" | "apps", bundle: { buffer: Buffer; integrity: string }) => {
        const reply = await staff.post(`/api/v1/${kind}/upload?expectedSha512=${encodeURIComponent(bundle.integrity)}`, bundle.buffer);
        expect([200, 201], JSON.stringify(reply.body).slice(0, 800)).toContain(reply.status);
      };
      const setClock = async (at: number) => {
        await server.setClock(at);
        clockAt = at;
        clockSetAt = realNow();
        vi.setSystemTime(at);
        await staff.signIn(ADMIN.email, ADMIN.password);
      };
      const settingsPatch = (values: Record<string, unknown>) => staff.patch(`${data("clinic_settings")}/${String(settingsId)}`, { values });

      // ── the patients' pages, through their own port ──
      const asBrowser: typeof fetch = (input, init) => fetch(input, { ...init, headers: { ...(init?.headers as Record<string, string>), origin: server.base } });
      const patientPort = async (): Promise<PatientsPort> => {
        const served = await resolveSurfaceConfig({ baked: {}, hostedCustomer: true, base: `${server.base}/apps/clinic/customer/`, origin: server.base });
        if (served === null) throw new Error("the patients' pages were served no key");
        const client = createPublicClient({ baseUrl: served.baseUrl, publishableKey: served.publishableKey, humanCheck: true, fetch: asBrowser });
        return publicPatientsPort(client!, served.tables ?? {}, { baseUrl: served.baseUrl, publishableKey: served.publishableKey, fetch: asBrowser });
      };
      /** The practice's next working day after today. */
      const nextWorkingDay = () => {
        for (let day = addDays(venueDay(serverNow(), DEMO_ZONE), 1); ; day = addDays(day, 1)) if (![0, 6].includes(new Date(`${day}T12:00:00Z`).getUTCDay())) return day;
      };
      /** Patients on file nobody else shares a mobile and birthday with, with no visit to come: one per booking. */
      let spare: Row[] = [];
      const takePatient = async (who: string): Promise<Row> => {
        if (spare.length === 0) {
          const [patients, visits] = [await rows("clinic_patients"), await rows("clinic_appointments")];
          const now = serverNow();
          spare = patients.filter((p) => {
            const twin = patients.filter((q) => q["mobile"] === p["mobile"] && q["born_on"] === p["born_on"]).length > 1;
            const coming = visits.some((v) => v["patient_id"] === p.id && Date.parse(String(v["starts_at"])) > now && ["booked", "paying"].includes(String(v["status"])));
            return !twin && !coming && typeof p["mobile"] === "string";
          });
        }
        const patient = spare.shift()!;
        expect(patient, "a spare patient on file").toBeDefined();
        ok(await staff.patch(`${data("clinic_patients")}/${String(patient.id)}`, { values: { email: address(who), language: "en-US" } }));
        return { ...patient, email: address(who) };
      };
      /** A visit booked on 0.3.9's patients' pages by a patient on file, and seen at the desk. */
      const bookedAndSeen = async (who: string): Promise<Row> => {
        const patient = await takePatient(who);
        const port = await patientPort();
        expect(await port.find(String(patient["mobile"]), String(patient["born_on"]))).toEqual({ name: patient["name"] });
        const day = nextWorkingDay();
        const free = (await port.times({ kind: 1, date: day })).find((s: SlotTime) => s.state === "free")!;
        const made = await port.book({ visit_type_id: 1, clinician_id: null, starts_at: instantOf(day, free.time, DEMO_ZONE), reason: null, desk_note: null, language: "en-US" });
        const row = (await rows("clinic_appointments")).find((v) => v["ref"] === made.ref)!;
        ok(await staff.patch(`${data("clinic_appointments")}/${String(row.id)}`, { values: { status: "seen" } }));
        return visit(row.id);
      };

      // ── the practice's people ──
      const person = async (roleName: string, who: string): Promise<Caller> => {
        const roles = ok(await staff.get<{ roles: { id: string; name: string }[] }>("/api/v1/roles")).roles;
        const role = roles.find((r) => r.name === roleName);
        expect(role, roles.map((r) => r.name).join(" | ")).toBeDefined();
        const email = `${who}.${engine}@rowan-reviews.dev`;
        const invited = ok(await staff.post<{ invite: { token: string } }>("/api/v1/users", { email, name: who, roleIds: [role!.id] }), 201);
        const password = `${randomBytes(18).toString("base64url")}Aa1!`;
        ok(await new Caller(server.base, { origin: server.base }).post("/api/v1/auth/password/reset", { token: invited.invite.token, newPassword: password }));
        const caller = new Caller(server.base, { origin: server.base });
        await caller.signInToDesk(email, password);
        return caller;
      };
      /** The desk's own reads, over one person's session, as the desk makes them. */
      const deskOf = (caller: Caller) => {
        const transport = {
          connection: async () => connectionId,
          get: async (path: string) => {
            const reply = await caller.get(path);
            if (reply.status >= 400) throw new SessionPortError(`GET ${path} answered ${String(reply.status)}`, reply.status, reply.code ?? "HTTP");
            return reply.body;
          },
          mutate: async (path: string, method: string, body: unknown) => {
            const reply = await caller.send(method, path, body);
            if (reply.status >= 400) throw new SessionPortError(`${method} ${path} answered ${String(reply.status)}: ${JSON.stringify(reply.body).slice(0, 300)}`, reply.status, reply.code ?? "HTTP");
            return reply.body;
          },
          port: {},
        } as unknown as SessionTransport;
        return sessionDeskReads(transport, {} as never, () => true, "forms_reviews");
      };

      let settingsId = 0;
      let before: Row;
      let reviewedBefore: Row;
      let laterToken = "";
      let laterVisit: Row;
      let reviewBefore: Row;

      beforeAll(async () => {
        clockSetAt = realNow();
        const earlier = releasedBundle(FROM);
        from = earlier.version;
        server = await boot(engine as Engine, PORT_BASE + index * 4, DEMO_START, `cd_review_update_${engine}${SUFFIX}`);
        // A patient's browser on the practice's clock: the public client keeps its claim session by `Date.now()`.
        vi.useFakeTimers({ now: serverNow(), toFake: ["Date"], shouldAdvanceTime: true });
        staff = new Caller(server.base, { origin: server.base });
        await staff.signIn(ADMIN.email, ADMIN.password);
        const connections = ok(await staff.get<{ connections: { id: string; name: string }[] }>("/api/v1/connections"));
        connectionId = connections.connections.find((c) => c.name === "northwind")!.id;
        ok(await staff.patch(`/api/v1/connections/${connectionId}`, { timezone: DEMO_ZONE, currency: "GBP" }));
        ok(await staff.put("/api/v1/settings/email", { publicOrigin: PUBLIC_ORIGIN }));
        // 0.3.9, released, with Forms & surveys ticked and its sample.
        const forms = addOnBundle("forms");
        await upload("add-ons", forms);
        await upload("apps", earlier);
        const body = { key: earlier.key, version: earlier.version, connectionId };
        const plan = ok(await staff.post<{ plan: { installable: boolean; checksum: string } }>("/api/v1/apps/plan", body)).plan;
        expect(plan.installable, JSON.stringify(plan).slice(0, 1500)).toBe(true);
        ok(await staff.post("/api/v1/apps/install", { ...body, planChecksum: plan.checksum, addOns: [{ key: "forms", version: packedVersion("forms").version }] }));
        await learnTables();
        ok(await staff.post("/api/v1/apps/clinic/sample-data"));
        await until(async () => (ok(await staff.get<{ loaded: boolean }>("/api/v1/apps/clinic/sample-data")).loaded ? true : undefined), "the sample to be added", 600_000);
        ok(await staff.put("/api/v1/public-api", { enabled: true }));
        // On 0.3.9, asking: two visits booked online and seen, their requests sent at their hour, one reviewed.
        settingsId = (await settingsRows())[0]!.id;
        ok(await settingsPatch({ reviews_on: true, email: PRACTICE_EMAIL }));
        reviewedBefore = await bookedAndSeen("ada");
        laterVisit = await bookedAndSeen("bo");
        const sentBefore = (await sink()).length;
        await setClock(tenAfter(reviewedBefore["seen_at"], 1) + 60_000);
        const subject = EMAIL_EN.review.subject.replace("{{appName}}", String((await settingsRows())[0]!["practice_name"]));
        const tokenOf = async (who: string) => {
          const mail = await until(async () => (await sink()).slice(sentBefore).find((m) => m.to.includes(address(who)) && m.subject === subject), `${who}'s review request in the mailbox`, 240_000);
          return /\/review#([A-Za-z0-9_.-]{40,})/.exec(mail.html)?.[1] ?? "";
        };
        const firstToken = await tokenOf("ada");
        laterToken = await tokenOf("bo");
        expect([firstToken, laterToken].every((t) => t !== "")).toBe(true);
        await (await patientPort()).sendReviewLink(firstToken, { stars: 5, title: "Seen on time", body: "Called in a few minutes after I arrived." });
        reviewBefore = await until(async () => (await rows("forms_reviews")).find((r) => String(r["subject_key"]) === String(reviewedBefore.id)), "the review from before in Forms", 30_000);
        before = (await settingsRows())[0]!;
      }, 1_200_000);

      afterAll(async () => {
        vi.useRealTimers();
        await server?.stop();
      });

      it("asks the operator to allow the pages' wider reads, and moves nothing until they are", async () => {
        expect(from).toBe("0.3.9");
        const app = appBundle(undefined, { version: NEXT });
        await upload("apps", app);
        const plan = ok(await staff.post<{ plan: { checksum: string; installable: boolean } }>("/api/v1/apps/plan", { key: app.key, version: app.version, connectionId })).plan;
        expect(plan.installable, JSON.stringify(plan).slice(0, 1500)).toBe(true);
        const choice = { planChecksum: plan.checksum };
        const asked = await staff.post("/api/v1/apps/clinic/update", { ...choice, roleGrants: true, roleTables: true, publicAccess: true });
        expect([asked.status, asked.code, asked.details["reason"]], JSON.stringify(asked.body).slice(0, 1500)).toEqual([422, "VALIDATION_FAILED", "PUBLIC_WIDER"]);
        const wider = JSON.stringify(asked.details["publicWider"]);
        for (const column of ["reviews_public", "reviews_publish"]) expect(wider).toContain(column);
        expect(wider).not.toContain("reviews_warned_by");
        expect(ok(await staff.get<{ apps: { key: string; version: string }[] }>("/api/v1/apps")).apps.find((a) => a.key === "clinic")?.version).toBe("0.3.9");
        const reply = await staff.post<{ from: string; to: string; app: { rules?: { skipped: unknown[] } } }>("/api/v1/apps/clinic/update", { ...choice, publicAccess: true, publicWider: true, roleGrants: true, roleTables: true });
        expect(reply.status, JSON.stringify(reply.body).slice(0, 1500)).toBe(200);
        expect(JSON.stringify(reply.body.app.rules?.skipped ?? [])).toBe("[]");
        expect([reply.body.from, reply.body.to]).toEqual([from, NEXT]);
        await learnTables();
      }, 600_000);

      it("keeps the practice's row, checks each new review first, offers the change once, and seeds nothing", async () => {
        const now = await settingsRows();
        expect(now.map((r) => r.id)).toEqual([settingsId]);
        const row = now[0]!;
        for (const kept of ["practice_name", "mark", "address", "phone", "email", "reviews_on", "review_link"]) expect(row[kept], kept).toEqual(before[kept]);
        expect([row["reviews_publish"], row["reviews_mode_noted"], row["reviews_public"], row["reviews_warning_ok"], row["reviews_warned_at"] ?? null]).toEqual(["check", false, false, false, null]);
        // The practice's name, letters, address and phone may now be empty, as a new install's are.
        ok(await settingsPatch({ address: null, phone: null }));
        const emptied = (await settingsRows())[0]!;
        expect([emptied["address"], emptied["phone"]]).toEqual(["", ""]);
        ok(await settingsPatch({ address: before["address"], phone: before["phone"] }));
      }, 120_000);

      it("leaves the review from before as it was, checked first and not private, and no app role publishes it", async () => {
        const stored = (await rows("forms_reviews")).find((r) => r.id === reviewBefore.id)!;
        for (const kept of ["state", "stars", "title", "body", "subject_key", "hide_reason", "reply"]) expect(stored[kept], kept).toEqual(reviewBefore[kept]);
        expect(stored["state"]).toBe("waiting");
        const reception = deskOf(await person("Clinic reception", "jo"));
        const id = String(stored.id);
        // Taken by an app with no publish word: what was kept beside it says checked first, nothing found, not private.
        expect((await reception.reviewHolds([id])).get(id)).toMatchObject({ id, reasons: [], private: null });
        await expect(reception.setReview(id, { state: "published" })).rejects.toBeInstanceOf(SessionPortError);
        expect((await rows("forms_reviews")).find((r) => r.id === reviewBefore.id)!["state"]).toBe("waiting");
      }, 120_000);

      it("takes a review sent after the update as waiting, private for good: the site showed none", async () => {
        expect(await (await patientPort()).sendReviewLink(laterToken, { stars: 4, title: null, body: "Kind and quick." })).toEqual({ state: "waiting" });
        const review = await until(async () => (await rows("forms_reviews")).find((r) => String(r["subject_key"]) === String(laterVisit.id)), "the later review in Forms", 30_000);
        expect(review["state"]).toBe("waiting");
        const id = String(review.id);
        expect((await deskOf(staff).reviewHolds([id])).get(id)).toMatchObject({ id, private: "site-off" });
        expect((await reviewMails(laterVisit.id)).map((m) => m["kind"]).sort()).toEqual([...KINDS].sort());
      }, 120_000);

      it("turns the site on only once the warning is ticked, keeping who ticked it and when, and off takes the tick", async () => {
        expect((await settingsPatch({ reviews_public: true })).status).toBeGreaterThanOrEqual(400);
        // Who read it is Adminium's to say: what a writer sends for it goes.
        ok(await settingsPatch({ reviews_warned_by: "Somebody else", reviews_warned_at: new Date(serverNow()).toISOString() }));
        const untouched = (await settingsRows())[0]!;
        expect([untouched["reviews_public"], untouched["reviews_warned_by"] ?? null, untouched["reviews_warned_at"] ?? null]).toEqual([false, null, null]);
        ok(await settingsPatch({ reviews_warning_ok: true }));
        const ticked = (await settingsRows())[0]!;
        expect(Number.isFinite(Date.parse(String(ticked["reviews_warned_at"])))).toBe(true);
        expect(String(ticked["reviews_warned_by"] ?? "")).not.toBe("");
        ok(await settingsPatch({ reviews_public: true }));
        expect((await settingsRows())[0]!["reviews_public"]).toBe(true);
        ok(await settingsPatch({ reviews_public: false, reviews_warning_ok: false }));
        const off = (await settingsRows())[0]!;
        expect([off["reviews_public"], off["reviews_warning_ok"]]).toEqual([false, false]);
      }, 120_000);
    });
  });
});
