/**
 * THE SKIN START-UP, AS THE PATIENTS' PAGES RUN IT (the kit's `createSkinBoot`
 * with the practice's hosts, links and no free screen), as far as it needs no
 * DOM (this host declares tier 1: no DOM library among its dependencies):
 *
 *   - a skin that fits the contract is one the kit takes; one that breaks it
 *     (a prop the page never gives, a host a slot may not place, another
 *     app's or another major's, a slot inside a screen's main, a header
 *     without the theme switch) is refused;
 *   - every patients' screen is a rules screen, and one nobody names is too;
 *   - the start-up is wired where it must be, and nowhere else: the patients'
 *     start on a real Adminium boots the config's skin before the first paint;
 *     the demo and the desk never boot one; the config is read for it.
 *
 * Loading a package, `?skin=off`, the fallback and the CSS filter run in a real
 * browser: the contract's Chromium proof (`src/contract/skins.test.ts`).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { checkSkin } from "@adminiumjs/skin-kit/testing";
import { describe, expect, it } from "vitest";

import { resolveSurfaceConfig } from "../publicConfig.ts";
import { SURFACE_EXTRAS, SURFACE_NAV } from "../surface-nav.ts";
import { CONTRACT, SKIN } from "./kit.tsx";
import { screenName } from "./props.ts";
import { smallEntry, smallSkin } from "./testing.ts";





describe("the skin start-up", () => {
  it("takes a skin that fits the contract, and refuses one that reaches past it", () => {
    expect(checkSkin(CONTRACT, smallSkin(), []).ok).toBe(true);
    // A prop the page never gives (a patient's row behind the brand), a host the footer may not place.
    const broken = smallSkin((s) => {
      const slots = s["slots"] as Record<string, { c: unknown[] }>;
      slots["footer"]!.c.push({ t: "text", text: "{brand.email}" }, { t: "host", name: "nav" });
    });
    expect(checkSkin(CONTRACT, broken, []).ok).toBe(false);
    // Written for another app or another major, a slot inside a screen's main, a header without the theme switch.
    for (const of of [{ app: "hotel", contract: "1.0" }, { app: "clinic", contract: "2.0" }]) {
      expect(checkSkin(CONTRACT, smallSkin((s) => (s["of"] = of)), []).ok, JSON.stringify(of)).toBe(false);
    }
    expect(checkSkin(CONTRACT, smallSkin((s) => ((s["slots"] as Record<string, unknown>)["details"] = { t: "text", text: "x" })), []).ok).toBe(false);
    const noTheme = smallSkin((s) => {
      const header = (s["slots"] as Record<string, { c: { t: string; name?: string }[] }>)["header"]!;
      header.c = header.c.filter((b) => b.name !== "theme");
    });
    expect(checkSkin(CONTRACT, noTheme, []).ok).toBe(false);
  });

  it("calls every patients' screen a rules screen, and one nobody names too", () => {
    const views = [...SURFACE_NAV.filter((e) => e.side === "customer").map((e) => e.view), ...SURFACE_EXTRAS.customer];
    for (const view of views) expect(SKIN.isRulesScreen(screenName(view)), view).toBe(true);
    expect(SKIN.isRulesScreen("something-new")).toBe(true);
  });
});

describe("where the start-up is wired", () => {
  const source = (path: string) => readFileSync(join(__dirname, "..", path), "utf8");

  it("boots the config's skin in the patients' start on a real Adminium, before the app is drawn", () => {
    const main = source("main.tsx");
    const patients = main.slice(main.indexOf("async function bootPatients"), main.indexOf("async function bootDesk"));
    expect(patients).toContain("bootSkin(config.skin");
    expect(patients.indexOf("bootSkin(")).toBeLessThan(patients.indexOf("render(App)"));
    // The demo and the desk never boot one.
    expect(main.slice(main.indexOf("async function bootDesk")).includes("bootSkin")).toBe(false);
    expect(main.slice(0, main.indexOf("async function bootPatients")).includes("bootSkin")).toBe(false);
  });

  it("reads the config's skin entry, and leaves it out when there is none", async () => {
    const doc = (skin: unknown) => ({ baseUrl: "", publishableKey: "adm_pub_x", ...(skin === undefined ? {} : { skin }) });
    const read = (body: unknown) =>
      resolveSurfaceConfig({ baked: {}, hostedCustomer: true, base: "/apps/clinic/customer/", origin: "http://practice.test", fetchImpl: (async () => new Response(JSON.stringify(body))) as typeof fetch });
    expect((await read(doc(smallEntry())))?.skin).toEqual(smallEntry());
    expect(await read(doc(undefined))).not.toHaveProperty("skin");
    expect(await read(doc(null))).not.toHaveProperty("skin");
  });
});
