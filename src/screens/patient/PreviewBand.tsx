/**
 * "Preview: not live": the band over the patients' pages while they show a manager's unsaved look (the desk's Look
 * screen opened this tab, or the demo showed it in place). "Make it live" saves it as the Look screen's Save does;
 * "Close preview" closes the tab (in the demo: back to the Look screen). Drawn by the page, above every slot.
 */
import type { ReactNode } from "react";

import { askMakeLive, closePreview, usePreview } from "../../app/lookPreview.ts";
import { useI18n } from "../../i18n/index.tsx";

export function PreviewBand(): ReactNode {
  const { t } = useI18n();
  const preview = usePreview((s) => s.preview);
  if (preview === null) return null;
  const said = preview.state === "saving" ? t("preview.saving") : preview.state === "live" ? t("preview.isLive") : preview.state === "failed" ? t("preview.failed") : null;
  return (
    <div className="rh-preview" role="region" aria-label={t("preview.band")} data-preview-band="">
      <strong>{t("preview.band")}</strong>
      {said === null ? null : (
        <span role="status" aria-live="polite">
          {said}
        </span>
      )}
      <span className="rh-preview-do">
        {preview.state !== "live" && (
          <button type="button" className="rh-preview-btn" disabled={preview.state === "saving"} onClick={askMakeLive}>
            {t("preview.live")}
          </button>
        )}
        <button type="button" className="rh-preview-btn" onClick={closePreview}>
          {t("preview.close")}
        </button>
      </span>
    </div>
  );
}
