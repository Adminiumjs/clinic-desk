/**
 * What opens over the patients' pages: the toasts, and the patient's own
 * cancel dialog (outside the window "Cancel this visit?"; inside it "This is
 * inside 24 hours", in the patient's voice, with "Cancel it anyway").
 *
 * The dialog opens through the shared `sheet` (`{kind: "cancel"}`), so the
 * demo card hides while it is up, as it does for every dialog. Whether the
 * cancellation was late is the server's answer (`late_cancel` in its reply);
 * the window here only chooses the words before the patient decides.
 */
import { useState } from "react";
import type { LucideIcon } from "lucide-react";
import { CalendarCheck, CalendarSync, CalendarX, Check, CircleCheck, ListOrdered, Mail, MailCheck, MessageSquare, MessageSquareOff, TriangleAlert, UserPlus } from "lucide-react";

import { PortError } from "../data/ports.ts";
import { useI18n } from "../i18n/index.tsx";
import { dayOf, dayShort, money, num, timeRange } from "../lib/format.ts";
import { now } from "../lib/clock.ts";
import { cancelMine, loadMyVisits, usePatients } from "../state/patients.ts";
import { closeSheet, toast, useUi } from "../state/ui.ts";
import { Btn, Dialog, btnGhost, mono } from "./ui.tsx";
import { Toasts } from "./ui.tsx";
import { insideWindow, sessionEnded } from "../screens/patient/logic.ts";
import { ClinicianTile, Fill, Notice, clinicianNamed, useCatalogue } from "../screens/patient/parts.tsx";
import { endSession } from "../screens/patient/VerifyFlow.tsx";

/** How long after a cancel the visits are read again, for a refund Adminium makes by itself. */
const REREAD_MS = 4_000;

const ICONS: Record<string, LucideIcon> = {
  check: Check,
  "circle-check": CircleCheck,
  "triangle-alert": TriangleAlert,
  mail: Mail,
  "mail-check": MailCheck,
  "calendar-sync": CalendarSync,
  "calendar-check": CalendarCheck,
  "calendar-x": CalendarX,
  "user-plus": UserPlus,
  "list-ordered": ListOrdered,
  "message-square": MessageSquare,
  "message-square-off": MessageSquareOff,
};
const iconFor = (name: string): LucideIcon => ICONS[name] ?? Check;

export function PatientOverlays() {
  const sheet = useUi((s) => s.sheet);
  return (
    <>
      {sheet?.kind === "cancel" && <PatientCancel visitId={sheet.visitId} />}
      <Toasts icons={iconFor} />
    </>
  );
}

function PatientCancel({ visitId }: { visitId: number }) {
  const { t } = useI18n();
  const cat = useCatalogue();
  const visit = usePatients((s) => s.visits?.find((v) => v.id === visitId) ?? null);
  const found = usePatients((s) => s.found);
  const [busy, setBusy] = useState(false);
  const [refused, setRefused] = useState(false);
  const settings = cat?.settings ?? null;
  if (visit === null || settings === null || cat === null) return null;

  const late = insideWindow(visit.starts_at, now(), settings.cancel_hours);
  const who = clinicianNamed(cat, visit.clinician_id);
  // Paid ahead online (nothing of a booked visit is paid at the desk before it).
  const paidAhead = visit.paid ?? 0;
  const hours = num(settings.cancel_hours);

  const confirm = async () => {
    setBusy(true);
    setRefused(false);
    try {
      const done = await cancelMine(visit.id);
      closeSheet();
      // Paid ahead and cancelled in time, while the clinic refunds such cancellations by itself: the refund is
      // Adminium's to make, in moments. The visits are read again shortly so the card says it is on its way.
      if (paidAhead > 0 && settings.auto_refund === true && !done.late_cancel) setTimeout(() => void loadMyVisits().catch(() => undefined), REREAD_MS);
      if (done.late_cancel) toast(t("pCancel.doneLate", { ref: visit.ref }), { icon: "triangle-alert", tone: "warn" });
      else toast(t("pCancel.done", { ref: visit.ref }), { icon: "circle-check" });
    } catch (error) {
      if (error instanceof PortError && sessionEnded(error.code)) {
        closeSheet();
        await endSession(true, "timeout");
        return;
      }
      setRefused(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      icon={late ? TriangleAlert : CalendarX}
      tone={late ? "warn" : "neutral"}
      title={late ? t("pCancel.lateTitle", { hours }) : t("pCancel.title")}
      body={late ? t("pCancel.lateBody", { hours }) : t("pCancel.body")}
      onClose={closeSheet}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 11, marginBlockStart: 15, padding: 13, borderRadius: "calc(var(--radius-control) + 1px)", background: "var(--surface-2)", border: "1px solid var(--border)" }}>
        <ClinicianTile name={who?.name ?? null} color={who?.color ?? null} size={36} />
        <span style={{ display: "flex", flexDirection: "column", gap: 3, minWidth: 0 }}>
          <span style={{ fontSize: "calc(var(--text-sm) + 0.5px)", fontWeight: "var(--weight-heavy)", letterSpacing: "-.02em" }}>{who === null ? (found?.name ?? "") : t("pCancel.who", { name: found?.name ?? "", clinician: who.short })}</span>
          <span style={{ ...mono("var(--text-xs)", "var(--weight-semibold)", "var(--fg-muted)"), whiteSpace: "normal" }}>{`${dayShort(dayOf(visit.starts_at))} · ${timeRange(visit.starts_at, visit.minutes)} · ${visit.ref}`}</span>
        </span>
      </div>
      {paidAhead > 0 && (
        // What happens to what they paid ahead: back by itself when cancelled in time (and the clinic refunds so), else the clinic refunds it.
        <p style={{ margin: "12px 0 0", fontSize: "var(--text-sm)", fontWeight: "var(--weight-semibold)", lineHeight: 1.55, color: "var(--fg-muted)", textWrap: "pretty" }}>
          <Fill text={settings.auto_refund === true && !late ? t("pay.cancelBack") : t("pay.cancelOwed")} name="amount">
            <span style={mono("var(--text-sm)", "var(--weight-semibold)", "var(--fg)")}>{money(paidAhead, settings.currency)}</span>
          </Fill>
        </p>
      )}
      {refused && <Notice style={{ marginBlockStart: 12 }}>{t("pCancel.refused", { phone: settings.phone })}</Notice>}
      <div style={{ display: "flex", gap: 10, marginBlockStart: 16 }}>
        <button type="button" className="rh-gi" onClick={closeSheet} style={{ ...btnGhost, flex: 1 }}>
          {t("pCancel.keep")}
        </button>
        <Btn busy={busy} onClick={() => void confirm()} style={{ flex: 1, background: late ? "var(--warn)" : "var(--danger)", color: "var(--accent-fg)" }}>
          {late ? t("pCancel.anyway") : t("pCancel.confirm")}
        </Btn>
      </div>
    </Dialog>
  );
}
