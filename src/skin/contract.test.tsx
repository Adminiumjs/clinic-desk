/**
 * THE PATIENT SIDE'S SKIN CONTRACT, HELD.
 *
 *  - `public/skin-contract.json` is a contract the kit reads, and it says what
 *    the patient side's own code does: the same slots, hosts, required hosts,
 *    routes, rules slots and words as `props.ts`, `hosts.tsx`, `slot.tsx` and
 *    `routes.ts` (the kit's conformance check).
 *  - Its screens are the router's (`SURFACE_NAV`'s customer entries and
 *    `SURFACE_EXTRAS`), never the manifest's routes (N3: the earlier-time list
 *    is in the router only). Tier B: every one is a rules screen.
 *  - Each slot's props are the ones the page gives: the header's and the
 *    footer's are built with exactly the contract's fields.
 *  - A minor only adds: every released contract in `skin-contracts/` stays
 *    additive to the current one, and the current one is released as it is.
 *  - The manifest says the contract the patient side speaks.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { contractProblems, parseContract, screenKindOf, type PropSpec, type SkinContract } from "@adminiumjs/skin-kit";
import { assertAdditive, checkSkin, contractConformance } from "@adminiumjs/skin-kit/testing";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { I18nProvider, type TFunction } from "../i18n/index.tsx";
import { buildManifest, SKIN_CONTRACT } from "../manifest/build.ts";
import { SURFACE_EXTRAS, SURFACE_NAV } from "../surface-nav.ts";
import { useBrand, useFooter } from "./build.ts";
import { FREE_PATIENT_VIEWS, HOSTS, REQUIRED_HOSTS, RULES_SLOTS, screenName, SLOT_HOSTS, SLOT_PROPS, type SlotId } from "./props.ts";
import { ROUTES, routeOf } from "./routes.ts";
import { WORDS } from "./slot.tsx";

const root = join(__dirname, "..", "..");
const read = (path: string): unknown => JSON.parse(readFileSync(join(root, path), "utf8"));
const contract = read("public/skin-contract.json") as SkinContract;
const SLOT_IDS = Object.keys(SLOT_PROPS) as SlotId[];
const FREE = FREE_PATIENT_VIEWS.map(screenName);
/** Every screen the patient router draws: its customer entries' views and the screens reached from them. */
const VIEWS = [...SURFACE_NAV.filter((e) => e.side === "customer").map((e) => e.view), ...SURFACE_EXTRAS.customer];

type V = Record<string, unknown>;

/** Every key path a value has, as `a.b[].c`. */
function keysOf(value: unknown, at = ""): string[] {
  if (Array.isArray(value)) return value.flatMap((v) => keysOf(v, `${at}[]`));
  if (value === null || typeof value !== "object") return [at];
  return Object.entries(value as V).flatMap(([k, v]) => [`${at}${at === "" ? "" : "."}${k}`, ...keysOf(v, `${at}${at === "" ? "" : "."}${k}`)]);
}

/** Every key path a prop spec allows, as `keysOf` writes them. */
function specKeys(spec: PropSpec, at = ""): string[] {
  if (spec.kind === "list") return [at, ...specKeys(spec.of!, `${at}[]`)];
  if (spec.kind !== "object") return [at];
  return [at, ...Object.entries(spec.props ?? {}).flatMap(([k, v]) => specKeys(v, `${at}${at === "" ? "" : "."}${k}`))].filter((p) => p !== "");
}

/** What the page hands the header and the footer, read through its own hooks. */
function slotValues(): { header: V; footer: V } {
  const out: { header?: V; footer?: V } = {};
  const Read = () => {
    out.header = { brand: useBrand() };
    out.footer = useFooter() as unknown as V;
    return null;
  };
  renderToStaticMarkup(
    <I18nProvider>
      <Read />
    </I18nProvider>,
  );
  return out as { header: V; footer: V };
}

describe("the patient side's skin contract", () => {
  it("is a contract the kit reads", () => {
    expect(contractProblems(contract)).toEqual([]);
    const parsed = parseContract(contract);
    expect([parsed.app, parsed.contract, parsed.kit, parsed.container]).toEqual(["clinic", "1.4", "1.2", "practice"]);
  });

  it("names what the page's own code draws (the kit's conformance check)", () => {
    expect(
      contractConformance(contract, {
        slots: SLOT_IDS,
        hosts: HOSTS,
        slotHosts: SLOT_HOSTS as Record<string, readonly string[]>,
        rulesSlots: RULES_SLOTS,
        routes: ROUTES,
        words: Object.fromEntries(SLOT_IDS.map((id) => [id, Object.keys(WORDS[id](((k: string) => k) as TFunction) as object)])),
        views: VIEWS.map(screenName),
        free: FREE,
      }),
    ).toEqual([]);
    for (const id of SLOT_IDS) expect(contract.slots[id]?.requiredHosts ?? [], id).toEqual(REQUIRED_HOSTS[id] ?? []);
    expect(Object.keys(contract.slots).filter((id) => contract.slots[id]?.reusable === true)).toEqual([]);
  });

  it("asks the header for the nav and the theme switch, neither ever drawn off", () => {
    expect(contract.slots["header"]!.requiredHosts).toEqual([["nav"], ["theme"]]);
    expect(contract.hosts).toEqual({ nav: {}, theme: {} });
    expect(contract.slots["footer"]!.hosts).toEqual(["theme"]);
    expect(contract.slots["announcement"]!.hosts).toBeUndefined();
  });

  it("takes its screens from the router, the earlier-time list among them, and calls every one a rules screen", () => {
    expect(VIEWS).toContain("sooner");
    const manifest = buildManifest() as { frontends: { side: string; routes: Record<string, string> }[] };
    expect(Object.keys(manifest.frontends.find((f) => f.side === "customer")!.routes)).not.toContain("sooner");
    expect([...contract.screens.rules].sort()).toEqual(VIEWS.map(screenName).sort());
    expect(contract.screens.bare).toEqual([]);
    for (const view of VIEWS) expect(screenKindOf(contract, screenName(view), FREE), view).toBe("rules");
    expect(screenKindOf(contract, "something-new", FREE)).toBe("rules");
  });

  it("lists route ids the page follows, and none is a booking's own step", () => {
    expect(contract.routes).toEqual([...ROUTES]);
    for (const route of contract.routes) expect(routeOf(route), route).not.toBeNull();
    for (const step of ["details", "confirm"]) expect(contract.routes).not.toContain(step);
  });

  it("gives each slot exactly the props the page gives it", () => {
    for (const id of SLOT_IDS) expect(Object.keys(contract.slots[id]?.props ?? {}).sort(), id).toEqual([...SLOT_PROPS[id]].sort());
    const brand = { kind: "object", props: { name: { kind: "text" }, mark: { kind: "text" }, logo: { kind: "image", optional: true }, tagline: { kind: "text", optional: true } } };
    expect(contract.slots["header"]!.props["brand"]).toEqual(brand);
    expect(contract.slots["footer"]!.props["brand"]).toEqual(brand);
    // The footer's legal links are read-only: a skin may repeat them, never replace them.
    const link = { kind: "list", of: { kind: "object", props: { label: { kind: "text" }, to: { kind: "route" } } } };
    expect(contract.slots["footer"]!.props["legal"]).toEqual(link);
    expect(contract.slots["footer"]!.props["links"]).toEqual(link);
    expect(contract.slots["footer"]!.props["line"]).toEqual({ kind: "text", optional: true });
    // The owner's announcement links to a route or a checked address they typed.
    expect(contract.slots["announcement"]!.props["link"]).toEqual({ kind: "object", optional: true, props: { label: { kind: "text" }, to: { kind: "target" } } });
  });

  it("builds the header and the footer with exactly the contract's fields", () => {
    const v = slotValues();
    for (const slot of ["header", "footer"] as const) {
      const allowed = new Set(Object.entries(contract.slots[slot]!.props).flatMap(([k, spec]) => specKeys(spec, k)));
      const given = Object.entries(v[slot]).flatMap(([k, x]) => keysOf(x, k));
      expect(given.filter((path) => !allowed.has(path)), slot).toEqual([]);
      expect(Object.keys(v[slot]).sort(), slot).toEqual(Object.keys(contract.slots[slot]!.props).sort());
    }
    for (const l of (v.footer["links"] as { to: string }[])) expect(contract.routes).toContain(l.to);
  });

  it("keeps the main content and the legal band guarded, and the contract button, the privacy line and the legal parts out of every slot", () => {
    // 1.1: the band after the footer (`data-kit-band`), drawn by the practice whatever a skin does.
    expect(contract.guards).toEqual(["[data-kit-band]", "main#main"]);
    expect(contract.screens.rules).toContain("legal");
    for (const id of ["legal", "booking", "details", "pay", "privacy"]) {
      expect(Object.keys(contract.slots)).not.toContain(id);
      expect(Object.keys(contract.hosts)).not.toContain(id);
    }
    expect(contract.rulesSlots).toEqual(["header", "footer"]);
  });

  it("reserves the practice's own faces, and draws its accent on its tint at AA", () => {
    const tokens = readFileSync(join(root, "src", "styles", "tokens.css"), "utf8");
    const named = [...tokens.matchAll(/--app-font-(?:text|mono):\s*([^;]+);/g)].flatMap((m) => [...m[1]!.matchAll(/"([^"]+)"/g)].map((f) => f[1]!));
    expect([...new Set(named)].sort()).toEqual([...contract.reservedFaces].sort());
    // The tint is the accent at 10% (light) and 20% (dark) over its ground: 1.2 derives it per theme, as drawn.
    expect(tokens).toMatch(/--accent-soft:\s*color-mix\(in srgb, var\(--rh-accent\) 10%, transparent\)/);
    expect(tokens).toMatch(/--accent-soft:\s*color-mix\(in srgb, var\(--rh-accent\) 20%, transparent\)/);
    expect(contract.derived).toEqual({ "--accent-soft": ["--accent", "--surface", { light: 10, dark: 20 }] });
    expect(contract.aaPairs).toEqual([{ fg: "--accent", on: "--accent-soft", need: 4.5 }]);
  });

  it("pins the contract button's corner at the practice's own, whatever corners a skin brings (1.2)", () => {
    const tokens = readFileSync(join(root, "src", "styles", "tokens.css"), "utf8");
    expect(tokens).toMatch(/--app-contract-radius:\s*var\(--radius-control\);/);
    expect(tokens).toMatch(/--radius-control:\s*12px;/);
    expect(contract.contractRadius).toBe("12px");
  });

  it("names no page title, no price and no card: nothing to draw as a heading, together or in a card's host (1.2)", () => {
    for (const [id, slot] of Object.entries(contract.slots)) {
      expect(slot.together, id).toBeUndefined();
      expect(slot.reusable, id).toBeUndefined();
      expect(JSON.stringify(slot.props), id).not.toContain('"heading"');
    }
  });

  it("shows no pages: a booking door has no site to hold one", () => {
    expect(parseContract(contract).pages).toBeUndefined();
  });

  it("fits a practice's own skin package (Fernlight, `skins/fernlight/`), and refuses one that reaches past it", () => {
    const fern = read("skins/fernlight/skin.json") as Record<string, unknown>;
    const manifest = read("skins/fernlight/manifest.json") as { key: string; addOn: { attaches: { app: string }[]; skin: { of: unknown; data: string; assets: string[] } } };
    expect(manifest.key).toMatch(/^local-/);
    expect(manifest.addOn.attaches).toEqual([{ app: "clinic" }]);
    expect(manifest.addOn.skin.of).toEqual({ app: "clinic", contract: "1.0" });
    const files = manifest.addOn.skin.assets;
    expect(checkSkin(contract, fern, files)).toEqual({ ok: true, problems: [] });
    for (const file of files) expect(readdirSync(join(root, "skins", "fernlight", file.split("/")[0]!)), file).toContain(file.split("/")[1]);
    // Every face it brings carries its licence beside it.
    for (const face of fern["faces"] as { file: string }[]) expect(files.some((f) => /OFL-.*\.txt$/.test(f) && f.startsWith(face.file.split("/")[0]!))).toBe(true);
    // Its words in every language the patients' pages speak.
    expect(Object.keys(fern["words"] as object).sort()).toEqual(["ar", "cs", "da", "de", "en", "fr", "zh-CN", "zh-TW"]);
    const bad = (change: (s: Record<string, unknown>) => void) => {
      const copy = structuredClone(fern);
      change(copy);
      return checkSkin(contract, copy, files).ok;
    };
    const slots = (s: Record<string, unknown>) => s["slots"] as Record<string, Record<string, unknown>>;
    // A slot inside a screen's main (the booking form, the visits), a legal slot, a prop the page never gives, a host a
    // slot may not place, a link out of the page, the theme switch left out of the header, the practice's own face
    // declared, another app's contract.
    expect(bad((s) => (slots(s)["details"] = { t: "text", text: "x" }))).toBe(false);
    expect(bad((s) => (slots(s)["visits"] = { t: "text", text: "x" }))).toBe(false);
    expect(bad((s) => (slots(s)["legal"] = { t: "text", text: "x" }))).toBe(false);
    expect(bad((s) => (slots(s)["footer"]!["c"] as unknown[]).push({ t: "text", text: "{brand.email}" }))).toBe(false);
    expect(bad((s) => (slots(s)["announcement"]!["c"] as unknown[]).push({ t: "host", name: "nav" }))).toBe(false);
    expect(bad((s) => (slots(s)["footer"]!["c"] as unknown[]).push({ t: "link", to: "javascript:alert(1)", text: "x" }))).toBe(false);
    expect(bad((s) => (slots(s)["footer"]!["c"] as unknown[]).push({ t: "link", to: "//evil.example", text: "x" }))).toBe(false);
    expect(bad((s) => (slots(s)["header"] = { t: "stack", c: [{ t: "host", name: "nav" }] }))).toBe(false);
    expect(bad((s) => (s["faces"] as unknown[]).push({ family: "Manrope", file: "fonts/archivo.woff2", weight: "400" }))).toBe(false);
    expect(bad((s) => (s["of"] = { app: "hotel", contract: "1.0" }))).toBe(false);
  });

  it("adds only the review e-mail's page to 1.2, as a rules screen with no route (1.3, plan 91)", () => {
    const earlier = read("skin-contracts/1.2.json") as SkinContract;
    const then = read("skin-contracts/1.3.json") as SkinContract;
    expect(then.screens.rules.filter((screen) => !earlier.screens.rules.includes(screen))).toEqual(["review"]);
    expect(screenKindOf(then, "review", FREE)).toBe("rules");
    expect(then.routes).not.toContain("review");
    const strip = (c: SkinContract) => ({ ...c, $comment: "", contract: "", screens: { ...c.screens, rules: c.screens.rules.filter((s) => s !== "review") } });
    expect(strip(then)).toEqual(strip(earlier));
  });

  it("adds only the practice's published reviews to 1.3, as a rules screen and a route (1.4)", () => {
    const earlier = read("skin-contracts/1.3.json") as SkinContract;
    expect(contract.screens.rules.filter((screen) => !earlier.screens.rules.includes(screen))).toEqual(["practice-reviews"]);
    expect(contract.routes.filter((route) => !earlier.routes.includes(route))).toEqual(["practice-reviews"]);
    expect(screenKindOf(contract, "practice-reviews", FREE)).toBe("rules");
    expect(contract.routes).not.toContain("review");
    const strip = (c: SkinContract) => ({ ...c, $comment: "", contract: "", routes: c.routes.filter((r) => r !== "practice-reviews"), screens: { ...c.screens, rules: c.screens.rules.filter((s) => s !== "practice-reviews") } });
    expect(strip(contract)).toEqual(strip(earlier));
  });

  it("is released as it is, and only adds within a major", () => {
    expect(read(`skin-contracts/${contract.contract}.json`)).toEqual(contract);
    for (const file of readdirSync(join(root, "skin-contracts"))) {
      const released = read(join("skin-contracts", file)) as SkinContract;
      if (released.contract.split(".")[0] === contract.contract.split(".")[0]) expect(() => assertAdditive(released, contract), file).not.toThrow();
    }
  });

  it("is the contract the manifest says the patient side speaks", () => {
    const manifest = buildManifest() as { frontends: { side: string; skin?: { contract: string } }[] };
    expect(SKIN_CONTRACT).toBe(contract.contract);
    expect(manifest.frontends.find((f) => f.side === "customer")?.skin).toEqual({ contract: contract.contract });
    expect(manifest.frontends.find((f) => f.side === "staff")?.skin).toBeUndefined();
    expect((read("manifest.json") as typeof manifest).frontends.find((f) => f.side === "customer")?.skin).toEqual({ contract: "1.4" });
  });
});

