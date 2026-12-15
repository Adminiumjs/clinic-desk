/**
 * THE PATIENT SIDE'S SKIN SLOTS AND THEIR PROPS, AS TYPES.
 *
 * Clinic Desk is tier B: its patient side is a booking door, not a site, so a
 * look draws its frame only: the owner's one line above the header (the
 * announcement), the header and the footer. Each slot is given exactly the
 * props below and nothing else, so a skin sees what the page chooses to show
 * and never the practice's rows behind it. The practice's own look
 * (`rowan.tsx`) is the built-in drawing of each, from the same props.
 *
 * What is never a slot, whatever the look:
 *   - every screen's own main (finding a time, who is coming in, the
 *     confirmation, My visits, the code step, registering, the lists): the
 *     page's, restyled through tokens only;
 *   - the press that books a visit with a fee (the kit's contract button),
 *     the fee and the lines above it, and every figure on a rules screen;
 *   - the privacy line at "What is the visit for?" (W5);
 *   - the legal band (the legal pages' links, after the footer: none until
 *     the legal wiring; the footer's `legal` is read-only, a skin may repeat
 *     them, never replace them).
 *
 * Prop kinds, as the kit names them: text, figure, image (`{ url, alt } |
 * null`, only ever drawn through `src`), route (a route id of the page's,
 * `routes.ts`), target (a route id or a checked `https:`/`mailto:` address the
 * owner typed). A slot's own words come as `t`, each in the patient's language.
 */
import type { Figure, Image, Link as KitLink } from "@adminiumjs/skin-kit";

import type { RouteId } from "./routes.ts";

export type { Figure, Image };
export type Link = KitLink<RouteId>;

/** A slot's own words, each in the patient's language. */
type Words<K extends string> = { readonly [k in K]: string };

/** The practice as its frame shows it. */
export type Brand = {
  /** The practice's name (its settings). */
  name: string;
  /** Its short mark ("RH"), drawn on the accent while it has no logo. */
  mark: string;
  /** Its logo; null while it has none. */
  logo: Image;
  /** The line under its name; null while it has none. */
  tagline: string | null;
};

/** A link the owner typed (the announcement): a route id of the page's, or a checked address. */
export type Target = { label: string; to: string };

/** The page's own controls a slot may place (`hosts.tsx`). */
export const HOSTS = ["nav", "theme"] as const;
export type HostId = (typeof HOSTS)[number];

export type SlotProps = {
  /** The owner's one line: its words, and a link to one of the page's routes or a checked address. */
  announcement: { text: string; link: Target | null; t: Words<"label"> };
  header: { brand: Brand; t: Words<"home"> };
  footer: {
    brand: Brand;
    /** "© 2026 Rowan Health", or null where the owner's own lines take its place. */
    line: string | null;
    /** The owner's own lines (an address, a phone), in the © line's place; none by default. */
    lines: string[];
    /** The patients' other pages: what a visit costs, the earlier-time list, registering, reminders, questions. */
    links: Link[];
    /** The legal pages that are written (read-only: the legal band after the footer always draws them). */
    legal: Link[];
    t: Words<"more">;
  };
};

export type SlotId = keyof SlotProps;

type PropName<K extends SlotId> = Exclude<keyof SlotProps[K], "t">;

/** Every prop of every slot, by name: the contract (`public/skin-contract.json`) lists the same. */
export const SLOT_PROPS = {
  announcement: ["text", "link"],
  header: ["brand"],
  footer: ["brand", "line", "lines", "links", "legal"],
} as const satisfies { readonly [K in SlotId]: readonly PropName<K>[] };

type Unlisted = { [K in SlotId]: Exclude<PropName<K>, (typeof SLOT_PROPS)[K][number]> }[SlotId];
export const SLOT_PROPS_COMPLETE: [Unlisted] extends [never] ? true : never = true;

export type SlotInput<K extends SlotId> = Omit<SlotProps[K], "t">;

/** The hosts each slot may place. */
export const SLOT_HOSTS: { readonly [K in SlotId]: readonly HostId[] } = {
  announcement: [],
  header: ["nav", "theme"],
  footer: ["theme"],
};

/** The hosts a slot's drawing must place (each inner list: one of them). */
export const REQUIRED_HOSTS: { readonly [K in SlotId]?: readonly (readonly HostId[])[] } = {
  header: [["nav"], ["theme"]],
};

/** On a rules screen only these slots draw (the frame); the screen's main is the page's own. */
export const RULES_SLOTS: readonly SlotId[] = ["header", "footer"];

/** The patients' screens where a look may draw more than the frame: none (tier B). Every other is a rules screen. */
export const FREE_PATIENT_VIEWS = [] as const;

/** A view's name as the contract writes it. */
export const screenName = (view: string): string => (view === "notfound" ? "not-found" : view === "practicereviews" ? "practice-reviews" : view);
