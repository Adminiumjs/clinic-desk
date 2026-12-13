/**
 * Who is coming in: a returning patient finds their record by mobile and
 * date of birth ("Found you, Cormac E."); someone new gives their details;
 * both say what the visit is for. The rail sums the visit up and books it.
 *
 * A returning booking rides the lookup session, and the server puts it on
 * that patient's record. So a first visit never goes out while a session is
 * held (it would land on the found person), and a returning one never goes
 * out once the session has ended (it would go out with nobody's name).
 */
import { useState } from "react";
import { CalendarCheck, Check, ChevronLeft, ChevronRight, PhoneCall, Search, Shield } from "lucide-react";

import { PortError, type BookedToPay } from "../../data/ports.ts";
import { useI18n } from "../../i18n/index.tsx";
import { locale } from "../../i18n/ambient.ts";
import { Btn, cardStyle, mono, pill, segWide } from "../../components/ui.tsx";
import { dayShort, money, num } from "../../lib/format.ts";
import { bookVisit, findMe, loadCatalogue, patientsPort, signOutPatient, usePatients } from "../../state/patients.ts";
import { chinaMainland } from "../../lib/texts.ts";
import { useDemoSignal } from "../../state/demoSignal.ts";
import { go } from "../../state/ui.ts";
import { findMessage } from "./VerifyFlow.tsx";
import { resetBooking, setBooking, useFlow, type FindProblem } from "./flow.ts";
import { bookButtonKey, bookProblem, firstAndInitial, firstName, isEmail, lookupProblem, personReady, type BookProblem } from "./logic.ts";
import { nearestFor } from "./nearest.ts";
import { bookAndPay, loadPayments, payAgain, payingOnline, usePaying, type BookingShown } from "./paying.ts";
import { CheckingBox, FailedBox, PayChoices, TakingBox, type PayChoice } from "./payParts.tsx";
import { ClinicianTile, Fill, GoneBox, Notice, TextInput, clinicianNamed, labelStyle, sectionLabel, useCatalogue, useNarrow } from "./parts.tsx";
import "@adminiumjs/skin-kit/contract.css";
import { BookButton, bookWords as bookWordsOf } from "./law.tsx";
import { bandLinks, written } from "./legal.ts";
import { ContractSteps, LegalLink } from "./LegalPage.tsx";
import { privacyHref, usePrivacyNotice } from "./privacyNotice.ts";
import { ReviewNotice } from "./reviews.tsx";
import { TextBox } from "./TextBox.tsx";
import { useTodayDay } from "./useToday.ts";
import { atInstant, clockLabel, rangeLabel } from "./when.ts";

const REASON_MAX = 240;

const areaStyle = {
  width: "100%",
  minHeight: 84,
  padding: "11px 12px",
  borderRadius: "var(--radius-control)",
  border: "1px solid var(--border-control)",
  background: "var(--surface-2)",
  color: "var(--fg)",
  fontSize: "var(--text-sm)",
  fontWeight: "var(--weight-semibold)",
  lineHeight: 1.55,
} as const;

export default function Details() {
  const { t, dir, legal } = useI18n();
  const cat = useCatalogue();
  const narrow = useNarrow();
  const today = useTodayDay();
  const b = useFlow((s) => s.booking);
  const typeId = usePatients((s) => s.typeId);
  const clinicianId = usePatients((s) => s.clinicianId);
  const day = usePatients((s) => s.day);
  const time = usePatients((s) => s.time);
  const found = usePatients((s) => s.found);
  const [finding, setFinding] = useState(false);
  const [booking, setBookingBusy] = useState(false);
  const [problem, setProblem] = useState<BookProblem | null>(null);
  // Paying as they book, once the practice takes payments online: "Pay now" is offered first, as the design draws it.
  const [choice, setChoice] = useState<PayChoice>("now");
  const paying = usePaying();
  const moving = usePatients((s) => s.moving);
  const serverNotice = usePrivacyNotice((s) => s.serverUrl);

  useDemoSignal("details.fill", (p) => {
    if (p["mode"] === "first") setBooking({ returning: false, foundName: null, name: p["name"] ?? "", bornOn: p["bornOn"] ?? "", mobile: p["mobile"] ?? "", email: p["email"] ?? "" });
    else setBooking({ returning: true, lkMobile: p["mobile"] ?? "", lkBornOn: p["bornOn"] ?? "", lkProblem: null, foundName: null });
  });

  const settings = cat?.settings ?? null;
  if (cat === null || settings === null) return null;
  const type = cat.visitTypes.find((x) => x.id === typeId) ?? null;
  const who = clinicianId === "any" ? null : clinicianNamed(cat, clinicianId);
  const newOnly = type?.new_patients_only === true;
  const firstAllowed = settings.new_patients_online;
  // A new-patient visit is a first visit; with first visits off online, only returning patients book here.
  const returning = newOnly ? false : !firstAllowed ? true : b.returning;
  const shownFound = returning && b.foundName !== null && found !== null ? b.foundName : null;
  const picked = type !== null && day !== null && time !== null;

  // The box for visit texts shows only while the practice sends them and Adminium can send one.
  const texts = settings.texts_on === true && cat.textsReady;
  // Back from the pay page with the visit still waiting for its payment, or its time gone.
  const step = paying.step !== null && paying.step.for === "held" ? paying.step : null;
  // The fee of the visit being booked: the one waiting for its payment when back from a payment that did not finish
  // (its type may have left the catalogue meanwhile), else the chosen type's.
  const fee = step?.kind === "failed" && paying.shown !== null ? paying.shown.booked.fee : (type?.fee ?? 0);
  // A booking with a fee is a contract to pay, at the desk too: the law's words, never the amount (logic.ts).
  const bookLabel = t(bookButtonKey(fee));
  const privacy = privacyHref(settings.privacy_link, serverNotice);
  // The practice's own privacy notice, kept by Adminium for this install, comes first: its page here (W5).
  const privacyOwn = cat !== null && written(cat.legal, "privacy");
  // Only someone already on file pays as they book (a first visit waits for the desk's check), and only a visit with a fee.
  const payAhead = paying.online === true && settings.pay_ahead === true && returning && fee > 0 && moving === null;
  const held = step !== null && (step.kind === "failed" || step.kind === "checking" || step.kind === "taking") ? step : null;
  const showChoices = (payAhead && step === null) || step?.kind === "failed";
  const payNow = showChoices && choice === "now";
  const person = { name: b.name, bornOn: b.bornOn, mobile: b.mobile };
  const emailOk = b.email.trim() === "" || isEmail(b.email);
  const ready = picked && (returning ? shownFound !== null : personReady(person, today) && emailOk);
  const hint = !picked ? t("details.hintPick") : returning ? t("details.hintFind") : !emailOk ? t("details.badEmail") : t("details.hintPerson");

  const lookup = async () => {
    const mobile = b.lkMobile.trim();
    const bornOn = b.lkBornOn.trim();
    if (mobile === "" || bornOn === "") {
      setBooking({ lkProblem: "needBoth", foundName: null });
      return;
    }
    setFinding(true);
    try {
      const hit = await findMe(mobile, bornOn);
      setBooking(hit === null ? { lkProblem: "notFound", foundName: null } : { lkProblem: null, foundName: hit.name });
    } catch (error) {
      setBooking({ lkProblem: lookupProblem(error instanceof PortError ? error.code : ""), foundName: null });
    } finally {
      setFinding(false);
    }
  };

  /** What the confirmation shows of a visit booked here. */
  const confirmBooked = (made: { ref: string; starts_at: string; minutes: number; clinician_id: number | null; status: string }, extra: { paidAhead?: number; payNotOpen?: boolean } = {}) => {
    usePatients.setState({
      booked: { ...made, firstVisit: false, firstName: firstName(found?.name ?? b.foundName ?? ""), email: null, typeId: type?.id ?? 0, reason: b.reason.trim() === "" ? null : b.reason.trim(), moved: false, ...extra },
      time: null,
    });
    resetBooking();
    usePaying.setState({ step: null, shown: null });
    go("confirm");
  };

  /** Back from a payment that did not finish: pay again, or book the waiting visit to pay at the desk. */
  const settleFailed = async () => {
    if (step === null || step.kind !== "failed") return;
    const shown = paying.shown;
    setBookingBusy(true);
    setProblem(null);
    try {
      if (choice === "now") {
        await payAgain("held", step.id, shown);
      } else {
        await patientsPort().settleHeld(step.id, "booked");
        if (shown !== null) confirmBooked({ ...shown.booked, status: "booked" });
      }
    } catch (error) {
      const code = error instanceof PortError ? error.code : "";
      setProblem(bookProblem(code, error instanceof PortError ? error.params : {}));
    } finally {
      setBookingBusy(false);
    }
  };

  const book = async () => {
    if (step?.kind === "failed") {
      await settleFailed();
      return;
    }
    if (!ready || type === null || day === null || time === null) return;
    setBookingBusy(true);
    setProblem(null);
    try {
      if (returning && patientsPort().level() === null) {
        // The half hour ran out since "Find my record": find it again rather than book with nobody's name.
        setBooking({ foundName: null, lkProblem: "sessionEnded" });
        return;
      }
      if (!returning && patientsPort().level() !== null) await signOutPatient();
      const visit = {
        visit_type_id: type.id,
        clinician_id: clinicianId === "any" ? null : clinicianId,
        starts_at: atInstant(day, time),
        reason: b.reason.trim() === "" ? null : b.reason.trim(),
        desk_note: b.deskNote.trim() === "" ? null : b.deskNote.trim(),
        language: locale(),
        // The version of the practice's legal texts this page showed: sent only where the install takes it.
        legalVersion: cat?.legal.version ?? null,
        // The box for review requests too, while the practice asks for reviews: unticked, it sends nothing.
        noReview: settings.reviews_on === true && b.noReview,
        // The box for texts rides the booking itself: an unticked box sends nothing, and nothing waits on it.
        ...(returning ? {} : { newPatient: { name: b.name.trim(), born_on: b.bornOn.trim(), mobile: b.mobile.trim(), email: b.email.trim() === "" ? null : b.email.trim(), textsOk: texts && b.textsOk && !chinaMainland(b.mobile) } }),
      };
      if (payNow) {
        // Made waiting for its payment, its time held; then off to the pay page.
        let made: BookedToPay;
        try {
          made = await patientsPort().bookToPay(visit);
        } catch (error) {
          // Paying online closed since the page asked: the time is booked to pay at the desk, as it always was.
          if (!(error instanceof PortError) || error.code !== "PUBLIC_SWITCHED_OFF") throw error;
          await loadPayments();
          if (payingOnline()) throw error;
          const booked = await patientsPort().book(visit);
          confirmBooked(booked, { payNotOpen: true });
          return;
        }
        const shown: BookingShown = {
          typeId: type.id,
          clinicianId,
          day,
          time,
          foundName: b.foundName ?? found?.name ?? "",
          firstName: firstName(found?.name ?? ""),
          reason: visit.reason,
          booked: { ref: made.ref, starts_at: made.starts_at, minutes: made.minutes, clinician_id: made.clinician_id, status: made.status, fee: made.fee },
        };
        if ((await bookAndPay(made, shown)) === "desk") confirmBooked({ ...shown.booked, status: "booked" }, { payNotOpen: true });
        return;
      }
      await bookVisit(visit, { firstName: firstName(returning ? (found?.name ?? "") : b.name), email: returning ? null : visit.newPatient?.email ?? null });
      resetBooking();
      usePatients.setState({ time: null });
      go("confirm");
    } catch (error) {
      const code = error instanceof PortError ? error.code : "";
      const kind = bookProblem(code, error instanceof PortError ? error.params : {});
      if (kind === "gone") {
        setBooking({ gone: await nearestFor(type.id, clinicianId, undefined, day, time) });
      } else if (kind === "sessionEnded") {
        await signOutPatient();
        setBooking({ foundName: null, lkProblem: "sessionEnded" });
      } else {
        if (kind === "switchedOff") void loadCatalogue();
        // Newer legal texts: read them again, so the links below and the next press carry the new version.
        if (kind === "legalMoved") {
          const fresh = await patientsPort().legal();
          usePatients.setState((s) => (s.catalogue === null ? {} : { catalogue: { ...s.catalogue, legal: fresh } }));
        }
        setProblem(kind);
      }
    } finally {
      setBookingBusy(false);
    }
  };

  const Chevron = dir === "rtl" ? ChevronRight : ChevronLeft;
  const rows = [
    { id: "day", label: t("details.day"), val: day === null ? "—" : dayShort(day) },
    { id: "time", label: t("details.time"), val: day !== null && time !== null && type !== null ? rangeLabel(day, time, type.minutes) : "—" },
    { id: "len", label: t("details.length"), val: type === null ? "—" : t("find.minShort", { n: num(type.minutes) }) },
    { id: "for", label: t("details.for"), val: type?.name ?? "—" },
  ];
  const lkErrId = "lk-err";

  return (
    <div className="rh-screen" data-screen="Details" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div>
        <button
          type="button"
          className="rh-gi"
          onClick={() => go("find")}
          style={{ display: "inline-flex", alignItems: "center", gap: 7, height: 31, paddingInline: 11, borderRadius: "calc(var(--radius-control) - 3px)", border: "1px solid var(--border-strong)", background: "var(--surface)", color: "var(--fg-muted)", fontSize: "calc(var(--text-xs) + 0.5px)", fontWeight: "var(--weight-bold)", cursor: "pointer" }}
        >
          <Chevron size={14} aria-hidden="true" />
          {t("details.changeTime")}
        </button>
        <h1 style={{ margin: "14px 0 0", fontSize: "clamp(var(--text-2xl), 3.4vw, calc(var(--text-3xl) - 1px))", fontWeight: "var(--weight-heavy)", letterSpacing: "-.036em", lineHeight: 1.12 }}>{t("details.title")}</h1>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: narrow ? "1fr" : "minmax(0,1fr) 300px", gap: 16, alignItems: "start" }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 14, minWidth: 0 }}>
          <section aria-labelledby="dt-before" style={cardStyle}>
            <h2 id="dt-before" style={{ margin: 0, fontSize: "calc(var(--text-md) + 0.5px)", fontWeight: "var(--weight-heavy)", letterSpacing: "-.022em", lineHeight: "normal" }}>
              {newOnly ? t("details.firstTitle") : t("details.before")}
            </h2>
            {!newOnly && firstAllowed && (
              <div role="group" aria-labelledby="dt-before" style={{ display: "flex", gap: 3, marginBlockStart: 12, background: "var(--surface-2)", border: "1px solid var(--border)", borderRadius: "calc(var(--radius-control) - 1px)", padding: 3 }}>
                <button type="button" className="rh-chip" aria-pressed={returning} onClick={() => setBooking({ returning: true })} style={segWide(returning)}>
                  {t("details.yesReturning")}
                </button>
                <button type="button" className="rh-chip" aria-pressed={!returning} onClick={() => setBooking({ returning: false, foundName: null, lkProblem: null })} style={segWide(!returning)}>
                  {t("details.noFirst")}
                </button>
              </div>
            )}

            {returning ? (
              <div style={{ marginBlockStart: 16, display: "flex", flexDirection: "column", gap: 12 }}>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void lookup();
                  }}
                  style={{ display: "flex", flexDirection: "column", gap: 12 }}
                >
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))", gap: 10 }}>
                    <TextInput id="lk-mobile" label={t("code.mobile")} value={b.lkMobile} onChange={(v) => setBooking({ lkMobile: v, lkProblem: null, foundName: null })} placeholder="07700 900000" isMono type="tel" autoComplete="tel" invalid={b.lkProblem === "notFound"} describedBy={b.lkProblem !== null ? lkErrId : undefined} />
                    <TextInput id="lk-born" label={t("code.bornOn")} value={b.lkBornOn} onChange={(v) => setBooking({ lkBornOn: v, lkProblem: null, foundName: null })} placeholder="1991-06-02" isMono inputMode="numeric" autoComplete="bday" invalid={b.lkProblem === "notFound"} describedBy={b.lkProblem !== null ? lkErrId : undefined} />
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                    <Btn kind="ghostSm" type="submit" icon={Search} busy={finding}>
                      {t("details.findRecord")}
                    </Btn>
                  </div>
                </form>
                {b.lkProblem !== null && <Notice id={lkErrId}>{lookupWords(t, b.lkProblem, settings.phone)}</Notice>}
                {shownFound !== null && (
                  <div role="status" style={{ display: "flex", alignItems: "center", gap: 12, padding: 13, borderRadius: "calc(var(--radius-control) + 1px)", border: "1px solid var(--border)", background: "var(--surface-2)" }}>
                    <ClinicianTile name={shownFound} color={cat.visitTypes[0]?.color ?? "#3b6fbd"} size={36} />
                    <span style={{ display: "flex", flexDirection: "column", gap: 3, minWidth: 0 }}>
                      <span style={{ fontSize: "var(--text-md)", fontWeight: "var(--weight-heavy)", letterSpacing: "-.02em" }}>{firstAndInitial(shownFound)}</span>
                    </span>
                    <span style={{ marginInlineStart: "auto", ...pill("var(--pos-soft)", "var(--pos)") }}>
                      <Check size={12} aria-hidden="true" />
                      {t("details.foundYou")}
                    </span>
                  </div>
                )}
                {!firstAllowed && (
                  <p style={{ margin: 0, fontSize: "var(--text-xs)", fontWeight: "var(--weight-semibold)", lineHeight: 1.55, color: "var(--fg-muted)" }}>{t("details.newRing", { phone: settings.phone })}</p>
                )}
              </div>
            ) : (
              <div style={{ marginBlockStart: 16, display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(190px,1fr))", gap: 10 }}>
                <TextInput id="fv-name" label={t("details.name")} value={b.name} onChange={(v) => setBooking({ name: v })} placeholder={t("details.namePh")} autoComplete="name" />
                <TextInput id="fv-born" label={t("code.bornOn")} value={b.bornOn} onChange={(v) => setBooking({ bornOn: v })} placeholder="1990-04-21" isMono inputMode="numeric" autoComplete="bday" />
                <TextInput id="fv-mobile" label={t("code.mobile")} value={b.mobile} onChange={(v) => setBooking({ mobile: v })} placeholder="07700 900000" isMono type="tel" autoComplete="tel" />
                <TextInput id="fv-email" label={t("details.email")} value={b.email} onChange={(v) => setBooking({ email: v })} placeholder="you@example.com" type="email" autoComplete="email" invalid={!emailOk} />
                <p style={{ gridColumn: "1/-1", margin: "2px 0 0", display: "flex", alignItems: "flex-start", gap: 7, fontSize: "var(--text-xs)", fontWeight: "var(--weight-semibold)", lineHeight: 1.55, color: "var(--fg-muted)", textWrap: "pretty" }}>
                  <PhoneCall size={13} aria-hidden="true" style={{ flexShrink: 0, marginBlockStart: 2 }} />
                  {t("details.mayRing")}
                </p>
                {texts && <TextBox id="fv-texts" phone={b.mobile} checked={b.textsOk} onChange={(next) => setBooking({ textsOk: next })} style={{ gridColumn: "1/-1" }} />}
              </div>
            )}
          </section>

          <section style={{ ...cardStyle, display: "flex", flexDirection: "column", gap: 14 }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
              <span style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
                <label htmlFor="dt-reason" style={labelStyle}>
                  {t("details.reason")}
                </label>
                <span aria-live="polite" style={mono("var(--text-2xs)", "var(--weight-semibold)", b.reason.length > 220 ? "var(--warn)" : "var(--fg-subtle)")}>{`${num(b.reason.length)} / ${num(REASON_MAX)}`}</span>
              </span>
              <textarea id="dt-reason" className="rh-fld" value={b.reason} maxLength={REASON_MAX} onChange={(e) => setBooking({ reason: e.target.value.slice(0, REASON_MAX) })} placeholder={t("details.reasonPh")} aria-describedby="dt-reason-privacy" style={areaStyle} />
              {/* What the answer is for, and where the privacy notice is: the answer can be health data. */}
              <p id="dt-reason-privacy" data-legal="privacy-line" style={{ margin: 0, display: "flex", alignItems: "flex-start", gap: 7, fontSize: "calc(var(--text-2xs) + 0.5px)", fontWeight: "var(--weight-semibold)", lineHeight: 1.55, color: "var(--fg-muted)", textWrap: "pretty" }}>
                <Shield size={13} aria-hidden="true" style={{ flexShrink: 0, marginBlockStart: 2 }} />
                <span>
                  {privacy === null && !privacyOwn ? (
                    t("details.privacyNoLink")
                  ) : (
                    <Fill text={t("details.privacy")} name="link">
                      {privacyOwn ? (
                        <LegalLink page="privacy" label={t("details.privacyLink")} className="" style={{ fontWeight: "var(--weight-heavy)", color: "var(--fg)", textDecoration: "underline", textUnderlineOffset: 2 }} />
                      ) : (
                        <a href={privacy ?? undefined} target="_blank" rel="noopener noreferrer" style={{ fontWeight: "var(--weight-heavy)", color: "var(--fg)", textDecoration: "underline", textUnderlineOffset: 2 }}>
                          {t("details.privacyLink")}
                          <span className="rh-sr-only"> {t("details.newTab")}</span>
                        </a>
                      )}
                    </Fill>
                  )}
                </span>
              </p>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
              <label htmlFor="dt-desk" style={labelStyle}>
                {t("details.deskNote")}
              </label>
              <textarea id="dt-desk" className="rh-fld" value={b.deskNote} onChange={(e) => setBooking({ deskNote: e.target.value })} placeholder={t("details.deskNotePh")} aria-describedby="dt-desk-help" style={{ ...areaStyle, minHeight: 64 }} />
              <span id="dt-desk-help" style={{ fontSize: "calc(var(--text-2xs) + 0.5px)", fontWeight: "var(--weight-semibold)", lineHeight: 1.55, color: "var(--fg-subtle)", textWrap: "pretty" }}>
                {t("details.deskNoteHelp")}
              </span>
            </div>
          </section>
        </div>

        <aside
          aria-labelledby="dt-rail"
          style={{ position: narrow ? "static" : "sticky", insetBlockStart: 88, padding: 18, borderRadius: "var(--radius-card)", border: "1px solid var(--border-strong)", background: "var(--surface)", boxShadow: "var(--shadow)" }}
        >
          <h2 id="dt-rail" style={{ ...sectionLabel, margin: 0, lineHeight: "normal" }}>
            {t("details.yourVisit")}
          </h2>
          <div style={{ display: "flex", alignItems: "center", gap: 11, marginBlockStart: 14 }}>
            <ClinicianTile name={who?.name ?? null} color={who?.color ?? null} size={36} />
            <span style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
              <span style={{ fontSize: "var(--text-md)", fontWeight: "var(--weight-heavy)", letterSpacing: "-.02em" }}>{who?.short ?? t("find.firstOpenClinician")}</span>
              <span style={{ fontSize: "var(--text-xs)", fontWeight: "var(--weight-bold)", color: "var(--fg-subtle)" }}>{who?.role ?? t("find.whoeverOpen")}</span>
            </span>
          </div>
          <dl style={{ display: "flex", flexDirection: "column", gap: 9, margin: "16px 0 0", paddingBlock: 14, borderBlock: "1px solid var(--border)" }}>
            {rows.map((r) => (
              <div key={r.id} style={{ display: "flex", alignItems: "baseline", gap: 10 }}>
                <dt style={{ fontSize: "calc(var(--text-xs) + 0.5px)", fontWeight: "var(--weight-bold)", color: "var(--fg-subtle)" }}>{r.label}</dt>
                <dd style={{ margin: 0, marginInlineStart: "auto", ...mono("calc(var(--text-xs) + 0.5px)", "var(--weight-semibold)", "var(--fg)"), whiteSpace: "normal", textAlign: "end" }}>{r.val}</dd>
              </div>
            ))}
          </dl>
          {/* How the contract is made, above the fee, before the press that makes a duty to pay (§ 312i, owner 12-04). */}
          {fee > 0 && b.gone === null && (
            <div style={{ marginBlockStart: 14 }}>
              <ContractSteps open={false} />
            </div>
          )}
          <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 10, marginBlockStart: 14 }}>
            <span style={{ fontSize: "var(--text-sm)", fontWeight: "var(--weight-heavy)" }}>{t("details.fee")}</span>
            <span style={mono("calc(var(--text-base) + 1px)", "var(--weight-semibold)", "var(--fg)")}>{type === null && step?.kind !== "failed" ? "—" : money(fee, settings.currency)}</span>
          </div>
          {!showChoices && fee > 0 && step?.kind !== "taking" && step?.kind !== "checking" && (
            <p style={{ margin: "6px 0 0", fontSize: "var(--text-xs)", fontWeight: "var(--weight-semibold)", lineHeight: 1.55, color: "var(--fg-muted)" }}>{t("details.payable")}</p>
          )}
          {/* What the fee means for an insured patient, in text before the visit (§ 630c(3) BGB). */}
          {fee > 0 && (
            <p data-legal="cost-line" style={{ margin: "6px 0 0", fontSize: "var(--text-xs)", fontWeight: "var(--weight-semibold)", lineHeight: 1.55, color: "var(--fg-muted)", textWrap: "pretty" }}>
              {t("details.costLine")}
            </p>
          )}
          {fee > 0 && b.gone === null && <ReadBefore />}
          {step?.kind === "failed" && <FailedBox />}
          {showChoices && b.gone === null && <PayChoices choice={choice} onChoice={setChoice} />}
          {/* What happens after the visit, and the box that says no: right above the booking button (plan 91, LEG-5). */}
          {b.gone === null && step === null && <ReviewNotice settings={settings} checked={b.noReview} onChange={(next) => setBooking({ noReview: next })} />}
          {step?.kind === "taking" ? (
            <TakingBox />
          ) : step?.kind === "checking" ? (
            <CheckingBox />
          ) : b.gone === null ? (
            fee > 0 ? (
              <BookButton payNow={payNow} ready={ready || held !== null} busy={booking} onClick={() => void book()} reasonId={!ready && held === null ? "dt-book-hint" : undefined} />
            ) : (
              <Btn icon={CalendarCheck} busy={booking} disabled={!ready && held === null} onClick={() => void book()} style={{ width: "100%", marginBlockStart: 14, ...(ready || held !== null ? {} : { background: "var(--surface-3)", color: "var(--fg-subtle)", opacity: 1 }) }}>
                {bookLabel}
              </Btn>
            )
          ) : (
            <GoneBox
              near={b.gone}
              away={step?.kind === "gone"}
              dayLabel={day === null ? "" : dayShort(day)}
              timeLabel={(tm) => (day === null ? tm : clockLabel(day, tm))}
              onPick={(tm) => {
                setBooking({ gone: null });
                usePaying.setState({ step: null, shown: null });
                usePatients.setState({ time: tm });
              }}
            />
          )}
          {problem === "legalMoved" ? (
            <Notice id="dt-moved" style={{ marginBlockStart: 12 }}>
              <span role="alert">{t("details.moved", { press: fee > 0 ? bookWordsOf(locale(), legal) : bookLabel })}</span>
            </Notice>
          ) : problem !== null ? (
            <Notice style={{ marginBlockStart: 12 }}>{bookWords(t, problem, settings.phone)}</Notice>
          ) : null}
          {!ready && held === null && b.gone === null && <p id="dt-book-hint" style={{ margin: "9px 0 0", fontSize: "calc(var(--text-2xs) + 0.5px)", fontWeight: "var(--weight-bold)", lineHeight: 1.5, color: "var(--fg-subtle)", textWrap: "pretty" }}>{hint}</p>}
        </aside>
      </div>
    </div>
  );
}

/** Step one's words on this page: the shared ones, and "your session ended". */
function lookupWords(t: ReturnType<typeof useI18n>["t"], problem: FindProblem, phone: string): string {
  return problem === "sessionEnded" ? t("details.foundAgain") : findMessage(t, problem, phone);
}

/** A refused booking in words. */
export function bookWords(t: ReturnType<typeof useI18n>["t"], problem: BookProblem, phone: string): string {
  switch (problem) {
    case "limit":
      return t("details.limit", { phone });
    case "switchedOff":
      return t("code.closed", { phone });
    case "proof":
      return t("code.proof", { phone });
    case "tooLate":
      return t("visits.tooLate", { phone });
    case "invalid":
      return t("details.invalid", { phone });
    case "sessionEnded":
      return t("details.foundAgain");
    default:
      return t("pShell.offline");
  }
}

/** "Before you book, read: Terms · Privacy": the practice's pages written, before the press that makes a duty to pay. */
function ReadBefore() {
  const { t } = useI18n();
  const cat = useCatalogue();
  const links = bandLinks(cat?.settings ?? null, cat?.legal).filter((l) => l.to !== "legal-notice");
  if (links.length === 0) return null;
  return (
    <p data-legal="read-before" style={{ margin: "8px 0 0", display: "flex", flexWrap: "wrap", gap: "2px 8px", fontSize: "var(--text-xs)", fontWeight: "var(--weight-semibold)", lineHeight: 1.55, color: "var(--fg-muted)" }}>
      <span>{t("details.readBefore")}</span>
      {links.map((l) => (
        <LegalLink key={l.to} page={l.to} label={l.label} />
      ))}
    </p>
  );
}
