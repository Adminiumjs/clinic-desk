/**
 * The practice's brand on the patients' pages: its accent, held to AA.
 *
 * The owner may type an accent (and one for the dark theme) on the practice's
 * settings. The kit's `holdOwnerTheme` holds it over the practice's own
 * colours (`CLINIC_LOOK`, the same values `tokens.css` sets): a colour that
 * would not read as words on every ground, or whose own words would not read
 * on it, is moved until it does; one that is not a colour at all is left out.
 * The held pair is written as `--rh-accent` / `--rh-accent-fg` while the
 * patient side is drawn (`App.tsx`); the desk keeps the practice's own. Nothing typed
 * means nothing written, so an install with no accent looks as it always has.
 */
import { holdOwnerTheme, type HeldTheme, type HoldLook } from "@adminiumjs/skin-kit";

import { isLook, LOOKS } from "./looks.ts";

/** The practice's own colours, light and dark, as `tokens.css` sets them (`tokens.test.ts` holds the two together). */
export const CLINIC_LOOK: HoldLook = {
  tokens: {
    light: {
      "--bg": "#f6f6f8",
      "--surface": "#ffffff",
      "--surface-2": "#fafafa",
      "--surface-3": "#f1f1f4",
      "--border-control": "#84848f",
      "--fg": "#191920",
      "--fg-muted": "#4a4a54",
      "--fg-subtle": "#5a5a65",
      "--accent-fg": "#ffffff",
      "--accent-2": "#191920",
      "--accent-2-fg": "#ffffff",
      "--pos": "#0b7d59",
      "--warn": "#a95800",
      "--danger": "#cf273c",
      "--info": "#1c59e0",
    },
    dark: {
      "--bg": "#0a0a0d",
      "--surface": "#141419",
      "--surface-2": "#1a1a20",
      "--surface-3": "#24242c",
      "--border-control": "#8b8b96",
      "--fg": "#f4f4f6",
      "--fg-muted": "#b7b7c3",
      "--fg-subtle": "#a1a1ad",
      "--accent-fg": "#0f0f14",
      "--accent-2": "#f4f4f6",
      "--accent-2-fg": "#0f0f14",
      "--pos": "#3ecf8e",
      "--warn": "#e0a458",
      "--danger": "#ff6b6b",
      "--info": "#6ea8ff",
    },
  },
  accent: { light: "#0369a1", dark: "#5fb2e8" },
};

export interface OwnerBrand {
  accent: string | null;
  accent_dark: string | null;
}

/** The owner's accent as held, with the words drawn on it, per theme; null when the owner typed none that holds. */
export function heldAccent(owner: OwnerBrand | null, look: string | null = null): { light: { accent: string; fg: string }; dark: { accent: string; fg: string } } | null {
  // Held to the grounds of the look worn: the practice's own, or one of its built-in looks.
  const ground = isLook(look) ? LOOKS[look] : CLINIC_LOOK;
  const held: HeldTheme = holdOwnerTheme(ground, { accent: owner?.accent ?? null, accentDark: owner?.accent_dark ?? null });
  if (held.accentPair === null) return null;
  const fg = (theme: "light" | "dark") => held.tokens[theme]["--accent-fg"] ?? ground.tokens[theme]["--accent-fg"]!;
  return { light: { accent: held.accentPair.light, fg: fg("light") }, dark: { accent: held.accentPair.dark, fg: fg("dark") } };
}

/** The sheet that writes the held accent over the practice's own, on the patient side; null when there is none. */
export function brandCss(owner: OwnerBrand | null, look: string | null = null): string | null {
  const pair = heldAccent(owner, look);
  if (pair === null) return null;
  const one = (p: { accent: string; fg: string }) => `--rh-accent: ${p.accent}; --rh-accent-fg: ${p.fg};`;
  // On the root (every token reads the accent there), while the patient side is drawn: the demo's desk takes it out.
  // One step over a look's own dark block (`:root[data-look][data-theme="dark"]`), so the owner's accent wins there too.
  return [`:root:root:root:root { ${one(pair.light)} }`, `:root:root:root:root[data-theme="dark"] { ${one(pair.dark)} }`].join("\n");
}

/** Write the brand's sheet into the page; the returned function takes it out again. */
export function applyBrand(owner: OwnerBrand | null, look: string | null = null): () => void {
  if (typeof document === "undefined") return () => {};
  const css = brandCss(owner, look);
  if (css === null) return () => {};
  const style = document.createElement("style");
  style.dataset["brand"] = "clinic";
  style.textContent = css;
  document.head.append(style);
  return () => style.remove();
}
