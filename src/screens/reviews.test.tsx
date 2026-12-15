/**
 * Review requests on screen, drawn as the page draws them: the line and the box above the booking button,
 * only while the practice asks; a review on the desk, with Publish only for one its patient allowed while the pages
 * show reviews and never for a hidden one, the patient's own take-down in one step, a hidden one's reason, why one
 * waits and Delete for the server's Admin; and the switch in Desk settings, which needs Forms connected and the
 * practice's e-mail address first; how new reviews go out and the site switch behind its warning (patients say
 * theirs may be shown since 0.3.11); and none of it in a build with publishing off.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { Review } from "../data/ports.ts";
import type { RvHold } from "../reviews-module/index.ts";
import type { Settings as Row } from "../data/types.ts";
import { I18nProvider } from "../i18n/index.tsx";
import { ToldReviews } from "../sheets/BookVisit.tsx";
import { ReviewNotice } from "./patient/reviews.tsx";
import { HIDE_REASONS, ReviewCard, tabOf } from "./Reviews.tsx";
import { ReviewsPart } from "./Settings.tsx";

const draw = (node: React.ReactNode) => renderToStaticMarkup(<I18nProvider>{node}</I18nProvider>);
const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();

const SETTINGS = { id: 1, practice_name: "Rowan Health", phone: "020 7946 0001", email: "desk@rowan.example", reviews_on: true, review_link: null } as unknown as Row;
const review = (over: Partial<Review> = {}): Review => ({
  id: "4",
  stars: 4,
  title: "Seen on time",
  body: "The desk was friendly.",
  shown_name: "Maya L.",
  about_name: "Routine check",
  state: "waiting",
  hide_reason: null,
  reply: null,
  replied_at: null,
  submitted_at: "2026-07-27T09:00:00.000Z",
  ...over,
});

describe("the line and the box above the booking button", () => {

  it("shows nothing while the practice asks nobody", () => {
    expect(draw(<ReviewNotice settings={{ ...SETTINGS, reviews_on: false }} checked={false} onChange={() => undefined} />)).toBe("");
  });

  it("says what will happen, at no cost, with the practice's address, and the box starts unticked", () => {
    const html = draw(<ReviewNotice settings={SETTINGS} checked={false} onChange={() => undefined} />);
    expect(text(html)).toBe(
      "After your visit we'll e-mail you to ask for a review, with one reminder. You can say no at any time, at no cost: use the link in that e-mail or write to desk@rowan.example. Don't send me a review request after my visit",
    );
    expect(html).toContain('type="checkbox"');
    expect(html).not.toContain("checked");
    expect(html).toContain('aria-describedby="dt-reviews-line"');
  });

  it("gives the desk's phone where the practice has no address", () => {
    expect(text(draw(<ReviewNotice settings={{ ...SETTINGS, email: null }} checked onChange={() => undefined} />))).toContain("ring the desk on 020 7946 0001.");
  });

  it("points to the e-mail's own link where a new install's row has neither yet", () => {
    expect(text(draw(<ReviewNotice settings={{ ...SETTINGS, email: null, phone: "" }} checked onChange={() => undefined} />))).toBe(
      "After your visit we'll e-mail you to ask for a review, with one reminder. You can say no at any time, at no cost: use the link in that e-mail. Don't send me a review request after my visit",
    );
  });
});

describe("the line the desk reads out before it ticks", () => {
  it("is the patients' own sentence, with the practice's address to say no to, and the tick starts unticked", () => {
    const html = draw(<ToldReviews settings={SETTINGS} checked={false} onChange={() => undefined} />);
    expect(text(html)).toBe(
      "Review requests “After your visit we'll e-mail you to ask for a review, with one reminder. You can say no at any time, at no cost: use the link in that e-mail or write to desk@rowan.example.” I read this out to them Tick only once you have said it. Left unticked, this visit is never asked about.",
    );
    expect(html).not.toContain("checked");
    expect(html).toContain('aria-describedby="bk-rv-line bk-rv-help"');
  });

  it("gives the practice's phone where it keeps no address", () => {
    expect(text(draw(<ToldReviews settings={{ ...SETTINGS, email: " " }} checked onChange={() => undefined} />))).toContain("or ring us on 020 7946 0001.”");
  });

  it("names only the e-mail's link where the practice keeps neither yet", () => {
    expect(text(draw(<ToldReviews settings={{ email: null, phone: "" }} checked onChange={() => undefined} />))).toContain("at no cost: use the link in that e-mail.”");
  });
});

describe("a review on the desk", () => {
  it("is read, taken down at the patient's word in one step, hidden with a reason, noted — and never published", () => {
    const html = draw(<ReviewCard review={review()} change={async () => true} />);
    const words = text(html);
    expect(words).toContain("Maya L. · Routine check");
    expect(words).toContain("Seen on time");
    expect(words).toContain("Patient asked: take it down");
    expect(words).toContain("Hide");
    expect(words).toContain("Add a note");
    expect(words).not.toMatch(/Publish|Show again/);
    expect(html).toContain('aria-label="4 stars out of 5"');
    // The patient's own words, in their own direction: an Arabic review on an English desk, or the other way round.
    expect(html).toContain('<div dir="auto"');
    expect(html).toContain('<p dir="auto"');
  });

  it("says why a hidden one is hidden, and offers no way back (Forms moves a hidden review on only by publishing it)", () => {
    const words = text(draw(<ReviewCard review={review({ state: "hidden", hide_reason: "author-asked", reply: "Called back." })} change={async () => true} />));
    expect(words).toContain("Hidden · The patient asked");
    expect(words).not.toMatch(/Put back|Publish|Hide/);
    expect(words).toContain("Team note Called back.");
    expect(words).not.toContain("take it down");
  });

  it("says why one waits as Adminium found it, and that a review its patient didn't allow stays private", () => {
    const hold = (over: Partial<RvHold>): RvHold => ({ id: "4", reasons: [], private: null, mode: "hold", held: false, ...over });
    expect(text(draw(<ReviewCard review={review()} change={async () => true} hold={hold({ private: "not-allowed" })} />))).toContain("The patient didn't say it may be shown: it stays private.");
    expect(text(draw(<ReviewCard review={review()} change={async () => true} hold={hold({ reasons: ["phone"], private: "not-allowed" })} />))).toContain("Adminium's filter found a phone number.");
    // Private for good, so never a Publish, even with the pages showing reviews.
    expect(text(draw(<ReviewCard review={review()} change={async () => true} hold={hold({ private: "not-allowed" })} publishable />))).not.toContain("Publish");
    expect(text(draw(<ReviewCard review={review()} change={async () => true} hold={hold({ reasons: ["phone"], held: true })} publishable />))).toContain("Publish");
    // Hidden, it stays hidden: never a Publish, whatever its note said.
    expect(text(draw(<ReviewCard review={review({ state: "hidden", hide_reason: "author-asked" })} change={async () => true} hold={hold({})} publishable />))).not.toContain("Publish");
    // Published already: taken down or hidden, never published twice.
    const published = text(draw(<ReviewCard review={review({ state: "published" })} change={async () => true} hold={hold({})} publishable />));
    expect(published).not.toContain("Publish");
    expect(published).toContain("Patient asked: take it down");
    // A review Adminium keeps no note of says nothing.
    expect(text(draw(<ReviewCard review={review()} change={async () => true} />))).not.toMatch(/private|filter found/);
  });

  it("offers Delete only where the server lets this person delete, and tells the reply's one rule", () => {
    const remove = async () => true;
    expect(text(draw(<ReviewCard review={review()} change={async () => true} remove={remove} />))).toContain("Delete");
    expect(text(draw(<ReviewCard review={review()} change={async () => true} />))).not.toContain("Delete");
  });

  it("files a published one under Published (with the ones to read in a build with publishing off), and offers Forms' five reasons, the patient's own first", () => {
    expect([tabOf(review({ state: "published" })), tabOf(review({ state: "hidden" })), tabOf(review())]).toEqual(["published", "hidden", "waiting"]);
    expect(tabOf(review({ state: "published" }), false)).toBe("waiting");
    expect(Object.keys(HIDE_REASONS)).toEqual(["author-asked", "abusive", "names-someone", "not-about-us", "looks-fake"]);
  });
});

describe("review requests in Desk settings", () => {
  const part = (settings: Partial<Row>, manager = true, connected = true, publishing?: boolean) =>
    draw(<ReviewsPart settings={{ ...SETTINGS, reviews_on: false, ...settings } as Row} manager={manager} connected={connected} saving={null} save={async () => undefined} {...(publishing === undefined ? {} : { publishing })} />);
  const switchOf = (html: string) => /<button[^>]*role="switch"[^>]*>/.exec(html)?.[0] ?? "";

  it("turns on once Forms is connected and the practice has an address", () => {
    const html = part({});
    expect(text(html)).toContain("Review requests");
    expect(text(html)).not.toContain("none is published");
    expect(switchOf(html)).not.toContain("disabled");
  });

  it("cannot be turned on without the practice's e-mail address, and says so", () => {
    const html = part({ email: null });
    expect(switchOf(html)).toContain("disabled");
    expect(text(html)).toContain("Add the practice's e-mail address first");
  });

  it("cannot be turned on without Forms & surveys, and says so", () => {
    const html = part({}, true, false);
    expect(switchOf(html)).toContain("disabled");
    expect(text(html)).toContain("Connect Forms & surveys");
  });

  it("can always be turned off, and only a manager changes it", () => {
    expect(switchOf(part({ reviews_on: true, email: null }, true, false))).not.toContain("disabled");
    expect(switchOf(part({ reviews_on: true }, false))).toContain("disabled");
  });

  it("offers how new reviews go out and the site switch, now that patients say theirs may be shown; none in a build with publishing off", () => {
    expect(text(part({}))).toMatch(/Show reviews on our site/);
    expect(text(part({}))).toMatch(/How new reviews go out/);
    expect(text(part({}, true, true, false))).not.toMatch(/Show reviews on our site|How new reviews go out/);
    expect(text(part({}, true, true, false))).toContain("none is published");
  });
});

describe("how reviews go out, once patients can say theirs may be shown", () => {
  const part = (settings: Partial<Row>) =>
    draw(<ReviewsPart settings={{ ...SETTINGS, reviews_publish: "check", reviews_public: false, ...settings } as Row} manager connected saving={null} save={async () => undefined} publishing />);
  const switches = (html: string) => [...html.matchAll(/<button[^>]*role="switch"[^>]*>/g)].map((m) => m[0]);

  it("offers the three ways, and the site switch only once the warning is ticked", () => {
    const html = part({});
    const words = text(html);
    expect(words).toContain("How new reviews go out");
    for (const way of ["Check each first", "Publish at once, hold flagged ones", "Publish at once, no filter"]) expect(words).toContain(way);
    expect(words).toContain("In some countries (France, China, and the US under HIPAA) doctors may not ask for or show patient reviews.");
    expect(words).toContain("I've read this warning");
    expect(switches(html)[1]).toContain("disabled");
  });

  it("says who read the warning and when, once the reviews are shown, and can be turned off", () => {
    const html = part({ reviews_public: true, reviews_warning_ok: true, reviews_warned_at: "2026-07-27T09:00:00.000Z", reviews_warned_by: "Sam Okafor" });
    expect(text(html)).toContain("Warning read by Sam Okafor");
    expect(text(html)).not.toContain("I've read this warning");
    expect(switches(html)[1]).not.toContain("disabled");
  });
});
