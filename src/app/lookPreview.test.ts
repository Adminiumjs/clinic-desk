/**
 * The look's preview (A4-lite): what a preview may carry and how each value is checked, the patients' address beside
 * a desk mount, and a preview drawn over the saved row in this tab only, the saved one back when it closes.
 */
import { readPreviewMessage, previewKinds } from "@adminiumjs/skin-kit/preview";
import { afterEach, describe, expect, it } from "vitest";

import { NO_LEGAL } from "../data/legal.ts";
import type { Catalogue } from "../data/ports.ts";
import type { Settings } from "../data/types.ts";
import { usePatients } from "../state/patients.ts";
import { checkedLook, PREVIEW_SHAPE, patientsAddress, showPreview, stopPreview, usePreview } from "./lookPreview.ts";

const SAVED = { practice_name: "Rowan Health", logo: null, tagline: null, accent: null, accent_dark: null, look: null } as unknown as Settings;
const catalogue = (settings: Settings): Catalogue => ({ settings, hours: [], clinicians: [], names: [], visitTypes: [], links: [], faqs: [], closures: [], textsReady: false, legal: NO_LEGAL });

afterEach(() => {
  stopPreview();
  usePatients.setState({ catalogue: null });
});

describe("the look's preview", () => {
  it("takes only the look's columns, each as the saved row would be checked", () => {
    expect(checkedLook({ logo: "https://rowan.example/logo.png", tagline: "Care, close by", accent: "#0b5d3b", accent_dark: "", look: "clear" })).toEqual({ logo: "https://rowan.example/logo.png", tagline: "Care, close by", accent: "#0b5d3b", accent_dark: null, look: "clear" });
    // A page's address that is no picture's https address, a colour that is not #rrggbb, a look the page has not, a
    // tagline past its 60, another column: left as saved.
    expect(checkedLook({ logo: "javascript:alert(1)", accent: "red", look: "poster", tagline: "x".repeat(61), practice_name: "Someone else" })).toEqual({});
    const kinds = previewKinds(PREVIEW_SHAPE.prefix);
    const nonce = "AbCdEfGhIjKlMnOpQrStUvWxYz012345";
    const read = readPreviewMessage({ kind: kinds.values, nonce, values: { settings: { accent: "#0b5d3b", logo: "http://plain.example/x.png", practice_name: "x" }, lists: {} } }, PREVIEW_SHAPE);
    expect(read).toEqual({ kind: "values", nonce, values: { settings: { accent: "#0b5d3b" }, lists: {} } });
  });

  it("opens the patients' pages of the same install beside the desk", () => {
    expect(patientsAddress("/apps/clinic/staff/look", "https://admin.test")).toBe("https://admin.test/apps/clinic/customer/");
    expect(patientsAddress("/apps/clinic/kiln/staff/look", "https://admin.test")).toBe("https://admin.test/apps/clinic/kiln/customer/");
  });

  it("draws the preview over the saved row in this tab, and puts the saved one back when it closes", async () => {
    usePatients.setState({ catalogue: catalogue(SAVED) });
    let closed = false;
    showPreview({ look: "editorial", tagline: "Care, close by", accent: "#0b5d3b" }, { makeLive: async () => true, close: () => (closed = true) });
    expect(usePatients.getState().catalogue?.settings).toMatchObject({ practice_name: "Rowan Health", look: "editorial", tagline: "Care, close by", accent: "#0b5d3b" });
    expect(usePreview.getState().preview).toEqual({ state: "shown" });
    stopPreview();
    expect(usePatients.getState().catalogue?.settings).toEqual(SAVED);
    expect(usePreview.getState().preview).toBeNull();
    expect(closed).toBe(false);
  });

  it("waits for the practice's row before it draws a preview", () => {
    showPreview({ look: "clear" }, { makeLive: async () => true, close: () => undefined });
    expect(usePatients.getState().catalogue).toBeNull();
    usePatients.setState({ catalogue: catalogue(SAVED) });
    expect(usePatients.getState().catalogue?.settings?.look).toBe("clear");
  });
});
