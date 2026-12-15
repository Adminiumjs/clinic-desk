/**
 * The demo practice's reviews, as Forms & surveys would keep them for its install: a few patients' words
 * about their visits, written for the demo (each a sample's, never a real person's, and none about anyone's care),
 * waiting for the team but for one hidden. Three patients ticked "You may show my review" (two of them with their
 * name); the others' stay private for good. The demo practice shows no reviews on its pages until its site switch is
 * turned on (after the warning): then the desk may publish a review its patient allowed, and the patients' pages show
 * the published ones, never with the visit type. The demo's desk may delete one, as the install's Admin would.
 *
 * Only the demo's world carries them: the sample an install adds has no review (Adminium's sample is the practice's own
 * data, and a review is a patient's). The demo sends no review e-mail, so one link stands for the e-mail's:
 * `DEMO_REVIEW_LINK` and a seen visit's reference (`/review#rowan-health-demo-review-link-for-visit-RH-SF0A`), or
 * `latest` for the most recent seen visit with a patient, which reviews that visit, once.
 *
 * DEMO BUILD ONLY — nothing in a real build imports it.
 */
import { PortError, type Review, type ReviewChange } from "../data/ports.ts";
import type { Appointment } from "../data/types.ts";
import type { RvHold, RvHoldCode, RvOpen, RvPage, RvSent, RvSource, RvTaken, RvTotals } from "../reviews-module/index.ts";
import type { DemoDb } from "./db.ts";

/** The demo's stand-in for a review e-mail's link: this, then a seen visit's reference (or `latest`). */
export const DEMO_REVIEW_LINK = "rowan-health-demo-review-link-for-visit-";

const DAY = 24 * 60 * 60_000;

/** The demo's reviews: stars, title, words, the name shown, days before the demo's morning, and how each stands. */
/**
 * The demo's reviews: stars, title, words, the name shown (empty: the patient chose "A patient"), days before the
 * demo's morning, how each stands, and whether its patient ticked "You may show my review" (`may`).
 */
const SAMPLE: { stars: number; title: string | null; body: string | null; name: string; days: number; state: Review["state"]; may: boolean; reply?: string; reason?: Review["hide_reason"]; found?: RvHoldCode[] }[] = [
  { stars: 5, title: "Seen on time", body: "Booked online the evening before and was called in a few minutes after I arrived. The desk was friendly.", name: "Maya L.", days: 1, state: "waiting", may: true },
  { stars: 4, title: null, body: "Quick and kind. Text me on 07700 900461 if a sooner time comes up next month.", name: "Nadia K.", days: 2, state: "waiting", may: false, found: ["phone"] },
  { stars: 4, title: "Easy to find", body: "The directions were spot on. The waiting room was busy, but nobody rushed me.", name: "Owen P.", days: 3, state: "waiting", may: true, reply: "Thank you, Owen. We're glad the directions helped." },
  { stars: 5, title: null, body: "Clear about the fee before I booked, and the receipt came the same day.", name: "", days: 4, state: "waiting", may: true },
  { stars: 3, title: "Hard to park", body: "It took a while to find a space on the street. Inside, everything ran smoothly.", name: "Leo M.", days: 6, state: "waiting", may: false },
  { stars: 4, title: null, body: "Its writer asked us to take this review down.", name: "Sam D.", days: 8, state: "hidden", may: false, reason: "author-asked" },
];

/** A name as a review would show it: the first name and the last name's initial. */
export const shownNameOf = (full: unknown): string => {
  const name = String(full ?? "").trim().split(/\s+/).filter(Boolean);
  return name.length > 1 ? `${name[0]!} ${name.at(-1)!.charAt(0)}.` : (name[0] ?? "");
};

const answer = <T,>(run: () => T): Promise<T> => {
  try {
    return Promise.resolve(run());
  } catch (error) {
    return Promise.reject(error);
  }
};

export class DemoReviews {
  private readonly db: DemoDb;
  private readonly rows: Review[];
  /** Why each waits, as Adminium keeps it: private for good where its patient did not say it may be shown. */
  private readonly holds = new Map<string, RvHold>();
  private nextId: number;
  private source$: RvSource | null = null;

  constructor(db: DemoDb) {
    this.db = db;
    const now = db.now();
    const types = db.rows.visit_types;
    this.rows = SAMPLE.map((r, i) => ({
      id: String(i + 1),
      stars: r.stars,
      title: r.title,
      body: r.body,
      shown_name: r.name === "" ? null : r.name,
      about_name: types[i % Math.max(1, types.length)]?.name ?? null,
      state: r.state,
      hide_reason: r.reason ?? null,
      reply: r.reply ?? null,
      replied_at: r.reply === undefined ? null : new Date(now - r.days * DAY + 3 * 60 * 60_000).toISOString(),
      // Each at its own time of day, as patients write them.
      submitted_at: new Date(now - r.days * DAY - (2 * 60 + ((i * 47) % 240)) * 60_000).toISOString(),
    }));
    SAMPLE.forEach((r, i) => this.holds.set(String(i + 1), { id: String(i + 1), reasons: r.found ?? [], private: r.may ? null : "not-allowed", mode: "check", held: false }));
    this.nextId = this.rows.length + 1;
  }

  holdsOf(ids: readonly string[]): Map<string, RvHold> {
    return new Map(ids.map(String).flatMap((id) => (this.holds.has(id) ? [[id, { ...this.holds.get(id)! }] as const] : [])));
  }

  /** Gone for good, with a reason from Forms' list (the demo keeps no audit of it). */
  remove(id: string, reason: string): void {
    const at = this.rows.findIndex((r) => r.id === String(id));
    if (at < 0) throw new PortError("NOT_FOUND", "No such review.");
    if (!["abusive", "names-someone", "not-about-us", "looks-fake", "author-asked"].includes(reason)) throw new PortError("VALIDATION_FAILED", "Choose why it goes.");
    this.rows.splice(at, 1);
    this.holds.delete(String(id));
  }

  /** Every review, newest first (the desk's screen). */
  all(): Review[] {
    return [...this.rows].sort((a, b) => String(b.submitted_at).localeCompare(String(a.submitted_at))).map((r) => ({ ...r }));
  }

  change(id: string, values: ReviewChange): Review {
    const row = this.rows.find((r) => r.id === String(id));
    if (row === undefined) throw new PortError("NOT_FOUND", "No such review.");
    // As Adminium publishes one: only while the pages show reviews, and only with its patient's yes.
    const to = values.state as string | undefined;
    if (to === "published" && row.state !== "published") {
      if (this.db.rows.settings[0]?.reviews_public !== true) throw new PortError("TABLE_FORBIDDEN", "The site shows no reviews right now, so none can be published.");
      if (this.holds.get(row.id)?.private !== null) throw new PortError("TABLE_FORBIDDEN", "This review stays private: its patient did not say it may be shown.");
    }
    // As Forms & surveys moves a review: a hidden one goes on only by being published.
    if (row.state === "hidden" && to !== undefined && to !== "hidden") throw new PortError("STATE_MOVE_REFUSED", `A review cannot go from hidden to ${to}.`);
    if (values.state === "hidden" && (values.hide_reason ?? row.hide_reason) === null) throw new PortError("VALIDATION_FAILED", "Say why it is hidden.", { fields: { hide_reason: { code: "required" } } });
    Object.assign(row, values, values.reply !== undefined ? { replied_at: values.reply === null ? null : new Date(this.db.now()).toISOString() } : {});
    return { ...row };
  }

  /**
   * The published ones, newest first, as the patients' key reads them: none while the practice's pages show no reviews.
   * Stars, words, the name and the reply only: never what the visit was (no thing, so no filter by it).
   */
  source(): RvSource {
    const shown = () => (this.db.rows.settings[0]?.reviews_public === true ? this.all().filter((r) => r.state === "published") : []);
    const totalsOf = (list: Review[]): RvTotals | null => {
      if (list.length === 0) return null;
      const bars = [5, 4, 3, 2, 1].map((n) => list.filter((r) => r.stars === n).length) as [number, number, number, number, number];
      return { count: list.length, sum: list.reduce((sum, r) => sum + r.stars, 0), bars };
    };
    this.source$ ??= {
      totals: (about) => answer(() => (about === null ? totalsOf(shown()) : null)),
      things: () => answer(() => new Map<string, RvTotals>()),
      page: (query) =>
        answer((): RvPage => {
          const all = query.about === null ? shown().filter((r) => query.stars === null || r.stars === query.stars) : [];
          const list = all.slice(query.offset, query.offset + query.limit).map((r) => ({ id: r.id, stars: r.stars, title: r.title, body: r.body, name: r.shown_name, at: r.submitted_at, about: null, reply: r.reply }));
          return { list, count: query.offset === 0 ? { rows: all.length, atLeast: false } : null, next: null };
        }),
    };
    return this.source$;
  }

  /** The seen visit a demo link reviews; any other link no longer works. */
  private visitOf(token: string): Appointment {
    const ref = token.startsWith(DEMO_REVIEW_LINK) ? token.slice(DEMO_REVIEW_LINK.length) : "";
    const seen = this.db.rows.appointments.filter((a) => a.status === "seen" && a.patient_id !== null);
    const visit = ref === "latest" ? [...seen].sort((a, b) => String(b.seen_at).localeCompare(String(a.seen_at)))[0] : seen.find((a) => a.ref === ref);
    if (visit === undefined) throw new PortError("PUBLIC_REF_NOT_FOUND", "This link no longer works.");
    return visit;
  }

  readLink(token: string): Promise<RvOpen> {
    return answer(() => {
      const visit = this.visitOf(token);
      const at = visit.reviewed_at ?? null;
      const patient = this.db.rows.patients.find((p) => p.id === visit.patient_id);
      const type = this.db.rows.visit_types.find((t) => t.id === visit.visit_type_id);
      return { open: at === null, reviewedAt: at, shownName: shownNameOf(patient?.name), about: type?.name ?? "", detail: null };
    });
  }

  send(token: string, review: RvSent): Promise<RvTaken> {
    return answer((): RvTaken => {
      const visit = this.visitOf(token);
      if (visit.reviewed_at !== null && visit.reviewed_at !== undefined) throw new PortError("PUBLIC_UNIQUE", "Already reviewed.");
      const at = new Date(this.db.now()).toISOString();
      const patient = this.db.rows.patients.find((p) => p.id === visit.patient_id);
      const type = this.db.rows.visit_types.find((t) => t.id === visit.visit_type_id);
      // The patient's own say, kept on the visit as Adminium writes it: their yes, and their name only if they chose it.
      const may = review.mayShow === true;
      const named = may && review.showName === true;
      const site = this.db.rows.settings[0]?.reviews_public === true;
      const mode = this.db.rows.settings[0]?.reviews_publish ?? "check";
      const state = site && may && mode !== "check" ? "published" : "waiting";
      this.rows.push({
        id: String(this.nextId++),
        stars: review.stars,
        title: review.title,
        body: review.body,
        shown_name: named ? shownNameOf(patient?.name) || null : null,
        about_name: type?.name ?? null,
        state,
        hide_reason: null,
        reply: null,
        replied_at: null,
        submitted_at: at,
      });
      // Private for good while the site showed none, or without its patient's yes. Adminium answers the state, never why.
      this.holds.set(String(this.nextId - 1), { id: String(this.nextId - 1), reasons: [], private: !site ? "site-off" : may ? null : "not-allowed", mode, held: false });
      // Adminium stamps the visit as reviewed: a visit is reviewed once.
      const row = this.db.rows.appointments.find((a) => a.id === visit.id);
      if (row !== undefined) Object.assign(row, { reviewed_at: at, may_show_review: may, review_name: named ? "name" : "patient" });
      return { state };
    });
  }
}

/** One store per demo world, shared by the desk's door and the patients'. */
const stores = new WeakMap<DemoDb, DemoReviews>();
export function demoReviews(db: DemoDb): DemoReviews {
  let store = stores.get(db);
  if (store === undefined) {
    store = new DemoReviews(db);
    stores.set(db, store);
  }
  return store;
}
