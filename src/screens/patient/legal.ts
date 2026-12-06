/**
 * The practice's legal parts on the patients' pages (product research, not legal advice).
 *
 *   - THE TEXTS are the practice's own, kept by Adminium for this install (0.3.86+): a legal notice, a privacy notice
 *     and its terms, each drawn through legal-kit's small Markdown as text, never as HTML (`LegalPage.tsx`).
 *   - THE LEGAL NOTICE adds the business as Adminium serves it, its profession among it: the title and where it was
 *     granted, the chamber, and where the profession's rules are read (section 5(1) no. 5 DDG).
 *   - THE PRIVACY NOTICE adds the practice's own block on health data: what a visit is for is health data, used on
 *     the basis of Art. 9(2)(h) GDPR (health care).
 *   - THE BAND, after the footer on every patients' screen and never in a slot, links only the pages the practice
 *     has written (Studio tells the owner what is missing), the terms only while the EU's consumer parts show.
 *     Nothing to link: no band at all.
 *   - HOW THE CONTRACT IS MADE (legal-kit's `contractSteps`, kind `book`): folded above the fee before the press that
 *     books a visit with a fee, and open on the terms page, from the practice's own facts only: it keeps every
 *     visit, confirms every booking by e-mail, shows it in My visits, the pages' languages, no code of conduct.
 *   - Treatment contracts carry no right of withdrawal (section 312(2) no. 7 BGB): no withdrawal page, no "Cancel a
 *     contract".
 */
import { contractSteps, euOn, LOCALES as KIT_LOCALES, parse, type Block, type ContractSteps, type Locale } from "@adminiumjs/legal-kit";
import { labels } from "@adminiumjs/legal-kit/manifest";

import { NO_LEGAL, type LegalKind, type LegalTexts } from "../../data/legal.ts";
import type { Settings } from "../../data/types.ts";
import { locale } from "../../i18n/ambient.ts";
import { LOCALES } from "../../i18n/locales.ts";

/** A legal page's address after `legal/`, and the route id a skin's link names it by. */
export const LEGAL_PAGES = ["legal-notice", "terms", "privacy"] as const;
export type LegalPage = (typeof LEGAL_PAGES)[number];

/** The kind of text each page shows. */
export const KIND_OF: Record<LegalPage, LegalKind> = { "legal-notice": "legal_notice", terms: "terms", privacy: "privacy" };

export const isLegalPage = (page: unknown): page is LegalPage => typeof page === "string" && (LEGAL_PAGES as readonly string[]).includes(page);

/** Where a legal page is, under the patients' mount. */
export const legalPath = (page: LegalPage): string => `legal/${page}`;

const LABEL_OF = { "legal-notice": "legalNotice", terms: "terms", privacy: "privacy" } as const;

/** The page's language as the kit knows it (one of the eight; else US English). */
export const kitLocale = (): Locale => ((KIT_LOCALES as readonly string[]).includes(locale()) ? locale() : "en-US") as Locale;

/** A page's name, in the reader's language: the same words as Adminium's Studio (the legal kit's). */
export function pageName(page: LegalPage): string {
  const words = labels(LABEL_OF[page]);
  return words[kitLocale()] ?? words["en-US"];
}

/** Whether the EU's consumer parts show: the install's worked-out switch; an install that serves none reads as on. */
export const euPartsOn = (settings: Settings | null): boolean => {
  const served = (settings as { eu_on?: unknown } | null)?.eu_on;
  if (served === undefined) return euOn((settings as { sells_eu?: boolean | null } | null)?.sells_eu ?? null, null);
  return served !== null && served !== "" && served !== 0 && served !== false;
};

/** Whether the practice wrote the text a page shows. */
export const written = (legal: LegalTexts, page: LegalPage): boolean => (legal.texts[KIND_OF[page]] ?? "").trim() !== "";

/** Whether a page is offered at all: the terms only while the EU's consumer parts show. */
export const offered = (settings: Settings | null, page: LegalPage): boolean => page !== "terms" || euPartsOn(settings);

/** One link of the band. */
export interface BandLink {
  to: LegalPage;
  label: string;
}

/** The band's links, in its order: each page only once it is written and offered. */
export function bandLinks(settings: Settings | null, legal: LegalTexts | null | undefined): BandLink[] {
  const texts = legal ?? NO_LEGAL;
  return LEGAL_PAGES.filter((page) => written(texts, page) && offered(settings, page)).map((page) => ({ to: page, label: pageName(page) }));
}

/** "How your contract is made" for a booking with a fee, in the page's language, from the practice's own facts. */
export function bookingSteps(myVisits: { name: string; href?: string }): ContractSteps {
  return contractSteps("book", kitLocale(), {
    stored: true,
    email: true,
    page: myVisits,
    languages: Object.keys(LOCALES) as Locale[],
    codes: [],
  });
}

/** A text the practice wrote, as blocks; empty for none. */
export const blocksOf = (text: string | undefined): Block[] => parse(text ?? "");
