/**
 * The slots' props, built from what the patient side already reads: the
 * practice's settings (its name, mark, tagline, logo) and the router's
 * customer entries. Nothing here reads a row a slot is not given.
 */
import { useI18n } from "../i18n/index.tsx";
import type { MessageKey } from "../i18n/messages/index.ts";
import { today } from "../lib/clock.ts";
import { bandLinks } from "../screens/patient/legal.ts";
import { usePatients } from "../state/patients.ts";
import type { Brand, Link, SlotInput } from "./props.ts";
import type { RouteId } from "./routes.ts";

/** The footer's links, in the order the practice has always drawn them: the router's entries by id. */
export const FOOTER_LINKS: { to: RouteId; key: MessageKey }[] = [
  { to: "prices", key: "nav.prices" },
  { to: "sooner", key: "sooner.footer" },
  { to: "register", key: "nav.register" },
  { to: "prefs", key: "pShell.reminders" },
  { to: "faq", key: "nav.faq" },
];

export function useBrand(): Brand {
  const settings = usePatients((s) => s.catalogue?.settings ?? null);
  const logo = settings?.logo ?? null;
  return { name: settings?.practice_name ?? "", mark: settings?.mark ?? "", logo: logo === null || logo === "" ? null : { url: logo, alt: "" }, tagline: settings?.tagline || null };
}

export function useFooter(): SlotInput<"footer"> {
  const { t } = useI18n();
  const brand = useBrand();
  const links: Link[] = FOOTER_LINKS.map((l) => ({ to: l.to, label: t(l.key) }));
  const settings = usePatients((s) => s.catalogue?.settings ?? null);
  const legalTexts = usePatients((s) => s.catalogue?.legal);
  // The legal pages written, read-only: the band after the footer always draws them too.
  const legal: Link[] = bandLinks(settings, legalTexts).map((l) => ({ to: l.to, label: l.label }));
  return { brand, line: `© ${today().slice(0, 4)} ${brand.name}`, lines: [], links, legal };
}

/** The owner's one line above the header: none until the practice's theme layer gives it one. */
export function useAnnouncement(): SlotInput<"announcement"> | null {
  return null;
}
