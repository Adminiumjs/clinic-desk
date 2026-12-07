/**
 * The patients' pages' built-in looks (`styles/looks.css`), as the values the owner's accent is held to
 * (`brand.ts`): each look's grounds, words and tones, light and dark. `looks.test.ts` holds them equal to the sheet.
 */
import type { HoldLook } from "@adminiumjs/skin-kit";

/** The looks a practice may pick, beside its own (`rowan`, no `data-look`). */
export const LOOK_IDS = ["editorial", "clear"] as const;
export type LookId = (typeof LOOK_IDS)[number];

export const isLook = (value: unknown): value is LookId => typeof value === "string" && (LOOK_IDS as readonly string[]).includes(value);

/** Every built-in look the patients' pages can wear, in the order the Look screen offers them: the practice's own first. */
export const BUILT_IN_LOOKS = ["rowan", ...LOOK_IDS] as const;
export type BuiltInLook = (typeof BUILT_IN_LOOKS)[number];

export const isBuiltInLook = (value: unknown): value is BuiltInLook => value === "rowan" || isLook(value);

/**
 * The built-in look a preview or throwaway server names in the served config (`look`, plan 86 K2), for this page load
 * only: held here and nowhere else (no setting, no storage), so the next load wears the practice's choice again.
 */
let served: BuiltInLook | null = null;

/** Take the served config's `look`: one of the page's own ids, or nothing (an unknown id, a non-string or "" is ignored). */
export function takeServedLook(value: unknown): void {
  served = isBuiltInLook(value) ? value : null;
}

/** The served config's look for this page load, or null. */
export const servedLook = (): BuiltInLook | null => served;

/**
 * The look the patients' pages wear (null: the practice's own, no `data-look`), from the practice's row as this tab
 * holds it. A served look stands in for the saved choice; a preview tab's row carries the manager's unsaved look,
 * which wins over the served one, since the draft is what that tab is for.
 */
export function wornLook(chosen: unknown, previewing: boolean): LookId | null {
  const look = previewing || served === null ? chosen : served;
  return isLook(look) ? look : null;
}

export const LOOKS: Record<LookId, HoldLook> = {
  editorial: { tokens: { light: { "--bg": "#f4f0e8", "--surface": "#fbf9f4", "--surface-2": "#f7f3ec", "--surface-3": "#ebe5d9", "--border-control": "#8c8270", "--fg": "#17150f", "--fg-muted": "#47423a", "--fg-subtle": "#57513f", "--accent-fg": "#ffffff", "--accent-2": "#1f3a5f", "--accent-2-fg": "#ffffff", "--pos": "#0a6b4c", "--warn": "#8c4a00", "--danger": "#b01e32", "--info": "#1a52cc" }, dark: { "--bg": "#12110e", "--surface": "#1a1915", "--surface-2": "#211f1a", "--surface-3": "#2b2822", "--border-control": "#8d8676", "--fg": "#f2eee4", "--fg-muted": "#c8c1b2", "--fg-subtle": "#ada596", "--accent-fg": "#17150f", "--accent-2": "#a9c2e3", "--accent-2-fg": "#12110e", "--pos": "#3ecf8e", "--warn": "#e0a458", "--danger": "#ff6b6b", "--info": "#6ea8ff" } }, accent: { light: "#8a1d14", dark: "#f2a091" } },
  clear: { tokens: { light: { "--bg": "#f0f6fb", "--surface": "#ffffff", "--surface-2": "#f7fbfd", "--surface-3": "#e2edf4", "--border-control": "#5d7687", "--fg": "#0f2530", "--fg-muted": "#3a5160", "--fg-subtle": "#4a6170", "--accent-fg": "#ffffff", "--accent-2": "#bfe8d6", "--accent-2-fg": "#0f2530", "--pos": "#0f6e3e", "--warn": "#8c5000", "--danger": "#b0251d", "--info": "#1a59a4" }, dark: { "--bg": "#0b161c", "--surface": "#112129", "--surface-2": "#162a33", "--surface-3": "#1f3640", "--border-control": "#7d9aa8", "--fg": "#eaf4f8", "--fg-muted": "#bcd0da", "--fg-subtle": "#a3bac5", "--accent-fg": "#0b161c", "--accent-2": "#8fdcbc", "--accent-2-fg": "#0b161c", "--pos": "#5fd39a", "--warn": "#ebb062", "--danger": "#ff8a80", "--info": "#86b8f2" } }, accent: { light: "#0a6366", dark: "#5fd0c8" } },
};

/** The share of the accent a look's tint takes, in both themes. */
export const LOOK_TINT = 12;
