/**
 * The review requests (plan 91, step 1), as the manifest says them: the request at 10:00 the morning after a visit is
 * seen and one reminder four days on, both behind the practice's switch and the Reviews feature, dropped when the visit
 * is no longer to be asked or is reviewed; in every language the stars as links, the write button, the promise that only
 * the team reads a review, the stop link with words for a mail that has none, the postal address in the footer, and
 * nothing about the care itself; no template asks for the two links the engine fills. The columns: Adminium's own, the
 * desk's "told them" said only as it books, the patient's own no. And the reviews: nobody publishes one in step 1.
 */
import { describe, expect, it } from "vitest";

import { buildManifest } from "./build.ts";
import { LOCALES } from "./labels.ts";
import { REVIEW_KINDS, REVIEW_REMINDER_DAYS } from "./outbox.ts";
import { NO_REVIEWS_WORDING } from "./public.ts";
import { TOLD_HELP } from "./pages.ts";
import { REVIEW_DECIDED, SAID_AT_BOOKING } from "./roles.ts";

const manifest = buildManifest() as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const template = (kind: string) => manifest.emailTemplates.find((t: { key: string }) => t.key === `clinic-${kind.replace("_", "-")}`);
const producer = (kind: string) => manifest.outbox.producers.find((p: { kind: string }) => p.kind === kind);
const visitsOf = (role: string) => manifest.roles.find((r: { key: string }) => r.key === role).limits?.appointments;
const table = (ref: string) => manifest.requiredSchema.tables.find((t: { ref: string }) => t.ref === ref);
const routesOf = (side: string) => manifest.frontends.find((f: { side: string }) => f.side === side).routes;
const column = (ref: string, name: string) => table(ref).columns.find((c: { ref: string }) => c.ref === name);

describe("the review e-mails' producers", () => {
  it.each([
    ["review_request", 1],
    ["review_reminder", 1 + REVIEW_REMINDER_DAYS],
  ])("%s goes at 10:00 on day %i after the visit is seen, behind the switch and the feature, once each time it is seen", (kind, days) => {
    const p = producer(kind);
    expect(p.gate).toEqual({ feature: "reviews", setting: { table: "settings", column: "reviews_on" } });
    expect(p.onChange).toEqual({ table: "appointments", column: "status", to: "seen", where: { column: "review_ask", eq: 1 } });
    expect(p.due).toEqual({ date: "seen_at", days, at: "10:00" });
    expect([p.repeatBy, p.supersede, p.link]).toEqual(["seen_at", "review", "appointment_id"]);
    // A seen taken back, a patient's no, or a review taken: nothing more goes.
    expect(p.dropWhen).toEqual([
      { column: "review_ask", eq: 0, reason: "no-longer-needed" },
      { column: "reviewed_at", isNull: false, reason: "no-longer-needed" },
    ]);
  });

  it("names the review links' kinds, the page they open and the purpose a stop link stops, and keeps which seen each went for", () => {
    expect(manifest.outbox.reviewLinks).toEqual({ kinds: [...REVIEW_KINDS], link: "appointment", page: "/review" });
    for (const kind of REVIEW_KINDS) {
      expect(manifest.outbox.purposes[kind]).toBe("surveys");
      expect(manifest.outbox.classes[kind]).toBe("service");
      expect(manifest.outbox.kinds[kind]).toBe(`clinic-${kind.replace("_", "-")}`);
    }
    expect(manifest.outbox.columns.repeatKey).toBe("repeat_key");
    expect(column("messages", "repeat_key")).toMatchObject({ type: "text", maxLength: 64, nullable: true });
    expect(column("messages", "kind").enum).toEqual(expect.arrayContaining([...REVIEW_KINDS]));
    // The page the link opens is the patients' own: routed, unlike every published review (none in step 1).
    expect(routesOf("customer")).toMatchObject({ review: "/review" });
    expect(routesOf("customer")).not.toHaveProperty("reviews");
    // …and the desk's screen that reads them.
    expect(routesOf("staff")).toMatchObject({ reviews: "/reviews" });
  });

  it("reviews the visit type, from a visit that may be asked, as its patient, through Forms & surveys", () => {
    expect(table("appointments").review).toEqual({
      by: { addOn: "forms" },
      needs: "reviews",
      about: { link: "visit_type_id", name: ["visit_type_id", "name"] },
      when: { path: ["review_ask"], in: [1] },
      person: ["patient_id"],
      shownName: { full: "name" },
      stamp: "reviewed_at",
    });
    expect(manifest.addOns.suggests.find((s: { key: string }) => s.key === "forms")).toMatchObject({ range: "^1.0.34", checked: true });
    expect(manifest.addOns.features.find((f: { id: string }) => f.id === "reviews")).toMatchObject({ requires: ["forms"] });
  });

  it("asks a visit only once it is seen, made after the update, with a patient on file, not refused, and booked online or told", () => {
    const formula = JSON.stringify(column("appointments", "review_ask").rules.formula);
    for (const part of ['{"isNull":"review_ask_from"}', '{"isNull":"patient_id"}', '{"eq":["no_review_request",true]}', '{"eq":["status","seen"]}', '{"eq":["channel","online"]}', '{"eq":["told_reviews",true]}']) {
      expect(formula).toContain(part);
    }
    expect(column("appointments", "review_ask_from").rules.stamp).toEqual({ set: "now", on: "create", strict: true });
    // Off on every install, new and updated: the settings row is the owner's own to type.
    expect(column("settings", "reviews_on")).toMatchObject({ type: "bool", default: false });
    expect(column("settings", "review_link")).toMatchObject({ type: "text", nullable: true });
    // Private in step 1: no switch that would show reviews to patients.
    expect(table("settings").columns.map((c: { ref: string }) => c.ref)).not.toContain("reviews_public");
    // No consent mirror on the patients' table (UPD-12): Adminium keeps the no.
    expect(manifest.people.find((p: { table: string }) => p.table === "patients").consent).toBeUndefined();
  });
});

describe.each(LOCALES)("the review e-mails in %s", (tag) => {
  it.each(REVIEW_KINDS)("%s: stars that open the page with that star, the button, the promise, the stop link or words to write, the address", (kind) => {
    const t = template(kind);
    expect(t).toBeDefined();
    const mail = t.locales[tag];
    const block = (id: string) => mail.blocks.find((b: { id: string }) => b.id === id);
    expect(block("stars").data.links.map((l: { url: string }) => l.url)).toEqual([1, 2, 3, 4, 5].map((n) => `{{reviewLink}}&star=${String(n)}`));
    expect(block("stars").data.links.map((l: { label: string }) => (l.label.match(/★/g) ?? []).length)).toEqual([1, 2, 3, 4, 5]);
    // Counted with no word to agree with, in the language's own digits: "★★ ٢/٥" in Arabic, "★★ 2/5" elsewhere.
    expect(block("stars").data.links[1].label).toBe(tag === "ar-EG" ? "★★ ٢/٥" : "★★ 2/5");
    expect(block("write")).toMatchObject({ block: "email.button", data: { url: "{{reviewLink}}" } });
    expect(block("private").block).toBe("email.text");
    expect(block("stop")).toMatchObject({ block: "email.social", showWhen: { var: "stopLink" }, data: { links: [{ url: "{{stopLink}}" }] } });
    const note = block("stop-note");
    expect(note).toMatchObject({ block: "email.text", showWhen: { var: "stopLink" } });
    expect(note.otherwise).toContain("{{practice.email}}");
    expect(mail.footer).toContain("{{practice.address}}");
    expect(mail.footer).toContain("{{practice.practice_name}}");
    // The engine fills these two: a template that asked for them would be refused.
    expect(t.vars).not.toContain("reviewLink");
    expect(t.vars).not.toContain("stopLink");
    // Nothing about the care: not the visit type, the clinician, the reason, the reference or the fee.
    const text = JSON.stringify(mail);
    expect(text).not.toMatch(/\{\{(visit_type|clinician|appointment\.(reason|desk_note|ref|fee|minutes|time_range))/);
    expect(text).not.toMatch(/\{\{(?!reviewLink|stopLink|appName|recipient\.first_name|practice\.|appointment\.starts_at\.date)/);
    for (const v of t.vars as string[]) expect(v).toMatch(/^(recipient\.first_name|appointment\.starts_at|practice\.(practice_name|address|phone|email))$/);
  });

  it("asks once and reminds once, in other words, in this language's own words", () => {
    const request = template("review_request").locales[tag];
    const reminder = template("review_reminder").locales[tag];
    expect(request.subject).not.toBe(reminder.subject);
    if (tag !== "en-US") expect(request.subject).not.toBe(template("review_request").locales["en-US"].subject);
  });
});

describe("the review columns", () => {
  it("are Adminium's to decide, but for the tick the desk sets as it books and the patient's own no", () => {
    expect([...REVIEW_DECIDED].sort()).toEqual(["no_review_request", "review_ask_from", "reviewed_at"]);
    expect(SAID_AT_BOOKING).toEqual(["told_reviews"]);
    for (const role of ["reception", "manager"]) {
      const limit = visitsOf(role);
      for (const ref of [...REVIEW_DECIDED, "review_ask"]) {
        expect(limit.writable, `${role} ${ref}`).not.toContain(ref);
        expect(limit.creatable, `${role} ${ref}`).not.toContain(ref);
      }
      expect(limit.creatable, role).toContain("told_reviews");
      expect(limit.writable, role).not.toContain("told_reviews");
      // A visit the desk makes never reads as booked online: that one is asked unasked.
      expect(limit.creatableValues.channel, role).not.toContain("online");
      expect(limit.writableValues.channel, role).not.toContain("online");
      expect(limit.creatableValues.channel.sort(), role).toEqual(column("appointments", "channel").enum.filter((c: string) => c !== "online").sort());
      // Everything else the desk wrote before, it still writes.
      for (const ref of ["patient_id", "status", "starts_at", "reason", "desk_note", "check_status", "clinician_id", "visit_type_id"]) expect(limit.writable, `${role} ${ref}`).toContain(ref);
    }
    // The clinician's limit is as it was: the status only.
    expect(visitsOf("clinician").writable).toEqual(["status"]);
  });

  it("takes the patient's box on both booking doors, as their no to review requests, in Bookings' words", () => {
    const doors = manifest.publicAccess.filter((e: { table: string; methods: string[]; key?: string }) => e.table === "appointments" && e.methods.includes("POST") && e.key === undefined);
    expect(doors).toHaveLength(2);
    for (const door of doors) {
      expect(door.writable).toContain("no_review_request");
      expect(door.consent).toEqual({ column: "no_review_request", purpose: "surveys", means: "no", wording: NO_REVIEWS_WORDING });
      expect(door.defaults.channel).toBe("online");
    }
    // Bookings' words, word for word, as the booking page shows them.
    expect(NO_REVIEWS_WORDING.text).toEqual({
      "en-US": "Don't send me a review request after my visit",
      "de-DE": "Senden Sie mir nach meinem Besuch keine Bewertungsanfrage",
      "fr-FR": "Ne m'envoyez pas de demande d'avis après ma visite",
      "da-DK": "Send mig ikke en anmodning om anmeldelse efter mit besøg",
      "cs-CZ": "Neposílejte mi po návštěvě žádost o recenzi",
      "ar-EG": "لا ترسلوا لي طلب تقييم بعد زيارتي",
      "zh-CN": "到访后请勿向我发送评价请求",
      "zh-TW": "到訪後請勿傳送評價邀請給我",
    });
    const settings = manifest.publicAccess.find((e: { table: string; key?: string }) => e.table === "settings" && e.key === undefined);
    expect(settings.select).toEqual(expect.arrayContaining(["email", "reviews_on", "review_link"]));
  });
});

describe("the reviews, in step 1", () => {
  it("are read and answered by the desk, hidden with a reason, put back to waiting, and never published or deleted by any app role", () => {
    const grants = (role: string) => (manifest.roles.find((r: { key: string }) => r.key === role).tables ?? []).filter((t: { addOn?: string }) => t.addOn === "forms");
    for (const role of ["reception", "manager"]) {
      expect(grants(role), role).toEqual([
        { addOn: "forms", table: "reviews", actions: ["read", "update"], limit: { writable: ["state", "hide_reason", "reply"], writableValues: { state: ["hidden"] } } },
        { addOn: "forms", table: "review_totals", actions: ["read"] },
      ]);
    }
    expect(grants("clinician")).toEqual([]);
    expect(grants("kiosk")).toEqual([]);
    // No patients' door reads a review, its totals, or anything of Forms.
    expect(manifest.publicAccess.filter((e: { addOn?: string; table: string }) => e.addOn !== undefined || /review/.test(e.table))).toEqual([]);
  });
});

describe("the visit page's review fields", () => {
  it("keep each form field's words inside what Adminium takes (help ≤ 200, label and placeholder ≤ 80), or the form is refused", () => {
    const manifest = buildManifest() as unknown as { pages?: { ref: string; config?: { form?: { sections: { fields: Record<string, unknown>[] }[] } } }[] };
    const fields = (manifest.pages ?? []).flatMap((page) => (page.config?.form?.sections ?? []).flatMap((section) => section.fields.map((field): Record<string, unknown> & { page: string } => ({ ...field, page: page.ref }))));
    expect(fields.some((field) => field["column"] === "told_reviews" && field["help"] === TOLD_HELP)).toBe(true);
    for (const field of fields) {
      if (typeof field["help"] === "string") expect(field["help"].trim().length, `${field.page} ${String(field["column"])}`).toBeLessThanOrEqual(200);
      for (const key of ["label", "placeholder"]) if (typeof field[key] === "string") expect((field[key] as string).trim().length, `${field.page} ${String(field["column"])} ${key}`).toBeLessThanOrEqual(80);
    }
    // The sentence the desk reads out says the patient may say no at no cost.
    expect(TOLD_HELP).toContain("at no cost");
  });
});
