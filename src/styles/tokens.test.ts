/**
 * THE PRACTICE'S OWN TOKENS, MEASURED: every pair the patient side draws is read at AA in both themes.
 *
 * `tokens.css` is read as text (the `:root` block, then the dark one over it), each colour resolved through its
 * `var()`s and `color-mix()`es and flattened onto the ground it is drawn on, and the WCAG 2 ratio taken. Text 4.5:1; a
 * control's edge, the focus ring and the accent as a fill 3:1. The kit's own `aaFailures` reads the same set as a
 * skin's. Product research, not legal advice: AA is the bar, not a ruling.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { aaFailures, appFaceProblem, rgbToHex, SKIN_TOKENS, APP_TOKENS, type ResolvedTokens } from "@adminiumjs/skin-kit";
import { describe, expect, it } from "vitest";

const SOURCE = readFileSync(join(process.cwd(), "src/styles/tokens.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

function declarationsIn(block: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const m of block.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) out.set(m[1]!, m[2]!.replace(/\s+/g, " ").trim());
  return out;
}

const blocks = (selector: RegExp) => [...SOURCE.matchAll(new RegExp(`(^|\\n)${selector.source}\\s*\\{([^}]*)\\}`, "g"))].map((m) => declarationsIn(m[2]!));

/** Light: the `:root` block. Dark: that, then the `:root[data-theme="dark"]` block, as the cascade resolves them. */
export function tokensFor(theme: "light" | "dark"): Map<string, string> {
  const table = new Map<string, string>();
  for (const b of blocks(/:root/)) for (const [k, v] of b) table.set(k, v);
  if (theme === "dark") for (const b of blocks(/:root\[data-theme="dark"\]/)) for (const [k, v] of b) table.set(k, v);
  return table;
}

type Rgba = { r: number; g: number; b: number; a: number };

function hsl(h: number, s: number, l: number): [number, number, number] {
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [f(0) * 255, f(8) * 255, f(4) * 255];
}

export function resolve(expr: string, tokens: Map<string, string>, seen = new Set<string>()): Rgba {
  const value = expr.trim();
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value);
  if (hex !== null) {
    const h = hex[1]!.length === 3 ? [...hex[1]!].map((c) => c + c).join("") : hex[1]!;
    return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16), a: 1 };
  }
  if (value === "transparent") return { r: 0, g: 0, b: 0, a: 0 };
  const rgba = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)$/.exec(value);
  if (rgba !== null) return { r: Number(rgba[1]), g: Number(rgba[2]), b: Number(rgba[3]), a: rgba[4] === undefined ? 1 : Number(rgba[4]) };
  const hs = /^hsl\(\s*([\d.]+)\s+([\d.]+)%\s+([\d.]+)%\s*(?:\/\s*([\d.]+)\s*)?\)$/.exec(value);
  if (hs !== null) {
    const [r, g, b] = hsl(Number(hs[1]), Number(hs[2]) / 100, Number(hs[3]) / 100);
    return { r, g, b, a: hs[4] === undefined ? 1 : Number(hs[4]) };
  }
  const mix = /^color-mix\(\s*in\s+srgb\s*,\s*(.+?)\s+([\d.]+)%\s*,\s*(.+?)\s*\)$/i.exec(value);
  if (mix !== null) {
    // Premultiplied, as CSS mixes: the hue of a colour mixed toward transparent stays.
    const a = resolve(mix[1]!, tokens, seen);
    const p = Number(mix[2]) / 100;
    const b = resolve(mix[3]!, tokens, seen);
    const alpha = a.a * p + b.a * (1 - p);
    if (alpha === 0) return { r: 0, g: 0, b: 0, a: 0 };
    const ch = (x: number, y: number) => (x * a.a * p + y * b.a * (1 - p)) / alpha;
    return { r: ch(a.r, b.r), g: ch(a.g, b.g), b: ch(a.b, b.b), a: alpha };
  }
  const ref = /^var\(\s*(--[\w-]+)\s*(?:,\s*(.+))?\)$/.exec(value);
  if (ref !== null) {
    const name = ref[1]!;
    if (seen.has(name)) throw new Error(`${name} refers to itself`);
    const next = tokens.get(name);
    if (next !== undefined) return resolve(next, tokens, new Set([...seen, name]));
    if (ref[2] !== undefined) return resolve(ref[2], tokens, seen);
    throw new Error(`no value for ${name}`);
  }
  throw new Error(`this test cannot resolve the colour “${value}”`);
}

export function flatten(over: Rgba, under: Rgba): Rgba {
  return { r: over.r * over.a + under.r * (1 - over.a), g: over.g * over.a + under.g * (1 - over.a), b: over.b * over.a + under.b * (1 - over.a), a: 1 };
}

function luminance({ r, g, b }: Rgba): number {
  const c = (v: number) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * c(r) + 0.7152 * c(g) + 0.0722 * c(b);
}

export function ratio(a: Rgba, b: Rgba): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

const hexOf = ({ r, g, b }: Rgba) => rgbToHex([Math.round(r), Math.round(g), Math.round(b)]);

const WHITE: Rgba = { r: 255, g: 255, b: 255, a: 1 };
const GROUNDS = ["--bg", "--surface", "--surface-2", "--surface-3"];
const TEXTS = ["--fg", "--fg-muted", "--fg-subtle", "--accent", "--pos", "--warn", "--danger", "--info"];
const STATUSES = ["--pos", "--warn", "--danger", "--info"];

export function asKit(theme: "light" | "dark"): Record<string, string> {
  const tokens = tokensFor(theme);
  const page = flatten(resolve("var(--bg)", tokens), WHITE);
  const out: Record<string, string> = {};
  for (const name of [...GROUNDS, ...TEXTS, "--border-control", "--accent-fg", "--accent-2", "--accent-2-fg"]) out[name] = hexOf(flatten(resolve(`var(${name})`, tokens), page));
  out["--scrim-photo"] = tokens.get("--scrim-photo")!;
  return out;
}

for (const theme of ["light", "dark"] as const) {
  describe(`the practice's tokens, ${theme}`, () => {
    const tokens = tokensFor(theme);
    const color = (name: string) => resolve(`var(${name})`, tokens);
    const on = (fg: string, ground: Rgba) => ratio(flatten(color(fg), ground), ground);
    const ground = (name: string) => flatten(color(name), flatten(color("--bg"), WHITE));

    for (const g of GROUNDS) {
      it(`reads every text token on ${g} at 4.5:1`, () => {
        const low = TEXTS.map((t) => [t, on(t, ground(g))] as const).filter(([, r]) => r < 4.5);
        expect(low.map(([t, r]) => `${t} ${r.toFixed(2)}`)).toEqual([]);
      });
      it(`draws a control's edge, the focus ring and the accent as a fill on ${g} at 3:1`, () => {
        expect(on("--border-control", ground(g))).toBeGreaterThanOrEqual(3);
        expect(on("--focus-ring", ground(g))).toBeGreaterThanOrEqual(3);
        expect(on("--accent", ground(g))).toBeGreaterThanOrEqual(3);
      });
      it(`reads the accent's words on its own tint over ${g} at 4.5:1`, () => {
        expect(on("--accent", flatten(color("--accent-soft"), ground(g)))).toBeGreaterThanOrEqual(4.5);
      });
    }

    it("reads each accent's own words on it, and the danger button's, at 4.5:1", () => {
      expect(on("--accent-fg", ground("--accent"))).toBeGreaterThanOrEqual(4.5);
      expect(on("--accent-2-fg", ground("--accent-2"))).toBeGreaterThanOrEqual(4.5);
      expect(on("--accent-fg", ground("--danger"))).toBeGreaterThanOrEqual(4.5);
    });

    for (const s of STATUSES) {
      it(`reads ${s} on its own ${s}-soft chip over --surface at 4.5:1`, () => {
        expect(on(s, flatten(color(`${s}-soft`), ground("--surface")))).toBeGreaterThanOrEqual(4.5);
      });
    }

    it("reads white on the photo scrim over a white photo at 4.5:1, and the scrim is at least .60", () => {
      const scrim = color("--scrim-photo");
      expect(scrim.a).toBeGreaterThanOrEqual(0.6);
      expect(ratio(color("--scrim-fg"), flatten(scrim, WHITE))).toBeGreaterThanOrEqual(4.5);
    });

    it("keeps the shadow colour at .6 or under", () => {
      expect(color("--shadow-color").a).toBeLessThanOrEqual(0.6);
    });

    it("draws the contract button's words on its own colour at 4.5:1, and its ring on every ground at 3:1", () => {
      expect(on("--app-contract-fg", ground("--app-contract-bg"))).toBeGreaterThanOrEqual(4.5);
      for (const g of GROUNDS) expect(on("--app-contract-ring", ground(g)), g).toBeGreaterThanOrEqual(3);
    });

    it("colours the contract button in the accent in force, and nothing else of a look's", () => {
      expect([tokens.get("--app-contract-bg"), tokens.get("--app-contract-fg"), tokens.get("--app-contract-ring"), tokens.get("--app-contract-edge")]).toEqual(["var(--accent)", "var(--accent-fg)", "var(--accent)", "transparent"]);
    });
  });
}

describe("the default look's AA fix (comp map O1)", () => {
  it("draws a control's edge in #84848f (light) and #8b8b96 (dark), not --border-strong's 1.1–1.5:1", () => {
    expect(tokensFor("light").get("--border-strong")).toBe("#e2e2e8");
    expect(tokensFor("light").get("--border-control")).toBe("#84848f");
    expect(tokensFor("dark").get("--border-control")).toBe("#8b8b96");
  });
});

describe("the shared names", () => {
  it("defines every token a look may set and every token the app keeps", () => {
    const light = tokensFor("light");
    expect([...SKIN_TOKENS, ...APP_TOKENS].filter((t) => !light.has(t))).toEqual([]);
  });
  it("takes the practice's own faces as literal family lists", () => {
    const light = tokensFor("light");
    expect(appFaceProblem(light.get("--app-font-text"))).toBeNull();
    expect(appFaceProblem(light.get("--app-font-mono"))).toBeNull();
  });
  it("finds no pair under AA by the kit's own reckoning", () => {
    const tokens: ResolvedTokens = { light: asKit("light"), dark: asKit("dark") };
    // The kit also reads its derived 12% status chip, which the practice does not draw: its own `-soft` chips are read above.
    expect(aaFailures(tokens).filter((p) => !/-soft$/.test(p.on)).map((p) => `${p.theme} ${p.fg} on ${p.on} ${p.ratio.toFixed(2)}`)).toEqual([]);
  });
});
