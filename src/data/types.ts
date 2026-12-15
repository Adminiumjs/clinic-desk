/**
 * The practice's data, as the desk and the patients' pages hold it.
 *
 * Each row is a row of one of the app's tables, in the table's own column
 * names, so the store, the data sources and the server all say the same
 * thing: `starts_at`, not a translation of it. Three conventions hold
 * everywhere:
 *
 *   - keys are numbers (the tables number their own rows);
 *   - an INSTANT is an ISO string in UTC (`2026-07-28T08:15:00.000Z`) and a
 *     person reads it on the practice's clock (`lib/clock.ts`);
 *   - a CALENDAR DAY is `YYYY-MM-DD` on the practice's calendar, never an
 *     instant: a closure "on Friday" is Friday wherever the reader is.
 *
 * Money is a number in the practice's currency. There is no clinical record
 * here on purpose: a visit carries one line saying what it is for and a note
 * for the desk, and allergies are the one clinical-adjacent fact a front desk
 * keeps.
 */

export type Id = number;
/** An instant, as an ISO string in UTC. */
export type Instant = string;
/** A calendar day on the practice's calendar, `YYYY-MM-DD`. */
export type Day = string;
/** A wall time on the practice's clock, `HH:MM`. */
export type Hhmm = string;

export type Weekday = "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun";
export const WEEKDAYS: readonly Weekday[] = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];

// ── reference data ──────────────────────────────────────────────────────────

export interface Settings {
  id: Id;
  /** The practice's own name, letters, address and phone: "" on a new install until the owner types them (`rows.ts`). */
  practice_name: string;
  mark: string;
  address: string;
  phone: string;
  email: string | null;
  intro: string | null;
  directions: string | null;
  map_link: string | null;
  entrance_photo: string | null;
  pay_note: string | null;
  insurer_note: string | null;
  privacy_link: string | null;
  logo: string | null;
  tagline: string | null;
  accent: string | null;
  accent_dark: string | null;
  /** The look the patients' pages wear (tokens only); null or `rowan`: the practice's own. */
  look: "rowan" | "editorial" | "clear" | null;
  /** Whether the practice treats consumers from the EU (the owner's yes or no; unsaid by default). */
  sells_eu: boolean | null;
  /** Adminium's answer from it: 1 while the EU's consumer parts show, empty while they do not. */
  eu_on: number | null;
  currency: string;
  language: string;
  slot_minutes: number;
  booking_days: number;
  min_notice_minutes: number;
  new_patients_online: boolean;
  online_booking_on: boolean;
  no_show_minutes: number;
  cancel_hours: number;
  reminders_on: boolean;
  default_lead_hours: number;
  kiosk_on: boolean;
  /** Once the practice takes payments online: a patient on file may pay as they book. */
  pay_ahead: boolean;
  /** How long a time is held while its patient pays as they book, in minutes. */
  pay_hold_minutes: number;
  /** A visit paid ahead and cancelled in time is refunded by itself; off, the desk sees "Refund owed". */
  auto_refund: boolean;
  /** The place in Inventory a visit's supplies come off; null for Inventory's own default place. */
  supplies_place_id: Id | null;
  /** Whether the practice sends visit texts (to patients who ticked the box). */
  texts_on: boolean;
  /** What a text calls the practice: its own name, or a plain one for a practice whose name says what it treats. */
  text_name: string | null;
  /**
   * Whether the practice asks patients how their visit was (plan 91): the review e-mails, the line and the box beside
   * the booking button. Absent on an install from before them: off.
   */
  reviews_on?: boolean;
  /** The practice's own page on a review site, offered after a review is sent; empty for none. */
  review_link?: string | null;
  /** How a new review goes out: each checked first, published at once with flagged ones held, or published at once. */
  reviews_publish?: ReviewsPublish;
  /** Whether the practice's pages show its published reviews (only after a manager read the warning). */
  reviews_public?: boolean;
  /** The manager ticked the warning about showing patients' reviews; who and when, Adminium's. Staff only. */
  reviews_warning_ok?: boolean;
  reviews_warned_at?: Instant | null;
  reviews_warned_by?: string | null;
  /** The Reviews screen's one-time note on how reviews go out was answered (a new install never shows it). Staff only. */
  reviews_mode_noted?: boolean;
}

/** How a new review goes out (Adminium's three modes). */
export type ReviewsPublish = "check" | "hold" | "open";

export interface OpeningHours {
  id: Id;
  weekday: Weekday;
  open: boolean;
  opens: Hhmm;
  closes: Hhmm;
  break_start: Hhmm | null;
  break_end: Hhmm | null;
}

export interface Clinician {
  id: Id;
  name: string;
  short_name: string;
  role_label: string;
  color: string;
  photo: string | null;
  bio: string | null;
  bookable_online: boolean;
  active: boolean;
  position: number;
  staff_email: string | null;
}

export interface VisitType {
  id: Id;
  name: string;
  short_name: string;
  minutes: number;
  fee: number;
  color: string;
  icon: string;
  bookable_online: boolean;
  new_patients_only: boolean;
  active: boolean;
  position: number;
}

export interface ClinicianVisitType {
  id: Id;
  clinician_id: Id;
  visit_type_id: Id;
}

export interface ClinicianHours {
  id: Id;
  clinician_id: Id;
  weekday: Weekday;
  opens: Hhmm;
  closes: Hhmm;
  break_start: Hhmm | null;
  break_end: Hhmm | null;
}

export interface Closure {
  id: Id;
  client_key: string | null;
  /** Null: the whole practice is shut. */
  clinician_id: Id | null;
  from_date: Day;
  to_date: Day;
  label: string;
  /** What the patients read ("The practice is closed for staff training that day."). */
  note: string | null;
  active: boolean;
  created_at: Instant | null;
}

export interface Faq {
  id: Id;
  question: string;
  answer: string;
  position: number;
  active: boolean;
}

// ── people and work ─────────────────────────────────────────────────────────

export interface Patient {
  id: Id;
  client_key: string | null;
  name: string;
  born_on: Day;
  mobile: string;
  email: string | null;
  address: string | null;
  emergency_contact: string | null;
  allergies_note: string | null;
  insurer: string | null;
  policy_ref: string | null;
  language: string | null;
  remind_email: boolean;
  remind_lead_hours: number;
  /** The box for texts on their row: ticking it is a yes Adminium keeps; the standing itself is Adminium's. */
  remind_text: boolean;
  /** The box that means "no": ticked when they switch texts off. */
  texts_off: boolean;
  status: "active" | "archived";
  created_at: Instant | null;
}

export type RegistrationStatus = "new" | "rang" | "accepted" | "declined" | "duplicate";

export interface Registration {
  id: Id;
  ref: string;
  name: string;
  born_on: Day;
  mobile: string;
  email: string | null;
  address: string | null;
  emergency_contact: string | null;
  language: string | null;
  /** Whether the box for texts was ticked as they registered. */
  texts_ok: boolean;
  status: RegistrationStatus;
  patient_id: Id | null;
  outcome: string | null;
  note: string | null;
  handled_by: string | null;
  handled_at: Instant | null;
  created_at: Instant | null;
}

export type AppointmentStatus =
  /** Booked online and being paid for as it is booked: its time is held, and the desk does not see it. */
  | "paying"
  | "booked"
  | "checked_in"
  | "roomed"
  | "with_clinician"
  | "ready"
  | "seen"
  | "no_show"
  | "cancelled"
  /** Never paid for in time: its time went back, and nothing was taken. */
  | "lapsed";

/** The four statuses of someone in the building, in the order they move. */
export const IN_THE_BUILDING: readonly AppointmentStatus[] = ["checked_in", "roomed", "with_clinician", "ready"];
/** The statuses that hold a clinician's time on the desk's screens. */
export const COUNTED: readonly AppointmentStatus[] = ["booked", "checked_in", "roomed", "with_clinician", "ready", "seen"];
/** What the booking rule counts against a time (the server's counts the same): those, and a time held while its patient pays. */
export const HELD: readonly AppointmentStatus[] = ["paying", ...COUNTED];
/** A visit not yet booked, or never: one the desk's screens leave out. */
export const NOT_YET: readonly AppointmentStatus[] = ["paying", "lapsed"];

export type Channel = "online" | "phone" | "desk" | "walk_in" | "waiting_list" | "recall";
export type CheckStatus = "to_check" | "rang" | "accepted" | "linked" | "declined";

export interface Appointment {
  id: Id;
  ref: string;
  patient_id: Id | null;
  /** A first visit's details, until the desk accepts it or links it to a patient. */
  new_name: string | null;
  new_born_on: Day | null;
  new_mobile: string | null;
  new_email: string | null;
  /** A first visit's box for texts, ticked. */
  texts_ok: boolean;
  clinician_id: Id | null;
  visit_type_id: Id;
  starts_at: Instant;
  minutes: number;
  fee: number | null;
  waived: number;
  paid: number;
  balance: number;
  /** What went back to the patient of what was paid. */
  refunded: number;
  /** What the visit holds that was paid online (less what went back). */
  paid_online: number;
  reason: string | null;
  desk_note: string | null;
  /** The version of the legal texts the patient was shown as they booked (Adminium's), when accepted, and whether assumed. */
  legal_version: string | null;
  terms_accepted_at: Instant | null;
  legal_assumed: boolean | null;
  status: AppointmentStatus;
  channel: Channel;
  checked_in_at: Instant | null;
  roomed_at: Instant | null;
  seen_at: Instant | null;
  cancelled_at: Instant | null;
  late_cancel: boolean;
  cancelled_by: "patient" | "desk" | null;
  recall_weeks: number | null;
  language: string | null;
  booked_by: string | null;
  /** Null: not a first visit booked online. */
  check_status: CheckStatus | null;
  client_key: string | null;
  created_at: Instant | null;
  // ── the review request (plan 91): absent on a visit read from an install from before it ──
  /** The desk told the patient about the review e-mail as it booked the visit. */
  told_reviews?: boolean;
  /** The patient's own "Don't send me a review request after my visit". */
  no_review_request?: boolean;
  /** 1 when the visit may be asked for a review (Adminium's formula). */
  review_ask?: number | null;
  /** When the visit's review was taken. */
  reviewed_at?: Instant | null;
  /** The patient's own "You may show my review", and the name it shows ("A patient" unless they chose theirs). */
  may_show_review?: boolean;
  review_name?: "patient" | "name";
}

/**
 * One thing a visit used: a link to an item of Inventory, how many, and — for
 * an item kept in batches — which batch, once the clinician has confirmed it.
 * It carries no name of anything: the practice's own tables hold a link, never
 * a medicine. Nothing leaves the shelf for it until the visit is seen.
 */
export interface SupplyLine {
  id: Id;
  appointment_id: Id;
  /** The kit it was added with; null for a line added by hand. */
  kit_id: Id | null;
  item_id: Id | null;
  qty: number;
  /** Set when the clinician marked it not used: the line stays, and nothing is taken for it. */
  not_used_at: Instant | null;
  /** The batch the clinician confirmed; null reads "batch not known". */
  batch_id: Id | null;
  place_id: Id | null;
  recorded_by: string | null;
  recorded_at: Instant | null;
  changed_by: string | null;
  changed_at: Instant | null;
  client_key: string | null;
}

/** `online`: paid on the pay page, written by Adminium alone. */
export type PayMethod = "card" | "cash" | "transfer" | "online";

export interface Payment {
  id: Id;
  appointment_id: Id;
  /** Copied from the visit by the server whenever the payment is written; null on a payment older than the copy. */
  patient_id: Id | null;
  /** Copied from the visit, like `patient_id`. */
  visit_type_id: Id | null;
  /** Copied from the visit, like `patient_id`. */
  clinician_id: Id | null;
  amount: number;
  method: PayMethod;
  taken_by: string | null;
  paid_at: Instant;
  voided: boolean;
  void_reason: string | null;
  voided_by: string | null;
  /** An online payment's reference (Adminium's own); null on one taken at the desk. */
  payment_ref: string | null;
  /** The service an online payment went through ("Stripe", "PayPal"), as Adminium names it. */
  provider: string | null;
  currency: string | null;
  /** What went back of it. */
  refunded: number;
  /** What it keeps: the amount less what went back. */
  kept: number;
  client_key: string | null;
}

export interface WriteOff {
  id: Id;
  appointment_id: Id;
  amount: number;
  reason: string;
  written_by: string | null;
  written_at: Instant;
  client_key: string | null;
}

export interface CheckNote {
  id: Id;
  registration_id: Id | null;
  appointment_id: Id | null;
  note: string;
  written_by: string | null;
  client_key: string | null;
  created_at: Instant | null;
}

export type RecallStatus = "due" | "noted" | "booked" | "not_needed";

export interface Recall {
  id: Id;
  patient_id: Id;
  from_appointment_id: Id | null;
  visit_type_id: Id | null;
  clinician_id: Id;
  client_key: string | null;
  weeks: number;
  due_on: Day;
  status: RecallStatus;
  reason: string | null;
  dismiss_reason: string | null;
  booked_appointment_id: Id | null;
  created_at: Instant | null;
}

export type PartOfDay = "any" | "mornings" | "afternoons";

export interface WaitingEntry {
  id: Id;
  patient_id: Id;
  visit_type_id: Id;
  clinician_id: Id | null;
  part_of_day: PartOfDay;
  status: "waiting" | "booked" | "removed";
  channel: "online" | "desk";
  booked_appointment_id: Id | null;
  note: string | null;
  created_at: Instant | null;
}

export type MessageKind = "confirmation" | "reminder" | "missed" | "recall" | "cancelled" | "receipt" | "paid_ahead" | "balance" | "reminder_text" | "missed_text";
/** The kinds that go as a text to the patient's mobile; every other kind is an email. */
export const TEXT_KINDS: readonly MessageKind[] = ["reminder_text", "missed_text"];
export const isTextKind = (kind: MessageKind): boolean => TEXT_KINDS.includes(kind);
export type MessageStatus = "queued" | "sent" | "failed" | "skipped";

export interface Message {
  id: Id;
  kind: MessageKind;
  patient_id: Id | null;
  appointment_id: Id | null;
  recall_id: Id | null;
  closure_id: Id | null;
  /** The payment a receipt is for. */
  payment_id: Id | null;
  to_address: string | null;
  language: string | null;
  status: MessageStatus;
  error: string | null;
  /** A text row's outcome as Adminium's code (`no-consent`, `stopped`, `not-set-up` …); null for an email. */
  text_reason: string | null;
  due_at: Instant | null;
  sent_at: Instant | null;
  created_by: string | null;
  client_key: string | null;
  created_at: Instant | null;
}

export interface DayClose {
  id: Id;
  day: Day;
  no_shows_marked: number;
  cash_expected: number;
  cash_counted: number | null;
  note: string | null;
  closed_by: string | null;
  closed_at: Instant;
}

/** Every table, by its short name, with the row it holds. */
export interface Tables {
  settings: Settings;
  opening_hours: OpeningHours;
  clinicians: Clinician;
  visit_types: VisitType;
  clinician_visit_types: ClinicianVisitType;
  clinician_hours: ClinicianHours;
  closures: Closure;
  faqs: Faq;
  patients: Patient;
  registrations: Registration;
  appointments: Appointment;
  appointment_supplies: SupplyLine;
  payments: Payment;
  write_offs: WriteOff;
  check_notes: CheckNote;
  recalls: Recall;
  waiting_list: WaitingEntry;
  messages: Message;
  day_closes: DayClose;
}
export type TableRef = keyof Tables;

// ── screens ─────────────────────────────────────────────────────────────────

/**
 * Every screen, by the id the URL, the sidebar and the demo card use.
 *
 * `app/App.tsx` maps each to its component, so a view added here is a compile
 * error until a screen exists for it — that is what keeps every link, nav row
 * and card chip landing somewhere real.
 */
export type PatientView = "find" | "details" | "confirm" | "visits" | "team" | "findus" | "prices" | "sooner" | "prefs" | "register" | "faq" | "notfound" | "legal" | "gated" | "review" | "practicereviews";
export type DeskView =
  | "daysheet"
  | "waiting"
  | "patients"
  | "registrations"
  | "week"
  | "waitlist"
  | "accounts"
  | "recalls"
  | "hours"
  | "outbox"
  | "endofday"
  | "settings"
  | "look"
  | "reviews"
  | "kiosk"
  | "notfound";
export type View = PatientView | DeskView;

export type Persona = "patient" | "clinic";

/** The desk's roles, by the manifest's keys; `null` when the person holds none of them (an administrator). */
export type DeskRole = "reception" | "clinician" | "manager" | "kiosk";
