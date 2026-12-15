// @vitest-environment happy-dom
/**
 * The patients' side of the reviews, drawn and pressed as a patient does (0.4.0-rc.10 takes their say with a review):
 *
 *   - while the practice's pages show no reviews, the review e-mail's page promises the team only, offers no box, and
 *     sends no say; nothing on Find a time shows a review, and the full page draws nothing;
 *   - once they do, the page offers "You may show my review" unticked, and the name choice once ticked, "A patient"
 *     first; what the patient chose rides with the review (`mayShow`, `showName`), and "no" is sent as no;
 *   - the block at the foot of Find a time and the full page show the published reviews with their stars, words and
 *     name, "A patient" for one without, and never the visit type.
 */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { NO_LEGAL } from "../../data/legal.ts";
import type { Catalogue, PatientsPort } from "../../data/ports.ts";
import type { Settings } from "../../data/types.ts";
import { I18nProvider } from "../../i18n/index.tsx";
import type { RvPage, RvReview, RvSent, RvSource, RvTotals } from "../../reviews-module/index.ts";
import { setPatientsPort, usePatients } from "../../state/patients.ts";
import { PracticeReviews, ReviewLinkScreen, ReviewsList } from "./reviews.tsx";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let host: HTMLDivElement | null = null;

const TOKEN = "t".repeat(48);
const PUBLISHED: RvReview[] = [
  { id: "1", stars: 5, title: "Seen on time", body: "Called in a few minutes after I arrived.", name: "Maya L.", at: "2026-07-27T09:00:00.000Z", about: null, reply: null },
  { id: "2", stars: 4, title: null, body: "Clear about the fee.", name: null, at: "2026-07-26T09:00:00.000Z", about: null, reply: null },
];

const catalogue = (shown: boolean): Catalogue =>
  ({
    settings: { practice_name: "Rowan Health", email: "desk@rowan.example", phone: "020 7946 0001", reviews_on: true, reviews_public: shown, reviews_publish: "check", review_link: null } as unknown as Settings,
    hours: [],
    clinicians: [],
    names: [],
    visitTypes: [],
    links: [],
    faqs: [],
    closures: [],
    textsReady: false,
    legal: NO_LEGAL,
  }) as Catalogue;

/** The patients' port: the review link and the published reviews, the practice's `shown` deciding what the key reads. */
function port(shown: boolean): { sent: RvSent[] } {
  const sent: RvSent[] = [];
  const totals: RvTotals = { count: 2, sum: 9, bars: [1, 1, 0, 0, 0] };
  const source: RvSource = {
    totals: async () => (shown ? totals : null),
    things: async () => new Map(),
    page: async (): Promise<RvPage> => ({ list: shown ? PUBLISHED : [], count: { rows: shown ? 2 : 0, atLeast: false }, next: null }),
  };
  setPatientsPort({
    readReviewLink: async () => ({ open: true, reviewedAt: null, shownName: "Ava R.", about: "Routine check", detail: null }),
    sendReviewLink: async (_token: string, review: RvSent) => {
      sent.push(review);
      return { state: "waiting" };
    },
    reviewSource: () => source,
  } as unknown as PatientsPort);
  usePatients.setState({ catalogue: catalogue(shown) });
  return { sent };
}

async function draw(node: React.ReactNode): Promise<HTMLElement> {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => {
    root!.render(<I18nProvider>{node}</I18nProvider>);
  });
  // The link's read and the reviews' reads settle.
  for (let i = 0; i < 5; i += 1) await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
  return host;
}

// Words as read, without the marks that keep a name in its own direction.
const text = (el: Element) => (el.textContent ?? "").replace(/[\u2066-\u2069]/g, "").replace(/\s+/g, " ").trim();
const checkbox = (el: Element) => el.querySelector<HTMLInputElement>('input[type="checkbox"]');
const radios = (el: Element) => [...el.querySelectorAll<HTMLInputElement>('input[type="radio"]')];
const send = async (el: Element) => {
  await act(async () => {
    el.querySelector<HTMLButtonElement>('[data-star="5"]')!.click();
  });
  await act(async () => {
    el.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  });
  await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
};

afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  host?.remove();
  host = null;
  usePatients.setState({ catalogue: null });
  window.location.hash = "";
});

describe("the review e-mail's page", () => {
  it("promises the team only, offers no box and sends no say while the practice's pages show no reviews", async () => {
    const { sent } = port(false);
    window.location.hash = `#${TOKEN}`;
    const page = await draw(<ReviewLinkScreen />);
    expect(text(page)).toContain("Only our team will read this. It won't go on our site.");
    expect(checkbox(page)).toBeNull();
    await send(page);
    expect(sent).toEqual([{ stars: 5, title: null, body: null }]);
  });

  it("offers the box unticked, and sends no as no", async () => {
    const { sent } = port(true);
    window.location.hash = `#${TOKEN}`;
    const page = await draw(<ReviewLinkScreen />);
    expect(text(page)).toContain("You may show my review on Rowan Health's website");
    expect(text(page)).toContain("Not ticked: only our team reads it.");
    expect(checkbox(page)?.checked).toBe(false);
    // No name to choose until it is ticked.
    expect(radios(page)).toEqual([]);
    await send(page);
    expect(sent).toEqual([{ stars: 5, title: null, body: null, mayShow: false, showName: false }]);
  });

  it("once ticked, offers the name, \"A patient\" first, and sends what the patient chose", async () => {
    const { sent } = port(true);
    window.location.hash = `#${TOKEN}`;
    const page = await draw(<ReviewLinkScreen />);
    await act(async () => checkbox(page)!.click());
    const [patient, own] = radios(page);
    expect([text(patient!.parentElement!), text(own!.parentElement!)]).toEqual(["A patient", "Ava R."]);
    expect([patient!.checked, own!.checked]).toEqual([true, false]);
    // Checked first: "We read every review first. If it goes on our site, it shows as …".
    expect(text(page)).toContain("“A patient”");
    await send(page);
    await act(async () => root?.unmount());
    root = null;
    host?.remove();
    const again = await draw(<ReviewLinkScreen />);
    await act(async () => checkbox(again)!.click());
    await act(async () => radios(again)[1]!.click());
    expect(text(again)).toContain("“Ava R.”");
    await send(again);
    expect(sent).toEqual([
      { stars: 5, title: null, body: null, mayShow: true, showName: false },
      { stars: 5, title: null, body: null, mayShow: true, showName: true },
    ]);
  });
});

describe("the practice's published reviews on its pages", () => {
  it("show nothing while its pages show no reviews", async () => {
    port(false);
    expect(text(await draw(<PracticeReviews />))).toBe("");
    await act(async () => root?.unmount());
    host?.remove();
    expect(text(await draw(<ReviewsList />))).toBe("");
  });

  it("show the stars, the words and the name, \"A patient\" for none, and never the visit type", async () => {
    port(true);
    const block = await draw(<PracticeReviews />);
    const words = text(block);
    for (const said of ["Reviews", "Seen on time", "Clear about the fee.", "Maya L.", "A patient"]) expect(words).toContain(said);
    expect(words).not.toContain("Routine check");
    await act(async () => root?.unmount());
    host?.remove();
    const page = await draw(<ReviewsList />);
    expect(page.querySelector("h1")?.textContent).toBe("Patients' reviews");
    expect(text(page)).toContain("Maya L.");
    expect(text(page)).not.toContain("Routine check");
  });
});
