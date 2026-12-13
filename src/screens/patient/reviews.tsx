/**
 * The patients' side of the reviews module (plan 91, step 1): its words, the page a review e-mail's link opens
 * (`/review#<code>&star=4`), and the line and the box beside the booking button.
 *
 * The module is the same in every app (`../../reviews-module/`); what is the practice's is here: the words (written out
 * key by key, so the word files know where each is shown) and the practice's rule for step 1: every review is private.
 * The review page promises it ("Only our team will read this"), and nothing on the patients' pages shows a review.
 * The block and the full reviews page are built for later (`PracticeReviews`, `ReviewsList`) and routed nowhere: no
 * patient reaches them (plan 91 §3).
 */
import { useCallback, useMemo, type CSSProperties } from "react";

import type { Settings } from "../../data/types.ts";
import { useI18n } from "../../i18n/index.tsx";
import type { MessageKey } from "../../i18n/messages/index.ts";
import { ReviewForm, reviewLinkFromHash, ReviewsBlock, ReviewsPage, type RvKey, type RvSent, type RvWords } from "../../reviews-module/index.ts";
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
  "form.shownAs": "rv.form.shownAs",
  "form.promisePrivate": "rv.form.promisePrivate",
  "form.promiseChecked": "rv.form.promiseChecked",
  "form.send": "rv.form.send",
  "form.failed": "rv.form.failed",
  "form.takeDown": "rv.form.takeDown",
  "thanks.title": "rv.thanks.title",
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
  };
}

/** A link of the module's inside the patients' pages: their own navigation takes the click. */
const goHome = () => go("find");

/**
 * `/review#<code>&star=4`: the review e-mail's link. Nothing is saved until the review is sent (mail scanners follow
 * links). The page's `<main>` is the module's own, `#main`, where the skip link goes: the shell draws none around it.
 * Step 1: the private promise, whatever the practice's settings say.
 */
export function ReviewLinkScreen() {
  const { t } = useI18n();
  const words = useRvWords();
  const practice = usePractice();
  const { token, star } = useMemo(() => reviewLinkFromHash(typeof window === "undefined" ? "" : window.location.hash), []);
  const load = useCallback(async () => (token === null ? null : patientsPort().readReviewLink(token)), [token]);
  const send = useCallback(
    async (review: RvSent) => {
      if (token === null) throw new Error("no link");
      await patientsPort().sendReviewLink(token, review);
    },
    [token],
  );
  return (
    <ReviewForm
      load={load}
      send={send}
      words={words}
      promise="private"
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

/** The patients' door to the practice's published reviews: none in step 1. */
const useSource = () => useMemo(() => patientsPort().reviewSource(), []);

/**
 * BUILT, NOT ROUTED (plan 91 §3, step 1): the practice's reviews as a block, for a page that may show them once the
 * practice may publish (step 2). No screen draws it today.
 */
export function PracticeReviews() {
  const { t, locale } = useI18n();
  const words = useRvWords();
  const practice = usePractice();
  const source = useSource();
  return (
    <div className="rh-reviews">
      <ReviewsBlock source={source} about={null} words={words} locale={locale} howChecked={t("rv.note")} fallbackName={t("rv.aPatient")} business={practice.name} allHref="reviews" go={() => undefined} />
    </div>
  );
}

/** BUILT, NOT ROUTED (plan 91 §3, step 1): every published review of the practice, for step 2. */
export function ReviewsList() {
  const { t, locale } = useI18n();
  const words = useRvWords();
  const practice = usePractice();
  const source = useSource();
  return (
    <div className="rh-reviews">
      <ReviewsPage source={source} words={words} locale={locale} things={[]} howChecked={t("rv.note")} fallbackName={t("rv.aPatient")} business={practice.name} />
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
  const email = settings.email ?? "";
  const line = email === "" ? t("reviews.lineNoEmail", { phone: settings.phone }) : t("reviews.line", { email });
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
