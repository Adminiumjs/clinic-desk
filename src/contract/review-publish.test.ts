/**
 * A PATIENT'S OWN SAY, ON EVERY ENGINE: whether their review may be shown, and with their name (Adminium 0.4.0-rc.10).
 *
 * This build installed on a BUILT Adminium with Forms & surveys ticked, its sample added at the demo's moment, asking
 * for reviews, checking each first, and showing reviews on the practice's pages once the warning is ticked. Visits
 * booked online by patients on file and seen; their review e-mails sent at their hour (on the server's public https
 * address: a review request carries a stop link or is not sent). Then, through the patients' own port:
 *
 *   - a review sent with "You may show my review" and their name writes both on the visit, in the take, and shows
 *     their name cut short ("Ava R."); with "A patient" it shows no name; with no, or with nothing said, the visit
 *     keeps no yes and the review is kept private for good (Adminium's note says so);
 *   - the practice's manager publishes the two its patients allowed, and the patients' pages read them with their
 *     stars, words and names, never the visit type;
 *   - Publish is refused for the review whose patient said no, and for the one that said nothing, to the manager and
 *     to the server's Admin alike;
 *   - a patient whose yes is taken back after their review was taken: Publish reads it again and is refused;
 *   - and with the switch off again, the pages read no review and nothing more is published.
 *
 * It runs where an Adminium checkout with its built server and dashboard is (`ADMINIUM_REPO`) and the add-ons checkout
 * with Forms & surveys (`ADD_ONS_REPO`), and says why it skipped when they are not; `ADMINIUM_REQUIRE_CONTRACT=1` makes
 * that a failure. It takes twelve ports from `CONTRACT_PORT_BASE` + 140.
 */
import { randomBytes } from "node:crypto";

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
import { addOnBundle, appBundle, boot, Caller, ENGINES, missing, missingAddOn, ok, packedVersion, until, type Engine, type Server } from "../testing/contract-harness.ts";

type Row = Record<string, unknown> & { id: number };

const why = missing() ?? missingAddOn("forms");
if (why !== null && process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1") throw new Error(`the review publish contract must run here, and cannot: ${why}`);
const PORT_BASE = Number(process.env["CONTRACT_REVIEW_PUBLISH_PORT_BASE"] ?? Number(process.env["CONTRACT_PORT_BASE"] ?? 4941) + 140);
const SUFFIX = process.env["CONTRACT_DB_SUFFIX"] ?? "";
const ADMIN = { email: process.env["E2E_ADMIN_EMAIL"] ?? "e2e@adminium.local", password: process.env["E2E_ADMIN_PASSWORD"] ?? "adminium-e2e-password" };
const PRACTICE_EMAIL = "desk@rowan-reviews.dev";
const PUBLIC_ORIGIN = "https://clinic.rowan-reviews.dev";
/** The patients, by what each says on the review page: their yes and name, their yes only, no, nothing, and a yes taken back. */
const WHO = ["ava", "ben", "cal", "dot", "eve"] as const;
type Who = (typeof WHO)[number];

/** The real clock, whatever `Date` is made to say. */
const realNow = () => performance.timeOrigin + performance.now();
/** 10:00 at the practice, `days` after the day of a moment. */
const tenAfter = (moment: unknown, days: number) => Date.parse(instantOf(addDays(venueDay(Date.parse(String(moment)), DEMO_ZONE), days), "10:00", DEMO_ZONE));

describe.skipIf(why !== null)(`a patient's own say with their review${why === null ? "" : ` — skipped: ${why}`}`, () => {
  ENGINES.forEach(([engine, available], index) => {
    describe.skipIf(!available)(`on ${engine}`, () => {
      let server: Server;
      let staff: Caller;
      let connectionId = "";
      const ids: Record<string, string> = {};
      let clockAt = DEMO_START;
      let clockSetAt = 0;
      const serverNow = () => clockAt + (realNow() - clockSetAt);
      const address = (who: string) => `${who}.review-publish.${engine}@rowan-reviews.dev`;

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
      const settingsRow = async (): Promise<Row> => (await rows("clinic_settings"))[0]!;
      const settingsPatch = async (values: Record<string, unknown>) => staff.patch(`${data("clinic_settings")}/${String((await settingsRow()).id)}`, { values });
      const sink = async (): Promise<{ to: string[]; subject: string; text: string; html: string }[]> => (await (await fetch(`${server.sink}/messages`)).json()) as never;
      const setClock = async (at: number) => {
        await server.setClock(at);
        clockAt = at;
        clockSetAt = realNow();
        vi.setSystemTime(at);
        await staff.signIn(ADMIN.email, ADMIN.password);
      };

      // ── the patients' pages, through their own port ──
      const asBrowser: typeof fetch = (input, init) => fetch(input, { ...init, headers: { ...(init?.headers as Record<string, string>), origin: server.base } });
      const patientPort = async (): Promise<PatientsPort> => {
        const served = await resolveSurfaceConfig({ baked: {}, hostedCustomer: true, base: `${server.base}/apps/clinic/customer/`, origin: server.base });
        if (served === null) throw new Error("the patients' pages were served no key");
        const client = createPublicClient({ baseUrl: served.baseUrl, publishableKey: served.publishableKey, humanCheck: true, fetch: asBrowser });
        return publicPatientsPort(client!, served.tables ?? {}, { baseUrl: served.baseUrl, publishableKey: served.publishableKey, fetch: asBrowser });
      };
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
            // A name of two words or more: the one a review shows is its first and the last one's initial.
            return !twin && !coming && typeof p["mobile"] === "string" && String(p["name"] ?? "").trim().split(/\s+/).length > 1;
          });
        }
        const patient = spare.shift()!;
        expect(patient, "a spare patient on file").toBeDefined();
        ok(await staff.patch(`${data("clinic_patients")}/${String(patient.id)}`, { values: { email: address(who), language: "en-US" } }));
        return { ...patient, email: address(who) };
      };
      /** A visit booked on the patients' pages by a patient on file, and seen at the desk. */
      const bookedAndSeen = async (who: string): Promise<{ visit: Row; patient: Row }> => {
        const patient = await takePatient(who);
        const port = await patientPort();
        expect(await port.find(String(patient["mobile"]), String(patient["born_on"]))).toEqual({ name: patient["name"] });
        const day = nextWorkingDay();
        const free = (await port.times({ kind: 1, date: day })).find((s: SlotTime) => s.state === "free")!;
        const made = await port.book({ visit_type_id: 1, clinician_id: null, starts_at: instantOf(day, free.time, DEMO_ZONE), reason: null, desk_note: null, language: "en-US" });
        const row = (await rows("clinic_appointments")).find((v) => v["ref"] === made.ref)!;
        ok(await staff.patch(`${data("clinic_appointments")}/${String(row.id)}`, { values: { status: "seen" } }));
        return { visit: await visit(row.id), patient };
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

      const seen = {} as Record<Who, { visit: Row; patient: Row; token: string }>;
      const reviewOf = async (who: Who): Promise<Row> =>
        until(async () => (await rows("forms_reviews")).find((r) => String(r["subject_key"]) === String(seen[who].visit.id)), `${who}'s review in Forms`, 30_000);
      let visitType = "";

      beforeAll(async () => {
        clockSetAt = realNow();
        server = await boot(engine as Engine, PORT_BASE + index * 4, DEMO_START, `cd_review_publish_${engine}${SUFFIX}`);
        vi.useFakeTimers({ now: serverNow(), toFake: ["Date"], shouldAdvanceTime: true });
        staff = new Caller(server.base, { origin: server.base });
        await staff.signIn(ADMIN.email, ADMIN.password);
        const connections = ok(await staff.get<{ connections: { id: string; name: string }[] }>("/api/v1/connections"));
        connectionId = connections.connections.find((c) => c.name === "northwind")!.id;
        ok(await staff.patch(`/api/v1/connections/${connectionId}`, { timezone: DEMO_ZONE, currency: "GBP" }));
        ok(await staff.put("/api/v1/settings/email", { publicOrigin: PUBLIC_ORIGIN }));
        const forms = addOnBundle("forms");
        const stagedAddOn = await staff.post(`/api/v1/add-ons/upload?expectedSha512=${encodeURIComponent(forms.integrity)}`, forms.buffer);
        expect([200, 201], JSON.stringify(stagedAddOn.body).slice(0, 800)).toContain(stagedAddOn.status);
        const app = appBundle();
        const staged = await staff.post(`/api/v1/apps/upload?expectedSha512=${encodeURIComponent(app.integrity)}`, app.buffer);
        expect([200, 201], JSON.stringify(staged.body).slice(0, 800)).toContain(staged.status);
        const body = { key: app.key, version: app.version, connectionId };
        const plan = ok(await staff.post<{ plan: { installable: boolean; checksum: string } }>("/api/v1/apps/plan", body)).plan;
        expect(plan.installable, JSON.stringify(plan).slice(0, 1500)).toBe(true);
        ok(await staff.post("/api/v1/apps/install", { ...body, planChecksum: plan.checksum, addOns: [{ key: "forms", version: packedVersion("forms").version }] }));
        const schema = ok(await staff.get<{ model: { tables: { id: string; name: string }[] } }>(`/api/v1/connections/${connectionId}/schema`));
        for (const table of schema.model.tables) ids[table.name] = table.id;
        ok(await staff.post("/api/v1/apps/clinic/sample-data"));
        await until(async () => (ok(await staff.get<{ loaded: boolean }>("/api/v1/apps/clinic/sample-data")).loaded ? true : undefined), "the sample to be added", 600_000);
        ok(await staff.put("/api/v1/public-api", { enabled: true }));
        visitType = String((await rows("clinic_visit_types")).find((t) => t.id === 1)!["name"]);
        // Asking, checking each first, and showing reviews on the practice's pages: on only once the warning is ticked.
        ok(await settingsPatch({ reviews_on: true, email: PRACTICE_EMAIL, reviews_publish: "check" }));
        expect((await settingsPatch({ reviews_public: true })).status).toBeGreaterThanOrEqual(400);
        ok(await settingsPatch({ reviews_warning_ok: true }));
        ok(await settingsPatch({ reviews_public: true }));
        expect((await settingsRow())["reviews_public"]).toBe(true);
        for (const who of WHO) seen[who] = { ...(await bookedAndSeen(who)), token: "" };
        const sentBefore = (await sink()).length;
        await setClock(tenAfter(seen.ava.visit["seen_at"], 1) + 60_000);
        const subject = EMAIL_EN.review.subject.replace("{{appName}}", String((await settingsRow())["practice_name"]));
        for (const who of WHO) {
          const mail = await until(async () => (await sink()).slice(sentBefore).find((m) => m.to.includes(address(who)) && m.subject === subject), `${who}'s review request in the mailbox`, 240_000);
          seen[who].token = /\/review#([A-Za-z0-9_.-]{40,})/.exec(mail.html)?.[1] ?? "";
          expect(seen[who].token, who).not.toBe("");
        }
      }, 1_500_000);

      afterAll(async () => {
        vi.useRealTimers();
        await server?.stop();
      });

      it("takes the patient's yes and name choice with the review and writes them on the visit; no, or nothing said, keeps no yes", async () => {
        const port = await patientPort();
        const send = (who: Who, say: { mayShow?: boolean; showName?: boolean }) => port.sendReviewLink(seen[who].token, { stars: 5, title: null, body: "Kind and quick.", ...say });
        // Checked first: each waits for the team, whatever its patient said.
        expect(await send("ava", { mayShow: true, showName: true })).toEqual({ state: "waiting" });
        expect(await send("ben", { mayShow: true, showName: false })).toEqual({ state: "waiting" });
        expect(await send("cal", { mayShow: false, showName: false })).toEqual({ state: "waiting" });
        expect(await send("dot", {})).toEqual({ state: "waiting" });
        expect(await send("eve", { mayShow: true, showName: true })).toEqual({ state: "waiting" });
        const said = async (who: Who) => {
          const row = await visit(seen[who].visit.id);
          return [row["may_show_review"], row["review_name"], row["reviewed_at"] !== null];
        };
        expect(await said("ava")).toEqual([true, "name", true]);
        expect(await said("ben")).toEqual([true, "patient", true]);
        expect(await said("cal")).toEqual([false, "patient", true]);
        expect(await said("dot")).toEqual([false, "patient", true]);
        // Shown by name only when the patient chose it: their first name and the last one's initial ("Ava R.").
        const words = String(seen.ava.patient["name"]).trim().split(/\s+/);
        expect((await reviewOf("ava"))["shown_name"]).toBe(`${words[0]!} ${words.at(-1)!.charAt(0)}.`);
        expect((await reviewOf("ben"))["shown_name"] ?? "").toBe("");
        // Adminium's note: the two that said no or nothing are private for good; the others wait to be checked.
        const holds = await deskOf(staff).reviewHolds(await Promise.all(WHO.map(async (who) => String((await reviewOf(who)).id))));
        const privateOf = async (who: Who) => holds.get(String((await reviewOf(who)).id))?.private ?? null;
        expect(await Promise.all(WHO.map(privateOf))).toEqual([null, null, "not-allowed", "not-allowed", null]);
      }, 240_000);

      it("is published by the manager where its patient allowed it, and the patients' pages read it by the name they chose, never the visit type", async () => {
        const manager = deskOf(await person("Clinic manager", "mo"));
        expect((await manager.setReview(String((await reviewOf("ava")).id), { state: "published" })).state).toBe("published");
        expect((await manager.setReview(String((await reviewOf("ben")).id), { state: "published" })).state).toBe("published");
        const source = (await patientPort()).reviewSource();
        const totals = await until(async () => (await source.totals(null)) ?? undefined, "the published totals", 30_000);
        expect([totals.count, totals.sum]).toEqual([2, 10]);
        const page = await source.page({ about: null, stars: null, limit: 10, offset: 0 });
        const words = String(seen.ava.patient["name"]).trim().split(/\s+/);
        expect(page.list.map((r) => r.name ?? "").sort()).toEqual(["", `${words[0]!} ${words.at(-1)!.charAt(0)}.`].sort());
        expect(JSON.stringify(page.list)).not.toContain(visitType);
      }, 240_000);

      it("refuses Publish for a review whose patient said no or said nothing, to the manager and the server's Admin alike", async () => {
        const manager = deskOf(await person("Clinic manager", "nia"));
        const reception = deskOf(await person("Clinic reception", "oz"));
        for (const who of ["cal", "dot"] as const) {
          const id = String((await reviewOf(who)).id);
          for (const desk of [manager, reception, deskOf(staff)]) await expect(desk.setReview(id, { state: "published" }), who).rejects.toBeInstanceOf(SessionPortError);
          expect((await reviewOf(who))["state"], who).toBe("waiting");
        }
      }, 240_000);

      it("reads the patient's yes again at Publish: taken back after the review, it is refused", async () => {
        // Their yes, taken back on the visit (as the practice records a patient's word): Adminium's Admin may.
        ok(await staff.patch(`${data("clinic_appointments")}/${String(seen.eve.visit.id)}`, { values: { may_show_review: false } }));
        expect((await visit(seen.eve.visit.id))["may_show_review"]).toBe(false);
        const id = String((await reviewOf("eve")).id);
        const manager = deskOf(await person("Clinic manager", "pip"));
        await expect(manager.setReview(id, { state: "published" })).rejects.toBeInstanceOf(SessionPortError);
        await expect(deskOf(staff).setReview(id, { state: "published" })).rejects.toBeInstanceOf(SessionPortError);
        expect((await reviewOf("eve"))["state"]).toBe("waiting");
      }, 240_000);

      it("reads no review on the patients' pages, and publishes none, once the switch is off again", async () => {
        ok(await settingsPatch({ reviews_public: false, reviews_warning_ok: false }));
        const source = (await patientPort()).reviewSource();
        expect(await source.totals(null)).toBeNull();
        ok(await staff.patch(`${data("clinic_appointments")}/${String(seen.eve.visit.id)}`, { values: { may_show_review: true } }));
        await expect(deskOf(staff).setReview(String((await reviewOf("eve")).id), { state: "published" })).rejects.toBeInstanceOf(SessionPortError);
      }, 240_000);
    });
  });
});
