/**
 * The legal band: the practice's legal pages (legal notice, privacy, terms),
 * after the footer, outside every slot, on every screen. A look may repeat
 * the links in its footer (`legal`, read-only); it can never hide them. Only
 * the pages written are linked, the terms only while the EU's consumer parts
 * show; nothing to link draws no band.
 */
import type { ReactNode } from "react";

import { useI18n } from "../../i18n/index.tsx";
import { useUi } from "../../state/ui.ts";
import { bandLinks } from "./legal.ts";
import { LegalLink } from "./LegalPage.tsx";
import { useCatalogue } from "./parts.tsx";

export function LegalBand(): ReactNode {
  const { t } = useI18n();
  const cat = useCatalogue();
  const open = useUi((s) => (s.view === "legal" ? s.legalPage : null));
  const links = bandLinks(cat?.settings ?? null, cat?.legal);
  if (links.length === 0) return null;
  return (
    <nav className="rh-band" data-kit-band="" data-legal-band="" aria-label={t("legal.band")}>
      <ul>
        {links.map((link) => (
          <li key={link.to}>
            <LegalLink page={link.to} label={link.label} current={open === link.to} />
          </li>
        ))}
      </ul>
    </nav>
  );
}
