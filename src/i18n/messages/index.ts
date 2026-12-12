/**
 * The message registry: the words this app ships, from `translations/`.
 *
 * The screens' words are in the folder Adminium reads (`translations/<part>/<tag>.json`):
 * `staff` (the desk), `customer` (the patients' pages) and `shared` (both),
 * each key in one part only. This module is the only place that knows they
 * are separate: it puts the three parts of a language together, which is what
 * the runtime looks keys up in, under the words people changed in Adminium.
 *
 * A word is changed in the folder, never here (see "This app's words" in the
 * README); a new key goes into every language's file of its part, and
 * `npm run words` files it where its screen is.
 *
 * ── AN ADD-ON'S STRINGS ARE NOT IMPORTED HERE, AND WHAT THAT COST ───────────
 *
 * The obvious arrangement is an `import … from '../../add-ons/vendor/…'` line
 * folded into the bundle and into the `MessageKey` union, which would give an
 * add-on's keys the same compile-time guarantees this app's own keys have. It
 * is the wrong trade: it makes this app's key vocabulary a function of which
 * add-ons happen to be vendored, and it makes this file — the i18n core — name
 * one. An app that has to be edited to accept a second add-on does not have an
 * add-on seam.
 *
 * So an add-on REGISTERS its bundle (`registerAddOnMessages`, called from
 * `add-ons/registry.ts` at module load), and here is the honest accounting:
 *
 *   LOST   — an add-on's keys are not members of `MessageKey`, so a typo in one
 *            is not caught by the compiler. Nothing in this app writes one down
 *            anyway: they arrive on the add-on object, as `lineKey`, `whatKey`
 *            and the two disconnect keys, and are rendered through `tAddOn`.
 *   LOST   — a locale missing a key inside an add-on's bundle is not a compile
 *            error HERE. It still is in the add-on's own repository, where the
 *            person who can fix it works.
 *   LOST   — an add-on's words are not in this app's `translations/`, so they
 *            are not offered for changing in Adminium as this app's words.
 *   KEPT   — the guarantee itself, moved from the type checker to
 *            `registerAddOnMessages`, which walks the bundle at registration
 *            and throws naming the add-on, the locale and the key. It runs on
 *            every boot, including the demo, so it cannot be skipped the way a
 *            test can.
 *   KEPT   — every key of this app's own is typed off the English.
 */
import { LOCALE_TAGS, type ShippedTag } from "../locales.ts";
import folderIndex from "../../../translations/index.json" with { type: "json" };
import customerAr from "../../../translations/customer/ar-EG.json" with { type: "json" };
import customerCs from "../../../translations/customer/cs-CZ.json" with { type: "json" };
import customerDa from "../../../translations/customer/da-DK.json" with { type: "json" };
import customerDe from "../../../translations/customer/de-DE.json" with { type: "json" };
import customerEn from "../../../translations/customer/en-US.json" with { type: "json" };
import customerFr from "../../../translations/customer/fr-FR.json" with { type: "json" };
import customerZhCn from "../../../translations/customer/zh-CN.json" with { type: "json" };
import customerZhTw from "../../../translations/customer/zh-TW.json" with { type: "json" };
import sharedAr from "../../../translations/shared/ar-EG.json" with { type: "json" };
import sharedCs from "../../../translations/shared/cs-CZ.json" with { type: "json" };
import sharedDa from "../../../translations/shared/da-DK.json" with { type: "json" };
import sharedDe from "../../../translations/shared/de-DE.json" with { type: "json" };
import sharedEn from "../../../translations/shared/en-US.json" with { type: "json" };
import sharedFr from "../../../translations/shared/fr-FR.json" with { type: "json" };
import sharedZhCn from "../../../translations/shared/zh-CN.json" with { type: "json" };
import sharedZhTw from "../../../translations/shared/zh-TW.json" with { type: "json" };
import staffAr from "../../../translations/staff/ar-EG.json" with { type: "json" };
import staffCs from "../../../translations/staff/cs-CZ.json" with { type: "json" };
import staffDa from "../../../translations/staff/da-DK.json" with { type: "json" };
import staffDe from "../../../translations/staff/de-DE.json" with { type: "json" };
import staffEn from "../../../translations/staff/en-US.json" with { type: "json" };
import staffFr from "../../../translations/staff/fr-FR.json" with { type: "json" };
import staffZhCn from "../../../translations/staff/zh-CN.json" with { type: "json" };
import staffZhTw from "../../../translations/staff/zh-TW.json" with { type: "json" };

type Words = Readonly<Record<string, string>>;

/**
 * One language's words: the shared part, then the patients' pages' and the desk's (no key is in two). A fresh
 * object, so an add-on's registration adds to it and never to the imported files.
 */
const language = (shared: Words, customer: Words, staff: Words): Record<string, string> => ({ ...shared, ...customer, ...staff });

/** The words of every language the app ships, by tag. A language the server added has none here: it reads English under its changed words. */
export const MESSAGES: Record<ShippedTag, Record<string, string>> = {
  "en-US": language(sharedEn, customerEn, staffEn),
  "de-DE": language(sharedDe, customerDe, staffDe),
  "fr-FR": language(sharedFr, customerFr, staffFr),
  "da-DK": language(sharedDa, customerDa, staffDa),
  "cs-CZ": language(sharedCs, customerCs, staffCs),
  "ar-EG": language(sharedAr, customerAr, staffAr),
  "zh-CN": language(sharedZhCn, customerZhCn, staffZhCn),
  "zh-TW": language(sharedZhTw, customerZhTw, staffZhTw),
};

/**
 * The keys nobody may change in the languages the app ships (`translations/index.json`, `locked`): the texts box's
 * words, which the consent log keeps as shipped. A server refuses an edit to them there; the page ignores one too.
 */
export const LOCKED: ReadonlySet<string> = new Set(folderIndex.locked);

/** Keys are typed off English — the source of truth — so a typo is a compile error. */
export type MessageKey = keyof typeof sharedEn | keyof typeof customerEn | keyof typeof staffEn;

/** One add-on's bundle, as it travels on the add-on object. */
export type AddOnMessages = Readonly<Record<string, Readonly<Record<string, string>>>>;

/** Which add-ons have registered strings, for the suite that checks they all did. */
const registered = new Set<string>();

export function registeredAddOnMessageKeys(): readonly string[] {
  return [...registered].sort();
}

/**
 * Merge an add-on's strings into the runtime bundle, refusing a bundle that is
 * not complete in all eight locales.
 *
 * THIS THROWS, AND LOUDLY, ON PURPOSE. The check it replaces was a type error,
 * and the failure it guards against — a key present in English and missing in
 * Arabic — renders a raw dotted key on a screen in exactly one of eight
 * languages, which is the failure nobody notices until a reader complains. A
 * boot that dies with the add-on, the locale and the key named is strictly
 * better than a practice running with a hole in its Arabic.
 *
 * `Object.assign(MESSAGES[locale], bundle[locale])` in a loop is four lines,
 * works, passes every test in this repo, and silently accepts an add-on missing
 * three locales. That is the version this function exists instead of.
 *
 * A key that COLLIDES with one already in the bundle is refused for the same
 * reason a later area silently winning a collision is refused above: it is how
 * an add-on ends up quietly rewriting this app's own copy, and on a clinic's
 * screens that is a sentence nobody agreed to.
 */
export function registerAddOnMessages(addOnKey: string, bundle: AddOnMessages): void {
  const english = bundle["en-US"];
  if (english === undefined) {
    throw new Error(`add-on "${addOnKey}" registered no en-US strings`);
  }

  const keys = Object.keys(english);
  for (const locale of LOCALE_TAGS) {
    const localeBundle = bundle[locale];
    if (localeBundle === undefined) {
      throw new Error(`add-on "${addOnKey}" is missing the ${locale} locale entirely`);
    }
    for (const key of keys) {
      const value = localeBundle[key];
      if (typeof value !== "string" || value.trim() === "") {
        throw new Error(`add-on "${addOnKey}" is missing ${locale} for "${key}"`);
      }
    }
  }

  for (const key of keys) {
    if (MESSAGES["en-US"][key] !== undefined) {
      throw new Error(`add-on "${addOnKey}" would overwrite the existing message key "${key}"`);
    }
  }

  /* Mutating the same objects rather than rebuilding `MESSAGES` is what lets
   * the i18n provider hold a reference to a locale's bundle across a
   * registration — and registration happens at module load, before any of them
   * is read, so nothing is ever read half-merged. */
  for (const locale of LOCALE_TAGS) Object.assign(MESSAGES[locale], bundle[locale]);
  registered.add(addOnKey);
}
