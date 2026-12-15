/**
 * Review requests' data (plan 91, step 1): the box that says no, sent only where the booking door takes it; the review
 * link's two calls on the patients' key, with the patient's own say; Forms' review rows read the same whatever the
 * engine answers; and the demo's reviews, published only while the pages show reviews and with their patient's yes,
 * and a visit reviewed once.
 */
import { describe, expect, it } from "vitest";
import type { PublicClient } from "@adminiumjs/public-client";

import bundle from "../../seeds/clinic.sample.json";
import { createDemoDb } from "../demo/db.ts";
import { demoDeskReads, demoPatientsPort } from "../demo/ports.ts";
import { DEMO_REVIEW_LINK, demoReviews, shownNameOf } from "../demo/reviews.ts";
import { DEMO_START, DEMO_ZONE } from "../lib/clock.ts";
import { reviewOf } from "./adminiumSource.ts";
import { PortError, type NewVisit } from "./ports.ts";
import { publicPatientsPort, REVIEW_REFS } from "./publicPatients.ts";
import { resolveSample } from "./sampleRows.ts";
import { TABLE_OF_REF } from "./tableOfRef.ts";

const ref = (actions: string[], expose: string[] = [], writable?: string[]) => ({ actions, expose, ...(writable === undefined ? {} : { writable }) });

/** A client whose booking door takes `no_review_request` or not, recording what each create sent. */
function client(takes: boolean, created: { ref: string; values: Record<string, unknown> }[]): PublicClient {
  const writable = ["visit_type_id", "clinician_id", "starts_at", "reason", "desk_note", "language", ...(takes ? ["no_review_request"] : [])];
  const config = {
    timezone: "Europe/London",
    claim: { ref: "clinic_patients_claim" },
    refs: {
      clinic_settings: ref(["read"]),
      clinic_opening_hours: ref(["read"]),
      clinic_clinicians: ref(["read"], ["name", "bio"]),
      clinic_clinicians_names: ref(["read"], ["name"]),
      clinic_visit_types: ref(["read"]),
      clinic_clinician_visit_types: ref(["read"]),
      clinic_faqs: ref(["read"]),
      clinic_closures: ref(["read"]),
      clinic_appointments_availability: { ...ref(["read"]), kind: "availability" },
      clinic_patients_claim: ref(["read"]),
      clinic_patients_verified: ref(["read", "update"]),
      clinic_registrations: ref(["create"]),
      clinic_appointments_claimed_5: ref(["read", "update"], ["id", "ref", "status", "fee", "balance"]),
      clinic_appointments_claimed: ref(["create"], ["ref", "starts_at", "minutes", "clinician_id", "status"], writable),
      clinic_appointments_claimed_4: ref(["create"], ["id", "ref", "starts_at", "minutes", "clinician_id", "status", "fee"], writable),
      clinic_appointments_verified: ref(["read", "update"], ["id", "ref", "status", "late_cancel"]),
    },
  };
  return {
    config: async () => config,
    list: async () => ({ data: [] }),
    create: async (name: string, values: Record<string, unknown>) => {
      created.push({ ref: name, values });
      return { id: 9, ref: "RH-0009", starts_at: values["starts_at"], minutes: 15, clinician_id: 1, status: "booked", fee: 0 };
    },
  } as unknown as PublicClient;
}

const visit = (noReview: boolean): NewVisit => ({ visit_type_id: 3, clinician_id: 1, starts_at: "2026-08-04T09:00:00.000Z", reason: null, desk_note: null, language: "en-US", noReview }) as unknown as NewVisit;

describe("the box that says no to review requests", () => {
  it("sends the patient's no with the booking, ticked, where the booking door takes it", async () => {
    const created: { ref: string; values: Record<string, unknown> }[] = [];
    const port = await publicPatientsPort(client(true, created), TABLE_OF_REF);
    await port.book(visit(true));
    await port.book(visit(false));
    expect(created.map((c) => c.values["no_review_request"])).toEqual([true, undefined]);
  });

  it("sends nothing to a door from before review requests: the booking goes as it always did", async () => {
    const created: { ref: string; values: Record<string, unknown> }[] = [];
    const port = await publicPatientsPort(client(false, created), TABLE_OF_REF);
    await port.book(visit(true));
    expect(created[0]!.values).not.toHaveProperty("no_review_request");
  });
});

describe("a review e-mail's link, on the patients' key", () => {
  const door = (answer: (url: string, init: RequestInit) => Response) => {
    const calls: { url: string; init: RequestInit }[] = [];
    const fetch = (async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return answer(url, init);
    }) as unknown as typeof globalThis.fetch;
    return { calls, door: { baseUrl: "https://clinic.example/", publishableKey: "pk_test_clinic", fetch } };
  };
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  const token = "a".repeat(48);

  it("reads what the link reviews, and sends the review once, with the page's key", async () => {
    const open = { open: true, reviewedAt: null, shownName: "Maya L.", about: "Routine check", detail: null };
    const { calls, door: d } = door((url) => (url.endsWith("/take") ? json(200, { data: { reviewedAt: "2026-07-28T10:00:00.000Z", state: "waiting" } }) : json(200, { data: open })));
    const port = await publicPatientsPort(client(true, []), TABLE_OF_REF, d);
    expect(await port.readReviewLink(token)).toEqual(open);
    // What Adminium did with it, for the thanks: published or waiting, never why.
    expect(await port.sendReviewLink(token, { stars: 4, title: null, body: "On time." })).toEqual({ state: "waiting" });
    expect(calls.map((c) => c.url)).toEqual(["https://clinic.example/api/v1/public/review-link", "https://clinic.example/api/v1/public/review-link/take"]);
    expect((calls[0]!.init.headers as Record<string, string>)["authorization"]).toBe("Bearer pk_test_clinic");
    expect(JSON.parse(String(calls[0]!.init.body))).toEqual({ token });
    // No title is sent as none: never an empty one; and no say where the page asked none.
    expect(JSON.parse(String(calls[1]!.init.body))).toEqual({ token, stars: 4, body: "On time." });
  });

  it("sends the patient's own say with the review, as the page asked it: their yes and their name choice", async () => {
    const { calls, door: d } = door(() => json(201, { data: { reviewedAt: "2026-07-28T10:00:00.000Z", state: "published" } }));
    const port = await publicPatientsPort(client(true, []), TABLE_OF_REF, d);
    expect(await port.sendReviewLink(token, { stars: 5, title: "Kind", body: null, mayShow: true, showName: true })).toEqual({ state: "published" });
    expect(await port.sendReviewLink(token, { stars: 3, title: null, body: "Fine.", mayShow: false, showName: false })).toEqual({ state: "published" });
    // Adminium 0.4.0-rc.10's field names (`publicReviewBody`): `mayShow` and `showName`.
    expect(calls.map((c) => JSON.parse(String(c.init.body)))).toEqual([
      { token, stars: 5, title: "Kind", body: null, mayShow: true, showName: true },
      { token, stars: 3, body: "Fine.", mayShow: false, showName: false },
    ]);
  });

  it("refuses a link that no longer works with the server's code and status", async () => {
    const { door: d } = door(() => json(404, { error: { code: "PUBLIC_REF_NOT_FOUND", message: "gone" } }));
    const port = await publicPatientsPort(client(true, []), TABLE_OF_REF, d);
    const refused = await port.readReviewLink(token).catch((e: unknown) => e);
    expect(refused).toBeInstanceOf(PortError);
    expect(refused).toMatchObject({ code: "PUBLIC_REF_NOT_FOUND", status: 404 });
  });

  it("reads Forms' own doors for the reviews, whatever the app's tables are called", () => {
    expect(REVIEW_REFS).toEqual({ reviews: "forms_reviews", totals: "forms_review_totals" });
  });
});

describe("a review row, as every engine answers it", () => {
  it("reads Postgres's values as they are", () => {
    expect(
      reviewOf({ id: 3, stars: 4, title: "On time", body: "Fine.", shown_name: "Maya L.", about_name: "Routine check", state: "hidden", hide_reason: "author-asked", reply: null, replied_at: null, submitted_at: "2026-07-27T09:00:00.000Z" }),
    ).toEqual({ id: "3", stars: 4, title: "On time", body: "Fine.", shown_name: "Maya L.", about_name: "Routine check", state: "hidden", hide_reason: "author-asked", reply: null, replied_at: null, submitted_at: "2026-07-27T09:00:00.000Z" });
  });

  it("reads SQLite's and MySQL's text, numbers as strings and wall-clock moments the same", () => {
    const row = reviewOf({ id: "3", stars: "5", title: "", body: "Kind desk.", shown_name: null, about_name: null, state: "waiting", hide_reason: "", reply: "Thanks", replied_at: "2026-07-27 10:15:00", submitted_at: "2026-07-27T09:00:00Z" });
    expect(row).toMatchObject({ id: "3", stars: 5, title: null, hide_reason: null, reply: "Thanks", state: "waiting" });
    expect(Date.parse(row.replied_at!)).not.toBeNaN();
    expect(row.submitted_at).toBe("2026-07-27T09:00:00.000Z");
  });

  it("files an unknown state with the ones to read, and never reads a reason Forms does not have", () => {
    expect(reviewOf({ id: 1, stars: 9, state: "odd", hide_reason: "their stars" })).toMatchObject({ stars: 5, state: "waiting", hide_reason: null });
    // Forms & surveys' key is the engine's own id: text where the engine makes one, kept as given (never NaN).
    expect(reviewOf({ id: "01KYKX3M0Z8Q", stars: 3 }).id).toBe("01KYKX3M0Z8Q");
  });
});

describe("the demo's reviews", () => {
  const world = () => createDemoDb(resolveSample(bundle as never, { now: DEMO_START, zone: DEMO_ZONE, locale: "en-US" }) as never, () => DEMO_START, DEMO_ZONE);

  it("hides one with its reason and for good, and publishes none while the pages show no reviews", async () => {
    const db = world();
    const desk = demoDeskReads(db);
    const all = await desk.reviews();
    expect(all!.length).toBeGreaterThan(3);
    expect(all!.every((r) => r.state !== "published")).toBe(true);
    const first = all!.find((r) => r.state === "waiting")!;
    expect(await desk.setReview(first.id, { state: "hidden", hide_reason: "author-asked" })).toMatchObject({ state: "hidden", hide_reason: "author-asked" });
    // As Forms & surveys moves one: a hidden review goes on only by being published.
    await expect(desk.setReview(first.id, { state: "waiting", hide_reason: null } as never)).rejects.toMatchObject({ code: "STATE_MOVE_REFUSED" });
    expect((await desk.setReview(first.id, { reply: "Called back." })).replied_at).not.toBeNull();
    const allowed = all!.find((r) => r.state === "waiting" && r.id !== first.id)!;
    await expect(desk.setReview(allowed.id, { state: "published" })).rejects.toMatchObject({ code: "TABLE_FORBIDDEN" });
    // The patients' pages read none.
    const source = demoPatientsPort(db).reviewSource();
    expect(await source.totals(null)).toBeNull();
  });

  it("publishes one its patient allowed once the pages show reviews, never one without their yes; the pages read it without the visit type", async () => {
    const db = world();
    db.rows.settings[0]!.reviews_public = true;
    const desk = demoDeskReads(db);
    const all = (await desk.reviews())!;
    const holds = await desk.reviewHolds(all.map((r) => r.id));
    const allowed = all.filter((r) => r.state === "waiting" && holds.get(r.id)?.private === null);
    const kept = all.find((r) => r.state === "waiting" && holds.get(r.id)?.private === "not-allowed")!;
    expect(allowed.length).toBeGreaterThanOrEqual(2);
    await expect(desk.setReview(kept.id, { state: "published" })).rejects.toMatchObject({ code: "TABLE_FORBIDDEN" });
    for (const r of allowed) expect(await desk.setReview(r.id, { state: "published" })).toMatchObject({ state: "published" });
    const source = demoPatientsPort(db).reviewSource();
    expect((await source.totals(null))?.count).toBe(allowed.length);
    const page = await source.page({ about: null, stars: null, limit: 10, offset: 0 });
    expect(page.list.map((r) => r.id)).toEqual(allowed.map((r) => r.id));
    expect(page.list.every((r) => r.about === null)).toBe(true);
    // A patient who chose "A patient" shows no name: the page draws its own word.
    expect(page.list.some((r) => r.name === null)).toBe(true);
    // Switched off again: the pages read none.
    db.rows.settings[0]!.reviews_public = false;
    expect(await source.totals(null)).toBeNull();
  });

  it("reviews a seen visit once through its link, and calls any other link gone", async () => {
    const db = world();
    const port = demoPatientsPort(db);
    const seen = db.rows.appointments.find((a) => a.status === "seen" && a.patient_id !== null)!;
    const token = `${DEMO_REVIEW_LINK}${seen.ref}`;
    expect(token.length).toBeGreaterThanOrEqual(40);
    expect(await port.readReviewLink(token)).toMatchObject({ open: true, reviewedAt: null });
    expect(await port.sendReviewLink(token, { stars: 5, title: null, body: "Seen on time." })).toEqual({ state: "waiting" });
    // Sent while the pages showed none: private for good, its visit stamped with no yes.
    expect([db.rows.appointments.find((a) => a.id === seen.id)?.may_show_review, db.rows.appointments.find((a) => a.id === seen.id)?.review_name]).toEqual([false, "patient"]);
    expect(await port.readReviewLink(token)).toMatchObject({ open: false });
    await expect(port.sendReviewLink(token, { stars: 5, title: null, body: "Again." })).rejects.toBeInstanceOf(PortError);
    expect((await demoDeskReads(db).reviews())![0]).toMatchObject({ body: "Seen on time.", state: "waiting" });
    await expect(port.readReviewLink(`${DEMO_REVIEW_LINK}RH-NONE`)).rejects.toMatchObject({ code: "PUBLIC_REF_NOT_FOUND" });
    expect(demoReviews(db)).toBe(demoReviews(db));
  });

  it("says why each waits (private where its patient said no), and lets the desk delete one with a reason", async () => {
    const db = world();
    const desk = demoDeskReads(db);
    const all = (await desk.reviews())!;
    const holds = await desk.reviewHolds(all.map((r) => r.id));
    expect([...holds.values()].map((h) => h.private).sort()).toEqual(["not-allowed", "not-allowed", "not-allowed", null, null, null]);
    expect([...holds.values()].some((h) => h.reasons.includes("phone"))).toBe(true);
    expect(await desk.mayDeleteReviews()).toBe(true);
    await expect(desk.deleteReview(all[0]!.id, "" as never)).rejects.toMatchObject({ code: "VALIDATION_FAILED" });
    await desk.deleteReview(all[0]!.id, "looks-fake");
    expect((await desk.reviews())!.map((r) => r.id)).not.toContain(all[0]!.id);
    expect((await desk.reviewHolds([all[0]!.id])).size).toBe(0);
  });

  it("shows a name as its first word and the last one's initial", () => {
    expect([shownNameOf("Maya Lindqvist"), shownNameOf("Owen"), shownNameOf("  "), shownNameOf(null)]).toEqual(["Maya L.", "Owen", "", ""]);
  });
});

describe("a demo review sent while the pages show reviews", () => {
  const world = () => createDemoDb(resolveSample(bundle as never, { now: DEMO_START, zone: DEMO_ZONE, locale: "en-US" }) as never, () => DEMO_START, DEMO_ZONE);

  it("keeps the patient's say on the visit: published at once with their yes, private without it", async () => {
    const db = world();
    Object.assign(db.rows.settings[0]!, { reviews_public: true, reviews_publish: "hold" });
    const port = demoPatientsPort(db);
    const [yes, no] = db.rows.appointments.filter((a) => a.status === "seen" && a.patient_id !== null);
    expect(await port.sendReviewLink(`${DEMO_REVIEW_LINK}${yes!.ref}`, { stars: 5, title: null, body: "Kind.", mayShow: true, showName: true })).toEqual({ state: "published" });
    expect(await port.sendReviewLink(`${DEMO_REVIEW_LINK}${no!.ref}`, { stars: 4, title: null, body: "Quick.", mayShow: false, showName: false })).toEqual({ state: "waiting" });
    expect([yes!.may_show_review, yes!.review_name, no!.may_show_review, no!.review_name]).toEqual([true, "name", false, "patient"]);
    const page = await port.reviewSource().page({ about: null, stars: null, limit: 10, offset: 0 });
    expect(page.list.map((r) => r.body)).toEqual(["Kind."]);
    expect(page.list[0]!.name).not.toBeNull();
  });
});
