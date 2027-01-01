/**
 * `manifest.json`, assembled from the modules beside this file.
 *
 * The manifest is what Adminium installs: the tables and their rules, the
 * pages, the roles, the patients' doors, the emails. It is written from typed
 * modules rather than by hand because it is long and mostly the same eight
 * languages over and over; the modules say each thing once. The file itself
 * is still the product's input, checked in, and `manifest-drift.test.ts`
 * fails when it and the modules disagree (`npm run manifest` re-writes it).
 */
import { ADD_ONS } from "./add-ons.ts";
import { POINTS_TO_CHECK } from "../legal/points-to-check.ts";
import { DOCUMENTS } from "./documents.ts";
import { emailTemplates } from "./emails.ts";
import { untranslated } from "./labels.ts";
import { OUTBOX } from "./outbox.ts";
import { NAV_GROUPS, pages } from "./pages.ts";
import { PAYMENTS } from "./payments.ts";
import { PEOPLE } from "./people.ts";
import { PUBLIC_ACCESS, PUBLIC_KEYS } from "./public.ts";
import { ROLES } from "./roles.ts";
import { TABLES } from "./tables.ts";
import { TEXT_REPLIES, textTemplates } from "./texts.ts";

/**
 * This release. The version moved 0.1.4 → 0.2.0 once (its tables were new),
 * and 0.2.3 → 0.3.0 when a visit's supplies arrived with Inventory.
 * 0.3.1 changes no table: fixes in the desk's own screens. 0.3.2 changes no
 * table either: it tells Adminium who the patients are, that every email is
 * service mail, and which tables the law keeps. 0.3.3 changes no table: a
 * practice may install the desk once per database. 0.3.4 adds a table and
 * columns — visit texts, the answers patients give about them, and the name
 * the texts use — and stays a 0.3: Holiday Calendars names the clinic versions
 * it works with as `^0.2.0 || ^0.3.0`, and a 0.4 would be refused beside it.
 * 0.3.5 changes no table: the patients' booking button reads the law's words
 * on a visit with a fee, and the booking form says where the privacy notice is.
 * 0.3.8 changes no table: the app's words are in `translations/`, where the
 * server lets people change them, and its screens offer the server's languages.
 * 0.3.9 adds columns: a seen visit's patient asked for a review by e-mail, with
 * one reminder, the reviews kept by Forms & surveys and private to the team.
 * 0.3.10 adds settings and visit columns: how new reviews go out, the site
 * switch behind its warning, and the patient's own yes and name; a new install
 * starts with a settings row.
 * 0.3.11 changes no table: the patient's own say goes with their review, the
 * roles may publish one whose patient said yes, and the patients' pages show
 * the published ones.
 * 0.3.12 changes no table: it is the first version licensed under MIT, built
 * on Adminium's MIT packages 0.4.4.
 * 0.3.13 changes no table: one currency for what a patient is shown, told and
 * asked to pay.
 */
export const VERSION = "0.3.14";

/**
 * The Adminium release that first reads everything below: booking, the
 * outbox and claims (0.3.0), the add-ons an app works with, the documents it
 * ships and an email that carries one (0.3.1), and an update that rebuilds a
 * SQLite table, a document switched on when its add-on is connected later, and
 * a print copy that opens in a tab (0.3.2); and rows that post into an
 * add-on's ledger, links into an add-on's tables and a role's grants on them
 * (0.3.18 to 0.3.20); and who the practice's patients are and where they are
 * copied, each email's class, and the tables the law keeps (0.3.38); and a
 * desk that is one install of several, one per database, and says which on
 * every call (0.3.49); and visits paid for online — a visit's states, a time
 * held while a patient pays, refunds that start by themselves, and the refund
 * right a role holds (0.3.60); and, back from paying, where that payment
 * stands, read by the patient (0.3.61); and a booking door open only while the
 * practice takes payments online (0.3.62); and texts — text templates, an
 * outbox kind sent as a text to the patient's mobile, a public box for a yes
 * to texts, a person known by their number, and replies switched off (0.3.76);
 * and a look of the practice's own: the skin a frontend names, its slots and
 * hosts (0.3.82), the legal texts an install keeps and a booking placed under
 * them (0.3.86, 0.3.89), and the customer side's gate and its served surface
 * (0.3.91); and a skin contract on kit 1.2, and a package chosen for every
 * practice by the server's admin (0.3.93); and (0.3.99) the words people
 * changed in Adminium for this app, read by its screens over its own (the
 * config's `translations: { v, base }` and `_words/<part>/<tag>.json`), the
 * server's own languages offered on both sides (the config's `languages`), and
 * the legal kit's words written there in a language the kit does not ship
 * (`_words/legal`, read through the kit's resolver: `kitSetIn`, in the 0.4.0 kit);
 * and (0.4.0-rc.8) how reviews go out: the review word's `publish` (the mode,
 * the site switch, the patient's own yes and the name they chose), held
 * reviews with their reasons, Delete, and an rc floor that holds between rcs;
 * and (0.4.0-rc.10) the patient's own say sent with their review, written on
 * the visit as it is taken, and a Publish that reads their yes again; and
 * (0.4.34) the release the app is tested on, with the points to check.
 */
export const MIN_ADMINIUM = "0.4.34";

/**
 * The skin contract the patient side speaks (`public/skin-contract.json`,
 * served beside its `index.html`): a practice's own skin package written for
 * it draws the announcement, the header and the footer (tier B). 1.3 adds
 * the page a review e-mail's link opens (`review`, plan 91), a rules screen
 * with no slot of its own: a skin written for 1.0 to 1.2 fits 1.3 unchanged.
 * 1.4 adds the practice's published reviews (`practice-reviews`, at
 * `reviews`), a rules screen and a route with no slot of its own: a skin
 * written for 1.0 to 1.3 fits 1.4 unchanged.
 */
export const SKIN_CONTRACT = "1.4";

/**
 * The legal texts the patients' pages show, kept by Adminium per install (0.3.86+), written in Studio › Legal texts:
 * a legal notice and a privacy notice, needed wherever the practice is, and the practice's terms, needed only while
 * the pages show the EU's consumer parts (`eu_on`, worked out from "Treats consumers from the EU"; owner 2026-12-04).
 * Treatment contracts carry no right of withdrawal (section 312(2) no. 7 BGB): no withdrawal text. The business is the
 * practice's own settings while the owner has named none in Studio, never another install's; its profession (title,
 * chamber, where granted, its rules) is written in Studio and drawn on the legal notice. 0.3.5 kept no legal text of
 * its own (only a link to a privacy notice elsewhere, `privacy_link`), so there is nothing to import.
 */
export const LEGAL = {
  kinds: ["legal_notice", "privacy", "terms"],
  whenEu: ["terms"],
  eu: { table: "settings", column: "eu_on" },
  identity: { table: "settings", name: "practice_name", address: ["address"], email: "email", phone: "phone" },
};

const ENV = {
  VITE_ADMINIUM_API_BASE_URL: { required: false, example: "https://admin.example.com" },
  VITE_ADMINIUM_PUBLISHABLE_KEY: { required: false, example: "adm_pub_..." },
};

export function buildManifest(): Record<string, unknown> {
  return {
    kind: "app",
    manifestVersion: 1,
    key: "clinic",
    name: "Clinic Desk",
    version: VERSION,
    publisher: { id: "adminium", name: "Adminium", url: "https://adminium.dev" },
    license: "MIT",
    description: {
      key: "mft.clinic.desc",
      fallback:
        "An appointment desk for a small practice: patients book online, the desk checks them in and takes payment, reminders go by email and, for patients who ask, by text — backed by your own database.",
    },
    categories: ["operations"],
    compatibility: {
      minAdminiumVersion: MIN_ADMINIUM,
      engines: ["sqlite", "postgres", "mysql"],
      requires: ["realtime"],
      // 0.1.4 kept its tables unprefixed and in another shape: it cannot be
      // updated in place (uninstall it first — its tables are kept).
      updatesFrom: ">=0.2.0",
    },
    capabilities: ["email-delivery", "realtime"],
    frontends: [
      {
        side: "staff",
        kind: "spa",
        entry: "index.html",
        env: ENV,
        placement: "internal",
        // Each install's screens read their own mount and say which install they are.
        instances: true,
        routes: {
          daysheet: "/daysheet",
          waiting: "/waiting",
          patients: "/patients",
          registrations: "/registrations",
          week: "/week",
          accounts: "/accounts",
          recalls: "/recalls",
          hours: "/hours",
          outbox: "/outbox",
          endofday: "/endofday",
          settings: "/settings",
          look: "/look",
          // What patients wrote about their visits, for the team to read and answer (plan 91).
          reviews: "/reviews",
        },
      },
      {
        side: "customer",
        kind: "spa",
        entry: "index.html",
        env: ENV,
        instances: true,
        skin: { contract: SKIN_CONTRACT },
        routes: {
          find: "/",
          visits: "/my-visits",
          team: "/clinicians",
          findus: "/find-us",
          prices: "/prices",
          prefs: "/reminders",
          register: "/register",
          faq: "/questions",
          // "How was your visit?": the page a review e-mail's link opens (`/review#<code>`, the outbox's
          // `reviewLinks.page`).
          review: "/review",
          // The practice's published reviews, linked from the block at the foot of Find a time: empty while the
          // practice's pages show no reviews.
          practicereviews: "/reviews",
        },
      },
    ],
    navGroups: NAV_GROUPS,
    addOns: ADD_ONS,
    requiredSchema: { prefixed: true, tables: TABLES },
    pages: pages(),
    roles: ROLES,
    publicKeys: PUBLIC_KEYS,
    publicAccess: PUBLIC_ACCESS,
    people: PEOPLE,
    outbox: OUTBOX,
    emailTemplates: emailTemplates(),
    textTemplates: textTemplates(),
    textReplies: TEXT_REPLIES,
    payments: PAYMENTS,
    documents: DOCUMENTS,
    // The practice's legal texts, kept by Adminium per install: shown on the patients' band and pages, and the version
    // a patient was shown kept on their booking (`tables.ts`).
    legal: LEGAL,
    points: POINTS_TO_CHECK,
    seeds: SEEDS,
    sampleData: { file: "seeds/clinic.sample.json", addOns: { inventory: { file: "seeds/clinic.inventory.sample.json" } } },
  };
}

/**
 * A new install's one settings row, written as it installs (an update writes none: its settings row is there). It says
 * only what a new practice starts with: asking patients for a review, and a new review published at once unless
 * Adminium's filter flags it (and only ever a review its patient said may be shown, while the pages show reviews,
 * which they don't until a manager turns them on), with no note offering it. Nothing else: the practice's name,
 * letters, address and phone are the owner's to type, so they start empty (a review request then says no by its stop
 * link alone). The sample's settings row fills what is empty (`@fillEmpty`).
 */
export const SEEDS = [{ table: "settings", rows: [{ reviews_on: true, reviews_publish: "hold", reviews_mode_noted: true }] }];

/** The manifest as it is written to disk: two-space JSON and a final newline. */
export function manifestText(): string {
  const text = `${JSON.stringify(buildManifest(), null, 2)}\n`;
  const missing = untranslated();
  if (missing.length > 0) {
    throw new Error(
      `these labels have no translation in translations/manifest, so the manifest would show English in seven languages:\n  ${missing.join("\n  ")}`,
    );
  }
  return text;
}
