/**
 * THE LAST RELEASE (0.3.8) UPDATED IN PLACE TO THE REVIEW REQUESTS (plan 91).
 *
 * On SQLite, Postgres and MySQL, the released package (`CONTRACT_FROM_038`: the bytes from downloads.adminium.dev,
 * checked against RELEASES.json) installed with its sample at the demo's moment. Before the update, a visit booked
 * online by a patient on file and seen, and another booked online and still to come. Then THIS build, as an operator
 * updates it, ticking Forms & surveys:
 *
 *   - Adminium asks the operator to allow the roles' reads of Forms & surveys' reviews, then the patients' pages'
 *     wider doors (the switch, the review site link, the "no review request" box), and moves nothing until both are
 *     allowed;
 *   - nothing is queued for a row from before: no review e-mail at all, and no review in Forms;
 *   - the new settings read their defaults: asking nobody, no review site link;
 *   - a visit from before is never asked (no moment asking started), even seen after the update with asking on, or
 *     seen, taken back and seen again;
 *   - a visit booked after the update, with asking on, is asked once it is seen.
 *
 * It runs where a built Adminium, the add-ons checkout and the released package are, and says why it skipped
 * otherwise (`ADMINIUM_REQUIRE_CONTRACT=1` makes that a failure). It takes twelve ports from `CONTRACT_PORT_BASE` + 124
 * (not + 120: that is 5061 by default, a port Node's fetch refuses).
 */
import { existsSync } from "node:fs";

import { createPublicClient } from "@adminiumjs/public-client";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import type { SlotTime } from "../data/ports.ts";
import { instantOf, publicPatientsPort } from "../data/publicPatients.ts";
import { normalise } from "../data/rows.ts";
import type { TableRef } from "../data/types.ts";
import { addDays, venueDay } from "../data/venueTime.ts";
import { DEMO_START, DEMO_ZONE } from "../lib/clock.ts";
import { resolveSurfaceConfig } from "../publicConfig.ts";
import { addOnBundle, appBundle, boot, Caller, ENGINES, missing, missingAddOn, ok, releasedBundle, until, type Engine, type Server } from "./harness.ts";

type Row = Record<string, unknown> & { id: number };

const FROM = process.env["CONTRACT_FROM_038"] ?? "";
const base = missing() ?? missingAddOn("forms");
const why = base ?? (FROM === "" ? "CONTRACT_FROM_038 is not set (the published 0.3.8 package)" : existsSync(FROM) ? null : `no package at ${FROM}`);
if (why !== null && process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1") throw new Error(`the review update contract must run here, and cannot: ${why}`);
const PORT_BASE = Number(process.env["CONTRACT_REVIEW_UPDATE_PORT_BASE"] ?? Number(process.env["CONTRACT_PORT_BASE"] ?? 4941) + 124);
const SUFFIX = process.env["CONTRACT_DB_SUFFIX"] ?? "";
const ADMIN = { email: process.env["E2E_ADMIN_EMAIL"] ?? "e2e@adminium.local", password: process.env["E2E_ADMIN_PASSWORD"] ?? "adminium-e2e-password" };
const KINDS = ["review_request", "review_reminder"];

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

describe.skipIf(why !== null)(`0.3.8 updated to the review requests${why === null ? "" : ` — skipped: ${why}`}`, () => {
  ENGINES.forEach(([engine, available], index) => {
    describe.skipIf(!available)(`on ${engine}`, () => {
      let server: Server;
      let staff: Caller;
      let connectionId = "";
      let ids: Record<string, string> = {};
      let from = "";
      let seenBefore: Row;
      let comingBefore: Row;
      const startedAt = realNow();
      const serverNow = () => DEMO_START + (realNow() - startedAt);
      const address = (who: string) => `${who}.update.${engine}@rowan-reviews.dev`;
      let keys = 0;
      const key = () => `66666666-6666-4666-8666-${String((keys += 1)).padStart(12, "0")}`;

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
      const settings = async (): Promise<Row> => (await rows("clinic_settings"))[0]!;
      const reviewMails = async (): Promise<Row[]> => (await rows("clinic_messages")).filter((m) => KINDS.includes(String(m["kind"])));
      const upload = async (kind: "add-ons" | "apps", bundle: { buffer: Buffer; integrity: string }) => {
        const reply = await staff.post(`/api/v1/${kind}/upload?expectedSha512=${encodeURIComponent(bundle.integrity)}`, bundle.buffer);
        expect([200, 201], JSON.stringify(reply.body).slice(0, 800)).toContain(reply.status);
      };
      const move = async (id: unknown, status: string) => ok(await staff.patch(`${data("clinic_appointments")}/${String(id)}`, { values: { status } }));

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
        ok(await staff.patch(`${data("clinic_patients")}/${String(patient.id)}`, { values: { email: address(who) } }));
        return { ...patient, email: address(who) };
      };
      /** The practice's next working day after today. */
      const nextWorkingDay = () => {
        for (let day = addDays(venueDay(serverNow(), DEMO_ZONE), 1); ; day = addDays(day, 1)) if (![0, 6].includes(new Date(`${day}T12:00:00Z`).getUTCDay())) return day;
      };
      /** A visit for a patient on file, as 0.3.8's patients' pages booked it: online, written here by the operator. */
      const bookedOnline = async (who: string): Promise<Row> => {
        const patient = await takePatient(who);
        const day = nextWorkingDay();
        let last = "";
        for (const offered of await rows("clinic_clinician_visit_types")) {
          for (let minute = 9 * 60; minute < 17 * 60; minute += 15) {
            const time = `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;
            const reply = await staff.post<{ data: Row }>(data("clinic_appointments"), {
              values: { patient_id: patient.id, visit_type_id: offered["visit_type_id"], clinician_id: offered["clinician_id"], starts_at: instantOf(day, time, DEMO_ZONE), channel: "online", client_key: key() },
            });
            if (reply.status === 201) return visit(reply.body.data.id);
            last = `${String(reply.status)} ${JSON.stringify(reply.body).slice(0, 300)}`;
          }
        }
        throw new Error(`no time for ${who}: ${last}`);
      };

      beforeAll(async () => {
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
        // 0.3.8, released, with its sample.
        await upload("apps", earlier);
        const body = { key: earlier.key, version: earlier.version, connectionId };
        const plan = ok(await staff.post<{ plan: { installable: boolean; checksum: string } }>("/api/v1/apps/plan", body)).plan;
        expect(plan.installable, JSON.stringify(plan).slice(0, 1500)).toBe(true);
        ok(await staff.post("/api/v1/apps/install", { ...body, planChecksum: plan.checksum }));
        await learnTables();
        ok(await staff.post("/api/v1/apps/clinic/sample-data"));
        await until(async () => (ok(await staff.get<{ loaded: boolean }>("/api/v1/apps/clinic/sample-data")).loaded ? true : undefined), "the sample to be added", 600_000);
        // On 0.3.8: one visit booked online and seen, one booked online and still to come.
        seenBefore = await bookedOnline("ada");
        await move(seenBefore.id, "seen");
        comingBefore = await bookedOnline("bo");
      }, 900_000);

      afterAll(async () => {
        vi.useRealTimers();
        await server?.stop();
      });

      it("asks the operator to allow the reviews' reads and the pages' wider doors, and moves nothing until both are", async () => {
        expect(from).toBe("0.3.8");
        const forms = addOnBundle("forms");
        await upload("add-ons", forms);
        const app = appBundle(undefined, { version: NEXT });
        await upload("apps", app);
        const plan = ok(await staff.post<{ plan: { checksum: string; installable: boolean } }>("/api/v1/apps/plan", { key: app.key, version: app.version, connectionId })).plan;
        expect(plan.installable, JSON.stringify(plan).slice(0, 1500)).toBe(true);
        const choice = { planChecksum: plan.checksum, addOns: [{ key: forms.key, version: forms.version }] };
        const visitsBefore = (await rows("clinic_appointments")).length;
        // The front desk's and the manager's reads of Forms & surveys' reviews are new: asked first.
        const asked = await staff.post("/api/v1/apps/clinic/update", { ...choice, roleGrants: true, publicWider: true, publicAccess: true });
        expect([asked.status, asked.code, asked.details["reason"]], JSON.stringify(asked.body).slice(0, 1500)).toEqual([422, "VALIDATION_FAILED", "ROLE_TABLES_WIDER"]);
        const widened = asked.details["roleTables"] as { role: string; addOn: string; table?: string }[];
        expect([...new Set(widened.map((entry) => entry.addOn))]).toContain("forms");
        expect([...new Set(widened.filter((entry) => entry.addOn === "forms").map((entry) => entry.role))].sort()).toEqual(["manager", "reception"]);
        // The patients' pages read the switch and the review site link, and take the box: asked too.
        const widening = await staff.post("/api/v1/apps/clinic/update", { ...choice, roleGrants: true, roleTables: true, publicAccess: true });
        expect([widening.status, widening.code, widening.details["reason"]], JSON.stringify(widening.body).slice(0, 1500)).toEqual([422, "VALIDATION_FAILED", "PUBLIC_WIDER"]);
        const wider = JSON.stringify(widening.details["publicWider"]);
        for (const column of ["reviews_on", "review_link"]) expect(wider).toContain(column);
        // Nothing moved: still 0.3.8, its tables as they were, and Forms & surveys not connected.
        expect(ok(await staff.get<{ apps: { key: string; version: string }[] }>("/api/v1/apps")).apps.find((a) => a.key === "clinic")?.version).toBe("0.3.8");
        expect((await rows("clinic_appointments")).length).toBe(visitsBefore);
        const rawSettings = ok(await staff.get<{ data: Record<string, unknown>[] }>(`${data("clinic_settings")}?limit=1&offset=0`)).data[0]!;
        expect(Object.keys(rawSettings)).not.toContain("reviews_on");
        // Allowed: the update goes through.
        const reply = await staff.post<{ from: string; to: string; app: { rules?: { skipped: unknown[] }; addOns?: { installed: { key: string }[] } } }>("/api/v1/apps/clinic/update", {
          ...choice,
          publicAccess: true,
          publicWider: true,
          roleGrants: true,
          roleTables: true,
        });
        expect(reply.status, JSON.stringify(reply.body).slice(0, 1500)).toBe(200);
        expect(JSON.stringify(reply.body.app.rules?.skipped ?? [])).toBe("[]");
        expect([reply.body.from, reply.body.to]).toEqual([from, NEXT]);
        await learnTables();
        expect(ids["forms_reviews"], Object.keys(ids).join(" ")).toBeDefined();
        ok(await staff.put("/api/v1/public-api", { enabled: true }));
      }, 600_000);

      it("queues nothing for a row from before, keeps no review, and reads the new settings' defaults", async () => {
        expect(await reviewMails()).toEqual([]);
        expect(await rows("forms_reviews")).toEqual([]);
        const row = await settings();
        expect([row["reviews_on"], row["review_link"] ?? null]).toEqual([false, null]);
        for (const before of [seenBefore, comingBefore]) {
          const now = await visit(before.id);
          expect([now["review_ask_from"] ?? null, Number(now["review_ask"] ?? 0), now["reviewed_at"] ?? null, now["told_reviews"], now["no_review_request"]]).toEqual([null, 0, null, false, false]);
        }
        for (const sample of (await rows("clinic_appointments")).filter((v) => v["status"] === "seen")) expect(sample["review_ask_from"] ?? null).toBeNull();
      });

      it("never asks a visit from before, even seen after the update with asking on; asks one booked after", async () => {
        ok(await staff.patch(`${data("clinic_settings")}/${String((await settings()).id)}`, { values: { reviews_on: true, email: "desk@rowan-reviews.dev" } }));
        await move(comingBefore.id, "seen");
        await move(seenBefore.id, "ready");
        await move(seenBefore.id, "seen");
        for (const before of [comingBefore, seenBefore]) {
          const now = await visit(before.id);
          expect([now["status"], Number(now["review_ask"])]).toEqual(["seen", 0]);
        }
        // Booked on the patients' pages after the update, by a patient on file: asked once seen.
        const patient = await takePatient("cy");
        const served = await resolveSurfaceConfig({ baked: {}, hostedCustomer: true, base: `${server.base}/apps/clinic/customer/`, origin: server.base });
        if (served === null) throw new Error("the patients' pages were served no key");
        const asBrowser: typeof fetch = (input, init) => fetch(input, { ...init, headers: { ...(init?.headers as Record<string, string>), origin: server.base } });
        const client = createPublicClient({ baseUrl: served.baseUrl, publishableKey: served.publishableKey, humanCheck: true, fetch: asBrowser });
        const port = await publicPatientsPort(client!, served.tables ?? {}, { baseUrl: served.baseUrl, publishableKey: served.publishableKey, fetch: asBrowser });
        expect(await port.find(String(patient["mobile"]), String(patient["born_on"]))).toEqual({ name: patient["name"] });
        const day = nextWorkingDay();
        const free = (await port.times({ kind: 1, date: day })).find((s: SlotTime) => s.state === "free")!;
        const made = await port.book({ visit_type_id: 1, clinician_id: null, starts_at: instantOf(day, free.time, DEMO_ZONE), reason: null, desk_note: null, language: "en-US" });
        const after = (await rows("clinic_appointments")).find((v) => v["ref"] === made.ref)!;
        await move(after.id, "seen");
        const asked = await visit(after.id);
        expect([asked["channel"], asked["patient_id"], Number(asked["review_ask"])]).toEqual(["online", patient.id, 1]);
        const queued = await until(async () => {
          const found = (await reviewMails()).filter((m) => String(m["appointment_id"]) === String(after.id));
          return found.length === 2 ? found : undefined;
        }, "the new visit's review request and reminder", 60_000);
        expect(queued.map((m) => [m["kind"], m["to_address"], m["status"]]).sort()).toEqual([
          ["review_reminder", address("cy"), "queued"],
          ["review_request", address("cy"), "queued"],
        ]);
        // And still nothing for the visits from before.
        expect((await reviewMails()).filter((m) => [seenBefore.id, comingBefore.id].map(String).includes(String(m["appointment_id"])))).toEqual([]);
      }, 300_000);
    });
  });
});
