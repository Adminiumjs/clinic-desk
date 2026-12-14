/**
 * The staff config this page's install is served (`surface-config.json`),
 * read with the kit. `null` is a complete answer: an unbound surface and an
 * older Adminium both give it, and the desk then says it found no
 * configuration.
 */
import { loadStaffConfig as loadServed, type StaffConfig } from "@adminiumjs/app-kit/staff";

import { setAppName } from "./i18n/ambient.ts";
import { setServedWords } from "./i18n/served.ts";
import { HOSTED, SURFACE_SIDE } from "./surface.ts";

export type { StaffAccess, StaffConfig, StaffKit, StaffPayments, TableAction } from "@adminiumjs/app-kit/staff";

/** What the document says beside the config: the operator's name for the app, the words people changed and the server's languages. */
export function onStaffDocument(doc: Record<string, unknown>): void {
  setAppName(doc["appName"] as string | null | undefined);
  setServedWords(doc, "staff");
}

/** The staff config, asked at this install's own mount (`pathname`), so a later install never reads the first one's. */
export function loadStaffConfig(): Promise<StaffConfig | null> {
  return loadServed({ hosted: HOSTED && SURFACE_SIDE === "staff", base: import.meta.env.BASE_URL, pathname: location.pathname, onDocument: onStaffDocument });
}
