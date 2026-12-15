/**
 * The patients' side of the reviews module: its words, the page a review e-mail's link opens
 * (`/review#<code>&star=4`), and the line and the box beside the booking button.
 *
 * The module is the same in every app (`../../reviews-module/`); what is the practice's is here: the words (written out
 * key by key, so the word files know where each is shown) and the practice's rule: a review goes on its pages only
 * with its patient's own "You may show my review" (the module's box, `consent`), as "A patient" unless they chose their
 * name, and never with the visit type or the clinician. Adminium takes that yes and the name choice with the review
 * (`PATIENTS_MAY_SAY_SHOW`, 0.4.0-rc.10). While the practice's pages show no reviews (its site switch, off until the
 * manager ticks the warning), the review page promises the team only and offers no box, and nothing shows a review;
 * once on, the box (unticked) and the name choice ("A patient" first), the block at the foot of Find a time
 * (`PracticeReviews`) and the full page (`ReviewsList`, `reviews`).
 */
import { useCallback, useMemo, type CSSProperties } from "react";

import type { Settings } from "../../data/types.ts";
import { useI18n } from "../../i18n/index.tsx";
import type { MessageKey } from "../../i18n/messages/index.ts";
import { PATIENTS_MAY_SAY_SHOW } from "../../lib/features.ts";
import { promiseOf, ReviewForm, reviewLinkFromHash, ReviewsBlock, ReviewsPage, type RvKey, type RvSent, type RvWords } from "../../reviews-module/index.ts";
import "../../reviews-module/reviews.css";
import { patientsPort, usePatients } from "../../state/patients.ts";
import { go } from "../../state/ui.ts";

/** Each of the module's words, by the patients' key for it. */
export const RV_WORDS: Record<RvKey, MessageKey> = {
  "block.title": "rv.block.title",
  "block.count": "rv.block.count",
  "block.seeAll": "rv.block.seeAll",
  "stars.label": "rv.stars.label",
  "stars.count": "rv.stars.count",
  "page.title": "rv.page.title",
  "page.stars": "rv.page.stars",
  "page.allStars": "rv.page.allStars",
  "page.thing": "rv.page.thing",
  "page.allThings": "rv.page.allThings",
  "page.noMatch": "rv.page.noMatch",
  "page.newer": "rv.page.newer",
  "page.older": "rv.page.older",
  "page.pages": "rv.page.pages",
  "page.pageN": "rv.page.pageN",
  "page.shown": "rv.page.shown",
  "page.takenDown": "rv.page.takenDown",
  "card.reply": "rv.card.reply",
  "form.title": "rv.form.title",
  "form.rating": "rv.form.rating",
  "form.star": "rv.form.star",
  "form.errStars": "rv.form.errStars",
  "form.titleLabel": "rv.form.titleLabel",
  "form.body": "rv.form.body",
  "form.errAddress": "rv.form.errAddress",
  "form.sentAs": "rv.form.sentAs",
  "form.promisePrivate": "rv.form.promisePrivate",
  "form.promiseChecked": "rv.form.promiseChecked",
  "form.promiseNow": "rv.form.promiseNow",
  "form.mayShow": "rv.form.mayShow",
  "form.notTicked": "rv.form.notTicked",
  "form.nameLegend": "rv.form.nameLegend",
  "form.send": "rv.form.send",
  "form.failed": "rv.form.failed",
  "form.takeDown": "rv.form.takeDown",
  "thanks.title": "rv.thanks.title",
  "thanks.published": "rv.thanks.published",
  "thanks.waiting": "rv.thanks.waiting",
  "thanks.elsewhere": "rv.thanks.elsewhere",
  "thanks.back": "rv.thanks.back",
  "already.title": "rv.already.title",
  "expired.title": "rv.expired.title",
  loading: "rv.loading",
};

export function useRvWords(): RvWords {
  const { t } = useI18n();
  return useCallback<RvWords>((key, vars, count) => t(RV_WORDS[key], vars as Record<string, string | number> | undefined, count), [t]);
}

/** The practice's settings the review pages read: its e-mail (where a patient writes), and its page elsewhere. */
function usePractice() {
  const settings = usePatients((s) => s.catalogue?.settings ?? null);
  return {
    name: settings?.practice_name ?? "",
    email: settings?.email ?? null,
    elsewhere: settings?.review_link ?? null,
    shown: settings?.reviews_public === true,
    mode: settings?.reviews_publish,
  };
}

/** A link of the module's inside the patients' pages: their own navigation takes the click. */
const goHome = () => go("find");

/**
 * `/review#<code>&star=4`: the review e-mail's link. Nothing is saved until the review is sent (mail scanners follow
 * links). The page's `<main>` is the module's own, `#main`, where the skip link goes: the shell draws none around it.
 * The thanks say what Adminium did with it (published, or waiting), never why. While the practice's pages show no
 * reviews, the private promise and no box; once they do, the box and the name choice, and the settings' promise once
 * ticked. The patient's say rides with the review (`mayShow`, `showName`) only where the box was offered.
 */
export function ReviewLinkScreen({ publishing = PATIENTS_MAY_SAY_SHOW }: { publishing?: boolean } = {}) {
  const { t, locale } = useI18n();
  const words = useRvWords();
  const practice = usePractice();
  const { token, star } = useMemo(() => reviewLinkFromHash(typeof window === "undefined" ? "" : window.location.hash), []);
  const load = useCallback(async () => (token === null ? null : patientsPort().readReviewLink(token)), [token]);
  const send = useCallback(
    async (review: RvSent) => {
      if (token === null) throw new Error("no link");
      return patientsPort().sendReviewLink(token, review);
    },
    [token],
  );
  return (
    <ReviewForm
      load={load}
      send={send}
      words={words}
      locale={locale}
      promise={publishing ? promiseOf(practice.shown, practice.mode) : "private"}
      {...(publishing && practice.shown ? { consent: { business: practice.name } } : {})}
      fallbackName={t("rv.aPatient")}
      contactEmail={practice.email}
      elsewhere={practice.elsewhere}
      homeHref="./"
      go={goHome}
      chosen={star}
      mainId="main"
    />
  );
}

/** The patients' door to the practice's published reviews: none while its pages show no reviews. */
const useSource = () => useMemo(() => patientsPort().reviewSource(), []);

/** The block's "See all" inside the patients' pages: their own navigation takes the click. */
const goReviews = () => go("practicereviews");

/**
 * The practice's reviews as a block, at the foot of Find a time: nothing while its pages show no reviews, and nothing
 * until one is published (the module draws no block without one). Stars and words only: never the visit type, never
 * the clinician (`about={null}`, no things).
 */
export function PracticeReviews() {
  const { t, locale } = useI18n();
  const words = useRvWords();
  const practice = usePractice();
  const source = useSource();
  if (!practice.shown) return null;
  return (
    <div className="rh-reviews" data-part="practice-reviews">
      <ReviewsBlock source={source} about={null} words={words} locale={locale} howChecked={t("rv.note")} fallbackName={t("rv.aPatient")} business={practice.name} allHref="reviews" go={goReviews} />
    </div>
  );
}

/** `/reviews`: every published review of the practice, with no visit-type filter (`things={[]}`); nothing while none is shown. */
export function ReviewsList() {
  const { t, locale } = useI18n();
  const words = useRvWords();
  const practice = usePractice();
  const source = useSource();
  return (
    <div className="rh-screen rh-reviews" data-screen="Reviews">
      {practice.shown ? <ReviewsPage source={source} words={words} locale={locale} things={[]} howChecked={t("rv.note")} fallbackName={t("rv.aPatient")} business={practice.name} /> : null}
    </div>
  );
}

/**
 * Right above the booking button, while the practice asks for reviews: what will happen, and the box that says no
 * (LEG-5). The box's words are the ones Adminium's consent log keeps with the no (`reviews.box.label`, locked). It
 * starts unticked, and nothing waits on it.
 */
export function ReviewNotice({ settings, checked, onChange, style }: { settings: Settings; checked: boolean; onChange: (next: boolean) => void; style?: CSSProperties }) {
  const { t } = useI18n();
  if (settings.reviews_on !== true) return null;
  // The practice's address to say no to, else the desk's phone, else (a new install's row, not yet typed) the link.
  const email = (settings.email ?? "").trim();
  const phone = (settings.phone ?? "").trim();
  const line = email !== "" ? t("reviews.line", { email }) : phone !== "" ? t("reviews.lineNoEmail", { phone }) : t("reviews.lineLinkOnly");
  return (
    <div data-part="review-notice" style={{ display: "flex", flexDirection: "column", gap: 8, marginBlockStart: 14, ...style }}>
      <p id="dt-reviews-line" style={{ margin: 0, fontSize: "var(--text-xs)", fontWeight: "var(--weight-semibold)", lineHeight: 1.55, color: "var(--fg-muted)", textWrap: "pretty" }}>
        {line}
      </p>
      <label htmlFor="dt-no-review" style={{ display: "flex", alignItems: "flex-start", gap: 9, fontSize: "var(--text-xs)", fontWeight: "var(--weight-bold)", lineHeight: 1.5, color: "var(--fg)", cursor: "pointer", textWrap: "pretty" }}>
        <input id="dt-no-review" type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} aria-describedby="dt-reviews-line" style={{ width: 16, height: 16, margin: "1px 0 0", flexShrink: 0, accentColor: "var(--accent)", cursor: "pointer" }} />
        <span>{t("reviews.box.label")}</span>
      </label>
    </div>
  );
}
