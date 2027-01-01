/**
 * ONE CURRENCY FOR WHAT A PATIENT IS SHOWN, TOLD AND ASKED TO PAY.
 *
 * The patients' pages and Adminium's payments take the currency of the practice's settings ("USD" as a new practice
 * starts); the e-mails take Adminium's own. On SQLite, Postgres and MySQL: a new practice takes Adminium's before it has
 * typed a price; the last release as published (`CONTRACT_CURRENCY_FROM`), with two of them, is updated in place and pays
 * nothing online until somebody has said which is right; what was paid before stays as it was.
 */
import { createPublicClient } from "@adminiumjs/public-client";
import { solve } from "@adminiumjs/app-kit/testing";
import type { SessionTransport } from "@adminiumjs/app-kit/staff";
import { existsSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { instantOf, publicPatientsPort } from "../data/publicPatients.ts";
import { resolveSurfaceConfig } from "../publicConfig.ts";
import { chooseCurrency, settleCurrency, useCurrencies } from "../state/currency.ts";
import { appBundle, boot, Caller, ENGINES, missing, ok, releasedBundle, until, type Bundle, type Engine, type Server } from "../testing/contract-harness.ts";

type Row = Record<string, unknown>;
const FROM = process.env["CONTRACT_CURRENCY_FROM"] ?? "";
const why = missing() ?? (FROM === "" ? "CONTRACT_CURRENCY_FROM is not set (the published package of the last release)" : existsSync(FROM) ? null : `no package at ${FROM}`);
if (why !== null && process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1") throw new Error(`the currency contract must run here, and cannot: ${why}`);
/** Twelve ports, after the published reviews'. */
const PORT_BASE = Number(process.env["CONTRACT_PORT_BASE"] ?? 4941) + 160;
const ADMIN = { email: process.env["E2E_ADMIN_EMAIL"] ?? "e2e@adminium.local", password: process.env["E2E_ADMIN_PASSWORD"] ?? "adminium-e2e-password" };

/** This build, one patch after the last release where the checkout still says the last one's version. */
const next = (last: string): Bundle => {
  const now = appBundle();
  return now.version === last ? appBundle(undefined, { version: last.replace(/\d+$/, (n) => String(Number(n) + 1)) }) : now;
};

describe.skipIf(why !== null)(`one currency${why === null ? "" : ` — skipped: ${why}`}`, () => {
  ENGINES.forEach(([engine, available], index) => {
    describe.skipIf(!available)(`on ${engine}`, () => {
      let server: Server;
      let staff: Caller;
      let connectionId = "";
      let ids: Record<string, string> = {};
      const url = (table: string) => `/api/v1/data/${connectionId}/${encodeURIComponent(ids[table]!)}`;
      const rows = async (table: string) => ok(await staff.get<{ data: Row[] }>(`${url(table)}?limit=200`)).data;
      const make = async (table: string, values: Row) => ok(await staff.post<{ data: Row }>(url(table), { values }), 201).data;
      const upload = async (app: Bundle) => expect([200, 201]).toContain((await staff.post(`/api/v1/apps/upload?expectedSha512=${encodeURIComponent(app.integrity)}`, app.buffer)).status);
      const adminium = async () => ok(await staff.get<{ currency: string | null }>(`/api/v1/connections/${connectionId}`)).currency;
      const settings = async () => (await rows("settings"))[0]!;
      const save = async (currency: string) => void ok(await staff.patch(`${url("settings")}/${String((await settings())["id"])}`, { values: { currency } }));
      const transport = {
        connection: () => Promise.resolve(connectionId),
        get: async <T,>(path: string) => ok(await staff.get<T>(path)),
        mutate: async <T,>(path: string, _method: string, body: unknown) => ok(await staff.patch<T>(path, body)),
      } as Pick<SessionTransport, "connection" | "get" | "mutate">;
      /** The desk opened by the operator, as `main.tsx` opens it. */
      const opensDesk = async () => settleCurrency({ adminium: await adminium(), settings: String((await settings())["currency"]), prices: (await rows("visit_types")).length, may: true, save, transport });

      /** The patients' pages, opened by the operator rehearsing the checkout. */
      const page = async () => {
        const served = (await resolveSurfaceConfig({ baked: {}, hostedCustomer: true, base: `${server.base}/apps/clinic/customer/`, origin: server.base }))!;
        const signedIn = staff.session();
        const asStaff: typeof fetch = (input, init) => fetch(input, { ...init, headers: { ...(init?.headers as Record<string, string>), origin: server.base, cookie: signedIn.cookie } });
        return publicPatientsPort(createPublicClient({ baseUrl: served.baseUrl, publishableKey: served.publishableKey, humanCheck: true, fetch: asStaff, csrfToken: signedIn.csrf })!, served.tables ?? {});
      };
      const shows = async () => (await (await page()).catalogue()).settings?.currency;
      /** What the payment service was asked for, the newest first. */
      const asked = async () => ok(await staff.get<{ data: { rows: { asked: { amount: string; currency: string } }[] } }>("/api/v1/payments/activity")).data.rows.map((r) => r.asked);
      let at = Date.now();
      let who: { patient: Row; type: Row; clinician: Row };
      /** A visit, paid by the link the desk hands out. */
      const paysAVisit = async () => {
        do at += 86_400_000;
        while ([0, 6].includes(new Date(at).getUTCDay()));
        const visit = await make("appointments", { patient_id: who.patient["id"], visit_type_id: who.type["id"], clinician_id: who.clinician["id"], starts_at: `${new Date(at).toISOString().slice(0, 10)}T10:00:00Z`, status: "booked" });
        const { link } = ok(await staff.post<{ data: { link: { url: string } } }>("/api/v1/payments/links", { kind: "profile", connectionId, tableName: ids["appointments"], rowKey: String(visit["id"]) })).data;
        const token = new URL(link.url).pathname.split("/").filter(Boolean).at(-1)!;
        const challenge = ok(await staff.get<{ id: string; salt: string; difficulty: number }>(`/pay/api/${token}/challenge`));
        const opened = ok(await staff.post<{ url: string }>(`/pay/api/${token}/checkout`, { source: "demo" }, { "x-adminium-proof": `${challenge.id}.${solve(challenge.salt, challenge.difficulty)}` }));
        const done = ok(await staff.post<{ back?: string }>(`/pay/api/demo/${new URL(opened.url, server.base).pathname.split("/").at(-1)!}`, { action: "succeeds" }));
        // Back from the service, as the browser goes: Adminium asks it and writes the payment down.
        if (done.back !== undefined) ok(await staff.get(`/pay/api/back/${done.back.split("/").at(-1)!.split("?")[0]!}`));
      };
      /** Adminium writes a payment down a moment after it was made. */
      const written = (n: number) => until(async () => ((await rows("payments")).length === n ? true : undefined), `payment ${String(n)} to be written down`);

      beforeAll(async () => {
        server = await boot(engine as Engine, PORT_BASE + index * 4, Date.now(), `cd_currency_${engine}${process.env["CONTRACT_DB_SUFFIX"] ?? ""}`);
        staff = new Caller(server.base, { origin: server.base });
        await staff.signIn(ADMIN.email, ADMIN.password);
        connectionId = ok(await staff.get<{ connections: { id: string; name: string }[] }>("/api/v1/connections")).connections.find((c) => c.name === "northwind")!.id;
        ok(await staff.patch(`/api/v1/connections/${connectionId}`, { timezone: "Europe/London", currency: "GBP" }));
        const released = releasedBundle(FROM);
        await upload(released);
        const body = { key: released.key, version: released.version, connectionId };
        const { plan } = ok(await staff.post<{ plan: { checksum: string } }>("/api/v1/apps/plan", body));
        ok(await staff.post("/api/v1/apps/install", { ...body, planChecksum: plan.checksum }));
        const { model } = ok(await staff.get<{ model: { tables: { id: string; name: string }[] } }>(`/api/v1/connections/${connectionId}/schema`));
        ids = Object.fromEntries(model.tables.filter((t) => t.name.startsWith("clinic_")).map((t) => [t.name.slice("clinic_".length), t.id]));
        ok(await staff.put("/api/v1/public-api", { enabled: true }));
        ok(await staff.post("/api/v1/payments/apps/switch", { connectionId, appKey: "clinic", enabled: true }));
        ok(await staff.put("/api/v1/payments/rehearsal", { on: true }));
        // As a new practice starts, whatever this Adminium already does for one.
        await save("USD");
      }, 600_000);
      afterAll(async () => {
        await server?.stop();
      });

      it("a new practice takes Adminium's own before it has typed a price, and keeps any other its manager chose", async () => {
        expect(await opensDesk()).toBe("GBP");
        expect(await shows()).toBe("GBP");
        await save("EUR");
        expect(await opensDesk()).toBeNull();
        expect((await settings())["currency"]).toBe("EUR");
        await save("USD");
      });

      it("the last release asked for dollars where Adminium and its e-mails say pounds", async () => {
        const type = await make("visit_types", { name: "GP consultation", short_name: "GP", minutes: 15, fee: "45.00" });
        const patient = await make("patients", { name: "Ava Reed", born_on: "1990-02-03", mobile: "+447700900123", email: "ava@rowan-surgery.dev" });
        const clinician = await make("clinicians", { name: "Dr Lee", short_name: "Lee", role_label: "GP" });
        await make("clinician_visit_types", { clinician_id: clinician["id"], visit_type_id: type["id"] });
        for (const weekday of ["mon", "tue", "wed", "thu", "fri"]) await make("opening_hours", { weekday, open: true, opens: "08:30", closes: "17:30" });
        who = { type, patient, clinician };
        await paysAVisit();
        expect([await adminium(), await asked()]).toEqual(["GBP", [{ amount: "45.00", currency: "USD" }]]);
      }, 120_000);

      it("updated in place, every row stays, and nothing is paid online until somebody has said which", async () => {
        await written(1);
        const all = async () => Object.fromEntries(await Promise.all(["settings", "visit_types", "appointments", "payments"].map(async (t) => [t, await rows(t)] as const)));
        const before = await all();
        const app = next(releasedBundle(FROM).version);
        await upload(app);
        // One thing is asked of whoever updates, and nothing about the patients' pages: the roles that record supplies read
        // whether a batch was stopped.
        const asked = await staff.post("/api/v1/apps/clinic/update", {});
        expect([asked.status, asked.details["reason"], (asked.details["roleTables"] as { addOn: string; table: string }[]).map((t) => `${t.addOn}.${t.table}`)]).toEqual([422, "ROLE_TABLES_WIDER", ["inventory.levels", "inventory.levels"]]);
        expect(ok(await staff.post<{ to: string }>("/api/v1/apps/clinic/update", { roleTables: true }))).toMatchObject({ to: app.version });
        expect(await all()).toEqual(before);
        // Prices are typed: nobody but the practice knows in which currency.
        expect(await opensDesk()).toBeNull();
        expect(useCurrencies.getState()).toMatchObject({ adminium: "GBP", mayChange: true });
        expect(await all()).toEqual(before);
        expect(await (await page()).payments()).toMatchObject({ online: false, test: true });
        await expect((await page()).payLink(1, "visit")).rejects.toMatchObject({ code: "PUBLIC_PAY_REFUSED" });
      }, 240_000);

      it("asks for what the page shows once Adminium's own is chosen", async () => {
        await chooseCurrency("GBP", save);
        expect([await adminium(), await shows(), await opensDesk()]).toEqual(["GBP", "GBP", "GBP"]);
        expect(await (await page()).payments()).toMatchObject({ online: true, test: true });
        await paysAVisit();
        expect((await asked())[0]).toEqual({ amount: "45.00", currency: "GBP" });
        // Written down before the currency moves again: a payment under way then would wait in Activity for a person.
        await written(2);
      }, 120_000);

      it("and both booking doors still take a booking, though nobody was asked about them: someone not on file, and a found patient who pays", async () => {
        // Somebody on file with no visit yet: two to come is the most a patient may have.
        const ben = await make("patients", { name: "Ben Hale", born_on: "1985-06-07", mobile: "+447700900456", email: "ben@rowan-surgery.dev" });
        const pages = await page();
        let day = new Date(Date.now() + 7 * 86_400_000);
        while ([0, 6].includes(day.getUTCDay())) day = new Date(day.getTime() + 86_400_000);
        const date = day.toISOString().slice(0, 10);
        const kind = Number(who.type["id"]);
        const free = async () => (await pages.times({ kind, date })).find((s) => s.state === "free")!.time;
        const visit = async () => ({ visit_type_id: kind, clinician_id: null, starts_at: instantOf(date, await free(), "Europe/London"), reason: null, desk_note: null, language: "en-US" as const });
        const first = await pages.book({ ...(await visit()), newPatient: { name: "Noor Vale", born_on: "1988-05-06", mobile: "07700 900777", email: null } });
        expect(first.status).toBe("booked");
        expect(await pages.find(String(ben["mobile"]), "1985-06-07")).toEqual({ name: "Ben Hale" });
        expect((await pages.book(await visit())).status).toBe("booked");
        const held = await pages.bookToPay(await visit());
        expect([held.status, Number(held.fee)]).toEqual(["paying", 45]);
        await pages.settleHeld(held.id, "lapsed");
        const told = (await rows("appointments")).filter((v) => v["channel"] === "online").map((v) => [v["status"], v["new_name"], v["patient_id"] === null ? null : Number(v["patient_id"])]);
        expect(told.sort()).toEqual([["booked", "Noor Vale", null], ["booked", null, Number(ben["id"])], ["lapsed", null, Number(ben["id"])]].sort());
      }, 120_000);

      it("or the settings' own, which then holds for all of this Adminium; and what was paid stays in what it was paid in", async () => {
        await save("EUR");
        await opensDesk();
        await chooseCurrency("EUR", save);
        expect([await adminium(), await shows()]).toEqual(["EUR", "EUR"]);
        await paysAVisit();
        expect((await asked()).map((a) => a.currency)).toEqual(["EUR", "GBP", "USD"]);
        await written(3);
        expect((await rows("payments")).map((p) => String(p["currency"])).sort()).toEqual(["EUR", "GBP", "USD"]);
      }, 120_000);
    });
  });
});
