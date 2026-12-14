/**
 * The practice's tables, as the manifest asks Adminium to make them.
 *
 * Everything the desk and the patients' pages read or write is here, and so
 * is every rule the server keeps on their behalf, because a rule the browser
 * keeps is a rule another browser can skip:
 *
 *   - a visit's length and fee are copied from its visit type, and its
 *     reference is a random `RH-` code (it cannot be guessed or counted);
 *   - who booked, took a payment or handled a registration, and when a visit
 *     was checked in, roomed, seen or cancelled, are stamped by the server;
 *   - `paid` and `waived` are totals of the visit's payments and write-offs,
 *     and `balance` is worked out from them — a payment or a write-off that
 *     would take it below zero is refused, whichever desk sends it;
 *   - the booking rule: a clinician is never booked twice at once, only
 *     inside their hours, off their break, on the grid, not on a closed day.
 *
 * Money is `money`; times a person reads are `timestamptz` on the venue's
 * clock; the weekly hours are `HH:MM` text, because a weekly rule is not an
 * instant.
 */
import { SUPPLIES } from "../lib/features.ts";
import { euSettingsColumns } from "@adminiumjs/legal-kit/manifest";

import { l, type Labels } from "./labels.ts";

type Tone = "pos" | "warn" | "danger" | "info" | "neutral" | "accent";

export interface Column {
  ref: string;
  type: "int" | "text" | "money" | "decimal" | "bool" | "enum" | "date" | "timestamptz" | "fk";
  role?: "pk" | "created_at";
  semantic?: "name" | "email" | "image" | "money";
  nullable?: true;
  enum?: string[];
  references?: string;
  default?: string | number | boolean;
  maxLength?: number;
  scale?: number;
  unique?: true;
  rules?: Record<string, unknown>;
  label?: Labels;
}

export interface Table {
  ref: string;
  label: Labels;
  labelPlural: Labels;
  keyField?: string;
  booking?: Record<string, unknown>;
  /** Sets of columns that together name one row. */
  unique?: string[][];
  /** What the table's rows hand to an add-on's ledger, and when. */
  postings?: Record<string, unknown>[];
  /** The life of a row: the moves its status may make, and the ones Adminium makes by itself. */
  states?: Record<string, unknown>;
  /** The law makes the practice keep these rows (a patient's record, their visits, its money): an erasure leaves them as they are. */
  keep?: { law: "tax" | "health" | "contract" | "safety" };
  /** What a review of a row is about, and who may write it: kept by an add-on. */
  review?: Record<string, unknown>;
  columns: Column[];
}

/** A patient's health record: who they are, their visits, what was noted and what their clinician asked for. */
const KEPT_FOR_HEALTH = { law: "health" } as const;
/** The practice's money: what was paid and what was forgiven, kept for the tax years. */
const KEPT_FOR_TAX = { law: "tax" } as const;

// ── column makers ───────────────────────────────────────────────────────────

const id: Column = { ref: "id", type: "int", role: "pk" };
const createdAt: Column = { ref: "created_at", type: "timestamptz", role: "created_at", default: "now", label: l("Created") };

/** The desk's per-action key: a retried create finds the row the first try saved. */
const clientKey: Column = { ref: "client_key", type: "text", maxLength: 36, nullable: true, unique: true, label: l("Action key") };

function text(ref: string, maxLength: number, label: string, more: Partial<Column> = {}): Column {
  return { ref, type: "text", maxLength, label: l(label), ...more };
}
const opt = { nullable: true } as const;

function int(ref: string, label: string, more: Partial<Column> = {}): Column {
  return { ref, type: "int", label: l(label), ...more };
}
function bool(ref: string, label: string, value: boolean): Column {
  return { ref, type: "bool", default: value, label: l(label) };
}
function money(ref: string, label: string, more: Partial<Column> = {}): Column {
  return { ref, type: "money", label: l(label), ...more };
}
function fk(ref: string, references: string, label: string, nullable = false): Column {
  return { ref, type: "fk", references, label: l(label), ...(nullable ? opt : {}) };
}
/** A link kept equal to the one on the row `via` points at (its `from` column, same name by default). */
function copied(ref: string, references: string, label: string, via: string, from = ref): Column {
  return { ref, type: "fk", references, label: l(label), nullable: true, rules: { copy: { via, from, mode: "always" } } };
}
function date(ref: string, label: string, more: Partial<Column> = {}): Column {
  return { ref, type: "date", label: l(label), ...more };
}
function at(ref: string, label: string, more: Partial<Column> = {}): Column {
  return { ref, type: "timestamptz", label: l(label), ...more };
}
/** An enum whose values read as words, with the tone each shows in. */
function choice(
  ref: string,
  label: string,
  values: Record<string, string>,
  more: Partial<Column> & { tones?: Record<string, Tone> } = {},
): Column {
  const { tones, rules, ...rest } = more;
  return {
    ref,
    type: "enum",
    enum: Object.keys(values),
    label: l(label),
    ...rest,
    rules: {
      ...rules,
      enumLabels: {
        labels: Object.fromEntries(Object.entries(values).map(([value, word]) => [value, l(word)])),
        ...(tones === undefined ? {} : { tones }),
      },
    },
  };
}
/** A number chosen from a short list (the desk offers exactly these). */
function picked(ref: string, label: string, values: number[], fallback: number): Column {
  return { ref, type: "int", default: fallback, label: l(label), rules: { options: { values: values.map((v) => ({ value: String(v) })) } } };
}
/** `HH:MM` on the practice's clock. */
function hhmm(ref: string, label: string, nullable = false, fallback?: string): Column {
  return {
    ref,
    type: "text",
    maxLength: 5,
    label: l(label),
    ...(nullable ? opt : {}),
    ...(fallback === undefined ? {} : { default: fallback }),
    rules: { validation: { minLength: 5, maxLength: 5 } },
  };
}

const WEEKDAYS = { mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday", sun: "Sunday" };
const weekday = (): Column => choice("weekday", "Weekday", WEEKDAYS);

/** Stamped with the moment `status` becomes one of these. */
const stampNow = (column: string, values: (string | boolean)[]) => ({ stamp: { set: "now", on: { column, values } } });
/** Stamped with who is signed in, on create. */
const stampWho = { stamp: { set: "user-name", on: "create" } };

const APPOINTMENT_STATUSES = {
  // Booked online and being paid for: the time is held for the patient, and the desk does not see it yet.
  paying: "Paying online",
  booked: "Booked",
  checked_in: "Checked in",
  roomed: "Roomed",
  with_clinician: "With clinician",
  ready: "Ready to go",
  seen: "Seen",
  no_show: "No-show",
  cancelled: "Cancelled",
  // The patient did not finish paying in time: the time went back, and nothing was taken.
  lapsed: "Not paid in time",
};
const APPOINTMENT_STATUS_VALUES = Object.keys(APPOINTMENT_STATUSES);
/** What a clinician changes on a supply line; each change is stamped with who and when. */
const SUPPLY_EDITS = ["qty", "not_used_at", "batch_id"];
/** The statuses that hold a clinician's time on the desk's screens. A no-show or a cancellation frees it. */
export const COUNTED = ["booked", "checked_in", "roomed", "with_clinician", "ready", "seen"];
/** What the booking rule counts: those, and a time held while a patient pays for it. */
export const HELD = ["paying", ...COUNTED];

const setting = (column: string) => ({ table: "settings", column });

/**
 * Whether a visit is asked for a review (`appointments.review_ask`, plan 91): 1 only once it is seen, made after the
 * update (`review_ask_from`), a patient's on file (`patient_id`: a first visit has none until the desk accepts it, and
 * no review can be taken without one), not refused as it was booked (`no_review_request`), and booked online, or by
 * the desk for a patient who was told. Every condition nested, since a formula has no "not"; the visit seen inside it,
 * since the review word's `when` reads one path (a seen taken back reads 0, which drops a waiting request).
 */
const REVIEW_ASK = {
  if: [
    { isNull: "review_ask_from" },
    0,
    {
      if: [
        { isNull: "patient_id" },
        0,
        {
          if: [
            { eq: ["no_review_request", true] },
            0,
            { if: [{ and: [{ eq: ["status", "seen"] }, { or: [{ eq: ["channel", "online"] }, { eq: ["told_reviews", true] }] }] }, 1, 0] },
          ],
        },
      ],
    },
  ],
};

/**
 * A visit's day, step by step, as every desk and the server take it: booked,
 * in, into a room, with the clinician, ready, seen — or a no-show, or
 * cancelled. A visit is made booked, or checked in (a walk-in), or — booked
 * online by a patient who pays as they book — waiting for that payment, with
 * its time held. The payment confirms it (booked); a patient who chooses to
 * pay at the desk after all confirms it too. Left unpaid past the practice's
 * hold, Adminium lets the time go (`lapsed`) — never while a payment for it
 * is still on its way. Inside the practice a visit may be put back a step
 * when it was moved on by mistake, and a no-show marked by mistake is booked
 * again; a seen visit goes back to ready only to put its supplies right. A
 * time held for a payment is never entered again, and a cancelled or lapsed
 * visit stays so: a new booking is made instead.
 */
const APPOINTMENT_STATES = {
  column: "status",
  initial: "booked",
  starts: ["checked_in", "paying"],
  moves: {
    paying: ["booked", "lapsed"],
    booked: ["checked_in", "roomed", "with_clinician", "ready", "seen", "no_show", "cancelled"],
    checked_in: ["roomed", "with_clinician", "ready", "seen"],
    roomed: ["checked_in", "with_clinician", "ready", "seen"],
    with_clinician: ["checked_in", "roomed", "ready", "seen"],
    ready: ["checked_in", "roomed", "with_clinician", "seen"],
    seen: ["ready"],
    no_show: ["booked"],
    cancelled: [],
    lapsed: [],
  },
  timed: [{ from: "paying", to: "lapsed", at: { column: "created_at", plus: { minutes: setting("pay_hold_minutes") } }, waitsForPayment: true }],
};

/**
 * A link to a row of Inventory: a plain number with no foreign key, because a
 * practice may run the desk without Inventory, and connect it a year later.
 * Adminium refuses a value written here while Inventory is not connected.
 */
function stockLink(ref: string, table: string, label: string): Column {
  return { ref, type: "int", nullable: true, label: l(label), rules: { addOnLink: { addOn: "inventory", table } } };
}

// ── the tables ──────────────────────────────────────────────────────────────

export const TABLES: Table[] = [
  {
    ref: "settings",
    label: l("Practice settings"),
    labelPlural: l("Practice settings"),
    keyField: "practice_name",
    columns: [
      id,
      // The practice's own name, letters, address and phone: empty on a new install (its one settings row is written
      // as it installs, with nothing made up), until the owner types them.
      text("practice_name", 80, "Practice name", { ...opt, semantic: "name" }),
      text("mark", 2, "Letters on the tile", opt),
      text("address", 200, "Address", { ...opt, rules: { personal: false } }),
      text("phone", 32, "Desk phone", { ...opt, rules: { personal: false, validation: { format: "phone" } } }),
      text("email", 254, "Desk email", { ...opt, semantic: "email", rules: { personal: false, validation: { format: "email" } } }),
      text("intro", 300, "A line about the practice", opt),
      text("directions", 500, "Directions", opt),
      text("map_link", 500, "Map link", { ...opt, rules: { validation: { format: "url" } } }),
      text("entrance_photo", 500, "Photo of the entrance", { ...opt, semantic: "image" }),
      text("pay_note", 300, "How to pay", opt),
      text("insurer_note", 300, "Paying through an insurer", opt),
      text("privacy_link", 500, "Privacy notice link", { ...opt, rules: { validation: { format: "url" } } }),
      // The practice's brand on the patients' pages: a logo in the letters' place, a line under its name, its accent
      // (held to AA on every ground by the page: a colour that would not read is moved until it does).
      text("logo", 500, "Logo", { ...opt, semantic: "image" }),
      text("tagline", 60, "Tagline", opt),
      text("accent", 7, "Accent colour", opt),
      text("accent_dark", 7, "Accent colour, dark theme", opt),
      // The look the patients' pages wear (tokens only): the practice's own (empty), Editorial or Clear.
      choice("look", "Look", { rowan: "The practice’s own", editorial: "Editorial", clear: "Clear" }, opt),
      // Whether the practice treats consumers from the EU (the owner's yes or no, left unsaid by default), and `eu_on`,
      // worked out by Adminium on every write of the row: 1 while the EU's consumer parts show, empty while they do
      // not. The practice keeps no country, so an unsaid switch shows them (the legal kit's rule: a practice that has
      // said nothing never loses a duty it may have). Today they are: the terms, counted as needed and linked on the
      // patients' pages. Treatment contracts carry no right of withdrawal (section 312(2) no. 7 BGB): no withdrawal
      // page, no "Cancel a contract". Product research, not legal advice.
      ...(euSettingsColumns({ switch: "sells_eu", country: null }) as Column[]),
      text("currency", 3, "Currency", { default: "USD" }),
      text("language", 16, "Language", { default: "en-US" }),
      picked("slot_minutes", "Booking grid (minutes)", [5, 10, 15, 20, 30], 15),
      int("booking_days", "Days open for booking", { default: 10, rules: { validation: { min: 1, max: 60 } } }),
      int("min_notice_minutes", "Shortest notice online (minutes)", { default: 60, rules: { validation: { min: 0, max: 2880 } } }),
      bool("new_patients_online", "New patients may book online", true),
      bool("online_booking_on", "Online booking", true),
      picked("no_show_minutes", "No-show after (minutes)", [10, 15, 20, 30], 15),
      picked("cancel_hours", "Cancellation window (hours before)", [12, 24, 48], 24),
      bool("reminders_on", "Send reminders", true),
      picked("default_lead_hours", "Remind (hours before)", [12, 24, 48], 24),
      bool("kiosk_on", "Arrivals kiosk", false),
      // Paying online, once the practice takes payments: a patient may pay when they book, the time is
      // held for them while they pay, and a visit paid ahead and then cancelled before the cancellation
      // window is refunded by itself.
      bool("pay_ahead", "Patients may pay when they book", true),
      picked("pay_hold_minutes", "Time held while a patient pays (minutes)", [10, 15, 20, 30], 15),
      bool("auto_refund", "Refund cancellations automatically", true),
      // The shelf a visit's supplies come off. Empty: Inventory's own default place.
      stockLink("supplies_place_id", "places", "Where supplies are taken from"),
      // Texts, through the business's own provider set up in Adminium: off until the practice turns them on.
      bool("texts_on", "Send texts", false),
      // What a text calls the practice. A practice whose name says what it treats writes a plain one here,
      // and gives its sender the same plain name in Adminium. Empty: no text goes (it would print nothing).
      text("text_name", 40, "Name in texts", { ...opt, rules: { personal: false } }),
      // ── review requests ──
      // Off on an updated install, until a manager turns it on; a new install's settings row starts with it on (`SEEDS`).
      bool("reviews_on", "Ask patients for a review", false),
      // The practice's own page on a review site, offered to everyone who sends a review, whatever the stars. Empty at
      // first: a practice adds one only if it wants to.
      text("review_link", 400, "Review us elsewhere (link)", { ...opt, rules: { personal: false, validation: { format: "url" } } }),
      // How a new review goes out: each checked first (an updated install, and every review before this switch), or
      // published at once with the flagged ones held (a new install), or published at once. Only a review the patient
      // said may be shown ever goes on the practice's pages, and only while they show reviews.
      choice("reviews_publish", "How new reviews go out", { check: "Check each first", hold: "Publish at once, hold flagged ones", open: "Publish at once, no filter" }, { default: "check" }),
      // Whether the practice's pages show its published reviews. Off until a manager turns it on, and only once they
      // ticked the warning about showing patients' reviews: Adminium keeps who ticked it and when, and refuses the
      // switch on without it.
      bool("reviews_public", "Show reviews on our site", false),
      bool("reviews_warning_ok", "Read the warning about showing patients' reviews", false),
      at("reviews_warned_at", "Warning read", { ...opt, rules: { personal: false, stamp: { set: "now", on: { column: "reviews_warning_ok", values: [true] }, strict: true }, requiredWhen: { column: "reviews_public", in: [true] } } }),
      text("reviews_warned_by", 120, "Warning read by", { ...opt, rules: { personal: false, stamp: { set: "user-name", on: { column: "reviews_warning_ok", values: [true] }, strict: true } } }),
      // An updated install's Reviews screen offers "publish at once, hold flagged ones" once; a new install never asks.
      bool("reviews_mode_noted", "Seen the note on how reviews go out", false),
    ],
  },
  {
    ref: "opening_hours",
    label: l("Opening hours"),
    labelPlural: l("Opening hours"),
    keyField: "weekday",
    columns: [
      id,
      { ...weekday(), unique: true },
      bool("open", "Open", true),
      hhmm("opens", "Opens", false, "08:30"),
      hhmm("closes", "Closes", false, "17:30"),
      hhmm("break_start", "Desk closed from", true),
      hhmm("break_end", "Desk closed until", true),
    ],
  },
  {
    ref: "clinicians",
    label: l("Clinician"),
    labelPlural: l("Clinicians"),
    keyField: "name",
    columns: [
      id,
      text("name", 80, "Name", { semantic: "name" }),
      text("short_name", 40, "Short name"),
      text("role_label", 60, "Role"),
      text("color", 7, "Colour", { default: "#0369a1" }),
      text("photo", 500, "Photo", { ...opt, semantic: "image" }),
      text("bio", 400, "About them", opt),
      bool("bookable_online", "Bookable online", true),
      bool("active", "Working here", true),
      int("position", "Position", { default: 0 }),
      text("staff_email", 254, "Their sign-in email", { ...opt, semantic: "email", rules: { validation: { format: "email" } } }),
    ],
  },
  {
    ref: "visit_types",
    label: l("Visit type"),
    labelPlural: l("Visit types"),
    keyField: "name",
    columns: [
      id,
      text("name", 80, "Visit name", { semantic: "name" }),
      text("short_name", 30, "Short name"),
      picked("minutes", "Length (minutes)", [15, 30, 45, 60], 15),
      money("fee", "Fee", { default: 0 }),
      text("color", 7, "Colour", { default: "#3b6fbd" }),
      text("icon", 40, "Icon", { default: "stethoscope" }),
      bool("bookable_online", "Bookable online", true),
      bool("new_patients_only", "New patients only", false),
      bool("active", "Offered", true),
      int("position", "Position", { default: 0 }),
    ],
  },
  {
    ref: "clinician_visit_types",
    label: l("Visit a clinician does"),
    labelPlural: l("Visits clinicians do"),
    columns: [id, fk("clinician_id", "clinicians", "Clinician"), fk("visit_type_id", "visit_types", "Visit type")],
  },
  {
    ref: "clinician_hours",
    label: l("Clinician's hours"),
    labelPlural: l("Clinicians' hours"),
    columns: [
      id,
      fk("clinician_id", "clinicians", "Clinician"),
      weekday(),
      hhmm("opens", "Starts", false, "08:30"),
      hhmm("closes", "Finishes", false, "17:30"),
      hhmm("break_start", "Break from", true),
      hhmm("break_end", "Break until", true),
    ],
  },
  {
    ref: "closures",
    label: l("Closure"),
    labelPlural: l("Closures"),
    keyField: "label",
    columns: [
      id,
      clientKey,
      fk("clinician_id", "clinicians", "Who is away (empty: the whole practice)", true),
      date("from_date", "From"),
      date("to_date", "To"),
      text("label", 80, "Label"),
      text("note", 280, "A note for patients", opt),
      bool("active", "Closed", true),
      createdAt,
    ],
  },
  {
    ref: "faqs",
    label: l("Question"),
    labelPlural: l("Questions"),
    keyField: "question",
    columns: [
      id,
      text("question", 200, "Question"),
      text("answer", 1000, "Answer"),
      int("position", "Position", { default: 0 }),
      bool("active", "Shown", true),
    ],
  },
  {
    ref: "patients",
    keep: KEPT_FOR_HEALTH,
    label: l("Patient"),
    labelPlural: l("Patients"),
    keyField: "name",
    columns: [
      id,
      clientKey,
      text("name", 120, "Name", { semantic: "name" }),
      date("born_on", "Date of birth"),
      text("mobile", 32, "Mobile", { rules: { validation: { format: "phone" } } }),
      text("email", 254, "Email", { ...opt, semantic: "email", rules: { validation: { format: "email" } } }),
      text("address", 300, "Address", opt),
      text("emergency_contact", 200, "Someone to ring", opt),
      text("allergies_note", 200, "Allergies", { ...opt, rules: { personal: true } }),
      text("insurer", 80, "Insurer", opt),
      // Printed on a receipt for their insurer: personal, like the address beside it.
      text("policy_ref", 60, "Policy number", { ...opt, rules: { personal: true } }),
      text("language", 16, "Language", opt),
      bool("remind_email", "Remind me by email", true),
      picked("remind_lead_hours", "Remind (hours before)", [12, 24, 48], 24),
      // The box for visit texts, unticked: ticked (on their Reminders page, or by the desk for a yes heard in person),
      // Adminium keeps the yes for the number on file, with the box's words. Texts go only to a yes it holds.
      { ref: "remind_text", type: "bool", default: false, label: l("Remind me by text") },
      // Ticked when they switch texts off: Adminium keeps their no. Unticked again by their next yes.
      { ref: "texts_off", type: "bool", default: false, label: l("Asked to stop texts") },
      choice("status", "Status", { active: "Active", archived: "Archived" }, { default: "active", tones: { active: "pos", archived: "neutral" } }),
      createdAt,
    ],
  },
  {
    ref: "registrations",
    label: l("Registration"),
    labelPlural: l("Registrations"),
    keyField: "name",
    columns: [
      id,
      text("ref", 12, "Reference", { rules: { code: { prefix: "RG-", length: 4 } } }),
      text("name", 120, "Name", { semantic: "name" }),
      date("born_on", "Date of birth"),
      text("mobile", 32, "Mobile", { rules: { validation: { format: "phone" } } }),
      text("email", 254, "Email", { ...opt, semantic: "email", rules: { validation: { format: "email" } } }),
      text("address", 300, "Address", opt),
      text("emergency_contact", 200, "Someone to ring", opt),
      text("language", 16, "Language", opt),
      // The registration's box for texts: ticked, Adminium keeps the yes for the mobile typed on it.
      { ref: "texts_ok", type: "bool", default: false, label: l("Texts") },
      choice(
        "status",
        "Status",
        { new: "To check", rang: "Rang", accepted: "Accepted", declined: "Declined", duplicate: "Already a patient" },
        { default: "new", tones: { new: "accent", rang: "warn", accepted: "pos", declined: "neutral", duplicate: "neutral" } },
      ),
      fk("patient_id", "patients", "Patient", true),
      text("outcome", 200, "Outcome", opt),
      text("note", 280, "Note", opt),
      text("handled_by", 120, "Handled by", { ...opt, rules: { stamp: { set: "user-name", on: { column: "status", values: ["rang", "accepted", "declined", "duplicate"] } } } }),
      at("handled_at", "Handled at", { ...opt, rules: stampNow("status", ["rang", "accepted", "declined", "duplicate"]) }),
      createdAt,
    ],
  },
  {
    ref: "appointments",
    keep: KEPT_FOR_HEALTH,
    label: l("Appointment"),
    labelPlural: l("Appointments"),
    keyField: "ref",
    booking: {
      start: "starts_at",
      minutes: "minutes",
      resource: "clinician_id",
      kind: "visit_type_id",
      countWhere: { column: "status", values: HELD },
      eligible: {
        table: "clinician_visit_types",
        resource: "clinician_id",
        kind: "visit_type_id",
        order: { table: "clinicians", column: "position", active: "active", public: "bookable_online" },
      },
      hours: {
        practice: { table: "opening_hours", weekday: "weekday", open: "open", opens: "opens", closes: "closes", breakStart: "break_start", breakEnd: "break_end" },
        own: { table: "clinician_hours", resource: "clinician_id", weekday: "weekday", opens: "opens", closes: "closes", breakStart: "break_start", breakEnd: "break_end" },
      },
      closures: { table: "closures", from: "from_date", to: "to_date", resource: "clinician_id", active: "active" },
      grid: setting("slot_minutes"),
      windowDays: setting("booking_days"),
      noticeMinutes: setting("min_notice_minutes"),
      cancel: { hours: setting("cancel_hours"), mode: "flag", flag: "late_cancel", when: { column: "status", to: "cancelled" } },
    },
    states: APPOINTMENT_STATES,
    // A seen visit may be reviewed once, by its patient, through the link in their review e-mail: kept by Forms &
    // surveys, about the visit type (never shown on the patients' pages, nor the clinician). How it goes out is the
    // practice's settings' (`publish`): a review is published only while the pages show reviews, and only if its
    // patient said it may be shown (`may_show_review`); without that, it stays private for good. It shows the
    // patient's name cut to "Ava R." only if they chose so (`review_name`), else "A patient".
    review: {
      by: { addOn: "forms" },
      needs: "reviews",
      about: { link: "visit_type_id", name: ["visit_type_id", "name"] },
      when: { path: ["review_ask"], in: [1] },
      person: ["patient_id"],
      shownName: { full: "name" },
      stamp: "reviewed_at",
      publish: {
        mode: setting("reviews_publish"),
        site: setting("reviews_public"),
        mayPublish: ["may_show_review"],
        showAs: { path: ["review_name"], name: ["name"] },
      },
    },
    columns: [
      id,
      text("ref", 12, "Reference", { rules: { code: { prefix: "RH-", length: 4 } } }),
      fk("patient_id", "patients", "Patient", true),
      text("new_name", 120, "First visit: name", opt),
      date("new_born_on", "First visit: date of birth", opt),
      text("new_mobile", 32, "First visit: mobile", { ...opt, rules: { validation: { format: "phone" } } }),
      text("new_email", 254, "First visit: email", { ...opt, rules: { validation: { format: "email" } } }),
      // A first visit's box for texts: ticked, Adminium keeps the yes for the mobile typed beside it.
      { ref: "texts_ok", type: "bool", default: false, label: l("First visit: texts") },
      fk("clinician_id", "clinicians", "Clinician", true),
      fk("visit_type_id", "visit_types", "Visit type"),
      at("starts_at", "Starts", { rules: { venueLocal: true } }),
      int("minutes", "Minutes", { default: 15, rules: { copy: { via: "visit_type_id", from: "minutes", mode: "always" } } }),
      money("fee", "Fee", { ...opt, rules: { copy: { via: "visit_type_id", from: "fee" } } }),
      money("waived", "Written off", {
        ...opt,
        rules: { rollup: { from: "write_offs", via: "appointment_id", sum: "amount", cap: true } },
      }),
      // What the visit's payments still hold: what was taken, less what went back.
      money("paid", "Paid", {
        ...opt,
        rules: {
          rollup: {
            from: "payments",
            via: "appointment_id",
            sum: "kept",
            where: { column: "voided", eq: false },
            balance: { column: "balance", of: "fee", minus: ["waived"] },
            cap: true,
          },
        },
      }),
      money("balance", "Still owing", opt),
      // What went back to the patient, and what the visit holds that was paid online: a visit cancelled
      // after it was paid ahead says what goes back, and the desk sees what is owed.
      money("refunded", "Refunded", { ...opt, rules: { rollup: { from: "payments", via: "appointment_id", sum: "refunded", where: { column: "voided", eq: false } } } }),
      money("paid_online", "Paid online", { ...opt, rules: { rollup: { from: "payments", via: "appointment_id", sum: "kept", where: { column: "method", eq: "online" } } } }),
      text("reason", 240, "What it is for", opt),
      text("desk_note", 280, "Note for the desk", opt),
      // ── the legal texts (Adminium 0.3.86+) ──
      // The version of the practice's legal texts the patient was shown as they booked: the page sends its number with
      // the booking, only where the install's config names this column, and Adminium keeps that version's own id here,
      // stamps when they accepted it, and marks a booking sent with none as assumed. Written by nobody but Adminium; a
      // visit the desk books takes the newest, never accepted.
      { ref: "legal_version", type: "text", nullable: true, maxLength: 30, label: l("Legal texts version"), rules: { personal: false, legalVersion: { acceptedAt: "terms_accepted_at", assumed: "legal_assumed" } } },
      { ref: "terms_accepted_at", type: "timestamptz", nullable: true, label: l("Terms accepted") },
      { ref: "legal_assumed", type: "bool", nullable: true, label: l("Legal texts version assumed") },
      choice("status", "Status", APPOINTMENT_STATUSES, {
        default: "booked",
        tones: { booked: "neutral", checked_in: "info", roomed: "info", with_clinician: "pos", ready: "pos", seen: "neutral", no_show: "danger", cancelled: "neutral" },
      }),
      choice(
        "channel",
        "How it was booked",
        { online: "Online", phone: "Phone", desk: "At the desk", walk_in: "Walk-in", waiting_list: "Waiting list", recall: "Recall" },
        { default: "desk" },
      ),
      at("checked_in_at", "Checked in at", { ...opt, rules: stampNow("status", ["checked_in"]) }),
      at("roomed_at", "Roomed at", { ...opt, rules: stampNow("status", ["roomed"]) }),
      at("seen_at", "Seen at", { ...opt, rules: stampNow("status", ["seen"]) }),
      at("cancelled_at", "Cancelled at", { ...opt, rules: stampNow("status", ["cancelled"]) }),
      bool("late_cancel", "Late cancellation", false),
      choice("cancelled_by", "Cancelled by", { patient: "The patient", desk: "The desk" }, {
        ...opt,
        rules: { stamp: { set: { byOrigin: { public: "patient", staff: "desk" } }, on: { column: "status", values: ["cancelled"] } } },
      }),
      int("recall_weeks", "See again in (weeks)", opt),
      text("language", 16, "Language", opt),
      // Where the receipt of a payment made online goes: the patient's address on file, kept in step.
      text("receipt_email", 254, "Email for receipts", { ...opt, semantic: "email", rules: { validation: { format: "email" }, copy: { via: "patient_id", from: "email", mode: "always" } } }),
      text("booked_by", 120, "Booked by", { ...opt, rules: stampWho }),
      choice(
        "check_status",
        "First visit check",
        { to_check: "To check", rang: "Rang", accepted: "Accepted", linked: "Same person", declined: "Declined" },
        { ...opt, tones: { to_check: "accent", rang: "warn", accepted: "pos", linked: "pos", declined: "neutral" } },
      ),
      clientKey,
      createdAt,
      // ── the review request (plan 91) ──
      // Set as it is made, so a visit from before the update (empty) is never asked for a review.
      at("review_ask_from", "Review request possible from", { ...opt, rules: { personal: false, stamp: { set: "now", on: "create", strict: true } } }),
      // A visit the desk books is asked only when the desk told the patient about the review e-mail, as it booked it.
      bool("told_reviews", "Told about the review e-mail", false),
      // The patient's own box as they book online: "Don't send me a review request after my visit". This visit, whoever
      // books it; and, for a patient on file, their "no" to review requests, kept by Adminium.
      bool("no_review_request", "No review request for this visit", false),
      // 1 when the visit may be asked for a review: what both review e-mails and the review itself wait on.
      { ref: "review_ask", type: "int", nullable: true, label: l("Asked for a review"), rules: { personal: false, formula: REVIEW_ASK } },
      // Written by Adminium when the visit's review is taken: a visit is reviewed once.
      at("reviewed_at", "Reviewed", { ...opt, rules: { personal: false } }),
      // The patient's own: "You may show my review" (unticked: it stays with the team for good), and the name it shows.
      bool("may_show_review", "Patient: you may show my review", false),
      choice("review_name", "Review shown as", { patient: "A patient", name: "Their first name and initial" }, { default: "patient" }),
    ],
  },
  {
    // What a visit used, recorded by the clinician on the visit. A line names
    // an item of Inventory and nothing about it: no name, no batch code, so the
    // practice's own tables hold a link and never a medicine. Nothing leaves
    // the shelf until the visit is seen; taking the visit back puts it all back.
    ref: "appointment_supplies",
    label: l("Supply used"),
    labelPlural: l("Supplies used"),
    // One line per item of a kit, however often the kit is pressed. A line
    // added by hand has no kit, and so never collides.
    unique: [["appointment_id", "kit_id", "item_id"]],
    postings: [
      {
        id: "supplies",
        into: { addOn: "inventory", ledger: "stock", action: "use-item" },
        needs: SUPPLIES,
        via: "appointment_id",
        post: { on: { column: "status", in: ["seen"] } },
        reverse: { on: { column: "status", from: ["seen"], in: APPOINTMENT_STATUS_VALUES.filter((status) => status !== "seen") } },
        // A line marked not used is left out: nothing is taken for it.
        unlessSet: "not_used_at",
        map: { item: "item_id", quantity: "qty", batch: "batch_id", place: "place_id" },
      },
    ],
    columns: [
      id,
      fk("appointment_id", "appointments", "Appointment"),
      stockLink("kit_id", "kits", "Kit"),
      // A line says what was used, always: one with no item could never be handed
      // to Inventory, and would stop its visit being seen the day Inventory is connected.
      { ...stockLink("item_id", "items", "Item"), rules: { addOnLink: { addOn: "inventory", table: "items" }, required: true } },
      { ref: "qty", type: "decimal", scale: 3, default: 1, label: l("Quantity"), rules: { validation: { min: 0.001 } } },
      at("not_used_at", "Marked not used at", opt),
      stockLink("batch_id", "batches", "Batch"),
      // Where a line is taken from is the practice's, not the person's who records it: the
      // server writes the setting on the line. Empty while the setting is, or Inventory is away.
      { ...stockLink("place_id", "places", "Taken from"), rules: { addOnLink: { addOn: "inventory", table: "places" }, default: { from: { table: "settings", column: "supplies_place_id" } } } },
      text("recorded_by", 120, "Recorded by", { ...opt, rules: stampWho }),
      at("recorded_at", "Recorded at", { ...opt, rules: { stamp: { set: "now", on: "create" } } }),
      text("changed_by", 120, "Changed by", { ...opt, rules: { stamp: { set: "user-name", on: { columns: SUPPLY_EDITS } } } }),
      at("changed_at", "Changed at", { ...opt, rules: { stamp: { set: "now", on: { columns: SUPPLY_EDITS } } } }),
      clientKey,
    ],
  },
  {
    ref: "payments",
    keep: KEPT_FOR_TAX,
    label: l("Payment"),
    labelPlural: l("Payments"),
    columns: [
      id,
      fk("appointment_id", "appointments", "Appointment"),
      // Who paid, for what kind of visit and with whom, copied from the visit
      // whenever the payment is written: a receipt reads them one step away,
      // and a document can follow only one link.
      copied("patient_id", "patients", "Patient", "appointment_id"),
      copied("visit_type_id", "visit_types", "Visit type", "appointment_id"),
      copied("clinician_id", "clinicians", "Clinician", "appointment_id"),
      money("amount", "Amount", { rules: { validation: { min: 0.01 } } }),
      // `online`: paid on the pay page, written by Adminium alone, with its reference and the service it went through.
      choice("method", "Method", { card: "Card", cash: "Cash", transfer: "Transfer", online: "Online" }, { default: "card" }),
      text("taken_by", 120, "Taken by", { ...opt, rules: stampWho }),
      at("paid_at", "Paid at", { default: "now" }),
      bool("voided", "Voided", false),
      text("void_reason", 200, "Why it was voided", opt),
      text("voided_by", 120, "Voided by", { ...opt, rules: { stamp: { set: "user-name", on: { column: "voided", values: [true] } } } }),
      text("payment_ref", 64, "Online payment reference", { ...opt, unique: true }),
      text("provider", 40, "Paid through", opt),
      text("currency", 3, "Currency", opt),
      // What went back of it: Adminium writes the whole refunded total of an online payment.
      money("refunded", "Refunded", { default: 0 }),
      money("kept", "Kept", { ...opt, rules: { formula: { sub: ["amount", { coalesce: ["refunded", 0] }] } } }),
      clientKey,
    ],
  },
  {
    ref: "write_offs",
    keep: KEPT_FOR_TAX,
    label: l("Write-off"),
    labelPlural: l("Write-offs"),
    columns: [
      id,
      fk("appointment_id", "appointments", "Appointment"),
      money("amount", "Amount", { rules: { validation: { min: 0.01 } } }),
      text("reason", 200, "Reason"),
      text("written_by", 120, "Written off by", { ...opt, rules: stampWho }),
      at("written_at", "Written off at", { default: "now" }),
      clientKey,
    ],
  },
  {
    ref: "check_notes",
    keep: KEPT_FOR_HEALTH,
    label: l("Note"),
    labelPlural: l("Notes"),
    columns: [
      id,
      fk("registration_id", "registrations", "Registration", true),
      fk("appointment_id", "appointments", "Appointment", true),
      text("note", 280, "Note"),
      text("written_by", 120, "Written by", { ...opt, rules: stampWho }),
      clientKey,
      createdAt,
    ],
  },
  {
    ref: "recalls",
    keep: KEPT_FOR_HEALTH,
    label: l("Recall"),
    labelPlural: l("Recalls"),
    columns: [
      id,
      fk("patient_id", "patients", "Patient"),
      fk("from_appointment_id", "appointments", "From the visit", true),
      fk("visit_type_id", "visit_types", "Visit type", true),
      // Required: the recall email names who asked to see them again.
      fk("clinician_id", "clinicians", "Clinician"),
      clientKey,
      int("weeks", "See again in (weeks)"),
      date("due_on", "Due on"),
      choice(
        "status",
        "Status",
        { due: "Due", noted: "Note queued", booked: "Booked", not_needed: "Not needed" },
        { default: "due", tones: { due: "warn", noted: "info", booked: "pos", not_needed: "neutral" } },
      ),
      text("reason", 120, "What for", opt),
      text("dismiss_reason", 120, "Why it is not needed", opt),
      fk("booked_appointment_id", "appointments", "Booked visit", true),
      createdAt,
    ],
  },
  {
    ref: "waiting_list",
    label: l("Waiting-list entry"),
    labelPlural: l("Waiting list"),
    columns: [
      id,
      fk("patient_id", "patients", "Patient"),
      fk("visit_type_id", "visit_types", "Visit type"),
      fk("clinician_id", "clinicians", "Clinician (empty: anyone)", true),
      choice("part_of_day", "Part of the day", { any: "Any time", mornings: "Mornings", afternoons: "Afternoons" }, { default: "any" }),
      choice("status", "Status", { waiting: "Waiting", booked: "Booked", removed: "Taken off" }, { default: "waiting", tones: { waiting: "warn", booked: "pos", removed: "neutral" } }),
      choice("channel", "Joined", { online: "Online", desk: "At the desk" }, { default: "desk" }),
      fk("booked_appointment_id", "appointments", "Booked visit", true),
      text("note", 280, "Note", opt),
      createdAt,
    ],
  },
  {
    ref: "messages",
    label: l("Message"),
    labelPlural: l("Messages"),
    columns: [
      id,
      choice("kind", "Kind", {
        confirmation: "Confirmation",
        reminder: "Reminder",
        missed: "Missed visit",
        recall: "Recall",
        cancelled: "Closure",
        receipt: "Receipt",
        paid_ahead: "Paid ahead",
        balance: "Still to pay",
        reminder_text: "Reminder text",
        missed_text: "Missed visit text",
        review_request: "Review request",
        review_reminder: "Review reminder",
      }),
      fk("patient_id", "patients", "Patient", true),
      fk("appointment_id", "appointments", "Appointment", true),
      fk("recall_id", "recalls", "Recall", true),
      fk("closure_id", "closures", "Closure", true),
      // A receipt emailed for a payment carries that payment's receipt.
      fk("payment_id", "payments", "Payment", true),
      text("to_address", 254, "Sent to", opt),
      text("language", 16, "Language", opt),
      choice(
        "status",
        "Status",
        { queued: "Waiting to go", sent: "Sent", failed: "Couldn't send", skipped: "Not sent" },
        { default: "queued", tones: { queued: "info", sent: "pos", failed: "danger", skipped: "neutral" } },
      ),
      text("error", 300, "Why", opt),
      // A text row's outcome as Adminium's code (`no-consent`, `stopped`, `not-set-up` …), beside the sentence in `error`.
      text("text_reason", 40, "Text outcome", opt),
      at("due_at", "Due at", opt),
      at("sent_at", "Sent at", opt),
      text("created_by", 120, "Queued by", { ...opt, rules: stampWho }),
      clientKey,
      createdAt,
      // Which time a visit was seen a review e-mail went for (Adminium's digest): seen again after it was taken back,
      // the visit is asked again (plan 91).
      text("repeat_key", 64, "Resend key", opt),
    ],
  },
  {
    ref: "day_closes",
    label: l("Day close"),
    labelPlural: l("Day closes"),
    keyField: "day",
    columns: [
      id,
      date("day", "Day", { unique: true }),
      int("no_shows_marked", "No-shows marked", { default: 0 }),
      money("cash_expected", "Cash taken", { default: 0 }),
      money("cash_counted", "Cash counted", opt),
      text("note", 500, "A note for tomorrow", opt),
      text("closed_by", 120, "Closed by", { ...opt, rules: stampWho }),
      at("closed_at", "Closed at", { default: "now" }),
    ],
  },
];
