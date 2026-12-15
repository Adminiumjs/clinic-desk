/**
 * CLINIC DESK'S PATIENT SIDE, DRAWN IN A REAL BROWSER: A SCREENSHOT AND AXE PER STATE.
 *
 * Why this exists. The unit suites run in jsdom, which cannot see colour or
 * size; nothing kept a picture of the patients' pages. The skin seam that
 * follows maps every inline style literal of the patient side onto tokens, one
 * for one, and moves the parts a skin restyles onto classes; this run is how
 * that change proves it moved nothing. Every state below is screenshotted
 * against a Linux baseline and swept by axe with `color-contrast` and
 * `target-size` ON. A change meant to show updates the baselines in the same
 * commit and says so in `DECLARED-DIFFS.md`.
 *
 * What it drives. The demo build (`npm run build:demo`), served as the website
 * frames it (`adminium-app serve-demo`), with no Adminium anywhere: the demo practice lives
 * in the page (`src/demo/`). The demo reads its persona, screen, language and
 * theme from the address as it starts (`src/main.tsx`), so the look is set
 * before the first paint, never by a card message. A state is then reached
 * through the demo's own handles (`window.__clinic.card`: the card's `go` and
 * its shortcuts, the same code `src/demoBridge.ts` runs for the card's
 * messages), or by pressing what a patient presses, found by role and by the
 * page's own words (`window.__clinic.t`).
 *
 * Determinism. The demo keeps its own clock (Tue 28 Jul 2026, 09:20 in
 * London, `src/lib/clock.ts`); the browser's `Date` is pinned to the same
 * moment, and its random numbers are seeded, so the references the demo draws
 * for a new booking (RH-…, RG-…) are the same on every run. The code step's
 * "Send it again · 0:30" counts down on the page's own timer, so that one
 * button is masked. Fonts are waited for, motion is reduced, animations and
 * the caret are off, toasts are waited out, the pointer is moved off whatever
 * it pressed. Each test is a fresh browser context, so a fresh practice.
 *
 * ─── THE STATE TABLE ───────────────────────────────────────────────────────
 *
 * Every state at 1280 light in en-US (`BASE`), and about twenty of them again
 * in a chosen mix of dark, Arabic (ar-EG, right to left) and 390, the busiest
 * screens first: Find a time, who is coming in with its pay choice and the
 * button that books, the confirmation, the code step and My visits. German
 * shots at 390 are the buttons that make a booking (V24): "Book and pay" with
 * Pay now chosen, and the plain booking with Pay at the desk chosen.
 *
 * The page's legal part today (0.3.5): the privacy line under "What is the
 * visit for?" (the demo has no privacy notice, so it says what the answer is
 * for and draws no link). There is no legal band, no legal text page and no
 * "Cancel a contract" yet (LW adds the first two; a treatment contract carries
 * no right of withdrawal). NO PHONE MENU: at 390 the header's nav wraps onto a
 * second row and scrolls sideways, so V24's "Arabic phone menu open" is the
 * Arabic 390 Find a time instead.
 */
import AxeBuilder from "@axe-core/playwright";
import { contractLabelProblem } from "@adminiumjs/skin-kit";
import { expect, test, type Page } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

import { build } from "esbuild";

type Theme = "light" | "dark";
type Lang = "en-US" | "ar-EG" | "de-DE";
interface Look {
  theme: Theme;
  width: 390 | 1280;
  lang: Lang;
}

const HEIGHT = { 390: 844, 1280: 900 } as const;
const look = (theme: Theme, width: 390 | 1280, lang: Lang = "en-US"): Look => ({ theme, width, lang });

const BASE = look("light", 1280);
const DARK = look("dark", 1280);
const PHONE = look("light", 390);
const PHONE_AR = look("light", 390, "ar-EG");
const PHONE_DARK = look("dark", 390);
const PHONE_DE = look("light", 390, "de-DE");

// ── the demo ────────────────────────────────────────────────────────────────

/** The demo's own "now" (`src/lib/clock.ts` `DEMO_START`): Tue 28 Jul 2026, 09:20 in London. */
const DEMO_START = Date.parse("2026-07-28T08:20:00Z");

/** The page's handles, as `src/main.tsx` puts them on the window (the demo build only). */
/**
 * The kit's own checks of a drawn page (`@adminiumjs/skin-kit/testing`'s `contractButtonProblems` and
 * `rulesScreenProblems`), bundled for the browser and run on the page itself: this host declares tier 1 (no DOM
 * library among its dependencies), so the screens' real DOM in Chromium is where they run. A contract button inside a
 * slot or carrying a skin class is refused, as are a slot inside a rules screen's main.
 */
const KIT_CHECKS = (async () => {
  const dist = dirname(createRequire(import.meta.url).resolve("@adminiumjs/skin-kit"));
  const out = await build({
    stdin: { contents: `export { contractButtonProblems, rulesScreenProblems } from ${JSON.stringify(join(dist, "conformance.js"))};`, resolveDir: dist, loader: "js" },
    bundle: true,
    write: false,
    format: "iife",
    globalName: "__kitChecks",
    platform: "browser",
  });
  return out.outputFiles[0]!.text;
})();

interface Clinic {
  card: { go(screen: string): void; play(id: string): void };
  t(key: string, vars?: Record<string, string | number>): string;
}

/** Random numbers drawn the same on every run (the references the demo draws for a new booking). */
function seedRandom(): void {
  let s = 0x2f6e2b1;
  const next = () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  Math.random = next;
  crypto.getRandomValues = (<T extends ArrayBufferView | null>(array: T): T => {
    if (array !== null) {
      const bytes = new Uint8Array(array.buffer, array.byteOffset, array.byteLength);
      for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(next() * 256);
    }
    return array;
  }) as typeof crypto.getRandomValues;
  let n = 0;
  crypto.randomUUID = () => {
    n += 1;
    return `00000000-0000-4000-8000-${n.toString(16).padStart(12, "0")}` as `${string}-${string}-${string}-${string}-${string}`;
  };
}

/** A fresh practice in a look, opened on a patient screen as the address asks. */
async function open(page: Page, l: Look, view: string, legalPage?: string, look?: string, persona = "patient", gate?: string, hash = ""): Promise<void> {
  await page.setViewportSize({ width: l.width, height: HEIGHT[l.width] });
  await page.emulateMedia({ colorScheme: l.theme, reducedMotion: "reduce" });
  await page.clock.setFixedTime(DEMO_START);
  await page.addInitScript(seedRandom);
  const q = new URLSearchParams({ persona, view, lang: l.lang, theme: l.theme, ...(legalPage === undefined ? {} : { page: legalPage }), ...(look === undefined ? {} : { look }), ...(gate === undefined ? {} : { gate }) });
  await page.goto(`./?${q.toString()}${hash}`);
  await page.waitForFunction(() => (window as unknown as { __clinic?: unknown }).__clinic !== undefined);
  await expect(page.locator("main#main")).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("lang", l.lang);
  await expect(page.locator("html")).toHaveAttribute("dir", l.lang === "ar-EG" ? "rtl" : "ltr");
}

/** One of the card's shortcuts, as the card plays it. */
async function play(page: Page, id: string): Promise<void> {
  await page.evaluate((s) => (window as unknown as { __clinic: Clinic }).__clinic.card.play(s), id);
}

/** The page's own words for a key, in its language, `{name}`s filled. */
async function say(page: Page, key: string, vars: Record<string, string | number> = {}): Promise<string> {
  return page.evaluate(({ key, vars }) => (window as unknown as { __clinic: Clinic }).__clinic.t(key, vars), { key, vars });
}

/** A button pressed by its name, as a patient finds it. */
async function press(page: Page, key: string, vars: Record<string, string | number> = {}, scope = "body"): Promise<void> {
  const button = page.locator(scope).getByRole("button", { name: await say(page, key, vars), exact: true }).first();
  await expect(button).toBeEnabled({ timeout: 10_000 });
  await button.click();
}

/** A pay choice picked by its name (the radio's accessible name starts with it). */
async function payBy(page: Page, key: "pay.now" | "pay.desk"): Promise<void> {
  await page.getByRole("radio", { name: new RegExp(`^${escape(await say(page, key))}`) }).click();
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const TOAST = '[role="status"][aria-live="polite"] > *';

/** Everything drawn and still: no toast passing, nothing loading, fonts in, then placed and two frames painted. */
async function still(page: Page, place: "top" | "here" | string): Promise<void> {
  await page.mouse.move(0, 0);
  await page.waitForTimeout(300);
  await expect(page.locator('[aria-busy="true"]')).toHaveCount(0, { timeout: 10_000 });
  await page.waitForLoadState("networkidle");
  await page.evaluate(
    async ({ place }) => {
      await document.fonts.ready;
      if (place === "top") window.scrollTo(0, 0);
      else if (place !== "here") document.querySelector(place)?.scrollIntoView({ block: "center", inline: "nearest" });
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    },
    { place },
  );
}

// ── the moves ───────────────────────────────────────────────────────────────

/** The first time open today (10:30, the first past the hour's notice), picked on Find a time. */
async function picked(page: Page): Promise<void> {
  // The first enabled time of the morning (its name is in the page's own digits, so it is found by place, not name).
  const time = page.getByRole("group", { name: await say(page, "find.morning"), exact: true }).locator("button:enabled").first();
  await time.click();
  await expect(time).toHaveAttribute("aria-pressed", "true");
  await time.evaluate((e) => e.setAttribute("data-visual-at", ""));
}

/** On to "Who is coming in?" with that time. */
async function details(page: Page): Promise<void> {
  await picked(page);
  await press(page, "find.continue");
  await expect(page.getByRole("heading", { level: 1, name: await say(page, "details.title") })).toBeVisible();
}

/** Cormac, a returning patient, found by his mobile and date of birth. */
async function found(page: Page): Promise<void> {
  await details(page);
  await play(page, "returning");
  await press(page, "details.findRecord");
  await expect(page.getByRole("status").filter({ hasText: await say(page, "details.foundYou") })).toBeVisible();
}

/** Leila asks for her code on a code-protected page, and (`inside`) types it. */
async function code(page: Page, side: "visits" | "prefs", inside: boolean): Promise<void> {
  await play(page, side === "visits" ? "fill-leila" : "prefs-fill-leila");
  await press(page, side === "visits" ? "visits.find" : "prefs.find");
  await expect(page.getByRole("group", { name: await say(page, "code.group") })).toBeVisible();
  if (!inside) return;
  await play(page, "fill-code");
  await press(page, "code.check");
  await expect(page.getByRole("group", { name: await say(page, "code.group") })).toHaveCount(0);
}

/**
 * The practice asks for reviews, as a manager turns it on in Desk settings: the desk hears it through the demo's live
 * path, and the patients' pages read it as their next read of the practice would.
 */
async function asking(page: Page): Promise<void> {
  await page.evaluate(() => {
    interface Handles {
      db: { rows: { settings: { id: number }[] }; update(table: string, id: number, values: Record<string, unknown>, by: { origin: string; name: string | null }): void };
      patients: { setState(fn: (s: { catalogue: { settings: Record<string, unknown> } | null }) => object): void };
    }
    const c = (window as unknown as { __clinic: Handles }).__clinic;
    const row = c.db.rows.settings[0]!;
    c.db.update("settings", row.id, { reviews_on: true }, { origin: "desk", name: null });
    c.patients.setState((s) => (s.catalogue === null ? {} : { catalogue: { ...s.catalogue, settings: { ...s.catalogue.settings, reviews_on: true } } }));
  });
}

/**
 * The practice shows reviews on its pages, as a manager turns it on in Desk settings after ticking the warning: the
 * desk hears it through the demo's live path, and the patients' pages read it as their next read of the practice
 * would. `published`: the demo's reviews (by id) its patients allowed, published first.
 */
async function showing(page: Page, published: string[] = []): Promise<void> {
  await page.evaluate((published) => {
    interface Handles {
      db: { rows: { settings: Record<string, unknown>[] }; update(table: string, id: number, values: Record<string, unknown>, by: { origin: string; name: string | null }): void };
      patients: { setState(fn: (s: { catalogue: { settings: Record<string, unknown> } | null }) => object): void };
      reviews: { change(id: string, values: { state: "published" }): unknown };
    }
    const c = (window as unknown as { __clinic: Handles }).__clinic;
    const row = c.db.rows.settings[0]!;
    c.db.update("settings", row["id"] as number, { reviews_on: true, reviews_warning_ok: true }, { origin: "desk", name: "Sam Okafor" });
    c.db.update("settings", row["id"] as number, { reviews_public: true }, { origin: "desk", name: "Sam Okafor" });
    for (const id of published) c.reviews.change(id, { state: "published" });
    const now = c.db.rows.settings[0]!;
    c.patients.setState((s) => (s.catalogue === null ? {} : { catalogue: { ...s.catalogue, settings: { ...s.catalogue.settings, reviews_on: true, reviews_public: true, reviews_warning_ok: true, reviews_warned_at: now["reviews_warned_at"], reviews_warned_by: now["reviews_warned_by"] } } }));
  }, published);
}

/** Owen's review (4 stars, with the team's reply, shown by name) and one shown as "A patient" (5 stars): published. */
const TWO_PUBLISHED = ["3", "4"];

/** The desk's "Book a visit" for Leila, a patient on file with an e-mail address, while the practice asks for reviews. */
async function bookTold(page: Page): Promise<void> {
  await asking(page);
  await page.evaluate(() => {
    interface Handles {
      db: { rows: { patients: { id: number; name: string }[] } };
      ui: { setState(s: object): void };
    }
    const c = (window as unknown as { __clinic: Handles }).__clinic;
    const leila = c.db.rows.patients.find((p) => p.name === "Leila Farsi")!;
    c.ui.setState({ sheet: { kind: "book", prefill: { patientId: leila.id } } });
  });
}

// ── the table ───────────────────────────────────────────────────────────────

interface State {
  id: string;
  /** The patient screen the address opens. */
  view: string;
  /** The legal page the `legal` screen opens. */
  page?: string;
  /** One of the practice's built-in looks (`?look=`), worn instead of its own. */
  look?: string;
  /** The desk instead of the patients' pages (the Look screen and its preview). */
  persona?: "clinic";
  /** The surface's gate the page is behind (`?gate=`). */
  gate?: "closed" | "not-member";
  /** What follows `#` in the address: a review e-mail's link. */
  hash?: string;
  /** What a patient (or the card) does once it is open. */
  drive?: (page: Page) => Promise<void>;
  /** The selector or heading key that proves the state was reached. */
  proof: string | { h1: string; vars?: Record<string, string | number> } | { h2: string; vars?: Record<string, string | number> };
  /** The looks beyond `BASE`. */
  more?: Look[];
  /** Instead of `[BASE, ...more]`. */
  looks?: Look[];
  /** A part lower down, scrolled into the middle of the viewport. */
  at?: string;
  /** A page with nothing to press, where axe's `target-size` has nothing to look at. */
  noTargets?: boolean;
  /** Parts that move on their own (a countdown), masked in the shot. */
  mask?: (page: Page) => Promise<string[]>;
}

const RAIL = 'aside[aria-labelledby="dt-rail"]';
/** The demo's review link to its latest seen visit (`src/demo/reviews.ts` `DEMO_REVIEW_LINK`). */
const REVIEW_LINK = "rowan-health-demo-review-link-for-visit-latest";
const resend = async (page: Page) => [(await say(page, "code.resendIn", { time: "" })).trim()];

const STATES: State[] = [
  { id: "find", view: "find", proof: { h1: "find.title" }, more: [DARK, PHONE, PHONE_AR, PHONE_DARK] },
  { id: "find-picked", view: "find", drive: picked, proof: { h1: "find.title" }, at: "[data-visual-at]", more: [PHONE, PHONE_AR] },
  {
    id: "find-clinician",
    view: "find",
    drive: async (page) => {
      await page.getByRole("button", { name: /^Dr Osei/ }).click();
    },
    proof: { h1: "find.title" },
  },
  { id: "booking-closed", view: "find", drive: (page) => play(page, "booking-off"), proof: { h1: "closed.title" }, noTargets: true, more: [PHONE_AR] },
  { id: "details", view: "find", drive: details, proof: { h1: "details.title" }, more: [PHONE, PHONE_AR] },
  {
    id: "details-not-found",
    view: "find",
    drive: async (page) => {
      await details(page);
      await press(page, "details.findRecord");
    },
    proof: '[role="alert"], main [id^="lk-"][id$="err"]',
  },
  { id: "details-found", view: "find", drive: found, proof: RAIL, more: [DARK, PHONE, PHONE_DARK, PHONE_AR, PHONE_DE], at: RAIL },
  {
    id: "details-desk",
    view: "find",
    drive: async (page) => {
      await found(page);
      await payBy(page, "pay.desk");
    },
    proof: RAIL,
    at: RAIL,
    more: [PHONE, PHONE_DE],
  },
  {
    id: "details-first",
    view: "find",
    drive: async (page) => {
      await details(page);
      await play(page, "first-visit");
      await expect(page.getByRole("textbox", { name: await say(page, "details.name") })).toHaveValue("Anouk Brenner");
    },
    proof: RAIL,
    more: [PHONE, DARK],
  },
  {
    id: "details-gone",
    view: "find",
    drive: async (page) => {
      await found(page);
      await payBy(page, "pay.desk");
      await play(page, "take-this-time");
      await page.waitForTimeout(200);
      await page.locator(RAIL).getByRole("button").last().click();
    },
    proof: RAIL,
    at: RAIL,
  },
  {
    id: "confirm",
    view: "confirm",
    drive: (page) => play(page, "sample-visit"),
    proof: { h1: "confirm.title", vars: { name: "Cormac" } },
    more: [DARK, PHONE, PHONE_AR],
  },
  {
    id: "confirm-paid",
    view: "find",
    drive: async (page) => {
      await found(page);
      await press(page, "details.bookFee");
      await expect(page.getByRole("heading", { level: 1, name: await say(page, "confirm.title", { name: "Cormac" }) })).toBeVisible({ timeout: 15_000 });
    },
    proof: { h1: "confirm.title", vars: { name: "Cormac" } },
    more: [PHONE],
  },
  { id: "visits", view: "visits", proof: { h1: "visits.title" }, more: [PHONE] },
  { id: "visits-refused", view: "visits", drive: (page) => play(page, "shared-number").then(() => press(page, "visits.find")), proof: '[role="alert"]', more: [PHONE_AR] },
  { id: "visits-code", view: "visits", drive: (page) => code(page, "visits", false), proof: { h2: "code.title" }, mask: resend, more: [PHONE, PHONE_AR] },
  { id: "visits-in", view: "visits", drive: (page) => code(page, "visits", true), proof: { h1: "visits.title" }, more: [DARK, PHONE, PHONE_AR, PHONE_DARK] },
  { id: "prefs", view: "prefs", proof: { h1: "prefs.title" } },
  { id: "prefs-in", view: "prefs", drive: (page) => code(page, "prefs", true), proof: { h1: "prefs.title" }, more: [PHONE] },
  { id: "register", view: "register", proof: { h1: "register.title" }, more: [PHONE] },
  {
    id: "register-done",
    view: "register",
    drive: async (page) => {
      await play(page, "fill-new-patient");
      await press(page, "register.send");
    },
    proof: { h2: "register.thanks", vars: { name: "Ottilie" } },
    more: [PHONE_AR],
  },
  { id: "sooner", view: "sooner", proof: { h1: "sooner.title" }, more: [PHONE] },
  {
    id: "sooner-done",
    view: "sooner",
    drive: async (page) => {
      await play(page, "fill-cormac");
      await press(page, "sooner.join");
    },
    proof: "main section h2, main [role=region] h2",
  },
  { id: "team", view: "team", proof: { h1: "team.title" }, more: [PHONE, PHONE_AR] },
  { id: "findus", view: "findus", proof: { h1: "findUs.title" }, more: [PHONE] },
  { id: "prices", view: "prices", proof: { h1: "prices.title" }, more: [DARK, PHONE_AR] },
  {
    id: "faq-open",
    view: "faq",
    drive: async (page) => {
      await page.locator("main h2 button").first().click();
    },
    proof: { h1: "faq.title" },
  },
  { id: "not-found", view: "notfound", proof: { h1: "pNotFound.title" }, more: [PHONE_AR] },
  // The practice's legal pages (LW): the legal notice with its profession, the privacy notice with its block on health
  // data, the terms with how the contract is made; the band after the footer links all three, the open one current.
  { id: "legal-notice", view: "legal", page: "legal-notice", proof: '[data-legal="profession"]', more: [DARK, PHONE_AR] },
  { id: "legal-privacy", view: "legal", page: "privacy", proof: '[data-legal="health-basis"]', more: [PHONE] },
  { id: "legal-terms", view: "legal", page: "terms", proof: '[data-legal="contract-steps"]', more: [PHONE_DE] },
  // The built-in looks (A3, tokens only), each on a reduced table: finding a time, the booking form with its fee and
  // the kit's press, the confirmation, a legal page; light and dark, a phone, Arabic.
  // F4: the patients' pages behind their surface's gate (`?gate=`, as Adminium would put them): closed, and for
  // invited patients only; the legal band stays.
  { id: "gated-closed", view: "find", gate: "closed", proof: '[data-screen="Gated"]', more: [PHONE_AR] },
  { id: "gated-invited", view: "find", gate: "not-member", proof: '[data-screen="Gated"]', looks: [PHONE] },
  // A4-lite: the desk's Look screen (a manager's), and its Preview shown in place in the demo, marked "not live".
  { id: "desk-look", persona: "clinic", view: "look", proof: { h1: "look.title" }, more: [DARK] },
  {
    id: "look-preview",
    persona: "clinic",
    view: "look",
    drive: async (page) => {
      await page.getByRole("group", { name: await say(page, "look.look") }).getByRole("button", { name: await say(page, "look.clear") }).click();
      await press(page, "look.preview");
    },
    proof: "[data-preview-band]",
    more: [PHONE],
  },
  // Plan 91: the page a review e-mail's link opens (the demo's own link to the latest seen visit, the star tapped in the
  // mail already chosen), sent, and a link that no longer works; and the desk's private Reviews, with a hide's reasons.
  { id: "review-link", view: "review", hash: `#${REVIEW_LINK}&star=4`, proof: { h1: "rv.form.title" }, more: [DARK, PHONE, PHONE_AR] },
  {
    id: "review-link-sent",
    view: "review",
    hash: `#${REVIEW_LINK}&star=5`,
    drive: async (page) => {
      await page.getByRole("textbox", { name: await say(page, "rv.form.body") }).fill("Seen on time, and the desk rang back the same day.");
      await press(page, "rv.form.send");
    },
    proof: { h1: "rv.thanks.title" },
    more: [DARK, PHONE_AR],
  },
  { id: "review-link-gone", view: "review", hash: `#${"x".repeat(40)}`, proof: { h1: "rv.expired.title" }, more: [PHONE_AR] },
  { id: "reviews", persona: "clinic", view: "reviews", proof: { h1: "krv.title" }, more: [DARK, PHONE_AR] },
  {
    id: "reviews-hide",
    persona: "clinic",
    view: "reviews",
    drive: async (page) => {
      await page.locator('main [data-part="review"]').first().getByRole("button", { name: await say(page, "krv.hide"), exact: true }).click();
    },
    proof: "main fieldset",
    at: "main fieldset",
    more: [DARK, PHONE_AR],
  },
  // Hide pressed before a reason is chosen: nothing is picked for the desk, and it says to choose one.
  {
    id: "reviews-hide-unpicked",
    persona: "clinic",
    view: "reviews",
    drive: async (page) => {
      const card = page.locator('main [data-part="review"]').first();
      await card.getByRole("button", { name: await say(page, "krv.hide"), exact: true }).click();
      await card.locator("fieldset").getByRole("button", { name: await say(page, "krv.hide"), exact: true }).click();
    },
    proof: 'main fieldset [role="alert"]',
    at: "main fieldset",
    more: [PHONE_AR],
  },
  // Delete, for the server's Admin: Forms' reasons, "This can't be undone", and the button that does it.
  {
    id: "reviews-delete",
    persona: "clinic",
    view: "reviews",
    drive: async (page) => {
      await page.locator('main [data-part="review"]').first().getByRole("button", { name: await say(page, "krv.st.delete.open"), exact: true }).click();
    },
    proof: 'main [data-part="review"] [role="group"]',
    at: 'main [data-part="review"]',
    more: [DARK, PHONE_AR],
  },
  // And the line and the box right above the booking button while the practice asks; the desk's read-out and its
  // tick on "Book a visit"; and the switch in Desk settings.
  { id: "details-reviews", view: "find", drive: (page) => asking(page).then(() => found(page)), proof: '[data-part="review-notice"]', at: '[data-part="review-notice"]', more: [DARK, PHONE, PHONE_AR] },
  { id: "book-told", persona: "clinic", view: "daysheet", drive: bookTold, proof: '[data-part="book-told-reviews"]', at: '[data-part="book-told-reviews"]', more: [DARK, PHONE_AR] },
  { id: "settings-reviews", persona: "clinic", view: "settings", proof: '[data-part="settings-reviews"]', at: '[data-part="settings-reviews"]', more: [DARK, PHONE_AR] },
  // A patient may say their review is shown (Adminium 0.4.0-rc.10): the site switch on after the warning, the desk's
  // Publish and the published tab, the review page's box and name choice, the block at the foot of Find a time, and
  // the full page. Never the visit type or the clinician on the patients' pages.
  {
    id: "settings-reviews-shown",
    persona: "clinic",
    view: "settings",
    drive: async (page) => {
      await page.getByRole("checkbox", { name: await say(page, "settings.reviews.warningTick"), exact: true }).check();
      await page.getByRole("switch", { name: await say(page, "settings.reviews.show"), exact: true }).click();
      await expect(page.getByRole("switch", { name: await say(page, "settings.reviews.show"), exact: true })).toHaveAttribute("aria-checked", "true");
    },
    proof: '[data-part="settings-reviews-show"]',
    at: '[data-part="settings-reviews-show"]',
    more: [DARK, PHONE_AR],
  },
  { id: "reviews-shown", persona: "clinic", view: "reviews", drive: (page) => showing(page), proof: 'main [data-part="review"]', more: [PHONE_AR] },
  {
    id: "reviews-published",
    persona: "clinic",
    view: "reviews",
    drive: async (page) => {
      await showing(page);
      await page.locator('main [data-part="review"]').first().getByRole("button", { name: await say(page, "krv.publish"), exact: true }).click();
      await expect(page.locator(TOAST)).toHaveCount(0, { timeout: 10_000 });
      await page.getByRole("tab", { name: new RegExp(`^${escape(await say(page, "krv.published"))}`) }).click();
    },
    proof: 'main [role="tabpanel"] [data-part="review"]',
    more: [DARK, PHONE_AR],
  },
  {
    id: "review-link-consent",
    view: "review",
    hash: `#${REVIEW_LINK}&star=4`,
    drive: async (page) => {
      await showing(page);
      await page.getByRole("checkbox").check();
    },
    proof: ".rv-names",
    at: ".rv-names",
    more: [DARK, PHONE, PHONE_AR],
  },
  { id: "find-reviews", view: "find", drive: (page) => showing(page, TWO_PUBLISHED), proof: '[data-part="practice-reviews"] section', at: '[data-part="practice-reviews"] .rv-list', more: [DARK, PHONE, PHONE_AR] },
  { id: "practice-reviews", view: "practicereviews", drive: (page) => showing(page, TWO_PUBLISHED), proof: { h1: "rv.page.title" }, more: [DARK, PHONE_AR] },
  ...(["editorial", "clear"] as const).flatMap((look): State[] => [
    { id: `${look}-find`, look, view: "find", proof: { h1: "find.title" }, more: [DARK, PHONE_AR] },
    { id: `${look}-details-found`, look, view: "find", drive: found, proof: { h1: "details.title" }, looks: [PHONE, PHONE_DARK] },
    { id: `${look}-confirm`, look, view: "confirm", drive: (page) => play(page, "sample-visit"), proof: { h1: "confirm.title", vars: { name: "Cormac" } }, more: [DARK] },
    { id: `${look}-legal-notice`, look, view: "legal", page: "legal-notice", proof: '[data-legal="profession"]', looks: [PHONE_AR] },
  ]),
];

// ── axe ─────────────────────────────────────────────────────────────────────

const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"];

interface Allowed {
  rule: string;
  /** The node's axe target, joined with a space; a pattern matches any part of it. */
  target: RegExp;
  /** Only when axe's summary of the node says this. */
  summary?: RegExp;
  /** Only at this width; both when absent. */
  width?: 390 | 1280;
  /** Only in these states; every state when absent. */
  states?: string[];
  /** Only in this theme; both when absent. */
  theme?: Theme;
  why: string;
}

/**
 * TODAY'S VIOLATIONS, EACH ONE NAMED. Clinic Desk 0.3.5 as it is; A0 fixes nothing.
 * Delete an entry when the app is fixed; never widen one to let a new element through.
 */
const ALLOWED: Allowed[] = [];

/** The two rules this run exists for: each must have looked at something, or the run proves nothing about it. */
const MUST_RUN = ["color-contrast", "target-size"];

function allowed(f: { rule: string; target: string; summary: string }, state: string, l: Look): boolean {
  return ALLOWED.some(
    (a) =>
      a.rule === f.rule &&
      a.target.test(f.target) &&
      (a.summary === undefined || a.summary.test(f.summary)) &&
      (a.width === undefined || a.width === l.width) &&
      (a.states === undefined || a.states.includes(state)) &&
      (a.theme === undefined || a.theme === l.theme),
  );
}

/** `VISUAL_AXE_DUMP=<dir>`: every state's violations written there too, to read the list from (never in CI). */
const DUMP = process.env["VISUAL_AXE_DUMP"];

// ── the run ─────────────────────────────────────────────────────────────────

async function proofOf(page: Page, proof: State["proof"]) {
  if (typeof proof === "string") return page.locator(proof).first();
  if ("h1" in proof) return page.getByRole("heading", { level: 1, name: await say(page, proof.h1, proof.vars ?? {}), exact: true });
  return page.getByRole("heading", { level: 2, name: await say(page, proof.h2, proof.vars ?? {}), exact: true });
}

for (const state of STATES) {
  test.describe(state.id, () => {
    for (const l of state.looks ?? [BASE, ...(state.more ?? [])]) {
      const name = `${state.id}--${l.theme}-${String(l.width)}-${l.lang}`;
      test(name, async ({ page }, info) => {
        const outside: string[] = [];
        const errors: string[] = [];
        page.on("pageerror", (e) => errors.push(e.message));
        page.on("request", (r) => {
          const url = new URL(r.url());
          if (url.protocol !== "data:" && url.protocol !== "blob:" && url.host !== new URL(info.project.use.baseURL!).host) outside.push(r.url());
        });

        await open(page, l, state.view, state.page, state.look, state.persona, state.gate, state.hash);
        if (state.drive !== undefined) await state.drive(page);
        await expect(await proofOf(page, state.proof), `never reached ${JSON.stringify(state.proof)}`).toBeVisible({ timeout: 15_000 });
        await expect(page.locator(TOAST)).toHaveCount(0, { timeout: 10_000 });
        await still(page, state.at ?? "top");

        // Find a time at 1280 is shot whole; every other state as the viewport shows it.
        const whole = state.id === "find" && l.width === 1280;
        const mask = state.mask === undefined ? [] : (await state.mask(page)).map((words) => page.getByRole("button", { name: new RegExp(`^${escape(words)}`) }));
        await expect(page).toHaveScreenshot(`${name}.png`, { fullPage: whole, mask });

        // A rules screen carries no slot in its main: only the frame (announcement, header, footer) is a look's (tier B: every screen).
        expect(await page.locator("main [data-slot]").count(), "a slot inside a screen's main").toBe(0);
        expect(await page.locator("[data-legal] [data-slot], [data-slot] [data-legal]").count(), "a legal part inside a slot").toBe(0);

        // The kit's own checks, on the drawn page: every contract button outside every slot with the kit's class and mark
        // and no skin class, never the amount; no slot inside a rules screen's main.
        await page.addScriptTag({ content: await KIT_CHECKS });
        const kitProblems = await page.evaluate(() => {
          const k = (window as unknown as { __kitChecks: { contractButtonProblems(r: ParentNode): string[]; rulesScreenProblems(r: ParentNode): string[] } }).__kitChecks;
          return { contract: k.contractButtonProblems(document), rules: k.rulesScreenProblems(document) };
        });
        expect(kitProblems).toEqual({ contract: [], rules: [] });

        // Every contract button on the screen is the kit's locked one: its class and mark, outside every slot, never the amount.
        const contracts = await page.locator("[data-kit-contract]").evaluateAll((els) => els.map((e) => ({ kit: e.classList.contains("kit-contract"), inSlot: e.closest("[data-slot], [data-kit-slot]") !== null, words: (e.textContent ?? "").trim() })));
        for (const c of contracts) {
          expect(c.kit, `${c.words}: the kit's class`).toBe(true);
          expect(c.inSlot, `${c.words}: inside a slot`).toBe(false);
          expect(contractLabelProblem(c.words), c.words).toBeNull();
        }

        const result = await new AxeBuilder({ page })
          .withTags(TAGS)
          .options({ rules: { "color-contrast": { enabled: true }, "target-size": { enabled: true } } })
          .analyze();
        const nodes = (rules: typeof result.violations) => rules.flatMap((v) => v.nodes.map((n) => ({ rule: v.id, impact: v.impact ?? "?", target: n.target.join(" "), summary: n.failureSummary ?? "" })));
        const found = nodes(result.violations);
        if (DUMP !== undefined) {
          mkdirSync(DUMP, { recursive: true });
          writeFileSync(join(DUMP, `${name}.json`), JSON.stringify(found, null, 1));
        }
        // What axe could not decide (text over a picture, a gradient) is kept for a reader, not failed on.
        await info.attach("axe.json", { body: JSON.stringify({ violations: found, incomplete: nodes(result.incomplete) }, null, 2), contentType: "application/json" });
        expect(result.passes.length, "axe examined nothing").toBeGreaterThan(0);
        const looked = new Set([...result.passes, ...result.violations, ...result.incomplete].map((r) => r.id));
        for (const rule of MUST_RUN.filter((r) => !(state.noTargets === true && r === "target-size"))) expect(looked.has(rule), `${rule} never ran`).toBe(true);
        expect(
          found.filter((f) => !allowed(f, state.id, l)).map((f) => `${f.rule} (${f.impact}): ${f.target}`),
          `${name}: axe found violations not in ALLOWED`,
        ).toEqual([]);

        expect(outside, "the page reached outside the static server").toEqual([]);
        expect(errors, "the page threw").toEqual([]);
      });
    }
  });
}

// The kit's checks refuse what the lock does not cover: a contract button moved inside a slot, or one carrying a
// skin's class. Proved on the booking form's own "Book and pay", changed in place after it is drawn (no shot).
test("the kit's checks refuse a contract button inside a slot or carrying a skin class", async ({ page }) => {
  await open(page, BASE, "find");
  await details(page);
  await page.addScriptTag({ content: await KIT_CHECKS });
  const problems = await page.evaluate(() => {
    const k = (window as unknown as { __kitChecks: { contractButtonProblems(r: ParentNode): string[] } }).__kitChecks;
    const press = document.querySelector("[data-kit-contract]")!;
    const before = k.contractButtonProblems(document);
    press.classList.add("sk-btn");
    const skinClass = k.contractButtonProblems(document);
    press.classList.remove("sk-btn");
    const slot = document.querySelector("[data-slot]")!;
    slot.appendChild(press);
    const inSlot = k.contractButtonProblems(document);
    return { before, skinClass: skinClass.length, inSlot: inSlot.length };
  });
  expect(problems.before).toEqual([]);
  expect(problems.skinClass).toBeGreaterThan(0);
  expect(problems.inSlot).toBeGreaterThan(0);
});
