/**
 * A tiny, dependency-free i18n runtime for this example app.
 *
 * Deliberately not i18next: the app ships as a self-contained demo people
 * clone and read, so a ~250-line context beats a 40 KB dependency. It covers
 * exactly what the app needs — message lookup with `{placeholder}`
 * substitution, a persisted locale, `lang`/`dir` stamping on <html>, and
 * memoized `Intl` formatters for money, numbers and dates.
 *
 * Where a word comes from, first to last:
 *   1. the words people changed in Adminium for this language (`served.ts`,
 *      from Adminium 0.3.99), this side's parts only;
 *   2. the words this app ships in that language (`translations/`), with the
 *      words a registered add-on brought;
 *   3. English. A language the server added and nobody wrote a word of reads
 *      English throughout; a key is never shown.
 *
 * Plurals: `t()` takes an optional `count`, and a message may carry
 * `|`-separated variants selected through `Intl.PluralRules`, e.g.
 *   "{count} deal|{count} deals"                                   (en: one|other)
 *   "{count} obchod|{count} obchody|{count} obchodu|{count} obchodů" (cs: one|few|many|other)
 * One form per plural category of the word's language, in CLDR's order (zero,
 * one, two, few, many, other), the categories being the ones `Intl` names for
 * that language — so any language the server offers writes its own forms, and a
 * word read in English takes English's.
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import { tenantCurrency } from "./ambient.ts";

import {
  DEFAULT_LOCALE,
  asTag,
  dirFor,
  isLocaleTag,
  isShippedTag,
  resolveLocale,
  type LocaleTag,
} from "./locales.ts";
import { LOCKED, MESSAGES, type MessageKey } from "./messages/index.ts";
import { changedNow, changedWords, NO_CHANGES, type ChangedWords } from "./served.ts";
import { mountKey } from "../lib/mountKey.ts";

const STORAGE_KEY = mountKey("clinic-desk-locale");

/** CLDR's plural categories, in the order translators write `|` variants. */
const CLDR_ORDER: readonly Intl.LDMLPluralRule[] = ["zero", "one", "two", "few", "many", "other"];

/** A language's plural categories in CLDR's order, as `Intl` names them; `other` alone for a tag it cannot read. */
export function pluralOrder(tag: string): Intl.LDMLPluralRule[] {
  try {
    const categories = new Intl.PluralRules(tag).resolvedOptions().pluralCategories;
    return CLDR_ORDER.filter((category) => categories.includes(category));
  } catch {
    return ["other"];
  }
}

/** The form of a `|` word for `count`, in the language the word is written in. */
export function pluralForm(raw: string, count: number, tag: string): string {
  const variants = raw.split("|");
  let category: Intl.LDMLPluralRule = "other";
  try {
    category = new Intl.PluralRules(tag).select(count);
  } catch {
    // A tag Intl cannot read has one form.
  }
  const idx = pluralOrder(tag).indexOf(category);
  return variants[idx === -1 ? variants.length - 1 : Math.min(idx, variants.length - 1)]!;
}

/**
 * A word in one language: the changed word, the shipped one (an add-on's among them), else English, and the language
 * it is written in (its plural forms are that language's). A locked key takes no change in a language the app ships:
 * the words the consent log keeps are the words shown.
 */
export function lookUp(key: string, tag: LocaleTag, changed: Readonly<Record<string, string>>): { raw: string; tag: LocaleTag } | null {
  const edited = isShippedTag(tag) && LOCKED.has(key) ? undefined : changed[key];
  if (edited !== undefined && edited !== "") return { raw: edited, tag };
  const own = isShippedTag(tag) ? MESSAGES[tag][key] : undefined;
  if (own !== undefined && own !== "") return { raw: own, tag };
  const english = MESSAGES[DEFAULT_LOCALE][key];
  return english === undefined ? null : { raw: english, tag: DEFAULT_LOCALE };
}

export type TFunction = (
  key: MessageKey,
  params?: Record<string, string | number>,
  count?: number,
) => string;

/**
 * The same lookup, over a key THIS APP DOES NOT OWN.
 *
 * An add-on's strings arrive at registration rather than at compile time
 * (`messages/index.ts` sets out the whole trade), so their keys are not members
 * of `MessageKey` and the compiler cannot check them. They are also never
 * written down in this app: they arrive on the add-on object as `lineKey`,
 * `whatKey` and the two disconnect keys, so what a screen has in its hand is a
 * `string` and the question is only how to render it.
 *
 * A SEPARATE FUNCTION RATHER THAN A CAST AT EACH CALL SITE. `t(addOn.lineKey as
 * never)` is what the other hosts in this fleet write, and it works; it also
 * teaches every reader of a screen file that a cast next to a slot is ordinary,
 * in an app whose one payload contract is enforced by there being no casts.
 * One named function says the true thing instead: this key is unchecked, and
 * `registerAddOnMessages` is what took the compiler's job over.
 */
export type TAddOnFunction = (
  key: string,
  params?: Record<string, string | number>,
) => string;

interface I18nValue {
  locale: LocaleTag;
  dir: "ltr" | "rtl";
  setLocale: (t: LocaleTag) => void;
  t: TFunction;
  /** Render a key an add-on contributed. See `TAddOnFunction`. */
  tAddOn: TAddOnFunction;
  /**
   * The legal kit's words written in Adminium for this language (by the kit's ids), for `kitWordsIn`: empty in the
   * kit's own languages, where its words are locked, and wherever nobody wrote any.
   */
  legal: Readonly<Record<string, string>>;
  /** Currency is a property of the money, not of the reader's language. */
  money: (value: number, currency?: string) => string;
  number: (n: number, opts?: Intl.NumberFormatOptions) => string;
  date: (d: Date | number, opts?: Intl.DateTimeFormatOptions) => string;
}

const I18nContext = createContext<I18nValue | null>(null);

/**
 * The locale the Adminium host frame pushed, and the live setter that applies
 * it.
 *
 * Module scope because it arrives from the embed bridge BEFORE React mounts —
 * the host hands over its locale during the handshake — and again later when an
 * operator switches language in the dashboard. Neither is persisted: the host's
 * language is the host's setting, and writing it here would leave the app stuck
 * in it once opened standalone.
 */
let hostLocale: LocaleTag | null = null;
let applyLocale: ((t: LocaleTag) => void) | null = null;

/**
 * The host's language. One the page offers is taken — the eight it ships, or one the server added and names in
 * its config (`languages`) — written as `de-DE` whatever spelling the host used; any other leaves the app's own.
 */
export function setHostLocale(tag: string): void {
  const offered = asTag(tag);
  if (offered === null || !isLocaleTag(offered)) return; // a language the page does not offer leaves the app's own
  hostLocale = offered;
  applyLocale?.(offered);
}

/** The language the page opens in: the host's, else the one chosen before, else the browser's best offered match. */
export function initialLocale(): LocaleTag {
  if (hostLocale !== null) return hostLocale;
  try {
    const stored = asTag(localStorage.getItem(STORAGE_KEY));
    if (isLocaleTag(stored)) return stored;
  } catch {
    // Private mode / storage disabled — fall through to the browser's list.
  }
  return resolveLocale(navigator.languages ?? [navigator.language]);
}

/** Reads the changed words of the language the page opens in, so the first frame already shows them. Never throws. */
export async function preloadChangedWords(): Promise<void> {
  await changedWords(initialLocale());
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<LocaleTag>(initialLocale);
  const dir = dirFor(locale);
  // The changed words, kept with the language they are for: a switch never shows another language's.
  const [changed, setChanged] = useState<{ tag: LocaleTag; words: ChangedWords }>(() => ({ tag: locale, words: changedNow(locale) ?? NO_CHANGES }));

  useEffect(() => {
    let live = true;
    void changedWords(locale).then((words) => {
      if (live) setChanged((was) => (was.tag === locale && was.words === words ? was : { tag: locale, words }));
    });
    return () => {
      live = false;
    };
  }, [locale]);

  // Stamp <html> so CSS logical properties resolve and screen readers announce
  // the right language. This is the single switch that turns RTL on.
  // Register the un-persisted setter for `setHostLocale`, so a language flip in
  // the dashboard restyles this frame live rather than on next load.
  useEffect(() => {
    applyLocale = setLocaleState;
    return () => {
      applyLocale = null;
    };
  }, []);

  useEffect(() => {
    const el = document.documentElement;
    el.setAttribute("lang", locale);
    el.setAttribute("dir", dir);
  }, [locale, dir]);

  const setLocale = useCallback((next: LocaleTag) => {
    setLocaleState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Not being able to remember the choice is not a reason to refuse it.
    }
  }, []);

  const value = useMemo<I18nValue>(() => {
    const words = changed.tag === locale ? changed.words : NO_CHANGES;
    const nf = new Intl.NumberFormat(locale);

    /* One implementation, over a plain `string`, so the two views below differ
     * in what the COMPILER will accept and in nothing else. A second lookup
     * would be a second place for the plural and placeholder rules to live. */
    const lookup = (
      key: string,
      params?: Record<string, string | number>,
      count?: number,
    ): string => {
      const found = lookUp(key, locale, words.screens);
      // Every key of the app's own is typed off the English, so `found` is never null for one; a key built at run
      // time, or an add-on's that never registered, names no word and says nothing rather than show itself.
      let raw = found?.raw ?? "";

      if (count !== undefined && found !== null && raw.includes("|")) raw = pluralForm(raw, count, found.tag);

      const all = count === undefined ? params : { count, ...params };
      if (!all) return raw;
      return raw.replace(/\{(\w+)\}/g, (m: string, name: string) =>
        name in all ? String(all[name as keyof typeof all]) : m,
      );
    };

    const t: TFunction = (key, params, count) => lookup(key, params, count);
    const tAddOn: TAddOnFunction = (key, params) => lookup(key, params);

    return {
      locale,
      dir,
      setLocale,
      t,
      tAddOn,
      legal: words.legal,
      money: (v, currency = tenantCurrency()) =>
        // Pence when there are any (a part payment of 12.50 is not "13"), none
        // on a whole amount; the plain symbol ("£", not "UK£") in every language.
        new Intl.NumberFormat(locale, {
          style: "currency",
          currency,
          currencyDisplay: "narrowSymbol",
          ...(Math.round(v * 100) % 100 === 0 ? { minimumFractionDigits: 0, maximumFractionDigits: 0 } : {}),
        }).format(v),
      number: (n, opts) =>
        opts ? new Intl.NumberFormat(locale, opts).format(n) : nf.format(n),
      date: (d, opts) => new Intl.DateTimeFormat(locale, opts).format(d),
    };
  }, [locale, dir, setLocale, changed]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nValue {
  const ctx = useContext(I18nContext);
  if (ctx === null) throw new Error("useI18n must be used inside <I18nProvider>");
  return ctx;
}

/** Shorthand for the common case. */
export function useT(): TFunction {
  return useI18n().t;
}

export { LOCALES, LOCALE_TAGS, DEFAULT_LOCALE, nativeName, offeredTags, type LocaleTag, type ShippedTag } from "./locales.ts";
export type { MessageKey } from "./messages/index.ts";
