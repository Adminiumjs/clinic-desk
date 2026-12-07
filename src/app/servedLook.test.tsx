// @vitest-environment happy-dom
/**
 * A SERVED LOOK (plan 86 K2): a preview or throwaway server names one of the patients' pages' built-in looks in the
 * customer `surface-config.json` (`look`), and the pages wear it for that page load instead of the practice's choice:
 *
 *   - each built-in look id is read from the config and worn (the page's `data-look`, none for the practice's own);
 *   - an unknown id, a non-string or "" is ignored: the practice's choice stays;
 *   - nothing is stored: the practice's row untouched, nothing in local or session storage, and the next page load
 *     (nothing served) wears the choice again;
 *   - a preview tab's unsaved look still wins over it; a skin package still draws over it.
 */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { NO_LEGAL } from "../data/legal.ts";
import type { Catalogue } from "../data/ports.ts";
import type { Settings } from "../data/types.ts";
import { I18nProvider } from "../i18n/index.tsx";
import { resolveSurfaceConfig } from "../publicConfig.ts";
import { SKIN } from "../skin/kit.tsx";
import { usePatients } from "../state/patients.ts";
import { useUi } from "../state/ui.ts";
import App from "./App.tsx";
import { showPreview, stopPreview } from "./lookPreview.ts";
import { BUILT_IN_LOOKS, servedLook, takeServedLook, type BuiltInLook } from "./looks.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let host: HTMLDivElement | null = null;

/** The practice's row, with booking closed so the side draws one small page (the look is worn all the same). */
const settings = (look: Settings["look"]): Settings =>
  ({ practice_name: "Rowan Health", mark: "R", address: "1 High St", phone: "+44 20 0000 0000", logo: null, tagline: null, accent: null, accent_dark: null, look, online_booking_on: false }) as unknown as Settings;
const catalogue = (look: Settings["look"]): Catalogue => ({ settings: settings(look), hours: [], clinicians: [], names: [], visitTypes: [], links: [], faqs: [], closures: [], textsReady: false, legal: NO_LEGAL });

/** The customer config as a preview server serves it, with `look` as given. */
async function served(look: unknown) {
  const fetchImpl = (async (url: string) => {
    if (!String(url).endsWith("/apps/clinic/customer/surface-config.json")) return new Response(null, { status: 404 });
    return Response.json({ publishableKey: "adm_pub_k.s", baseUrl: "http://clinic.test", look });
  }) as typeof fetch;
  const config = await resolveSurfaceConfig({ baked: {}, hostedCustomer: true, base: "/apps/clinic/customer/", origin: "http://clinic.test", fetchImpl });
  if (config === null) throw new Error("no config read");
  return config;
}

/** The page loading as `bootPatients` does it: the config's look taken, then the patients' side drawn over the choice. */
async function load(look: unknown, chosen: Settings["look"]): Promise<void> {
  takeServedLook((await served(look)).look);
  usePatients.setState({ catalogue: catalogue(chosen) });
  useUi.setState({ persona: "patient", view: "find" });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => {
    root!.render(
      <I18nProvider>
        <App />
      </I18nProvider>,
    );
  });
}

async function unload(): Promise<void> {
  await act(async () => root?.unmount());
  root = null;
  host?.remove();
  host = null;
}

/** The look the page wears: its `data-look`, none for the practice's own. */
const worn = (): string => document.documentElement.dataset["look"] ?? "rowan";

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

afterEach(async () => {
  await unload();
  stopPreview();
  takeServedLook(undefined);
  vi.restoreAllMocks();
  usePatients.setState({ catalogue: null });
  localStorage.clear();
  sessionStorage.clear();
  delete document.documentElement.dataset["look"];
});

describe("the served config's look", () => {
  for (const id of BUILT_IN_LOOKS) {
    it(`wears ${id} when the config names it, over the practice's choice`, async () => {
      // The practice chose another look, so wearing the served one shows.
      const chosen: BuiltInLook = id === "clear" ? "editorial" : "clear";
      expect((await served(id)).look).toBe(id);
      await load(id, chosen);
      expect(worn()).toBe(id);
    });
  }

  it("ignores an unknown id, a non-string and an empty string: the practice's choice stays", async () => {
    for (const look of ["poster", "Clear", 3, "", null, { id: "clear" }, ["clear"]]) {
      expect((await served(look)).look, JSON.stringify(look)).toBeUndefined();
    }
    await load("poster", "editorial");
    expect(servedLook()).toBeNull();
    expect(worn()).toBe("editorial");
  });

  it("stores nothing: no setting, no storage, and the next load wears the choice again", async () => {
    expect([...Object.entries(localStorage), ...Object.entries(sessionStorage)]).toEqual([]);
    await load("clear", "editorial");
    expect(worn()).toBe("clear");
    // The practice's row is untouched: the served look is no setting.
    expect(usePatients.getState().catalogue?.settings?.look).toBe("editorial");
    // Nothing the page kept for the tab or the browser names the served look.
    for (const store of [localStorage, sessionStorage]) {
      for (let i = 0; i < store.length; i += 1) {
        const key = store.key(i)!;
        expect(`${key}=${store.getItem(key)}`).not.toMatch(/clear/i);
      }
    }
    // The next page load: a config with no look leaves nothing behind, and the choice is worn.
    await unload();
    await load(undefined, "editorial");
    expect(servedLook()).toBeNull();
    expect(worn()).toBe("editorial");
  });

  it("stands in for the saved choice only: a preview tab's unsaved look still wins", async () => {
    await load("clear", "editorial");
    expect(worn()).toBe("clear");
    // The desk's Look screen previews another look, unsaved: that tab is for the draft.
    await act(async () => showPreview({ look: "editorial" }, { makeLive: async () => true, close: () => undefined }));
    expect(worn()).toBe("editorial");
    // Even the practice's own look, previewed, wins over the served one.
    await act(async () => showPreview({ look: "rowan" }, { makeLive: async () => true, close: () => undefined }));
    expect(worn()).toBe("rowan");
    // The preview closed: the served look again, over the saved choice.
    await act(async () => stopPreview());
    expect(worn()).toBe("clear");
  });

  it("leaves a skin package drawing over it, as today", async () => {
    vi.spyOn(SKIN, "getState").mockReturnValue({ skin: { key: "local-fernlight-skin" }, newer: false } as unknown as ReturnType<typeof SKIN.getState>);
    await load("clear", "editorial");
    expect(document.documentElement.dataset["look"]).toBeUndefined();
  });
});
