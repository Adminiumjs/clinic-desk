/**
 * The eight emails the practice sends through its outbox, in the eight
 * languages the app ships.
 *
 * Each email's words are a small table of sentences (`…Words`), and the
 * layout that holds them is written once below, so a translation is only the
 * words — nobody re-builds a block list per language, and no language can
 * lose a block the others have.
 *
 * `{{…}}` are the outbox's variables, filled by Adminium when it sends:
 * `appointment.*` the visit, `clinician.*` and `visit_type.*` one step from
 * it, `recall.*` and `closure.*` their rows, `practice.*` the settings row,
 * `recipient.first_name` the patient (or the name a first visit gave),
 * `manage_url` / `booking_url` the patients' pages. A time reads in the
 * patient's own language on the practice's clock (`.date`, `.time`,
 * `.day_month`, `.relative_day`, a visit's `time_range`); money in the
 * practice's currency.
 *
 * A sentence that holds nothing but an optional value (a visit's reason, a
 * closure's note) sits alone in its own block: when the value is empty the
 * block is left out, rather than printing an empty label.
 *
 * No "Add to calendar" button: mail cannot build the calendar file, and the
 * confirmation page has one. One palette: the renderer draws one.
 */
import { LEGAL_EMAIL_WORDS } from "@adminiumjs/legal-kit";
import type { Tag } from "./labels.ts";
import { EMAIL_TRANSLATIONS } from "./email-words.ts";

export interface ConfirmationWords {
  name: string;
  subject: string;
  preheader: string;
  heading: string;
  lead: string;
  reference: string;
  clinician: string;
  date: string;
  time: string;
  whatFor: string;
  where: string;
  manage: string;
  cancel: string;
  fee: string;
  /** The version of the practice's legal texts the booking was placed under (Adminium 0.3.86+): sent only with one. */
  legalVersion: string;
  footer: string;
}
export interface ReminderWords {
  name: string;
  subject: string;
  preheader: string;
  heading: string;
  clinician: string;
  reference: string;
  address: string;
  ask: string;
  cancelOnline: string;
  toMove: string;
  late: string;
  footer: string;
}
export interface MissedWords {
  name: string;
  subject: string;
  heading: string;
  lead: string;
  findTime: string;
  footer: string;
}
export interface RecallWords {
  name: string;
  subject: string;
  heading: string;
  lead: string;
  findTime: string;
  footer: string;
}
export interface CancelledWords {
  name: string;
  subject: string;
  preheader: string;
  heading: string;
  lead: string;
  date: string;
  time: string;
  clinician: string;
  findTime: string;
  ring: string;
  footer: string;
}

export interface ReceiptWords {
  name: string;
  subject: string;
  preheader: string;
  heading: string;
  lead: string;
  paid: string;
  visit: string;
  date: string;
  clinician: string;
  reference: string;
  ask: string;
  footer: string;
}

/** The confirmation of a visit paid for as it was booked: the confirmation's words, its fee line said as paid. */
export interface PaidAheadWords {
  name: string;
  paid: string;
}

/** What a seen visit still owes, with the link to pay it online. */
export interface BalanceWords {
  name: string;
  subject: string;
  preheader: string;
  heading: string;
  line: string;
  pay: string;
  where: string;
  footer: string;
}

/**
 * The two review e-mails (plan 91): "How was your visit?" and its one reminder. Strict on what they say: the day of
 * the visit and nothing of the care (no visit type, no clinician, no reason), and the promise that only the practice
 * reads a review unless its patient ticks the box that says it may be shown.
 */
export interface ReviewWords {
  requestName: string;
  reminderName: string;
  subject: string;
  reminderSubject: string;
  preheader: string;
  reminderPreheader: string;
  heading: string;
  /** The request's words; the reminder's are `again`. */
  intro: string;
  again: string;
  /** "Tap a star to open the review page." */
  starsHint: string;
  button: string;
  /** Who reads a review: only the practice's team, unless the patient ticks that it may be shown. */
  private: string;
  /** Adminium's stop link, and the line under it. */
  stop: string;
  stopNote: string;
  /** In their place where no stop link could be made: a way to say no all the same. */
  noStop: string;
  /** The practice's name, postal address and phone, and why the e-mail came. */
  footer: string;
}

export interface EmailWords {
  confirmation: ConfirmationWords;
  paidAhead: PaidAheadWords;
  balance: BalanceWords;
  reminder: ReminderWords;
  missed: MissedWords;
  recall: RecallWords;
  cancelled: CancelledWords;
  receipt: ReceiptWords;
  review: ReviewWords;
}

/** The practice's name, address and phone: the foot of every email. */
const FOOT = "{{practice.practice_name}} · {{practice.address}} · {{practice.phone}}";

export const EMAIL_EN: EmailWords = {
  confirmation: {
    name: "Visit confirmation",
    subject: "You’re booked in at {{appName}}",
    preheader: "{{appointment.starts_at.date}} · {{appointment.starts_at.time}} with {{clinician.short_name}} · {{appointment.ref}}",
    heading: "You’re booked in, {{recipient.first_name}}",
    lead: "We’ve held {{appointment.minutes}} minutes with {{clinician.short_name}}. Come to the desk a few minutes early and we’ll take it from there.",
    reference: "Reference",
    clinician: "Clinician: {{clinician.name}} · {{clinician.role_label}}",
    date: "Date: {{appointment.starts_at.date}}",
    time: "Time: {{appointment.time_range}} ({{appointment.minutes}} min)",
    whatFor: "What for: {{visit_type.name}}",
    where: "Where: {{practice.address}}",
    manage: "See my visits",
    cancel: "No charge to change or cancel until {{practice.cancel_hours}} hours before.",
    fee: "{{appointment.fee}} is payable at the desk.",
    legalVersion: "The legal texts that apply to this booking are version {{appointment.legal.version}}.",
    footer: FOOT,
  },
  paidAhead: {
    name: "Visit confirmation, paid ahead",
    paid: "Paid ahead · {{appointment.paid}}. Your receipt comes in its own email.",
  },
  balance: {
    name: "Still to pay",
    subject: "Your visit on {{appointment.starts_at.date}}",
    preheader: "{{appointment.balance}} still to pay · {{appointment.ref}}",
    heading: "{{appointment.balance}} still to pay",
    line: "From your visit with {{clinician.name}} on {{appointment.starts_at.date}} ({{visit_type.name}}).",
    pay: "Pay {{appointment.balance}} online",
    where: "You’ll pay on a secure payment page.",
    footer: FOOT,
  },
  reminder: {
    name: "Visit reminder",
    subject: "See you {{appointment.starts_at.relative_day}} at {{appointment.starts_at.time}}",
    preheader: "{{clinician.short_name}} · {{appointment.ref}} · {{practice.address}}",
    heading: "See you {{appointment.starts_at.relative_day}} at {{appointment.starts_at.time}}",
    clinician: "Clinician: {{clinician.name}} · {{clinician.role_label}}",
    reference: "Reference: {{appointment.ref}}",
    address: "Address: {{practice.address}}",
    ask: "Can’t make it?",
    cancelOnline: "Cancel it online",
    toMove: "To move it, ring the desk on {{practice.phone}}.",
    late: "Running late? Ring the desk on {{practice.phone}}.",
    footer: FOOT,
  },
  missed: {
    name: "Missed visit",
    subject: "We missed you {{appointment.starts_at.relative_day}}",
    heading: "We missed you {{appointment.starts_at.relative_day}}",
    lead: "Your {{appointment.starts_at.time}} with {{clinician.short_name}}. Ring the desk on {{practice.phone}} and we’ll find another time.",
    findTime: "Find a time",
    footer: FOOT,
  },
  recall: {
    name: "Recall",
    subject: "Time for your check-up",
    heading: "Time for your check-up",
    lead: "{{recall.clinician.short_name}} asked to see you again around {{recall.due_on.day_month}}. Find a time online or ring the desk.",
    findTime: "Find a time",
    footer: FOOT,
  },
  cancelled: {
    name: "Visit cancelled (closure)",
    subject: "We’ve had to cancel your visit",
    preheader: "{{appointment.starts_at.date}} · {{appointment.starts_at.time}} with {{clinician.short_name}}",
    heading: "We’ve had to cancel your visit",
    lead: "We’re sorry — the practice can’t see you at this time after all.",
    date: "Date: {{appointment.starts_at.date}}",
    time: "Time: {{appointment.time_range}} ({{appointment.minutes}} min)",
    clinician: "Clinician: {{clinician.name}} · {{clinician.role_label}}",
    findTime: "Find a new time",
    ring: "Ring the desk on {{practice.phone}}.",
    footer: FOOT,
  },
  receipt: {
    name: "Receipt for an insurer",
    subject: "Your receipt from {{appName}}",
    preheader: "{{payment.amount}} · {{appointment.starts_at.date}} · {{appointment.ref}}",
    heading: "Your receipt, {{recipient.first_name}}",
    lead: "Here is the receipt for your visit, attached to this email. Send it to your insurer with your claim.",
    paid: "Paid",
    visit: "Visit: {{visit_type.name}}",
    date: "Date: {{appointment.starts_at.date}}",
    clinician: "Clinician: {{clinician.name}} · {{clinician.role_label}}",
    reference: "Reference: {{appointment.ref}}",
    ask: "A question about it? Ring the desk on {{practice.phone}}.",
    footer: FOOT,
  },
  review: {
    requestName: "Review request",
    reminderName: "Review reminder",
    subject: "How was your visit to {{appName}}?",
    reminderSubject: "One last question about your visit to {{appName}}",
    preheader: "Tap a star and tell us how it was.",
    reminderPreheader: "Just this once more, then we won’t ask about this visit again.",
    heading: "How was your visit, {{recipient.first_name}}?",
    intro: "You came to see us on {{appointment.starts_at.date}}. Tell us how it went: it takes a minute.",
    again: "Just this once more, then we won’t ask about this visit again.",
    starsHint: "Tap a star to open the review page.",
    button: "Write a review",
    private: "Only our team reads your review, unless you tick the box that says we may show it on our website.",
    stop: "Stop review requests",
    stopNote: "One click. You don’t need to sign in.",
    noStop: "Don’t want these? Write to {{practice.email}} and we won’t ask again.",
    footer: `${FOOT}. You’re getting this because you visited us. We ask once, with one reminder.`,
  },
};

/**
 * A block of an email; `showWhen` sends it only while that value is there (a pay link), and a text block sends its
 * `otherwise` words in its place while it is not.
 */
type Block = { block: string; id: string; data: Record<string, unknown>; showWhen?: { var: string }; otherwise?: string };
const heading = (text: string): Block => ({ block: "email.heading", id: "heading", data: { text } });
const para = (id: string, ...paras: string[]): Block => ({ block: "email.text", id, data: { paras } });
const list = (id: string, items: string[]): Block => ({ block: "email.list", id, data: { items } });
const button = (id: string, label: string, url: string): Block => ({ block: "email.button", id, data: { label, url } });

interface Content {
  subject: string;
  preheader?: string;
  blocks: Block[];
  footer: string;
}

/**
 * What a booking's confirmation carries below it, for a booking placed under a version of the practice's legal texts
 * (each block sent only with one: a visit booked before the practice kept its texts with Adminium gets none): the
 * kit's line that this mail confirms the contract and is worth keeping (a treatment contract carries no right of
 * withdrawal), the terms of that version (left out while there are none), and which version it was. Every copy of
 * the template must carry them (`mustCarry`): an edited copy that drops one gets the app's own back.
 */
const LEGAL_BLOCKS = ["keep-it", "terms-title", "terms", "legal-version"];
function legalBlocks(w: ConfirmationWords, tag: Tag): Block[] {
  const kit = LEGAL_EMAIL_WORDS[tag as keyof typeof LEGAL_EMAIL_WORDS];
  const version = { var: "appointment.legal.version" };
  const terms = { var: "appointment.legal.terms" };
  return [
    { block: "email.text", id: "keep-it", data: { paras: [kit.keepItNoWithdrawal] }, showWhen: version },
    { block: "email.heading", id: "terms-title", data: { text: kit.termsTitle, level: 2 }, showWhen: terms },
    { block: "email.text", id: "terms", data: { paras: ["{{appointment.legal.terms}}"] }, showWhen: terms },
    { block: "email.text", id: "legal-version", data: { paras: [w.legalVersion] }, showWhen: version },
  ];
}

function confirmation(w: ConfirmationWords, tag: Tag, fee: string = w.fee): Content {
  return {
    subject: w.subject,
    preheader: w.preheader,
    blocks: [
      heading(w.heading),
      para("lead", w.lead),
      { block: "email.box", id: "reference", data: { label: w.reference, value: "{{appointment.ref}}" } },
      list("details", [w.clinician, w.date, w.time, w.whatFor, w.where]),
      // The patient's own words for the visit, when they gave any.
      { block: "email.quote", id: "reason", data: { text: "{{appointment.reason}}" } },
      button("manage", w.manage, "{{manage_url}}"),
      para("notes", w.cancel, fee),
      ...legalBlocks(w, tag),
    ],
    footer: w.footer,
  };
}

/** The same confirmation, for a visit the patient paid for as they booked: the fee is said as paid. */
function paidAhead(w: EmailWords, tag: Tag): Content {
  return confirmation(w.confirmation, tag, w.paidAhead.paid);
}

/**
 * What a seen visit still owes. The button is the visit's own pay link, which
 * Adminium fills only while the visit can be paid online: without one the
 * button and its line are left out, never sent dead.
 */
function balance(w: BalanceWords): Content {
  return {
    subject: w.subject,
    preheader: w.preheader,
    blocks: [
      heading(w.heading),
      para("line", w.line),
      { ...button("pay", w.pay, "{{pay_url}}"), showWhen: { var: "pay_url" } },
      { ...para("where", w.where), showWhen: { var: "pay_url" } },
    ],
    footer: w.footer,
  };
}

function reminder(w: ReminderWords): Content {
  return {
    subject: w.subject,
    preheader: w.preheader,
    blocks: [
      heading(w.heading),
      list("details", [w.clinician, w.reference, w.address]),
      para("ask", w.ask),
      button("cancel", w.cancelOnline, "{{manage_url}}"),
      para("notes", w.toMove, w.late),
    ],
    footer: w.footer,
  };
}

function missed(w: MissedWords): Content {
  return {
    subject: w.subject,
    blocks: [heading(w.heading), para("lead", w.lead), button("find", w.findTime, "{{booking_url}}")],
    footer: w.footer,
  };
}

function recall(w: RecallWords): Content {
  return {
    subject: w.subject,
    blocks: [heading(w.heading), para("lead", w.lead), button("find", w.findTime, "{{booking_url}}")],
    footer: w.footer,
  };
}

function cancelled(w: CancelledWords): Content {
  return {
    subject: w.subject,
    preheader: w.preheader,
    blocks: [
      heading(w.heading),
      para("lead", w.lead),
      list("details", [w.date, w.time, w.clinician]),
      // The closure's note for patients ("The practice is closed for staff training that day.").
      para("reason", "{{closure.note}}"),
      button("find", w.findTime, "{{booking_url}}"),
      para("ring", w.ring),
    ],
    footer: w.footer,
  };
}

/**
 * The receipt of one payment, for the patient's insurer. The receipt itself is
 * the attachment (`attach` below); the email says what it is for. The visit is
 * named by its kind, never by the reason typed for it.
 */
function receipt(w: ReceiptWords): Content {
  return {
    subject: w.subject,
    preheader: w.preheader,
    blocks: [
      heading(w.heading),
      para("lead", w.lead),
      { block: "email.box", id: "paid", data: { label: w.paid, value: "{{payment.amount}}" } },
      list("details", [w.visit, w.date, w.clinician, w.reference]),
      para("ask", w.ask),
    ],
    footer: w.footer,
  };
}

/**
 * "How was your visit?": the stars, each opening the review page with it chosen (nothing is saved until the patient
 * sends it: mail scanners follow links), the button, who reads a review (only the practice), and the way to say no:
 * Adminium's stop link where it could make one, else the practice's address. Nothing about the care itself.
 */
function review(w: ReviewWords, kind: "reviewRequest" | "reviewReminder", tag: Tag): Content {
  const request = kind === "reviewRequest";
  // "★★ 2/5", counted in the language's own digits (Arabic-Indic in ar-EG): no word, so no plural to get wrong.
  const digit = (n: number) => new Intl.NumberFormat(tag).format(n);
  return {
    subject: request ? w.subject : w.reminderSubject,
    preheader: request ? w.preheader : w.reminderPreheader,
    blocks: [
      heading(w.heading),
      para("body", request ? w.intro : w.again),
      { block: "email.social", id: "stars", data: { links: [1, 2, 3, 4, 5].map((n) => ({ label: `${"★".repeat(n)} ${digit(n)}/${digit(5)}`, url: `{{reviewLink}}&star=${String(n)}` })) } },
      para("hint", w.starsHint),
      button("write", w.button, "{{reviewLink}}"),
      para("private", w.private),
      { block: "email.social", id: "stop", showWhen: { var: "stopLink" }, data: { links: [{ label: w.stop, url: "{{stopLink}}" }] } },
      { block: "email.text", id: "stop-note", showWhen: { var: "stopLink" }, otherwise: w.noStop, data: { paras: [w.stopNote] } },
    ],
    footer: w.footer,
  };
}

/** Every e-mail's key: one per set of words, the review's two. */
type Mail = Exclude<keyof EmailWords, "review"> | "reviewRequest" | "reviewReminder";

/** Each email's layout, by the words it reads: most read their own; the paid confirmation reads the confirmation's too. */
const LAYOUTS: Record<Mail, (w: EmailWords, tag: Tag) => Content> = {
  confirmation: (w, tag) => confirmation(w.confirmation, tag),
  reminder: (w) => reminder(w.reminder),
  missed: (w) => missed(w.missed),
  recall: (w) => recall(w.recall),
  cancelled: (w) => cancelled(w.cancelled),
  receipt: (w) => receipt(w.receipt),
  paidAhead,
  balance: (w) => balance(w.balance),
  reviewRequest: (w, tag) => review(w.review, "reviewRequest", tag),
  reviewReminder: (w, tag) => review(w.review, "reviewReminder", tag),
};
/** The template key each email is kept under. */
const KEYS: Record<Mail, string> = {
  confirmation: "clinic-confirmation",
  paidAhead: "clinic-paid-ahead",
  balance: "clinic-balance",
  reminder: "clinic-reminder",
  missed: "clinic-missed",
  recall: "clinic-recall",
  cancelled: "clinic-cancelled",
  receipt: "clinic-receipt",
  reviewRequest: "clinic-review-request",
  reviewReminder: "clinic-review-reminder",
};
/**
 * The variables each template reads, for the template editor's list. Never `reviewLink` nor `stopLink`: Adminium makes
 * those as it sends a review e-mail.
 */
const VARS: Record<Mail, string[]> = {
  confirmation: ["appointment.legal.version", "appointment.legal.terms", "recipient.first_name", "appointment.ref", "appointment.starts_at", "appointment.time_range", "appointment.minutes", "appointment.reason", "appointment.fee", "clinician.name", "clinician.short_name", "clinician.role_label", "visit_type.name", "practice.address", "practice.cancel_hours", "manage_url"],
  paidAhead: ["appointment.legal.version", "appointment.legal.terms", "recipient.first_name", "appointment.ref", "appointment.starts_at", "appointment.time_range", "appointment.minutes", "appointment.reason", "appointment.paid", "clinician.name", "clinician.short_name", "clinician.role_label", "visit_type.name", "practice.address", "practice.cancel_hours", "manage_url"],
  balance: ["appointment.ref", "appointment.balance", "appointment.starts_at", "clinician.name", "visit_type.name", "pay_url"],
  reminder: ["appointment.ref", "appointment.starts_at", "clinician.name", "clinician.short_name", "clinician.role_label", "practice.address", "practice.phone", "manage_url"],
  missed: ["appointment.starts_at", "clinician.short_name", "practice.phone", "booking_url"],
  recall: ["recall.clinician.short_name", "recall.due_on", "booking_url"],
  cancelled: ["appointment.starts_at", "appointment.time_range", "appointment.minutes", "clinician.name", "clinician.short_name", "clinician.role_label", "closure.note", "practice.phone", "booking_url"],
  receipt: ["recipient.first_name", "payment.amount", "appointment.ref", "appointment.starts_at", "visit_type.name", "clinician.name", "clinician.role_label", "practice.phone"],
  reviewRequest: ["recipient.first_name", "appointment.starts_at", "practice.practice_name", "practice.address", "practice.phone", "practice.email"],
  reviewReminder: ["recipient.first_name", "practice.practice_name", "practice.address", "practice.phone", "practice.email"],
};

/** The document an email carries: the receipt of the payment the message links. */
const ATTACH: Partial<Record<Mail, { kind: string; link: string }>> = {
  receipt: { kind: "receipt", link: "payment" },
};

/** Every language's words: English here, the other seven in `email-words.ts`. */
export function emailWords(): Record<Tag, EmailWords> {
  return { "en-US": EMAIL_EN, ...EMAIL_TRANSLATIONS };
}

/** The manifest's `emailTemplates`: one per kind, each in all eight languages. */
/** An e-mail's name in the template list, in one language. */
const nameOf = (w: EmailWords, kind: Mail): string => (kind === "reviewRequest" ? w.review.requestName : kind === "reviewReminder" ? w.review.reminderName : w[kind].name);

export function emailTemplates(): unknown[] {
  const words = emailWords();
  return (Object.keys(LAYOUTS) as Mail[]).map((kind) => ({
    key: KEYS[kind],
    name: Object.fromEntries(Object.entries(words).map(([tag, w]) => [tag, nameOf(w, kind)])),
    vars: VARS[kind],
    ...(ATTACH[kind] === undefined ? {} : { attach: ATTACH[kind] }),
    ...(kind === "confirmation" || kind === "paidAhead" ? { mustCarry: LEGAL_BLOCKS } : {}),
    locales: Object.fromEntries(Object.entries(words).map(([tag, w]) => [tag, LAYOUTS[kind](w, tag as Tag)])),
  }));
}
