/**
 * THE PRACTICE'S LEGAL TEXTS, KEPT BY A BUILT ADMINIUM (0.3.86+; product research, not legal advice).
 *
 * On each engine: the app installed with its sample, the practice's legal notice, privacy notice and terms written
 * and published in Studio (version 1), and its business named there, its profession among it. Then:
 *
 *   - Studio's needs say nothing is missing; before publishing, they named the three texts;
 *   - the patients' pages read the texts and the business, and the booking door's config names the column a
 *     booking keeps the version in;
 *   - a first visit booked with the version the page showed keeps that version's id and when it was accepted; one
 *     booked with none is marked as assumed;
 *   - its confirmation e-mail carries the terms of that version and says which version it was.
 *
 * It runs where a built Adminium is.
 */
import { createPublicClient } from "@adminiumjs/public-client";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import type { PatientsPort, SlotTime } from "../data/ports.ts";
import { instantOf, publicPatientsPort } from "../data/publicPatients.ts";
import { normalise } from "../data/rows.ts";
import type { TableRef } from "../data/types.ts";
import { addDays, venueDay } from "../data/venueTime.ts";
import { DEMO_START, DEMO_ZONE } from "../lib/clock.ts";
import { resolveSurfaceConfig } from "../publicConfig.ts";
import { appBundle, boot, Caller, ENGINES, missing, ok, until, type Engine, type Server } from "../testing/contract-harness.ts";

const why = missing();
if (why !== null && process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1") throw new Error(`the legal texts contract must run here, and cannot: ${why}`);
// Its own ports inside the lane's hundred (`CONTRACT_PORT_BASE` + 86…97), clear of Postgres's 5432 and MySQL's 3306.
const PORT_BASE = Number(process.env["CONTRACT_PORT_BASE"] ?? 4941) + 86;
const SUFFIX = process.env["CONTRACT_DB_SUFFIX"] ?? "";
const ADMIN = { email: process.env["E2E_ADMIN_EMAIL"] ?? "e2e@adminium.local", password: process.env["E2E_ADMIN_PASSWORD"] ?? "adminium-e2e-password" };

type Row = Record<string, unknown> & { id: number };
interface SinkMessage {
  to: string[];
  subject: string;
  text: string;
}

const TEXTS = {
  legal_notice: "Rowan Health Practice Partnership, 14 Rowan Street, Leeds.",
  privacy: "We keep your name, your date of birth and what each visit is for.",
  terms: "## Booking\nA visit is booked when you see its reference.",
};
const BUSINESS = {
  name: "Rowan Health",
  address: "14 Rowan Street, Leeds LS2 7AB",
  email: "desk@rowan-legal.dev",
  profession: { title: "Doctor (general practice)", state: "United Kingdom", chamber: "Sample Medical Chamber", rulesUrl: "https://example.org/professional-rules" },
};

describe.skipIf(why !== null)(`the practice's legal texts on a built Adminium${why === null ? "" : ` — skipped: ${why}`}`, () => {
  ENGINES.forEach(([engine, available], index) => {
    describe.skipIf(!available)(`on ${engine}`, () => {
      let server: Server;
      let staff: Caller;
      let connectionId = "";
      let tableIds: Record<string, string> = {};
      let startedAt = 0;
      const on = () => `?connectionId=${encodeURIComponent(connectionId)}`;
      const rows = async (ref: TableRef): Promise<Row[]> =>
        ok(await staff.get<{ data: Record<string, unknown>[] }>(`/api/v1/data/${connectionId}/${encodeURIComponent(tableIds[ref]!)}?limit=200`)).data.map((raw) => ({ ...raw, ...normalise(ref, raw) }) as unknown as Row);
      const needs = async () => ok(await staff.get<{ data: { reads?: boolean; needs?: { missing?: string[]; identityMissing?: boolean } | null } }>(`/api/v1/legal/apps/clinic${on()}`)).data;
      /** A patient's browser on the practice's clock, as a real one shares the real server's (the claim session keeps time by `Date.now()`). */
      const onPracticeClock = () => vi.useFakeTimers({ now: DEMO_START + (Date.now() - startedAt), toFake: ["Date"], shouldAdvanceTime: true });
      const patientPort = async (): Promise<PatientsPort> => {
        const config = await resolveSurfaceConfig({ baked: {}, hostedCustomer: true, base: `${server.base}/apps/clinic/customer/`, origin: server.base });
        if (config === null) throw new Error("the patients' pages were served no key");
        const asBrowser: typeof fetch = (input, init) => fetch(input, { ...init, headers: { ...(init?.headers as Record<string, string>), origin: server.base } });
        return publicPatientsPort(createPublicClient({ baseUrl: config.baseUrl, publishableKey: config.publishableKey, humanCheck: true, fetch: asBrowser })!, config.tables ?? {});
      };
      const firstFree = (list: SlotTime[], after = "09:00"): string => {
        const found = list.find((s) => s.state === "free" && s.time > after);
        if (found === undefined) throw new Error(`no free time after ${after}`);
        return found.time;
      };
      /** The next working day after the practice's today. */
      const nextWorkingDay = (): string => {
        let day = addDays(venueDay(DEMO_START, DEMO_ZONE), 1);
        while ([0, 6].includes(new Date(`${day}T12:00:00Z`).getUTCDay())) day = addDays(day, 1);
        return day;
      };

      beforeAll(async () => {
        startedAt = Date.now();
        server = await boot(engine as Engine, PORT_BASE + index * 4, DEMO_START, `cd_legal_${engine}${SUFFIX}`);
        staff = new Caller(server.base, { origin: server.base });
        await staff.signIn(ADMIN.email, ADMIN.password);
        connectionId = ok(await staff.get<{ connections: { id: string; name: string }[] }>("/api/v1/connections")).connections.find((c) => c.name === "northwind")!.id;
        ok(await staff.patch(`/api/v1/connections/${connectionId}`, { timezone: DEMO_ZONE, currency: "GBP" }));
        const app = appBundle();
        ok(await staff.post(`/api/v1/apps/upload?expectedSha512=${encodeURIComponent(app.integrity)}`, app.buffer));
        const body = { key: app.key, version: app.version, connectionId };
        const plan = ok(await staff.post<{ plan: { checksum: string; installable: boolean } }>("/api/v1/apps/plan", body)).plan;
        if (!plan.installable) throw new Error(`not installable: ${JSON.stringify(plan).slice(0, 2000)}`);
        ok(await staff.post("/api/v1/apps/install", { ...body, planChecksum: plan.checksum, addOns: [] }));
        const schema = ok(await staff.get<{ model: { tables: { id: string; name: string }[] } }>(`/api/v1/connections/${connectionId}/schema`));
        tableIds = Object.fromEntries(schema.model.tables.filter((t) => t.name.startsWith("clinic_")).map((t) => [t.name.slice("clinic_".length), t.id]));
        ok(await staff.post("/api/v1/apps/clinic/sample-data"));
        await until(async () => (ok(await staff.get<{ loaded: boolean }>("/api/v1/apps/clinic/sample-data")).loaded ? true : undefined), "the sample to be added", 600_000);
        ok(await staff.put("/api/v1/public-api", { enabled: true }));
        ok(await staff.put("/api/v1/settings/email", { publicOrigin: server.base }));
      }, 900_000);

      afterAll(async () => {
        vi.useRealTimers();
        await server?.stop();
      });

      it("names the three texts as needed until they are published, the terms while the EU's parts show", async () => {
        const before = await needs();
        expect(before.reads).toBe(true);
        expect([...(before.needs?.missing ?? [])].sort()).toEqual(["legal_notice", "privacy", "terms"]);
        for (const [kind, text] of Object.entries(TEXTS)) ok(await staff.put(`/api/v1/legal/apps/clinic/drafts/${kind}${on()}`, { body: text }));
        ok(await staff.put(`/api/v1/legal/apps/clinic/identity${on()}`, BUSINESS));
        ok(await staff.post(`/api/v1/legal/apps/clinic/publish${on()}`, {}));
        const after = await needs();
        expect(after.needs?.missing ?? []).toEqual([]);
        expect(after.needs?.identityMissing ?? false).toBe(false);
      }, 120_000);

      it("serves the texts and the business, its profession among it, and names where a booking keeps the version", async () => {
        const port = await patientPort();
        const cat = await port.catalogue();
        expect(cat.legal.version).toBe(1);
        expect(cat.legal.texts).toEqual(TEXTS);
        expect(cat.legal.identity?.profession).toEqual(BUSINESS.profession);
        expect(cat.legal.identity?.name).toBe("Rowan Health");
        const config = await resolveSurfaceConfig({ baked: {}, hostedCustomer: true, base: `${server.base}/apps/clinic/customer/`, origin: server.base });
        const legal = ok(await new Caller(server.base, { origin: server.base, authorization: `Bearer ${config!.publishableKey}` }).get<{ data: { legal?: { version: number | null; legalVersion?: Record<string, string> } } }>("/api/v1/public/config")).data.legal;
        expect(legal?.version).toBe(1);
        expect(Object.values(legal?.legalVersion ?? {})).toContain("legal_version");
      });

      it("keeps the version a visit was booked under and when it was accepted, and marks one booked with none as assumed", async () => {
        onPracticeClock();
        try {
          // A patient on file, nothing booked ahead, nobody else with the same mobile and birthday; their e-mail an
          // address the sender really sends to.
          const [patients, visits0] = [await rows("patients"), await rows("appointments")];
          const patient = patients.find((p) => !visits0.some((v) => v["patient_id"] === p.id && v["status"] === "booked") && patients.filter((q) => q["mobile"] === p["mobile"] && q["born_on"] === p["born_on"]).length === 1)!;
          expect(patient, "the sample has a patient with nothing booked").toBeDefined();
          const email = `legal.${engine}@rowan-legal.dev`;
          ok(await staff.patch(`/api/v1/data/${connectionId}/${encodeURIComponent(tableIds["patients"]!)}/${String(patient.id)}`, { values: { email } }));
          const port = await patientPort();
          expect(await port.find(String(patient["mobile"]), String(patient["born_on"]))).not.toBeNull();
          const day = nextWorkingDay();
          const first = firstFree(await port.times({ kind: 1, date: day }));
          const shown = await port.book({ visit_type_id: 1, clinician_id: null, starts_at: instantOf(day, first, DEMO_ZONE), reason: null, desk_note: null, language: "en-US", legalVersion: 1 });
          // A first visit booked by a page that sent no version: Adminium marks it assumed.
          const anon = await patientPort();
          const second = firstFree(await anon.times({ kind: 2, date: day }), first);
          const none = await anon.book({ visit_type_id: 2, clinician_id: null, starts_at: instantOf(day, second, DEMO_ZONE), reason: null, desk_note: null, language: "en-US", newPatient: { name: `Bo Legal ${engine}`, born_on: "1991-05-13", mobile: "07700 900612", email: null } });
          const visits = await rows("appointments");
          const a = visits.find((v) => v["ref"] === shown.ref)!;
          const b = visits.find((v) => v["ref"] === none.ref)!;
          expect(a["legal_version"]).not.toBeNull();
          expect(a["terms_accepted_at"]).not.toBeNull();
          expect(a["legal_assumed"] === true).toBe(false);
          expect(b["legal_assumed"]).toBe(true);
          // Its confirmation carries the terms of that version and says which version it was.
          await until(async () => ((await rows("messages")).some((m) => m["appointment_id"] === a.id && m["kind"] === "confirmation" && m["status"] === "sent") ? true : undefined), "the confirmation to be sent", 180_000);
          const mail = await until(async () => {
            const all = (await (await fetch(`${server.sink}/messages`)).json()) as SinkMessage[];
            // The confirmation, by its subject: the visit's reminder may reach the same inbox first.
            return all.find((m) => m.to.some((to) => to.toLowerCase() === email) && m.subject.startsWith("You’re booked in"));
          }, "the confirmation to reach the inbox", 60_000);
          expect(mail.text).toContain("A visit is booked when you see its reference.");
          expect(mail.text).toContain("version 1");
        } finally {
          vi.useRealTimers();
        }
      }, 300_000);
    });
  });
});
