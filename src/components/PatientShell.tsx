/**
 * The patients' frame: the practice's mark and name, the four places a
 * patient goes (Book · Clinicians · My visits · Find us), light or dark, and
 * a footer with the practice's name and the other pages.
 *
 * The mark is the practice's own letters and the name its own (settings), so
 * one build serves any practice. The footer lists only pages this build has.
 * Until the practice's details have loaded the page shows the design's
 * shimmer; if they cannot load, a line saying so and "Try again".
 */
import type { ReactNode } from "react";
import { RotateCw } from "lucide-react";

import { useI18n } from "../i18n/index.tsx";
import type { PatientView } from "../data/types.ts";
import { loadCatalogue, usePatients } from "../state/patients.ts";
import { useUi } from "../state/ui.ts";
import { Btn } from "./ui.tsx";
import { PageSkeleton } from "../screens/patient/parts.tsx";
import { LegalBand } from "../screens/patient/LegalBand.tsx";
import { PreviewBand } from "../screens/patient/PreviewBand.tsx";
import { useAnnouncement, useBrand, useFooter } from "../skin/build.ts";
import { Slot } from "../skin/slot.tsx";
import { PracticeSkin, SKIN } from "../skin/kit.tsx";
import { screenName } from "../skin/props.ts";
import { TestBand } from "../screens/patient/payParts.tsx";

/**
 * The rules screens: booking a visit and paying for it, its confirmation, a patient's own visits (paying, cancelling).
 * Their figures are in the practice's own mono whatever the look, and no skin draws inside their main.
 */
export const RULES_VIEWS: ReadonlySet<PatientView> = new Set<PatientView>(["details", "confirm", "visits"]);

/** The practice's mark and name, as its frame and its closed page draw them (`skin/rowan.tsx`). */
export { BrandMark, brandTile } from "../skin/rowan.tsx";

export default function PatientShell({ children }: { children: ReactNode }) {
  const { t, locale } = useI18n();
  const view = useUi((s) => s.view);
  const loaded = usePatients((s) => s.catalogue !== null);
  const failed = usePatients((s) => s.catalogueError !== null && s.catalogue === null);
  const brand = useBrand();
  const footer = useFooter();
  const announcement = useAnnouncement();

  // Every patients' screen is a rules screen (tier B): a skin draws the frame, never inside the main.
  const rules = SKIN.isRulesScreen(screenName(view));
  // The review e-mail's page draws its own `<main id="main">` (the reviews module's): here, a frame around it, so a
  // page never has two (plan 91).
  const Main = view === "review" ? "div" : "main";

  return (
    <PracticeSkin view={view} language={locale}>
      <div className="rh-practice" style={{ minHeight: "100vh", display: "flex", flexDirection: "column", background: "var(--bg)" }}>
        <PreviewBand />
      {announcement === null ? null : <Slot id="announcement" props={announcement} />}
        <Slot id="header" props={{ brand }} />

        <Main {...(Main === "main" ? { id: "main", tabIndex: -1 } : {})} {...(rules ? { "data-kit-rules-main": "" } : {})} className={RULES_VIEWS.has(view as PatientView) ? "rh-rules" : undefined} style={{ flex: 1, width: "100%", maxWidth: 980, marginInline: "auto", padding: "clamp(20px,3.4vw,34px) clamp(16px,3vw,26px) 120px", outline: "none" }}>
          {failed ? (
            <div role="alert" style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 12 }}>
              <p style={{ margin: 0, fontSize: "calc(var(--text-md) + 0.5px)", fontWeight: "var(--weight-semibold)", lineHeight: 1.6, color: "var(--fg-muted)" }}>{t("pShell.loadError")}</p>
              <Btn kind="ghostSm" icon={RotateCw} onClick={() => void loadCatalogue()}>
                {t("common.tryAgain")}
              </Btn>
            </div>
          ) : loaded ? (
            <>
              {/* The pay band is the booking's: never on the review page, whose main is the module's own. */}
              {Main === "main" ? <TestBand /> : null}
              {children}
            </>
          ) : (
            <PageSkeleton />
          )}
        </Main>

        <Slot id="footer" props={footer} />
        <LegalBand />
      </div>
    </PracticeSkin>
  );
}
