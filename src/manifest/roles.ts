/**
 * Who may do what, enforced by Adminium on every read and write.
 *
 *   reception   runs the desk and the Records pages; cannot void a payment,
 *               write off, change the hours or the desk settings (those are managers', and the
 *               desk hides their buttons from everyone else);
 *   clinician   the day sheet and the waiting room: reads the day and moves a
 *               visit along — roomed → with them → ready, and the server
 *               refuses anything else (`limits`);
 *   manager     everything, the Manage pages included, and giving back
 *               what a patient paid online;
 *   kiosk       the arrivals tablet at the door: its sign-in opens the kiosk
 *               screen and nothing else — no table at all. The tablet checks
 *               people in through its own browser key, which answers only
 *               beside this sign-in (`publicKeys` in `public.ts`).
 *
 * The desk shows or hides a button by the role, but the grant below is what
 * refuses the write — a hidden button is not a lock.
 */
import { PAGE_REFS } from "./pages.ts";
import { TABLES } from "./tables.ts";

const read = (table: string) => `table:@${table}:read`;
const grant = (table: string, ...actions: string[]) => actions.map((action) => `table:@${table}:${action}`);
const view = (page: string) => `page:@${page}:view`;
/** Seeing a table's personal columns (a patient's mobile, email, address, allergy note). */
const pii = (table: string) => `table:@${table}:read_pii`;

/** The tables whose personal columns the desk works with: whom to ring, where to write. */
const DESK_PII = ["patients", "registrations", "appointments", "messages"];

const EVERY_TABLE = TABLES.map((t) => t.ref);

/** What reception writes: the day's work, never the practice's set-up or the money it forgives. */
const RECEPTION_WRITES = [
  "patients",
  "registrations",
  "appointments",
  "recalls",
  "waiting_list",
  "messages",
  "day_closes",
  "closures",
  "check_notes",
];
const RECEPTION_PAGES = [
  "clinic-overview",
  "clinic-appointments",
  "clinic-patients",
  "clinic-payments",
  "clinic-recalls",
  "clinic-waiting-list",
  "clinic-registrations",
  "clinic-messages",
];

/** What a clinician reads: the day, the people in it, and what the day is built from. */
const CLINICIAN_READS = [
  "settings",
  "opening_hours",
  "clinicians",
  "visit_types",
  "clinician_visit_types",
  "clinician_hours",
  "closures",
  "patients",
  "appointments",
  "recalls",
];

/**
 * What each role reads of Inventory, table by table and column by column.
 *
 * These are grants on another package's tables, so each says exactly which
 * columns: the names, the units, the kits, the batches and what is left —
 * never what anything cost (`cost_avg`, `supplier_cost`, `value`), never a
 * stock movement, and never the receipts that say which visit a movement was
 * for. Read only: no clinic role writes anything of Inventory's. Adminium
 * makes the grants when Inventory is connected to this app and takes them
 * back when it is disconnected.
 */
const stock = (table: string, readable: string[]) => ({ addOn: "inventory", table, actions: ["read"], limit: { readable } });
const STOCK_NAMES = [
  stock("items", ["id", "name", "unit_id", "unit", "decimals", "tracks_batches", "active"]),
  stock("units", ["id", "code", "name", "decimals"]),
  stock("kits", ["id", "name", "active"]),
  stock("batches", ["id", "item_id", "code", "unassigned", "expires_on"]),
  stock("stock_points", ["id", "item_id", "place_id", "available", "low"]),
  stock("places", ["id", "name"]),
];
/** What recording a visit's supplies reads beside the names: a kit's lines, which kits a visit type offers, and what each batch has left. */
const STOCK_RECORDING = [
  ...STOCK_NAMES,
  stock("kit_lines", ["id", "kit_id", "item_id", "qty", "per", "action"]),
  stock("links", ["id", "source_table", "source_row", "kind", "kit_id", "item_id"]),
  stock("levels", ["id", "stock_point_id", "batch_id", "qty", "expires_on", "held_back"]),
];

/**
 * A visit's review request (plan 91), and who may say what of it. When it could first be asked and when it was reviewed
 * are Adminium's alone, so nobody at the desk clears a stamp and asks a patient twice; "Don't send me a review request"
 * is the patient's own box, never ticked or unticked for them; whether the desk told the patient about the review
 * e-mail is said as the desk books the visit, and only then. (`review_ask`, a formula, no role writes anyway.)
 */
export const REVIEW_DECIDED: readonly string[] = ["review_ask_from", "reviewed_at", "no_review_request", "may_show_review", "review_name"];
export const SAID_AT_BOOKING: readonly string[] = ["told_reviews"];
/** How a visit was booked: online only through the patients' pages, never a desk's choice. */
const DESK_CHANNELS = ["phone", "desk", "walk_in", "waiting_list", "recall"];

/** Every column of a visit a person at the desk writes: each but Adminium's own and the patient's (above). */
const DESK_VISIT = TABLES.find((t) => t.ref === "appointments")!
  .columns.filter((c) => c.ref !== "id" && !REVIEW_DECIDED.includes(c.ref) && c.rules?.["formula"] === undefined && c.rules?.["rollup"] === undefined)
  .map((c) => c.ref);

/**
 * The desk's limit on visits: what it always wrote, never the review request's own columns, the "told them" tick only
 * as it books, and never a visit that reads as booked online (the review e-mail goes to an online booking unasked).
 */
const DESK_VISITS = {
  writable: DESK_VISIT.filter((c) => !SAID_AT_BOOKING.includes(c)),
  writableValues: { channel: DESK_CHANNELS },
  creatable: DESK_VISIT,
  creatableValues: { channel: DESK_CHANNELS },
};

/**
 * Forms & surveys' reviews of the practice's visits, for the desk's Reviews screen: read, published, hidden with a
 * reason, and answered. Adminium publishes one only while the practice's pages show reviews and only if its patient
 * said it may be shown (their yes is read again at Publish), so a review sent without it, one from before 0.3.11
 * among them, stays with the team whatever a role sends. Deleting one is the server's Super Admin's and Admin's
 * alone, never a desk role's.
 */
const REVIEWS = [
  { addOn: "forms", table: "reviews", actions: ["read", "update"], limit: { writable: ["state", "hide_reason", "reply"], writableValues: { state: ["published", "hidden"] } } },
  { addOn: "forms", table: "review_totals", actions: ["read"] },
];

/** Holiday Calendars' own (non-secret) settings: the days picked on Hours & closures are kept there. */
const HOLIDAY_SETTINGS = "addOn:holiday-calendars:settings";

export const ROLES = [
  {
    key: "reception",
    name: "Clinic reception",
    permissions: [
      "app:@:staff",
      ...EVERY_TABLE.map(read),
      ...RECEPTION_WRITES.flatMap((table) => grant(table, "create", "update")),
      // A payment is taken at the desk, but voiding one (an update) is a
      // manager's, like a write-off: money the desk took stays taken.
      ...grant("payments", "create"),
      ...RECEPTION_PAGES.map(view),
      ...DESK_PII.map(pii),
      // The days Holiday Calendars suggests are picked on Hours & closures, and kept in the add-on's own settings.
      HOLIDAY_SETTINGS,
    ],
    // The review request's own columns are never reception's (plan 91).
    limits: { appointments: DESK_VISITS },
    // Reception sees what a visit used, by name; it records none of it. And the patients' reviews, to read and answer.
    tables: [...STOCK_NAMES, ...REVIEWS],
  },
  {
    key: "clinician",
    name: "Clinic clinician",
    screensOnly: true,
    // The allergy note is what a clinician must see; the grant is per table, so
    // the patient's contact details come with it.
    permissions: [
      "app:@:staff",
      ...CLINICIAN_READS.map(read),
      ...grant("appointments", "update"),
      // What the visit used is the clinician's to record: they saw it used.
      ...grant("appointment_supplies", "read", "create", "update", "delete"),
      pii("patients"),
    ],
    // A clinician moves a visit along — into the room, with them, ready to go —
    // and changes nothing else; the server refuses any other write. They move it
    // only from where they find it on their own screens: a visit that is ready is
    // reception's to send off, and one that is seen has given its supplies to the
    // stock list, so taking it back is a manager's. On a supply
    // line they say which item and how many, then whether it was used and from
    // which batch: where it is taken from and who recorded it are the server's.
    limits: {
      appointments: {
        writable: ["status"],
        writableValues: { status: ["roomed", "with_clinician", "ready"] },
        writableFrom: { status: ["checked_in", "roomed", "with_clinician"] },
      },
      appointment_supplies: {
        creatable: ["appointment_id", "kit_id", "item_id", "qty", "client_key"],
        writable: ["qty", "not_used_at", "batch_id"],
      },
    },
    tables: STOCK_RECORDING,
  },
  {
    key: "manager",
    name: "Clinic manager",
    permissions: [
      "app:@:staff",
      ...EVERY_TABLE.flatMap((table) =>
        // The outbox is the practice's log of what was sent: nobody deletes from it.
        table === "messages" ? grant(table, "read", "create", "update") : grant(table, "read", "create", "update", "delete"),
      ),
      ...PAGE_REFS.flatMap((page) => [view(page), `page:@${page}:edit`]),
      ...DESK_PII.map(pii),
      HOLIDAY_SETTINGS,
      // Gives back what patients paid online for the practice's own visits (the install review shows it, and may untick it).
      "payments:@:refund",
      // The practice's own legal texts and business in Adminium's Studio (this install's, never another's).
      "legal:@:edit",
    ],
    // The review request's own columns are never a manager's either (plan 91).
    limits: { appointments: DESK_VISITS },
    tables: [...STOCK_RECORDING, ...REVIEWS],
  },
  {
    key: "kiosk",
    name: "Clinic kiosk",
    screensOnly: true,
    permissions: ["app:@:staff"],
  },
];
