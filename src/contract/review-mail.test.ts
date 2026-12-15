/**
 * THE REVIEW E-MAIL, ON EVERY ENGINE (while the practice's pages show no reviews, as every install starts; what a
 * patient says of showing theirs is `review-publish.test.ts`).
 *
 * This build installed on a BUILT Adminium with Forms & surveys ticked, its sample added at the demo's moment (09:20 on
 * Tuesday 28 July 2026 in London). Visits booked on the patients' own pages by patients on file, and at the desk by
 * the front desk; each seen at the desk. Then:
 *
 *   - the sample adds no review and asks about no sample visit;
 *   - a new install's one settings row is the seed's: asking, publishing at once with flagged ones held, and nothing
 *     made up (the sample fills its name and address); while it asks nobody a seen visit queues no review e-mail;
 *   - asking, a visit booked online and seen queues the request at 10:00 the next morning and the reminder four days
 *     after that, to the patient on file;
 *   - none for a visit whose box said no; none for a desk booking without the "told them" tick, and one with it is
 *     asked; the desk cannot book "online", nor tick it afterwards; and the desk's yes/no columns read as yes/no;
 *   - a seen taken back drops both;
 *   - at the request's hour the e-mail goes out with its stars, its private promise and its stop link (a review
 *     request carries one or is not sent: the server has a public https address here, as a live practice's has); its
 *     link names the visit type, refuses a review with an address in it, takes one review into Forms & surveys,
 *     answering "waiting", stamps the visit, and refuses a second;
 *   - the front desk reads it through the desk's own reads, with why it waits (private: it came while the pages showed
 *     no reviews), takes it down at the patient's word, and cannot publish it; a clinician reads none;
 *   - once the visit is reviewed, the reminder is never sent;
 *   - and the server's Admin deletes it for good with a reason, which the app's roles cannot.
 *
 * It runs where an Adminium checkout with its built server and dashboard is (`ADMINIUM_REPO`) and the add-ons checkout
 * with Forms & surveys (`ADD_ONS_REPO`), and says why it skipped when they are not; `ADMINIUM_REQUIRE_CONTRACT=1` makes
 * that a failure. It takes twelve ports from `CONTRACT_PORT_BASE` + 100.
 */
import { randomBytes } from "node:crypto";

import { createPublicClient } from "@adminiumjs/public-client";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { reviewOf, sessionDeskReads } from "../data/adminiumSource.ts";
import { PortError, type PatientsPort, type SlotTime } from "../data/ports.ts";
import { instantOf, publicPatientsPort } from "../data/publicPatients.ts";
import { normalise } from "../data/rows.ts";
import { SessionPortError, type SessionTransport } from "@adminiumjs/app-kit/staff";
import type { TableRef } from "../data/types.ts";
import { addDays, venueDay } from "../data/venueTime.ts";
import { DEMO_START, DEMO_ZONE } from "../lib/clock.ts";
import { EMAIL_EN } from "../manifest/emails.ts";
import { REVIEW_REMINDER_DAYS } from "../manifest/outbox.ts";
import { resolveSurfaceConfig } from "../publicConfig.ts";
import { addOnBundle, appBundle, boot, Caller, ENGINES, missing, missingAddOn, ok, packedVersion, until, type Engine, type Server } from "../testing/contract-harness.ts";

type Row = Record<string, unknown> & { id: number };

const why = missing() ?? missingAddOn("forms");
if (why !== null && process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1") throw new Error(`the review mail contract must run here, and cannot: ${why}`);
const PORT_BASE = Number(process.env["CONTRACT_REVIEWS_PORT_BASE"] ?? Number(process.env["CONTRACT_PORT_BASE"] ?? 4941) + 100);
const SUFFIX = process.env["CONTRACT_DB_SUFFIX"] ?? "";
const ADMIN = { email: process.env["E2E_ADMIN_EMAIL"] ?? "e2e@adminium.local", password: process.env["E2E_ADMIN_PASSWORD"] ?? "adminium-e2e-password" };
const PRACTICE_EMAIL = "desk@rowan-reviews.dev";
const PUBLIC_ORIGIN = "https://clinic.rowan-reviews.dev";
const KINDS = ["review_request", "review_reminder"];

/** The real clock, whatever `Date` is made to say. */
const realNow = () => performance.timeOrigin + performance.now();
/** 10:00 at the practice, `days` after the day of a moment. */
const tenAfter = (moment: unknown, days: number) => Date.parse(instantOf(addDays(venueDay(Date.parse(String(moment)), DEMO_ZONE), days), "10:00", DEMO_ZONE));
const flat = (text: string) => text.replace(/[\s  ]+/g, " ").trim();

async function refusal(run: () => Promise<unknown>): Promise<PortError & { status?: number }> {
  try {
    await run();
  } catch (error) {
    if (error instanceof PortError) return error;
    throw error;
  }
  throw new Error("expected a refusal, and it went through");
}

describe.skipIf(why !== null)(`the review e-mail on a built Adminium${why === null ? "" : ` — skipped: ${why}`}`, () => {
  ENGINES.forEach(([engine, available], index) => {
    describe.skipIf(!available)(`on ${engine}`, () => {
      let server: Server;
      let staff: Caller;
      let connectionId = "";
      const ids: Record<string, string> = {};
      /** The server's clock: where it was last set, and when (real ms). */
      let clockAt = DEMO_START;
      let clockSetAt = 0;
      const serverNow = () => clockAt + (realNow() - clockSetAt);
      const address = (who: string) => `${who}.review.${engine}@rowan-reviews.dev`;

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
      const reviewMails = async (id?: unknown): Promise<Row[]> =>
        (await rows("clinic_messages")).filter((m) => KINDS.includes(String(m["kind"])) && (id === undefined || String(m["appointment_id"]) === String(id)));
      const sink = async (): Promise<{ to: string[]; subject: string; text: string; html: string }[]> => (await (await fetch(`${server.sink}/messages`)).json()) as never;
      const setClock = async (at: number) => {
        await server.setClock(at);
        clockAt = at;
        clockSetAt = realNow();
        vi.setSystemTime(at);
        // A day on, the operator's session has run out, as a person's would: signed in again.
        await staff.signIn(ADMIN.email, ADMIN.password);
      };

      beforeAll(async () => {
        clockSetAt = realNow();
        server = await boot(engine as Engine, PORT_BASE + index * 4, DEMO_START, `cd_reviews_${engine}${SUFFIX}`);
        // A patient's browser on the practice's clock: the public client keeps its claim session by `Date.now()`.
        vi.useFakeTimers({ now: serverNow(), toFake: ["Date"], shouldAdvanceTime: true });
        staff = new Caller(server.base, { origin: server.base });
        await staff.signIn(ADMIN.email, ADMIN.password);
        const connections = ok(await staff.get<{ connections: { id: string; name: string }[] }>("/api/v1/connections"));
        connectionId = connections.connections.find((c) => c.name === "northwind")!.id;
        ok(await staff.patch(`/api/v1/connections/${connectionId}`, { timezone: DEMO_ZONE, currency: "GBP" }));
        // The server's public address: a review e-mail's link and its stop link are made from it. A review request
        // carries a stop link or is not sent, and Adminium makes one only on a public https address, as a live
        // practice's is: this server is reached at 127.0.0.1 all the same (the link's code is all the test reads).
        ok(await staff.put("/api/v1/settings/email", { publicOrigin: PUBLIC_ORIGIN }));
        // Forms & surveys, ticked, then the app.
        const forms = addOnBundle("forms");
        const stagedAddOn = await staff.post(`/api/v1/add-ons/upload?expectedSha512=${encodeURIComponent(forms.integrity)}`, forms.buffer);
        expect([200, 201], JSON.stringify(stagedAddOn.body).slice(0, 800)).toContain(stagedAddOn.status);
        const app = appBundle();
        const staged = await staff.post(`/api/v1/apps/upload?expectedSha512=${encodeURIComponent(app.integrity)}`, app.buffer);
        expect([200, 201], JSON.stringify(staged.body).slice(0, 800)).toContain(staged.status);
        const body = { key: app.key, version: app.version, connectionId };
        const plan = ok(await staff.post<{ plan: { installable: boolean; checksum: string; addOns: { key: string; need: string; checked: boolean; action: string | null }[] } }>("/api/v1/apps/plan", body)).plan;
        expect(plan.installable, JSON.stringify(plan).slice(0, 1500)).toBe(true);
        expect(plan.addOns.find((a) => a.key === "forms")).toMatchObject({ checked: true, action: "install" });
        const installed = ok(await staff.post<{ rules: { skipped: unknown[] } }>("/api/v1/apps/install", { ...body, planChecksum: plan.checksum, addOns: [{ key: "forms", version: packedVersion("forms").version }] }));
        expect(JSON.stringify(installed.rules.skipped)).toBe("[]");
        const schema = ok(await staff.get<{ model: { tables: { id: string; name: string }[] } }>(`/api/v1/connections/${connectionId}/schema`));
        for (const table of schema.model.tables) ids[table.name] = table.id;
        expect(ids["forms_reviews"], Object.keys(ids).join(" ")).toBeDefined();
        seeded = await rows("clinic_settings");
        ok(await staff.post("/api/v1/apps/clinic/sample-data"));
        await until(async () => (ok(await staff.get<{ loaded: boolean }>("/api/v1/apps/clinic/sample-data")).loaded ? true : undefined), "the sample to be added", 600_000);
        ok(await staff.put("/api/v1/public-api", { enabled: true }));
      }, 900_000);

      afterAll(async () => {
        vi.useRealTimers();
        await server?.stop();
      });

      // ── the patients' pages, through their own port ──
      const config = async () => {
        const found = await resolveSurfaceConfig({ baked: {}, hostedCustomer: true, base: `${server.base}/apps/clinic/customer/`, origin: server.base });
        if (found === null) throw new Error("the patients' pages were served no key");
        return found;
      };
      const asBrowser: typeof fetch = (input, init) => fetch(input, { ...init, headers: { ...(init?.headers as Record<string, string>), origin: server.base } });
      const patientPort = async (): Promise<PatientsPort> => {
        const served = await config();
        const client = createPublicClient({ baseUrl: served.baseUrl, publishableKey: served.publishableKey, humanCheck: true, fetch: asBrowser });
        return publicPatientsPort(client!, served.tables ?? {}, { baseUrl: served.baseUrl, publishableKey: served.publishableKey, fetch: asBrowser });
      };
      const firstFree = (list: SlotTime[]) => {
        const found = list.find((s) => s.state === "free");
        if (found === undefined) throw new Error("no free time");
        return found.time;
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
        // An address of their own, and English, so each e-mail is read in the words below.
        ok(await staff.patch(`${data("clinic_patients")}/${String(patient.id)}`, { values: { email: address(who), language: "en-US" } }));
        return { ...patient, email: address(who), language: "en-US" };
      };
      /** A visit booked on the patients' pages by a patient on file (found by mobile and birthday), its box ticked or not. */
      const online = async (who: string, noReview = false): Promise<Row> => {
        const patient = await takePatient(who);
        const port = await patientPort();
        expect(await port.find(String(patient["mobile"]), String(patient["born_on"]))).toEqual({ name: patient["name"] });
        const day = nextWorkingDay();
        const time = firstFree(await port.times({ kind: 1, date: day }));
        const made = await port.book({ visit_type_id: 1, clinician_id: null, starts_at: instantOf(day, time, DEMO_ZONE), reason: null, desk_note: null, language: "en-US", noReview });
        const row = (await rows("clinic_appointments")).find((v) => v["ref"] === made.ref)!;
        expect([row["channel"], row["patient_id"], row["no_review_request"]]).toEqual(["online", patient.id, noReview]);
        return row;
      };
      const seen = async (id: unknown, by: Caller = staff) => {
        ok(await by.patch(`${data("clinic_appointments")}/${String(id)}`, { values: { status: "seen" } }));
        return visit(id);
      };
      /** Long enough for a producer to have queued one, if it would. */
      const nothingFor = async (id: unknown) => {
        await new Promise((resolve) => setTimeout(resolve, 5_000));
        expect(await reviewMails(id)).toEqual([]);
      };
      const queuedFor = (id: unknown) =>
        until(async () => {
          const found = await reviewMails(id);
          return found.length === 2 ? found : undefined;
        }, "the review request and its reminder queued", 60_000);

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
        signIns.set(caller, { email, password });
        return caller;
      };
      const signIns = new Map<Caller, { email: string; password: string }>();
      /** The settings as the install left them, before the sample. */
      let seeded: Row[] = [];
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

      it("starts with one settings row that publishes at once, holding flagged ones, and nothing made up; the sample fills it", async () => {
        expect(seeded.map((r) => [r["reviews_on"], r["reviews_publish"], r["reviews_mode_noted"], r["reviews_public"], r["practice_name"], r["email"] ?? null])).toEqual([[true, "hold", true, false, "", null]]);
        const now = await rows("clinic_settings");
        expect(now).toHaveLength(1);
        expect([now[0]!.id, now[0]!["reviews_publish"], now[0]!["reviews_mode_noted"]]).toEqual([seeded[0]!.id, "hold", true]);
        expect(String(now[0]!["practice_name"])).not.toBe("");
      });

      it("adds no review with the sample, and asks about no sample visit", async () => {
        expect(await rows("forms_reviews")).toEqual([]);
        const sample = (await rows("clinic_appointments")).filter((v) => v["status"] === "seen");
        expect(sample.length).toBeGreaterThan(10);
        // The sample keeps what it says: no moment asking started, so never asked.
        for (const v of sample) expect([v.id, v["review_ask_from"] ?? null, Number(v["review_ask"] ?? 0)]).toEqual([v.id, null, 0]);
        expect(await reviewMails()).toEqual([]);
      });

      it("queues nothing for a visit seen while it asks nobody", async () => {
        ok(await staff.patch(`${data("clinic_settings")}/${String((await settings()).id)}`, { values: { reviews_on: false } }));
        const row = await settings();
        expect([row["reviews_on"], row["review_link"] ?? null]).toEqual([false, null]);
        const booked = await online("ada");
        const done = await seen(booked.id);
        expect([done["status"], Number(done["review_ask"]), done["review_ask_from"] === null]).toEqual(["seen", 1, false]);
        await nothingFor(booked.id);
      }, 240_000);

      let asked: Row;
      it("asking, queues the request at 10:00 the next morning and the reminder four days on, to the patient", async () => {
        // The practice's own address: where a patient says no when the mail can carry no stop link.
        ok(await staff.patch(`${data("clinic_settings")}/${String((await settings()).id)}`, { values: { reviews_on: true, email: PRACTICE_EMAIL } }));
        // The patients' pages read the switch, and draw the line and the box.
        expect((await (await patientPort()).catalogue()).settings?.reviews_on).toBe(true);
        const booked = await online("bea");
        asked = await seen(booked.id);
        const queued = await queuedFor(booked.id);
        expect(queued.map((m) => [m["kind"], Date.parse(String(m["due_at"])), m["status"], m["to_address"]]).sort()).toEqual(
          [
            ["review_reminder", tenAfter(asked["seen_at"], 1 + REVIEW_REMINDER_DAYS), "queued", address("bea")],
            ["review_request", tenAfter(asked["seen_at"], 1), "queued", address("bea")],
          ].sort(),
        );
      }, 240_000);

      it("queues none for a visit whose box said no", async () => {
        const booked = await online("cy", true);
        const done = await seen(booked.id);
        expect([done["no_review_request"], Number(done["review_ask"])]).toEqual([true, 0]);
        await nothingFor(booked.id);
      }, 240_000);

      it("drops both when a seen visit is taken back", async () => {
        const booked = await online("dee");
        await seen(booked.id);
        await queuedFor(booked.id);
        ok(await staff.patch(`${data("clinic_appointments")}/${String(booked.id)}`, { values: { status: "ready" } }));
        expect(Number((await visit(booked.id))["review_ask"])).toBe(0);
        const left = await until(async () => {
          const found = await reviewMails(booked.id);
          return found.every((m) => m["status"] !== "queued") ? found : undefined;
        }, "the review e-mails dropped", 60_000);
        expect(left.map((m) => m["status"])).toEqual(["skipped", "skipped"]);
      }, 240_000);

      it("asks no desk booking without the tick, and one with it; the desk books no 'online' and ticks nothing later", async () => {
        const reception = await person("Clinic reception", "ivy");
        const day = nextWorkingDay();
        const port = await patientPort();
        const book = async (who: string, values: Record<string, unknown>) => {
          const patient = await takePatient(who);
          const time = firstFree(await port.times({ kind: 1, date: day }));
          return reception.post<{ data: Row }>(data("clinic_appointments"), {
            values: { patient_id: patient.id, visit_type_id: 1, starts_at: instantOf(day, time, DEMO_ZONE), channel: "phone", status: "booked", client_key: randomBytes(18).toString("hex"), ...values },
          });
        };
        // The desk cannot say a booking was made on the patients' pages.
        const posing = await book("eli", { channel: "online" });
        expect(posing.status, JSON.stringify(posing.body).slice(0, 600)).toBeGreaterThanOrEqual(400);
        // Without the tick: never asked.
        const untold = await book("fay", {});
        expect(untold.status, JSON.stringify(untold.body).slice(0, 600)).toBe(201);
        const untoldRow = await seen(untold.body.data.id, reception);
        expect([untoldRow["channel"], untoldRow["told_reviews"], Number(untoldRow["review_ask"])]).toEqual(["phone", false, 0]);
        await nothingFor(untold.body.data.id);
        // …and nobody ticks it afterwards: it is said as the visit is booked.
        const late = await reception.patch(`${data("clinic_appointments")}/${String(untold.body.data.id)}`, { values: { told_reviews: true } });
        expect(late.status, JSON.stringify(late.body).slice(0, 600)).toBeGreaterThanOrEqual(400);
        // Nor does the desk decide when asking started, or that a visit was reviewed.
        const stamp = await reception.patch(`${data("clinic_appointments")}/${String(untold.body.data.id)}`, { values: { reviewed_at: new Date(serverNow()).toISOString() } });
        expect(stamp.status, JSON.stringify(stamp.body).slice(0, 600)).toBeGreaterThanOrEqual(400);
        // With the tick: asked.
        const told = await book("gus", { told_reviews: true });
        expect(told.status, JSON.stringify(told.body).slice(0, 600)).toBe(201);
        const toldRow = await seen(told.body.data.id, reception);
        expect([toldRow["channel"], toldRow["told_reviews"], Number(toldRow["review_ask"])]).toEqual(["phone", true, 1]);
        expect((await queuedFor(told.body.data.id)).map((m) => m["to_address"])).toEqual([address("gus"), address("gus")]);
        // The yes/no columns as the engine answers them (SQLite and MySQL: 0 and 1), read as yes/no by the desk.
        const raw = ok(await staff.get<{ data: Record<string, unknown> }>(`${data("clinic_appointments")}/${String(told.body.data.id)}`)).data;
        const read = normalise("appointments", raw);
        expect([read.told_reviews, read.no_review_request, typeof read.reviewed_at]).toEqual([true, false, "object"]);
        expect(Number.isFinite(Date.parse(String(raw["review_ask_from"])))).toBe(true);
      }, 400_000);

      let token = "";
      it("sends the request at its hour, with its stars, its private promise and its way to say no; its link names the visit", async () => {
        const before = (await sink()).length;
        await setClock(tenAfter(asked["seen_at"], 1) + 60_000);
        const name = String((await settings())["practice_name"]);
        const subject = EMAIL_EN.review.subject.replace("{{appName}}", name);
        // The request leaves the outbox at its hour: sent, and in the mailbox under its subject.
        const request = async () => (await reviewMails(asked.id)).find((m) => m["kind"] === "review_request");
        const gone = await until(async () => {
          const found = await request();
          return found !== undefined && found["status"] !== "queued" ? found : undefined;
        }, "the review request to leave the outbox", 180_000).catch(async (error: unknown) => {
          const said = server.log().split("\n").filter((line) => /outbox|review|mail|smtp/i.test(line)).slice(-30).join("\n");
          throw new Error(`${String(error)}: ${JSON.stringify(await request())} at ${new Date(serverNow()).toISOString()}\n${said}`);
        });
        expect([gone["status"], gone["error"] ?? null], JSON.stringify(gone)).toEqual(["sent", null]);
        const mail = await until(async () => (await sink()).slice(before).find((m) => m.to.includes(address("bea")) && m.subject === subject), "the review request in the mailbox", 60_000).catch(async (error: unknown) => {
          throw new Error(`${String(error)}: ${JSON.stringify((await sink()).slice(before).map((m) => [m.to, m.subject]))}`);
        });
        const words = flat(mail.text);
        expect(words).toContain(EMAIL_EN.review.private);
        // Adminium's stop link, one click on the server's public address; never the words for a mail that has none.
        expect(words).toContain(EMAIL_EN.review.stop);
        expect(mail.html).toContain(`${PUBLIC_ORIGIN}/m/u/`);
        expect(words).not.toContain(flat(EMAIL_EN.review.noStop.replace("{{practice.email}}", PRACTICE_EMAIL)));
        // Nothing about the visit's care: not even what kind of visit it was (the link's page names that, to the patient).
        const types = await rows("clinic_visit_types");
        const kind = String(types.find((t) => t.id === asked["visit_type_id"])!["name"]);
        expect(words).not.toContain(kind);
        for (const star of [1, 2, 3, 4, 5]) expect(mail.html).toContain(`star=${String(star)}`);
        token = /\/review#([A-Za-z0-9_.-]{40,})/.exec(mail.html)?.[1] ?? "";
        expect(token, mail.html.slice(0, 2000)).not.toBe("");
        const open = (await (await patientPort()).readReviewLink(token))!;
        expect([open.open, open.reviewedAt, open.about]).toEqual([true, null, kind]);
      }, 300_000);

      it("refuses a review with an address in it, takes one, waiting, stamps the visit, and refuses a second", async () => {
        const port = await patientPort();
        expect((await refusal(() => port.sendReviewLink(token, { stars: 5, title: null, body: "See https://rowan.example for more." }))).code).toBe("PUBLIC_WRITE_REJECTED");
        expect(await rows("forms_reviews")).toEqual([]);
        // Waiting, as Adminium answers it: the practice's pages show no reviews.
        expect(await port.sendReviewLink(token, { stars: 4, title: "Seen on time", body: "Called in a few minutes after I arrived." })).toEqual({ state: "waiting" });
        const review = await until(async () => (await rows("forms_reviews")).find((r) => String(r["subject_key"]) === String(asked.id)), "the review in Forms", 30_000);
        expect([review["state"], Number(review["stars"]), review["title"]]).toEqual(["waiting", 4, "Seen on time"]);
        expect((await visit(asked.id))["reviewed_at"]).not.toBeNull();
        expect((await refusal(() => port.sendReviewLink(token, { stars: 1, title: null, body: null }))).status).toBeGreaterThanOrEqual(400);
        expect((await port.readReviewLink(token))?.open).toBe(false);
        expect((await rows("forms_reviews")).filter((r) => String(r["subject_key"]) === String(asked.id))).toHaveLength(1);
      }, 120_000);

      it("is read by the front desk, taken down at the patient's word, never published; a clinician reads none", async () => {
        const reception = await person("Clinic reception", "jo");
        const desk = deskOf(reception);
        const list = await desk.reviews();
        expect(list?.map((r) => [r.stars, r.title, r.state])).toEqual([[4, "Seen on time", "waiting"]]);
        // Read the same on every engine: the raw row and the desk's.
        expect(list![0]).toEqual(reviewOf((await rows("forms_reviews"))[0]!));
        const id = list![0]!.id;
        // Why it waits: private for good, as it came while the site showed no reviews; nothing the filter found.
        const holds = await desk.reviewHolds([id]);
        expect(holds.get(id)).toMatchObject({ id, reasons: [], private: "site-off" });
        expect(await desk.mayDeleteReviews()).toBe(false);
        await expect(desk.setReview(id, { state: "published" } as never)).rejects.toBeInstanceOf(SessionPortError);
        expect((await desk.setReview(id, { state: "hidden", hide_reason: "author-asked" })).hide_reason).toBe("author-asked");
        expect((await desk.setReview(id, { reply: "Thank you, rang to say so." })).reply).toBe("Thank you, rang to say so.");
        // Hidden for good: Forms & surveys moves a hidden review on only by publishing it, which this desk never does
        // (and Adminium refuses: it came while the pages showed none).
        await expect(desk.setReview(id, { state: "waiting", hide_reason: null } as never)).rejects.toMatchObject({ status: expect.any(Number) });
        const stored = (await rows("forms_reviews"))[0]!;
        expect([stored["state"], stored["hide_reason"], stored["reply"]]).toEqual(["hidden", "author-asked", "Thank you, rang to say so."]);
        expect(await deskOf(await person("Clinic clinician", "kit")).reviews()).toBeNull();
      }, 120_000);

      it("never sends the reminder once the visit is reviewed", async () => {
        const before = (await sink()).length;
        await setClock(tenAfter(asked["seen_at"], 1 + REVIEW_REMINDER_DAYS) + 60_000);
        const reminder = await until(async () => {
          const found = (await reviewMails(asked.id)).find((m) => m["kind"] === "review_reminder");
          return found !== undefined && found["status"] !== "queued" ? found : undefined;
        }, "the reminder to leave the queue", 180_000);
        expect(reminder["status"], JSON.stringify(reminder)).toBe("skipped");
        const subject = EMAIL_EN.review.reminderSubject.replace("{{appName}}", String((await settings())["practice_name"]));
        await new Promise((resolve) => setTimeout(resolve, 3_000));
        expect((await sink()).slice(before).filter((m) => m.to.includes(address("bea")) && m.subject === subject)).toEqual([]);
      }, 300_000);

      it("is deleted for good by the server's Admin, with a reason, and by no role of the app", async () => {
        const reception = deskOf(await person("Clinic reception", "lee"));
        const id = (await reception.reviews())![0]!.id;
        await expect(reception.deleteReview(id, "author-asked")).rejects.toBeInstanceOf(SessionPortError);
        const admin = deskOf(staff);
        expect(await admin.mayDeleteReviews()).toBe(true);
        await admin.deleteReview(id, "author-asked");
        expect(await rows("forms_reviews")).toEqual([]);
        expect(await reception.reviews()).toEqual([]);
      }, 120_000);
    });
  });
});
