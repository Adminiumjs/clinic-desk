/** Two currencies are set (`state/currency.ts`): the desk says so over every screen, and whoever may choose does it here. */
import { useState } from "react";
import { TriangleAlert } from "lucide-react";

import { useI18n } from "../i18n/index.tsx";
import { saveSettings } from "../state/actions.ts";
import { chooseCurrency, codeOf, differ, isCode, useCurrencies } from "../state/currency.ts";
import { useCan, useDesk } from "../state/desk.ts";
import { useDeskPay } from "../state/deskPay.ts";
import { toast } from "../state/ui.ts";
import { Btn } from "./ui.tsx";

/** The desk's currency is set once, as it starts: it starts again with the one chosen. */
export function TwoCurrencies({ again = () => window.location.reload() }: { again?: () => void }) {
  const { t, locale } = useI18n();
  const { adminium, mayChange } = useCurrencies();
  const settings = useDesk((s) => codeOf(s.settings?.currency));
  const manager = useCan("settings", "update");
  const taking = useDeskPay((s) => s.on);
  const [busy, setBusy] = useState(false);
  if (adminium === null || settings === null || !differ(adminium, settings)) return null;
  const names = new Intl.DisplayNames([locale], { type: "currency" });
  // What is no currency is said as it was typed, and can only be replaced.
  const name = (code: string) => (isCode(code) ? t("cur.name", { name: names.of(code) ?? code, code }) : code);
  const whole = mayChange && isCode(settings);
  const choose = async (code: string) => {
    setBusy(true);
    try {
      await chooseCurrency(code, async (currency) => {
        const saved = await saveSettings({ currency });
        if (!saved.ok) throw new Error(saved.reason);
      });
      again();
    } catch {
      toast(t("cur.failed"), { icon: "circle-alert", tone: "danger" });
    }
    setBusy(false);
  };
  return (
    <div role="alert" style={{ display: "flex", gap: 11, marginBlockEnd: 16, padding: "14px 15px", borderRadius: 14, background: "var(--warn-soft)", color: "var(--fg)", fontSize: 13, lineHeight: 1.6 }}>
      <TriangleAlert size={17} aria-hidden="true" style={{ flexShrink: 0, marginBlockStart: 2, color: "var(--warn)" }} />
      <div style={{ display: "flex", flexDirection: "column", gap: 9, minWidth: 0 }}>
        <div><b>{t("cur.title")}</b><br />{t("cur.text", { a: name(settings), b: name(adminium) })}{taking ? <> {t("cur.paused")}</> : null}</div>
        {manager ? (
          <>
            <div><b>{t("cur.ask")}</b> {t("cur.stays")}</div>
            <div style={{ display: "flex", gap: 9, flexWrap: "wrap" }}>
              {[adminium, ...(whole ? [settings] : [])].map((code) => <Btn key={code} kind="ghost" busy={busy} onClick={() => void choose(code)}>{name(code)}</Btn>)}
            </div>
            {isCode(settings) ? <div>{t(whole ? "cur.whole" : "cur.admin", { b: name(settings) })}</div> : null}
          </>
        ) : <div>{t("cur.manager")}</div>}
      </div>
    </div>
  );
}
