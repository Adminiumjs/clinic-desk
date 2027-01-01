/**
 * The practice's legal parts on the patients' pages: which pages the band links, the terms only while the EU's
 * consumer parts show, the version sent only where the install takes it, the profession and the health-data block
 * drawn on their pages, and "How your contract is made" for a booking with a fee (the kit's, in every language).
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { NO_LEGAL, readLegal, versionColumns, versionToSend, type LegalTexts } from "../../data/legal.ts";
import type { Settings } from "../../data/types.ts";
import { DEMO_LEGAL } from "../../demo/legal.ts";
import { I18nProvider } from "../../i18n/index.tsx";
import { LOCALE_TAGS } from "../../i18n/locales.ts";
import { setAmbient } from "../../i18n/ambient.ts";
import { bandLinks, bookingSteps, euPartsOn, LEGAL_PAGES, legalPath, offered, pageName, written } from "./legal.ts";
import { Business, HealthData } from "./LegalPage.tsx";

const settings = (eu: number | null | undefined, sells: boolean | null = null) => ({ eu_on: eu, sells_eu: sells }) as unknown as Settings;
const draw = (node: React.ReactNode) => renderToStaticMarkup(<I18nProvider>{node}</I18nProvider>);

describe("the practice's legal pages on the patients' side", () => {
  it("links each page written, the terms only while the EU's consumer parts show, and nothing for none", () => {
    expect(bandLinks(settings(1), DEMO_LEGAL).map((l) => l.to)).toEqual(["legal-notice", "terms", "privacy"]);
    // Outside the EU's parts (empty, as Adminium works it out): the terms are not offered.
    expect(bandLinks(settings(null), DEMO_LEGAL).map((l) => l.to)).toEqual(["legal-notice", "privacy"]);
    expect(offered(settings(null), "terms")).toBe(false);
    // An install that serves no switch (0.3.5) reads as on, as every practice did before.
    expect(euPartsOn(settings(undefined))).toBe(true);
    // A page not written is never linked; none written, no band.
    const one: LegalTexts = { ...NO_LEGAL, version: 1, texts: { privacy: "We keep your name." } };
    expect(bandLinks(settings(1), one).map((l) => l.to)).toEqual(["privacy"]);
    expect(written(one, "terms")).toBe(false);
    expect(bandLinks(settings(1), NO_LEGAL)).toEqual([]);
    expect(LEGAL_PAGES.map(legalPath)).toEqual(["legal/legal-notice", "legal/terms", "legal/privacy"]);
  });

  it("names each page in the reader's language with Adminium Studio's own words", () => {
    expect(LEGAL_PAGES.map(pageName)).toEqual(["Legal notice", "Terms and conditions", "Privacy"]);
  });

  it("sends the version shown only to a door whose install takes it", () => {
    expect(versionToSend({ "pub-book": "legal_version" }, "pub-book", 3)).toEqual({ legal_version: "3" });
    // An install on 0.3.5 names no column; a page with nothing published sends none either.
    expect(versionToSend({}, "pub-book", 3)).toEqual({});
    expect(versionToSend({ "pub-book": "legal_version" }, "pub-book", null)).toEqual({});
    expect(versionToSend({ "pub-book": "legal_version" }, null, 3)).toEqual({});
    expect(versionColumns({})).toEqual({});
    expect(versionColumns({ legal: { scope: "x", version: 2, legalVersion: { a: "legal_version" } } })).toEqual({ a: "legal_version" });
  });

  it("reads none for any failure, and keeps only the texts written", async () => {
    expect(await readLegal({ legal: () => Promise.reject(new Error("an older Adminium")) })).toEqual(NO_LEGAL);
    const read = await readLegal({
      legal: async () => ({ version: 2, publishedAt: "2026-07-01T09:00:00Z", texts: { privacy: { body: "Ours.", source: "own" }, terms: { body: "  ", source: "own" }, withdrawal_info: { body: "x", source: "server" } }, identity: null }),
    });
    expect(read).toEqual({ version: 2, publishedAt: "2026-07-01T09:00:00Z", texts: { privacy: "Ours." }, identity: null });
  });

  it("draws the business and its profession on the legal notice, and the health-data basis on the privacy notice", () => {
    const business = draw(<Business identity={DEMO_LEGAL.identity} />);
    for (const want of ["Professional details", "Professional title", "Doctor (general practice)", "Granted in", "United Kingdom", "Chamber", "Sample Medical Chamber", "https://example.org/professional-rules", "Represented by"]) {
      expect(business, want).toContain(want);
    }
    // No profession given: no block for it.
    expect(draw(<Business identity={{ name: "Rowan Health" }} />)).not.toContain("Professional details");
    const health = draw(<HealthData />);
    expect(health).toContain("Where the GDPR applies, we do so on the basis of its Art. 9(2)(h)");
    expect(health).toContain('data-legal="health-basis"');
  });

  it("says how a booking with a fee is made, in every language the pages speak, missing nothing", () => {
    for (const tag of LOCALE_TAGS) {
      setAmbient(tag, ((k: string) => k) as never, (() => "") as never, (() => "") as never);
      const steps = bookingSteps({ name: "My visits", href: "https://practice.test/my-visits" });
      expect(steps.missing, tag).toEqual([]);
      expect(steps.steps.length, tag).toBeGreaterThan(1);
    }
    setAmbient("en-US", ((k: string) => k) as never, (() => "") as never, (() => "") as never);
  });
});
