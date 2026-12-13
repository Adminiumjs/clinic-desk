/**
 * The demo practice's reviews, as Forms & surveys would keep them for its install (plan 91, step 1): a few patients'
 * words about their visits, written for the demo (each a sample's, never a real person's, and none about anyone's
 * care), waiting for the team but for one hidden. Step 1 keeps every review private: the desk's Reviews screen reads
 * them; no patients' page does.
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
import type { RvOpen, RvPage, RvSent, RvSource, RvTotals } from "../reviews-module/index.ts";
import type { DemoDb } from "./db.ts";

/** The demo's stand-in for a review e-mail's link: this, then a seen visit's reference (or `latest`). */
export const DEMO_REVIEW_LINK = "rowan-health-demo-review-link-for-visit-";

const DAY = 24 * 60 * 60_000;

/** The demo's reviews: stars, title, words, the name shown, days before the demo's morning, and how each stands. */
const SAMPLE: { stars: number; title: string | null; body: string | null; name: string; days: number; state: Review["state"]; reply?: string; reason?: Review["hide_reason"] }[] = [
  { stars: 5, title: "Seen on time", body: "Booked online the evening before and was called in a few minutes after I arrived. The desk was friendly.", name: "Maya L.", days: 1, state: "waiting" },
  { stars: 4, title: "Easy to find", body: "The directions were spot on. The waiting room was busy, but nobody rushed me.", name: "Owen P.", days: 3, state: "waiting", reply: "Thank you, Owen. We're glad the directions helped." },
  { stars: 5, title: null, body: "Clear about the fee before I booked, and the receipt came the same day.", name: "Priya S.", days: 4, state: "waiting" },
  { stars: 3, title: "Hard to park", body: "It took a while to find a space on the street. Inside, everything ran smoothly.", name: "Leo M.", days: 6, state: "waiting" },
  { stars: 4, title: null, body: "Its writer asked us to take this review down.", name: "Sam D.", days: 8, state: "hidden", reason: "author-asked" },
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
      shown_name: r.name,
      about_name: types[i % Math.max(1, types.length)]?.name ?? null,
      state: r.state,
      hide_reason: r.reason ?? null,
      reply: r.reply ?? null,
      replied_at: r.reply === undefined ? null : new Date(now - r.days * DAY + 3 * 60 * 60_000).toISOString(),
      submitted_at: new Date(now - r.days * DAY - 2 * 60 * 60_000).toISOString(),
    }));
    this.nextId = this.rows.length + 1;
  }

  /** Every review, newest first (the desk's screen). */
  all(): Review[] {
    return [...this.rows].sort((a, b) => String(b.submitted_at).localeCompare(String(a.submitted_at))).map((r) => ({ ...r }));
  }

  change(id: string, values: ReviewChange): Review {
    const row = this.rows.find((r) => r.id === String(id));
    if (row === undefined) throw new PortError("NOT_FOUND", "No such review.");
    // As the desk's grant holds it: never published in step 1, and hidden only with a reason.
    if ((values.state as string | undefined) === "published") throw new PortError("COLUMN_FORBIDDEN", "Your role may not set state to \"published\" on this table.");
    // As Forms & surveys moves a review: a hidden one goes on only by being published.
    const to = values.state as string | undefined;
    if (row.state === "hidden" && to !== undefined && to !== "hidden") throw new PortError("STATE_MOVE_REFUSED", `A review cannot go from hidden to ${to}.`);
    if (values.state === "hidden" && (values.hide_reason ?? row.hide_reason) === null) throw new PortError("VALIDATION_FAILED", "Say why it is hidden.", { fields: { hide_reason: { code: "required" } } });
    Object.assign(row, values, values.reply !== undefined ? { replied_at: values.reply === null ? null : new Date(this.db.now()).toISOString() } : {});
    return { ...row };
  }

  /** None is published in step 1: the patients' pages read nothing. */
  source(): RvSource {
    const none: RvPage = { list: [], count: { rows: 0, atLeast: false }, next: null };
    this.source$ ??= {
      totals: () => answer((): RvTotals | null => null),
      things: () => answer(() => new Map<string, RvTotals>()),
      page: () => answer(() => none),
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

  send(token: string, review: RvSent): Promise<void> {
    return answer(() => {
      const visit = this.visitOf(token);
      if (visit.reviewed_at !== null && visit.reviewed_at !== undefined) throw new PortError("PUBLIC_UNIQUE", "Already reviewed.");
      const at = new Date(this.db.now()).toISOString();
      const patient = this.db.rows.patients.find((p) => p.id === visit.patient_id);
      const type = this.db.rows.visit_types.find((t) => t.id === visit.visit_type_id);
      this.rows.push({
        id: String(this.nextId++),
        stars: review.stars,
        title: review.title,
        body: review.body,
        shown_name: shownNameOf(patient?.name) || null,
        about_name: type?.name ?? null,
        state: "waiting",
        hide_reason: null,
        reply: null,
        replied_at: null,
        submitted_at: at,
      });
      // Adminium stamps the visit as reviewed: a visit is reviewed once.
      const row = this.db.rows.appointments.find((a) => a.id === visit.id);
      if (row !== undefined) row.reviewed_at = at;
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
