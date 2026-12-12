// @vitest-environment happy-dom
/**
 * The words people changed in Adminium, read over the app's own.
 *
 * A side's config names where the changed words are and which languages the
 * server offers. The page then offers those languages (a language the server
 * added included, which the host's language may now name), reads the changed
 * words of this side's parts once per language, lays them over the shipped
 * ones, falls back to English for a word nobody wrote, and never shows a key.
 * Plural forms are the language's own, as `Intl` names them. Nothing named,
 * nothing changes and nothing is asked.
 */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { bookWords } from "../screens/patient/law.tsx";
import { I18nProvider, lookUp, pluralForm, pluralOrder, setHostLocale, useI18n } from "./index.tsx";
import { isLocaleTag, LOCALE_TAGS, nativeName, offeredTags, resolveLocale } from "./locales.ts";
import { registerAddOnMessages } from "./messages/index.ts";
import { changedWords, partsOfSide, servedLanguages, setServedWords } from "./served.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SWAHILI = { tag: "sw-KE", name: "Kiswahili", dir: "ltr", plurals: ["one", "other"] };
const SHIPPED = ["en-US", "de-DE", "fr-FR", "da-DK", "cs-CZ", "ar-EG", "zh-CN", "zh-TW"].map((tag) => ({ tag, name: tag, dir: tag === "ar-EG" ? "rtl" : "ltr", plurals: [] }));

/** A server answering `_words/<part>/<tag>.json` from a table, counting what it was asked. */
function server(table: Record<string, Record<string, string>>) {
  const asked: string[] = [];
  const fetchImpl = vi.fn(async (url: string | URL | Request) => {
    const at = String(url);
    asked.push(at);
    const m = /_words\/([a-z]+)\/([^/?]+)\.json/.exec(at);
    const words = m === null ? undefined : table[`${m[1]}/${decodeURIComponent(m[2]!)}`];
    return words === undefined ? new Response("<!doctype html>", { status: 404 }) : Response.json(words);
  }) as unknown as typeof fetch;
  return { fetchImpl, asked };
}

afterEach(() => {
  setServedWords(null);
  vi.unstubAllGlobals();
});

describe("the config", () => {
  it("names nothing on an older server: the app's own eight languages, no words asked", async () => {
    setServedWords({ appName: "Rowan Health" });
    expect(servedLanguages()).toBeNull();
    expect(offeredTags()).toEqual(["en-US", "de-DE", "fr-FR", "cs-CZ", "da-DK", "zh-CN", "zh-TW", "ar-EG"]);
    const { fetchImpl, asked } = server({});
    expect(await changedWords("de-DE", { side: "customer", fetchImpl })).toEqual({ screens: {}, legal: {} });
    expect(asked).toEqual([]);
  });

  it("offers the server's languages in its order, with its name and direction, and drops a broken entry", () => {
    setServedWords({ languages: [SHIPPED[0], { tag: "sw_KE", name: "Kiswahili", dir: "ltr", plurals: ["one", "other"] }, { tag: 7 }, { tag: "de-DE", name: "Deutsch" }, { tag: "sw-KE" }] });
    expect(offeredTags()).toEqual(["en-US", "sw-KE", "de-DE"]);
    expect(nativeName("sw-KE")).toBe("Kiswahili");
    expect(isLocaleTag("sw-KE")).toBe(true);
    expect(isLocaleTag("fr-FR")).toBe(false);
    expect(resolveLocale(["sw"])).toBe("sw-KE");
    expect(resolveLocale(["fr-FR"])).toBe("en-US");
  });

  it("serves a staff side its staff and shared parts, a customer side its customer and shared parts", () => {
    expect(partsOfSide("staff")).toEqual(["staff", "shared"]);
    expect(partsOfSide("customer")).toEqual(["customer", "shared"]);
    expect(partsOfSide(null)).toEqual([]);
  });

  it("asks each part of a language once, with the version, and takes a failed ask as no change", async () => {
    setServedWords({ translations: { v: 4, base: "/apps/clinic/customer/_words" } });
    const { fetchImpl, asked } = server({ "customer/de-DE": { "preview.band": "Vorschau" }, "legal/de-DE": { "buttons.book": "ignored by the kit" } });
    const first = await changedWords("de-DE", { side: "customer", fetchImpl });
    const again = await changedWords("de-DE", { side: "customer", fetchImpl });
    expect(again).toBe(first);
    expect(first.screens).toEqual({ "preview.band": "Vorschau" });
    expect(asked.sort()).toEqual([
      "/apps/clinic/customer/_words/customer/de-DE.json?v=4",
      "/apps/clinic/customer/_words/legal/de-DE.json?v=4",
      "/apps/clinic/customer/_words/shared/de-DE.json?v=4",
    ]);
  });
});

describe("a word", () => {
  it("is the changed word, else the shipped one, else English, and never the key", () => {
    expect(lookUp("preview.band", "de-DE", { "preview.band": "Vorschau" })).toEqual({ raw: "Vorschau", tag: "de-DE" });
    expect(lookUp("preview.band", "de-DE", {})?.tag).toBe("de-DE");
    expect(lookUp("preview.band", "sw-KE", {})).toEqual({ raw: lookUp("preview.band", "en-US", {})!.raw, tag: "en-US" });
    expect(lookUp("preview.band", "sw-KE", { "preview.band": "Hakikisho" })).toEqual({ raw: "Hakikisho", tag: "sw-KE" });
    expect(lookUp("no.such.key", "de-DE", {})).toBeNull();
  });

  it("that is locked keeps the shipped words in the app's languages, and takes what was written in an added one", () => {
    expect(lookUp("texts.box.label", "de-DE", { "texts.box.label": "SMS bitte" })).toEqual(lookUp("texts.box.label", "de-DE", {}));
    expect(lookUp("texts.box.label", "de-DE", {})?.raw).toBe("Erinnerungen an meine Termine per SMS");
    expect(lookUp("texts.box.label", "sw-KE", { "texts.box.label": "Nitumie vikumbusho" })).toEqual({ raw: "Nitumie vikumbusho", tag: "sw-KE" });
  });

  it("of an add-on is its own, shipped in the add-on's languages and English in a language the server added", () => {
    registerAddOnMessages("words-probe", Object.fromEntries(LOCALE_TAGS.map((tag) => [tag, { "addon.words-probe.hello": tag === "de-DE" ? "Hallo" : `Hello (${tag})` }])));
    expect(lookUp("addon.words-probe.hello", "de-DE", {})).toEqual({ raw: "Hallo", tag: "de-DE" });
    expect(lookUp("addon.words-probe.hello", "sw-KE", {})).toEqual({ raw: "Hello (en-US)", tag: "en-US" });
  });

  it("takes the plural forms of the language it is written in, for any tag", () => {
    expect(pluralOrder("fr-FR")).toEqual(["one", "many", "other"]);
    expect(pluralOrder("cs-CZ")).toEqual(["one", "few", "many", "other"]);
    expect(pluralOrder("sw-KE")).toEqual(["one", "other"]);
    expect(pluralOrder("not a tag")).toEqual(["other"]);
    expect(pluralForm("{count} kitu|{count} vitu", 1, "sw-KE")).toBe("{count} kitu");
    expect(pluralForm("{count} kitu|{count} vitu", 3, "sw-KE")).toBe("{count} vitu");
    expect(pluralForm("{n} kus|{n} kusy|{n} kusu|{n} kusů", 1.5, "cs-CZ")).toBe("{n} kusu");
  });
});

describe("the legal lines", () => {
  it("stay the kit's own in its languages, and in an added language read the written words over English", () => {
    expect(bookWords("de-DE", { "buttons.book": "Kaufen" })).toBe("Zahlungspflichtig buchen");
    expect(bookWords("sw-KE")).toBe(bookWords("en-US"));
    expect(bookWords("sw-KE", { "buttons.book": "Weka miadi na ulipe" })).toBe("Weka miadi na ulipe");
  });
});

describe("the page", () => {
  let root: Root;
  let host: HTMLElement;
  let seen: ReturnType<typeof useI18n>;

  function Probe() {
    seen = useI18n();
    return <p>{seen.t("preview.band")}</p>;
  }

  beforeEach(() => {
    host = document.createElement("div");
    document.body.append(host);
  });
  afterEach(() => {
    act(() => root.unmount());
    host.remove();
  });

  it("opens in a language the server added, its changed words over English, and the legal kit's written words", async () => {
    const { fetchImpl } = server({ "shared/sw-KE": {}, "customer/sw-KE": { "preview.band": "Hakikisho" }, "legal/sw-KE": { "buttons.book": "Weka miadi na ulipe" } });
    vi.stubGlobal("fetch", fetchImpl);
    setServedWords({ translations: { v: 1, base: "/_words/" }, languages: [SHIPPED[0], SWAHILI] });
    await changedWords("sw-KE", { side: "customer" });
    setHostLocale("sw_KE");
    root = createRoot(host);
    await act(async () => root.render(<I18nProvider><Probe /></I18nProvider>));
    expect(seen.locale).toBe("sw-KE");
    expect(document.documentElement.getAttribute("lang")).toBe("sw-KE");
    expect(host.textContent).toBe("Hakikisho");
    expect(bookWords(seen.locale, seen.legal)).toBe("Weka miadi na ulipe");
    // A word nobody wrote in Swahili is the English, never its key.
    expect(seen.t("preview.live")).toBe("Make it live");
  });
});
