/**
 * Reviews: what patients said after a visit, as Forms & surveys keeps it for the practice, for the front desk and the
 * manager to read.
 *
 * A review may go on the practice's pages only with its patient's own "You may show my review", which Adminium does not
 * yet take with a review (`PATIENTS_MAY_SAY_SHOW`): until it does, every review stays PRIVATE, and this screen has no
 * Publish (the role's grant on Forms' table allows only hidden, so the server refuses it too). A review is read, hidden
 * with one of Forms' fixed reasons — "patient asked: take it down" in one step, the others with their reason picked —
 * or given a note in reply that stays with the review. A hidden review stays hidden: Forms never moves one back to
 * waiting. No reason is ever "their stars". A review's own words are drawn in their own direction (`dir="auto"`).
 *
 * Under each review, why it waits, as Adminium's filter found it (codes, shown as advice: nothing is held for them
 * while every review stays private), and that it stays private. The server's Super Admin and Admin may also Delete a
 * review for good, with a reason from the same list: "This can't be undone".
 *
 * Once patients can say yes: the published ones get their tab, a review its patient allowed gets Publish while the
 * pages show reviews, and an updated install shows the one-time note on how new reviews go out.
 *
 * While the practice asks nobody (`reviews_on` off, as an updated install starts) a card says where to turn it on;
 * while Forms keeps no reviews for this app, or the person reads none, a line says so.
 */
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { CircleSlash, EyeOff, Lock, Mail, MessageSquare, Send, Settings2, Trash2, Undo2 } from "lucide-react";

import type { HideReason, Review, ReviewChange } from "../data/ports.ts";
import { keptPrivate, RvDeleteForm, RvHeldNote, RvModeNote, type RvHold, type RvParts, type RvStaffKey, type RvStaffWords } from "../reviews-module/index.ts";
import { useI18n, type MessageKey } from "../i18n/index.tsx";
import { dayOf, dayShort, time } from "../lib/format.ts";
import { PATIENTS_MAY_SAY_SHOW, REVIEWS } from "../lib/features.ts";
import { saveSettings } from "../state/actions.ts";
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

type Tab = "waiting" | "published" | "hidden";
/** A review as the tabs file it; while none may be published, one published elsewhere is filed with the waiting ones. */
export const tabOf = (review: Review, publishing = PATIENTS_MAY_SAY_SHOW): Tab => (review.state === "hidden" ? "hidden" : publishing && review.state === "published" ? "published" : "waiting");

/** The module's staff words, by the desk's key for each: Forms' reasons are the desk's own. */
export const RV_STAFF_WORDS: Record<RvStaffKey, MessageKey> = {
  "mode.label": "krv.st.mode.label",
  "mode.check": "krv.st.mode.check",
  "mode.checkHint": "krv.st.mode.checkHint",
  "mode.hold": "krv.st.mode.hold",
  "mode.holdHint": "krv.st.mode.holdHint",
  "mode.open": "krv.st.mode.open",
  "mode.openHint": "krv.st.mode.openHint",
  "mode.applies": "krv.st.mode.applies",
  "note.title": "krv.st.note.title",
  "note.body": "krv.st.note.body",
  "note.switch": "krv.st.note.switch",
  "note.keep": "krv.st.note.keep",
  "held.held": "krv.st.held.held",
  "held.advice": "krv.st.held.advice",
  "held.siteOff": "krv.st.held.siteOff",
  "held.notAllowed": "krv.st.held.notAllowed",
  "held.abuse": "krv.st.held.abuse",
  "held.webAddress": "krv.st.held.webAddress",
  "held.phone": "krv.st.held.phone",
  "held.copied": "krv.st.held.copied",
  "held.shouting": "krv.st.held.shouting",
  "held.nameAbuse": "krv.st.held.nameAbuse",
  "delete.open": "krv.st.delete.open",
  "delete.title": "krv.st.delete.title",
  "delete.why": "krv.st.delete.why",
  "delete.cantUndo": "krv.st.delete.cantUndo",
  "delete.err": "krv.st.delete.err",
  "delete.confirm": "krv.st.delete.confirm",
  "delete.cancel": "common.cancel",
  "reason.abusive": "krv.reason.abusive",
  "reason.namesSomeone": "krv.reason.namesSomeone",
  "reason.notAboutUs": "krv.reason.notAboutUs",
  "reason.looksFake": "krv.reason.looksFake",
  "reason.authorAsked": "krv.reason.authorAsked",
};

export function useRvStaffWords(): RvStaffWords {
  const { t } = useI18n();
  return useCallback<RvStaffWords>((key, vars, count) => t(RV_STAFF_WORDS[key], vars as Record<string, string | number> | undefined, count), [t]);
}

/** The desk's look for the module's staff parts (`rh.css`). */
export const RV_PARTS: RvParts = {
  button: "rh-btn rh-rv-btn",
  primary: "rh-rv-primary",
  danger: "rh-rv-danger",
  note: "rh-rv-note",
  warn: "rh-rv-warn",
  hint: "rh-rv-hint",
  title: "rh-rv-title",
  strong: "rh-rv-strong",
  fieldset: "rh-rv-fieldset",
  check: "rh-rv-check",
  error: "rh-rv-error",
};

export default function Reviews({ publishing = PATIENTS_MAY_SAY_SHOW }: { publishing?: boolean } = {}) {
  const { t } = useI18n();
  const say = useRvStaffWords();
  const settings = useDesk((s) => s.settings);
  const connected = useFeature(REVIEWS);
  const manager = useCan("settings", "update");
  const [rows, setRows] = useState<Review[] | null | undefined>(undefined);
  const [holds, setHolds] = useState<Map<string, RvHold>>(new Map());
  const [mayDelete, setMayDelete] = useState(false);
  const [noting, setNoting] = useState(false);
  const [tab, setTab] = useState<Tab>("waiting");
  const ids = useTabs();
  const read = useCallback(async () => {
    let found: Review[] | null;
    try {
      found = await deskReads().reviews();
    } catch {
      found = null;
    }
    setRows(found);
    // Why each waits: advice beside it, never a reason to keep it from being read.
    if (found !== null && found.length > 0) {
      try {
        setHolds(await deskReads().reviewHolds(found.map((r) => r.id)));
      } catch {
        setHolds(new Map());
      }
    }
  }, []);
  useEffect(() => {
    void read();
  }, [read]);
  useEffect(() => {
    let live = true;
    void deskReads()
      .mayDeleteReviews()
      .then((may) => live && setMayDelete(may));
    return () => {
      live = false;
    };
  }, []);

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

  const remove = async (review: Review, reason: HideReason): Promise<boolean> => {
    try {
      await deskReads().deleteReview(review.id, reason);
      setRows((list) => (list ?? []).filter((r) => r.id !== review.id));
      toast(t("krv.toast.deleted"), { icon: "circle-check", tone: "pos" });
      return true;
    } catch {
      toast(t("krv.saveFailed"), { icon: "circle-alert", tone: "danger" });
      return false;
    }
  };

  // An updated install still checks each review first, as before: the one-time note offers the change, once.
  const choose = async (mode: "hold" | "check") => {
    setNoting(true);
    const outcome = await saveSettings({ reviews_publish: mode, reviews_mode_noted: true });
    setNoting(false);
    if (!outcome.ok) toast(t(`refusal.${outcome.reason}`), { icon: "circle-alert", tone: "danger" });
  };

  const count = (which: Tab) => (rows ?? []).filter((r) => tabOf(r, publishing) === which).length;
  const list = (rows ?? []).filter((r) => tabOf(r, publishing) === tab);
  const asking = settings?.reviews_on === true;
  const shown = publishing && settings?.reviews_public === true;
  const tabs: Tab[] = publishing ? ["waiting", "published", "hidden"] : ["waiting", "hidden"];

  return (
    <Screen name="Reviews" style={{ maxWidth: 820 }}>
      <ScreenHead kicker={t("nav.reviews")} title={t("krv.title")} lede={t("krv.intro")} ledeWidth="60ch" />
      {!shown && (
        <Note tone="info" icon={Lock}>
          {t("krv.private")}
        </Note>
      )}
      {publishing && manager && settings !== null && settings.reviews_mode_noted === false && <RvModeNote say={say} parts={RV_PARTS} busy={noting} onChoose={(mode) => void choose(mode)} />}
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
            tabs={tabs.map((id) => ({ id, label: `${t(TAB_WORDS[id][0])} · ${String(count(id))}` }))}
          />
          <div role="tabpanel" id={ids.panelId(tab)} aria-labelledby={ids.tabId(tab)} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {list.length === 0 && <p style={{ ...dashedNote, margin: 0 }}>{t(TAB_WORDS[tab][1])}</p>}
            {list.map((r) => (
              <ReviewCard key={r.id} review={r} change={change} hold={holds.get(r.id)} remove={mayDelete ? remove : undefined} publishable={shown} />
            ))}
          </div>
        </>
      )}
      <p style={footNote}>{t("krv.foot")}</p>
    </Screen>
  );
}

/** Each tab's word and its empty line. */
const TAB_WORDS: Record<Tab, [MessageKey, MessageKey]> = {
  waiting: ["krv.waiting", "krv.empty.waiting"],
  published: ["krv.published", "krv.empty.published"],
  hidden: ["krv.hidden", "krv.empty.hidden"],
};

export function ReviewCard({
  review,
  change,
  hold,
  remove,
  publishable = false,
}: {
  review: Review;
  change: (review: Review, values: ReviewChange, done: MessageKey) => Promise<boolean>;
  /** Why it waits, as Adminium's filter found it; none for a review it keeps no note of. */
  hold?: RvHold | undefined;
  /** Deletes it for good (the server's Super Admin and Admin only); absent, no Delete. */
  remove?: ((review: Review, reason: HideReason) => Promise<boolean>) | undefined;
  /** Whether the pages show reviews now: a review its patient allowed may then be published. */
  publishable?: boolean;
}) {
  const { t, locale } = useI18n();
  const say = useRvStaffWords();
  const [deleting, setDeleting] = useState(false);
  const deleteButton = useRef<HTMLButtonElement>(null);
  const [replying, setReplying] = useState(false);
  const [hiding, setHiding] = useState(false);
  // Nothing picked at first: a review is hidden only for the reason someone chose.
  const [reason, setReason] = useState<HideReason | null>(null);
  const [unpicked, setUnpicked] = useState(false);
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
    setReason(null);
    setUnpicked(false);
    hideButton.current?.focus();
  };
  const closeDelete = () => {
    setDeleting(false);
    deleteButton.current?.focus();
  };
  // Published only with its patient's yes (a note that keeps it private says otherwise), and only while the pages show reviews.
  const mayPublish = publishable && review.state !== "published" && hold !== undefined && !keptPrivate(hold);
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
      {review.title !== null && <div dir="auto" style={{ fontSize: 14, fontWeight: 800, letterSpacing: "-.02em" }}>{review.title}</div>}
      {review.body !== null && <p dir="auto" style={{ margin: 0, fontSize: 13.5, lineHeight: 1.6, textWrap: "pretty" }}>{review.body}</p>}
      {hidden && (
        <p style={{ margin: 0, display: "flex", gap: 8, alignItems: "center", fontSize: 12.5, fontWeight: 700, color: "var(--fg-muted)" }}>
          <CircleSlash size={14} aria-hidden="true" />
          {t("krv.hiddenWhy", { reason: t(HIDE_REASONS[review.hide_reason ?? "abusive"]) })}
        </p>
      )}
      {!hidden && review.state !== "published" && <RvHeldNote hold={hold} say={say} locale={locale} parts={RV_PARTS} />}
      {review.reply !== null && !replying && (
        <div style={{ paddingInlineStart: 12, borderInlineStart: "3px solid var(--border-strong)", display: "flex", flexDirection: "column", gap: 3 }}>
          <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: ".06em", textTransform: "uppercase", color: "var(--fg-subtle)" }}>{t("krv.yourNote")}</span>
          <span dir="auto" style={{ fontSize: 13, lineHeight: 1.55 }}>{review.reply}</span>
        </div>
      )}
      {replying && (
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }} onKeyDown={(e) => e.key === "Escape" && closeReply()}>
          <label htmlFor={rid} style={{ fontSize: 13, fontWeight: 800 }}>
            {t("krv.yourNote")}
          </label>
          <p id={`${rid}-help`} style={{ margin: 0, fontSize: 12, fontWeight: 600, lineHeight: 1.55, color: "var(--fg-muted)", textWrap: "pretty" }}>
            {t("krv.noteHelp")} <strong style={{ fontWeight: 800, color: "var(--fg)" }}>{t("krv.noteCare")}</strong>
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
              <input
                type="radio"
                name={hid}
                checked={reason === key}
                aria-invalid={unpicked || undefined}
                aria-describedby={unpicked ? `${hid}-why-err` : undefined}
                onChange={() => {
                  setReason(key);
                  setUnpicked(false);
                }}
              />
              {t(HIDE_REASONS[key])}
            </label>
          ))}
          <p style={{ margin: 0, fontSize: 12, fontWeight: 600, lineHeight: 1.55, color: "var(--fg-muted)", textWrap: "pretty" }}>
            {t("krv.hideNote")} {t("krv.stays")}
          </p>
          {unpicked && (
            <p id={`${hid}-why-err`} role="alert" style={{ margin: 0, fontSize: "calc(var(--text-xs) + 0.5px)", fontWeight: 700, color: "var(--danger)" }}>
              {say("delete.err")}
            </p>
          )}
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <Btn
              kind="primary"
              busy={busy}
              style={{ height: 36, paddingInline: 14, fontSize: "calc(var(--text-xs) + 0.5px)" }}
              onClick={() => {
                if (reason === null) setUnpicked(true);
                else void run(async () => change(review, { state: "hidden", hide_reason: reason }, "krv.toast.hidden"));
              }}
            >
              {t("krv.hide")}
            </Btn>
            <Btn kind="ghostSm" onClick={closeHide}>
              {t("common.cancel")}
            </Btn>
          </div>
        </fieldset>
      )}
      {deleting && remove !== undefined && (
        <div role="group" aria-labelledby={`${hid}-del`} style={{ border: "1px solid var(--border)", borderRadius: 12, padding: 12 }}>
          <RvDeleteForm
            say={say}
            parts={RV_PARTS}
            busy={busy}
            headingId={`${hid}-del`}
            heading="h2"
            onCancel={closeDelete}
            onDelete={(reason) => {
              void run(async () => remove(review, reason));
            }}
          />
        </div>
      )}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {mayPublish && (
          <Btn kind="ghostSm" icon={Send} busy={busy} onClick={() => void run(async () => change(review, { state: "published" }, "krv.toast.published"))}>
            {t("krv.publish")}
          </Btn>
        )}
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
        {!replying && (
          <button ref={replyButton} type="button" className="rh-btn" disabled={busy} onClick={() => setReplying(true)} style={btnGhostSm}>
            <MessageSquare size={14} aria-hidden="true" />
            {review.reply === null ? t("krv.addNote") : t("krv.editNote")}
          </button>
        )}
        {remove !== undefined && !deleting && (
          <button ref={deleteButton} type="button" className="rh-btn" disabled={busy} onClick={() => setDeleting(true)} style={{ ...btnGhostSm, color: "var(--danger)" }}>
            <Trash2 size={14} aria-hidden="true" />
            {say("delete.open")}
          </button>
        )}
      </div>
    </article>
  );
}
