/**
 * Reviews: what patients said after a visit, as Forms & surveys keeps it for the practice, for the front desk and the
 * manager to read (plan 91, step 1).
 *
 * The Clinic's reviews are PRIVATE: nothing is published, anywhere, and this screen has no Publish (the role's grant on
 * Forms' table allows only waiting and hidden, so the server refuses it too). A review is read, hidden with one of
 * Forms' fixed reasons — "patient asked: take it down" in one step, the others with their reason picked — put back,
 * or given a note in reply that stays with the review. No reason is ever "their stars".
 *
 * While the practice asks nobody (`reviews_on` off, as every install starts) a card says where to turn it on; while
 * Forms keeps no reviews for this app, or the person reads none, a line says so.
 */
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { CircleSlash, EyeOff, Lock, Mail, MessageSquare, RotateCcw, Settings2, Undo2 } from "lucide-react";

import type { HideReason, Review, ReviewChange } from "../data/ports.ts";
import { useI18n, type MessageKey } from "../i18n/index.tsx";
import { dayOf, dayShort, time } from "../lib/format.ts";
import { REVIEWS } from "../lib/features.ts";
import { deskReads, useCan, useDesk } from "../state/desk.ts";
import { useFeature } from "../state/features.ts";
import { go, toast } from "../state/ui.ts";
import { Btn, Skeleton, Tabs, btnGhostSm, fieldStyle, mono, useTabs } from "../components/ui.tsx";
import { Note } from "../sheets/bits/ui.tsx";
import { Screen, ScreenHead, cardStyle, dashedNote, footNote } from "./deskwork/parts.tsx";

/** Forms' reasons, in the words the desk reads; the patient's own request is the first and takes one step. */
export const HIDE_REASONS: Record<HideReason, MessageKey> = {
  "author-asked": "krv.reason.authorAsked",
  abusive: "krv.reason.abusive",
  "names-someone": "krv.reason.namesSomeone",
  "not-about-us": "krv.reason.notAboutUs",
  "looks-fake": "krv.reason.looksFake",
};
/** The reasons picked in the hide box: every one but the patient's own, which has its button. */
const PICKED: readonly HideReason[] = ["abusive", "names-someone", "not-about-us", "looks-fake"];

type Tab = "waiting" | "hidden";
/** A review as the tabs file it. Step 1 publishes none; one published elsewhere is filed with the waiting ones. */
export const tabOf = (review: Review): Tab => (review.state === "hidden" ? "hidden" : "waiting");

export default function Reviews() {
  const { t } = useI18n();
  const settings = useDesk((s) => s.settings);
  const connected = useFeature(REVIEWS);
  const manager = useCan("settings", "update");
  const [rows, setRows] = useState<Review[] | null | undefined>(undefined);
  const [tab, setTab] = useState<Tab>("waiting");
  const ids = useTabs();
  const read = useCallback(async () => {
    try {
      setRows(await deskReads().reviews());
    } catch {
      setRows(null);
    }
  }, []);
  useEffect(() => {
    void read();
  }, [read]);

  const change = async (review: Review, values: ReviewChange, done: MessageKey): Promise<boolean> => {
    try {
      const next = await deskReads().setReview(review.id, values);
      setRows((list) => (list ?? []).map((r) => (r.id === next.id ? next : r)));
      toast(t(done), { icon: "circle-check", tone: "pos" });
      return true;
    } catch {
      toast(t("krv.saveFailed"), { icon: "circle-alert", tone: "danger" });
      return false;
    }
  };

  const count = (which: Tab) => (rows ?? []).filter((r) => tabOf(r) === which).length;
  const list = (rows ?? []).filter((r) => tabOf(r) === tab);
  const asking = settings?.reviews_on === true;

  return (
    <Screen name="Reviews" style={{ maxWidth: 820 }}>
      <ScreenHead kicker={t("nav.reviews")} title={t("krv.title")} lede={t("krv.intro")} ledeWidth="60ch" />
      <Note tone="info" icon={Lock}>
        {t("krv.private")}
      </Note>
      {settings !== null && !asking && (
        <div role="note" data-part="reviews-ask" style={{ ...cardStyle, display: "flex", gap: 12, alignItems: "flex-start", background: "var(--accent-soft)", borderColor: "transparent", boxShadow: "none" }}>
          <Mail size={16} aria-hidden="true" style={{ flexShrink: 0, marginBlockStart: 2, color: "var(--accent)" }} />
          <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 4 }}>
            <span style={{ fontSize: 13.5, fontWeight: 800, letterSpacing: "-.022em" }}>{t("krv.askCard.title")}</span>
            <span style={{ fontSize: 12.5, fontWeight: 600, lineHeight: 1.55, textWrap: "pretty" }}>{connected ? (manager ? t("krv.askCard.body") : t("krv.askCard.manager")) : t("krv.askCard.forms")}</span>
          </div>
          {connected && manager && (
            <Btn kind="ghostSm" icon={Settings2} onClick={() => go("settings")}>
              {t("krv.askCard.go")}
            </Btn>
          )}
        </div>
      )}
      {rows === undefined ? (
        <Skeleton height={180} radius={16} />
      ) : rows === null ? (
        <p data-part="reviews-none" style={{ ...dashedNote, margin: 0 }}>
          {connected ? t("krv.none") : t("krv.noForms")}
        </p>
      ) : (
        <>
          <Tabs
            label={t("krv.title")}
            ids={ids}
            value={tab}
            onChange={setTab}
            // Each tab's words and count on one line: the track is only as wide as they are.
            style={{ alignSelf: "flex-start", whiteSpace: "nowrap" }}
            tabs={[
              { id: "waiting", label: `${t("krv.waiting")} · ${String(count("waiting"))}` },
              { id: "hidden", label: `${t("krv.hidden")} · ${String(count("hidden"))}` },
            ]}
          />
          <div role="tabpanel" id={ids.panelId(tab)} aria-labelledby={ids.tabId(tab)} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {list.length === 0 && <p style={{ ...dashedNote, margin: 0 }}>{tab === "waiting" ? t("krv.empty.waiting") : t("krv.empty.hidden")}</p>}
            {list.map((r) => (
              <ReviewCard key={r.id} review={r} change={change} />
            ))}
          </div>
        </>
      )}
      <p style={footNote}>{t("krv.foot")}</p>
    </Screen>
  );
}

export function ReviewCard({ review, change }: { review: Review; change: (review: Review, values: ReviewChange, done: MessageKey) => Promise<boolean> }) {
  const { t } = useI18n();
  const [replying, setReplying] = useState(false);
  const [hiding, setHiding] = useState(false);
  const [reason, setReason] = useState<HideReason>("abusive");
  const [draft, setDraft] = useState(review.reply ?? "");
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const replyButton = useRef<HTMLButtonElement>(null);
  const hideButton = useRef<HTMLButtonElement>(null);
  const rid = useId();
  const hid = useId();
  const stars = Math.max(0, Math.min(5, review.stars));
  const hidden = review.state === "hidden";
  const run = async (work: () => Promise<boolean>) => {
    setBusy(true);
    try {
      return await work();
    } finally {
      setBusy(false);
    }
  };
  const closeReply = () => {
    setReplying(false);
    setError(false);
    replyButton.current?.focus();
  };
  const closeHide = () => {
    setHiding(false);
    hideButton.current?.focus();
  };
  const when = review.submitted_at === null ? null : `${dayShort(dayOf(review.submitted_at))} ${time(review.submitted_at)}`;
  return (
    <article data-part="review" aria-label={t("krv.cardAria", { name: review.shown_name ?? t("rv.aPatient") })} style={{ ...cardStyle, display: "flex", flexDirection: "column", gap: 9 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <span role="img" aria-label={t("krv.starsAria", { count: stars }, stars)} style={{ fontSize: 15, letterSpacing: 2, color: "var(--accent)" }}>
          <span aria-hidden="true">{"★".repeat(stars)}</span>
          <span aria-hidden="true" style={{ color: "var(--fg-subtle)" }}>
            {"☆".repeat(5 - stars)}
          </span>
        </span>
        <span style={{ fontSize: 12.5, fontWeight: 600, color: "var(--fg-muted)" }}>
          {review.shown_name ?? t("rv.aPatient")}
          {review.about_name !== null && ` · ${review.about_name}`}
          {when !== null && (
            <>
              {" · "}
              <span style={mono(11.5, 600, "var(--fg-muted)")}>{when}</span>
            </>
          )}
        </span>
      </div>
      {review.title !== null && <div style={{ fontSize: 14, fontWeight: 800, letterSpacing: "-.02em" }}>{review.title}</div>}
      {review.body !== null && <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.6, textWrap: "pretty" }}>{review.body}</p>}
      {hidden && (
        <p style={{ margin: 0, display: "flex", gap: 8, alignItems: "center", fontSize: 12.5, fontWeight: 700, color: "var(--fg-muted)" }}>
          <CircleSlash size={14} aria-hidden="true" />
          {t("krv.hiddenWhy", { reason: t(HIDE_REASONS[review.hide_reason ?? "abusive"]) })}
        </p>
      )}
      {review.reply !== null && !replying && (
        <div style={{ paddingInlineStart: 12, borderInlineStart: "3px solid var(--border-strong)", display: "flex", flexDirection: "column", gap: 3 }}>
          <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: ".06em", textTransform: "uppercase", color: "var(--fg-subtle)" }}>{t("krv.yourNote")}</span>
          <span style={{ fontSize: 13, lineHeight: 1.55 }}>{review.reply}</span>
        </div>
      )}
      {replying && (
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }} onKeyDown={(e) => e.key === "Escape" && closeReply()}>
          <label htmlFor={rid} style={{ fontSize: 13, fontWeight: 800 }}>
            {t("krv.yourNote")}
          </label>
          <p id={`${rid}-help`} style={{ margin: 0, fontSize: 12, fontWeight: 600, lineHeight: 1.55, color: "var(--fg-muted)", textWrap: "pretty" }}>
            {t("krv.noteHelp")}
          </p>
          <textarea
            id={rid}
            className="rh-fld"
            rows={3}
            maxLength={2000}
            autoFocus
            value={draft}
            aria-invalid={error || undefined}
            aria-describedby={`${rid}-help${error ? ` ${rid}-err` : ""}`}
            onChange={(e) => setDraft(e.target.value)}
            style={{ ...fieldStyle(), height: "auto", minHeight: 84, paddingBlock: 9, resize: "vertical" }}
          />
          {error && (
            <span id={`${rid}-err`} role="alert" style={{ fontSize: 12.5, fontWeight: 700, color: "var(--danger)" }}>
              {t("krv.errNote")}
            </span>
          )}
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <Btn
              kind="primary"
              busy={busy}
              style={{ height: 36, paddingInline: 14, fontSize: "calc(var(--text-xs) + 0.5px)" }}
              onClick={() => {
                if (draft.trim() === "") {
                  setError(true);
                  return;
                }
                void run(async () => {
                  const ok = await change(review, { reply: draft.trim() }, "krv.toast.noted");
                  if (ok) closeReply();
                  return ok;
                });
              }}
            >
              {t("krv.saveNote")}
            </Btn>
            <Btn kind="ghostSm" onClick={closeReply}>
              {t("common.cancel")}
            </Btn>
          </div>
        </div>
      )}
      {hiding && (
        <fieldset style={{ border: "1px solid var(--border)", borderRadius: 12, padding: 12, margin: 0, display: "flex", flexDirection: "column", gap: 7 }} onKeyDown={(e) => e.key === "Escape" && closeHide()}>
          <legend style={{ fontSize: 13, fontWeight: 800, paddingInline: 4 }}>{t("krv.hideWhy")}</legend>
          {PICKED.map((key) => (
            <label key={key} style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13.5, fontWeight: 600 }}>
              <input type="radio" name={hid} checked={reason === key} onChange={() => setReason(key)} />
              {t(HIDE_REASONS[key])}
            </label>
          ))}
          <p style={{ margin: 0, fontSize: 12, fontWeight: 600, lineHeight: 1.55, color: "var(--fg-muted)", textWrap: "pretty" }}>{t("krv.hideNote")}</p>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <Btn kind="primary" busy={busy} style={{ height: 36, paddingInline: 14, fontSize: "calc(var(--text-xs) + 0.5px)" }} onClick={() => void run(async () => change(review, { state: "hidden", hide_reason: reason }, "krv.toast.hidden"))}>
              {t("krv.hide")}
            </Btn>
            <Btn kind="ghostSm" onClick={closeHide}>
              {t("common.cancel")}
            </Btn>
          </div>
        </fieldset>
      )}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {!hidden && (
          <>
            <Btn kind="ghostSm" icon={Undo2} busy={busy} onClick={() => void run(async () => change(review, { state: "hidden", hide_reason: "author-asked" }, "krv.toast.takenDown"))}>
              {t("krv.takeDown")}
            </Btn>
            {!hiding && (
              <button ref={hideButton} type="button" className="rh-btn" disabled={busy} onClick={() => setHiding(true)} style={btnGhostSm}>
                <EyeOff size={14} aria-hidden="true" />
                {t("krv.hide")}
              </button>
            )}
          </>
        )}
        {hidden && (
          <Btn kind="ghostSm" icon={RotateCcw} busy={busy} onClick={() => void run(async () => change(review, { state: "waiting", hide_reason: null }, "krv.toast.back"))}>
            {t("krv.putBack")}
          </Btn>
        )}
        {!replying && (
          <button ref={replyButton} type="button" className="rh-btn" disabled={busy} onClick={() => setReplying(true)} style={btnGhostSm}>
            <MessageSquare size={14} aria-hidden="true" />
            {review.reply === null ? t("krv.addNote") : t("krv.editNote")}
          </button>
        )}
      </div>
    </article>
  );
}
