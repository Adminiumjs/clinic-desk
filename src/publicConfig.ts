/**
 * The patients' pages' config: the baked base URL and key win; a hosted
 * customer build asks Adminium for `surface-config.json` at its own mount (an
 * instance or a mapped domain answers with its own key); neither is null, and
 * the not-connected screen is drawn. The reading is the public client's
 * (`@adminiumjs/public-client/config`); what is the Clinic's is here: its
 * built-in looks, the operator's name and words the document carries, and
 * telling a closed surface from a missing key.
 */
import { resolveCustomerConfig, type CustomerConfig } from "@adminiumjs/public-client/config";

import { isBuiltInLook, type BuiltInLook } from "./app/looks.ts";
import { setAppName } from "./i18n/ambient.ts";
import { setServedWords } from "./i18n/served.ts";
import { HOSTED, SURFACE_SIDE } from "./surface.ts";

/**
 * The checked config. `look` is one of the patients' pages' built-in looks a preview or throwaway server names for
 * this page load (stored nowhere; a skin package still draws over it); `surface` is the customer surface the page was
 * served for (its audience and whether it is open).
 */
export type SurfaceConfig = CustomerConfig<BuiltInLook>;

/** Test seams only: production call sites pass nothing. */
export interface ResolveSurfaceConfigOptions {
  baked?: { baseUrl?: string | undefined; publishableKey?: string | undefined };
  /** Defaults to `HOSTED && SURFACE_SIDE === "customer"` (build-time facts). */
  hostedCustomer?: boolean;
  /** Defaults to `import.meta.env.BASE_URL`, instance-adjusted from the page's path; a base given is asked as it is. */
  base?: string;
  pathname?: string;
  /** Defaults to the page's own origin. */
  origin?: string;
  fetchImpl?: typeof fetch;
}

let closed = false;
/** Whether the last config read was Adminium's answer for a closed surface (`503 SURFACE_CLOSED`): no key, nothing served. */
export const surfaceClosed = (): boolean => closed;

export async function resolveSurfaceConfig(opts: ResolveSurfaceConfigOptions = {}): Promise<SurfaceConfig | null> {
  const config = await resolveCustomerConfig<BuiltInLook>({
    baked: opts.baked ?? { baseUrl: import.meta.env.VITE_ADMINIUM_API_BASE_URL, publishableKey: import.meta.env.VITE_ADMINIUM_PUBLISHABLE_KEY },
    hosted: opts.hostedCustomer ?? (HOSTED && SURFACE_SIDE === "customer"),
    base: opts.base ?? import.meta.env.BASE_URL,
    // A base a test names is asked as it is: read against itself, it is its own mount.
    pathname: opts.pathname ?? opts.base,
    origin: opts.origin,
    fetch: opts.fetchImpl,
    look: (value) => (isBuiltInLook(value) ? value : null),
    onDocument: (doc) => {
      // A mapped domain renders the operator's name, not the sample's.
      setAppName(doc["appName"] as string | null | undefined);
      // Where the words people changed are read, and the server's own languages (Adminium 0.3.99).
      setServedWords(doc, "customer");
    },
  });
  // A surface Adminium closed with nothing to serve (its key taken back): said, not a failure.
  closed = config === "closed";
  return config === "closed" ? null : config;
}
