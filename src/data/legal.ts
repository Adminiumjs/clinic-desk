/**
 * The practice's legal texts, as the patients' pages read them (product research, not legal advice).
 *
 * Kept by Adminium for this install (0.3.86+), written by the owner in Studio › Legal texts and published as numbered
 * versions: a legal notice, a privacy notice and the practice's terms; and the business they name, its profession
 * among it (title, where granted, chamber, where its rules are read). Read with the practice's catalogue, so the band
 * draws with the first paint; read again when a booking is refused because a newer version was published.
 *
 * Any failure reads as none: an install on an older Adminium, or one that keeps no texts, draws no band and no page.
 */
import type { PublicClient, PublicConfig, PublicLegalIdentity } from "@adminiumjs/public-client";

/** The kinds of text the practice writes (treatment contracts carry no withdrawal text). */
export const LEGAL_KINDS = ["legal_notice", "privacy", "terms"] as const;
export type LegalKind = (typeof LEGAL_KINDS)[number];

/** The business the texts name, as Adminium serves it (every field optional). */
export type LegalIdentity = PublicLegalIdentity;

export interface LegalTexts {
  /** The newest published version's number; null while nothing is published. */
  version: number | null;
  /** When that version was published (ISO); null with none. */
  publishedAt: string | null;
  /** Each text the practice wrote, by kind (an empty one is not there). */
  texts: Partial<Record<LegalKind, string>>;
  identity: LegalIdentity | null;
}

export const NO_LEGAL: LegalTexts = { version: null, publishedAt: null, texts: {}, identity: null };

/** The column a booking door takes the version in, by the door's ref (`config().legal.legalVersion`); empty: none. */
export const versionColumns = (config: Pick<PublicConfig, "legal">): Record<string, string> => config.legal?.legalVersion ?? {};

/** This install's texts, or none for any failure. */
export async function readLegal(client: Pick<PublicClient, "legal">): Promise<LegalTexts> {
  try {
    const read = await client.legal();
    const texts: Partial<Record<LegalKind, string>> = {};
    for (const kind of LEGAL_KINDS) {
      const body = read.texts[kind]?.body ?? "";
      if (body.trim() !== "") texts[kind] = body;
    }
    return { version: read.version, publishedAt: read.publishedAt, texts, identity: read.identity };
  } catch {
    return NO_LEGAL;
  }
}

/** The version a booking sends, as Adminium takes it: only where the door's config names the column. */
export function versionToSend(columns: Record<string, string>, ref: string | null, version: number | null | undefined): Record<string, string> {
  if (ref === null || version === null || version === undefined) return {};
  const column = columns[ref];
  return column === undefined ? {} : { [column]: String(version) };
}
