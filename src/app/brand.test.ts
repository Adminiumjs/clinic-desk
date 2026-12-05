import { describe, expect, it } from "vitest";

import { tokensFor } from "../styles/sheet.ts";
import { brandCss, CLINIC_LOOK, heldAccent } from "./brand.ts";

describe("the practice's brand on the patients' pages", () => {
  it("writes nothing when the owner typed no accent", () => {
    expect(brandCss(null)).toBeNull();
    expect(brandCss({ accent: null, accent_dark: null })).toBeNull();
  });
  it("holds a typed accent, with words that read on it, in both themes", () => {
    const pair = heldAccent({ accent: "#0f766e", accent_dark: null });
    expect(pair).not.toBeNull();
    expect(pair!.light.accent).toMatch(/^#[0-9a-f]{6}$/);
    const css = brandCss({ accent: "#0f766e", accent_dark: null })!;
    expect(css).toContain(":root:root {");
    expect(css).toContain(':root:root[data-theme="dark"] {');
    expect(css).toMatch(/--rh-accent: #[0-9a-f]{6}; --rh-accent-fg: #[0-9a-f]{6};/);
  });
  it("moves a pale accent until it reads", () => {
    const pair = heldAccent({ accent: "#ffff00", accent_dark: "#ffff00" })!;
    expect(pair.light.accent).not.toBe("#ffff00");
  });
  it("leaves out what is not a colour", () => {
    expect(brandCss({ accent: "red; } body { display: none", accent_dark: null })).toBeNull();
  });
  it("holds over the same colours tokens.css sets", () => {
    for (const theme of ["light", "dark"] as const) {
      const tokens = tokensFor(theme);
      for (const [name, value] of Object.entries(CLINIC_LOOK.tokens[theme])) {
        const raw = tokens.get(name) ?? "";
        const literal = /^var\(--rh-accent-fg\)$/.test(raw) ? tokens.get("--rh-accent-fg") : raw;
        expect(literal, `${theme} ${name}`).toBe(value);
      }
      expect(tokens.get("--rh-accent"), `${theme} accent`).toBe(CLINIC_LOOK.accent[theme]);
    }
  });
});
