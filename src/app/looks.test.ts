/**
 * The built-in looks' values the owner's accent is held to (`looks.ts`) are the sheet's own (`styles/looks.css`), and
 * an owner's accent is held over the look worn, winning over its own accent in both themes.
 */
import { describe, expect, it } from "vitest";

import { tokensFor } from "../styles/sheet.ts";
import { brandCss, heldAccent } from "./brand.ts";
import { isLook, LOOK_IDS, LOOKS } from "./looks.ts";

describe("the patients' pages' built-in looks", () => {
  for (const id of LOOK_IDS) {
    it(`holds ${id}'s grounds, words and accent as its sheet draws them, in both themes`, () => {
      for (const theme of ["light", "dark"] as const) {
        const sheet = tokensFor(theme, id);
        for (const [name, value] of Object.entries(LOOKS[id].tokens[theme])) expect(sheet.get(name === "--accent-fg" ? "--rh-accent-fg" : name), `${id} ${theme} ${name}`).toBe(value);
        expect(sheet.get("--rh-accent"), `${id} ${theme} accent`).toBe(LOOKS[id].accent[theme]);
      }
    });
  }

  it("knows only its own looks, the practice's own among none of them", () => {
    expect([isLook("editorial"), isLook("clear"), isLook("rowan"), isLook(null), isLook("poster")]).toEqual([true, true, false, false, false]);
  });

  it("holds an owner's accent over the look worn, and writes it above the look's own dark block", () => {
    const owner = { accent: "#ffee00", accent_dark: null };
    // A yellow reads on no light ground: moved until it does, on each look's own grounds.
    for (const look of [null, ...LOOK_IDS]) expect(heldAccent(owner, look)?.light.accent, String(look)).not.toBe("#ffee00");
    const css = brandCss({ accent: "#0b5d3b", accent_dark: "#7fd6a8" }, "clear")!;
    expect(css).toContain(':root:root:root:root[data-theme="dark"]');
  });
});
