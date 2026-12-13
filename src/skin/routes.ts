/**
 * The patient side's routes, as a look may name them (N3: from the router,
 * `surface-nav.ts`, not from the manifest: the earlier-time list is in the
 * router only). A route id is a customer entry's `id`, or one of the legal
 * pages (their screens come with the legal wiring). Anything else follows
 * nowhere.
 */
import { SURFACE_NAV } from "../surface-nav.ts";
import type { PatientView } from "../data/types.ts";
import { go, openLegal } from "../state/ui.ts";

/** A review e-mail's page is opened by its link only (`#<code>`): no look links to it, so it is no route. */
const UNLINKED: readonly string[] = ["review"];
const CUSTOMER = SURFACE_NAV.filter((e) => e.side === "customer" && !UNLINKED.includes(e.id));

export const LEGAL_ROUTES = ["legal-notice", "privacy", "terms"] as const;
export type LegalRoute = (typeof LEGAL_ROUTES)[number];

/** Every route id, the router's customer entries first. */
export const ROUTES = [...CUSTOMER.map((e) => e.id), ...LEGAL_ROUTES] as const;
export type RouteId = (typeof CUSTOMER)[number]["id"] | LegalRoute;

const isRoute = (to: string): to is RouteId => (ROUTES as readonly string[]).includes(to);

/** The view a route opens, or null (a legal page: the `legal` screen, opened by `routeOf`). */
export function viewOf(to: string): PatientView | null {
  const entry = CUSTOMER.find((e) => e.id === to);
  return entry === undefined ? null : (entry.view as PatientView);
}

/** What following a route does, or null when it follows nowhere. */
export function routeOf(to: string): (() => void) | null {
  if (!isRoute(to)) return null;
  if ((LEGAL_ROUTES as readonly string[]).includes(to)) return () => openLegal(to as LegalRoute);
  const view = viewOf(to);
  return view === null ? null : () => go(view);
}

export function follow(to: string): void {
  routeOf(to)?.();
}

/** The address a route reads under the surface's base: the router's own path. */
export function hrefOf(to: RouteId): string {
  const entry = CUSTOMER.find((e) => e.id === to);
  if (entry !== undefined) return entry.path === "" ? "./" : entry.path;
  return `legal/${to}`;
}
