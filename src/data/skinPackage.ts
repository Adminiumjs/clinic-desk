/**
 * THE PRACTICE'S OWN SKIN PACKAGE, AS THE DESK SEES IT (plan 86 N14): which package the patients' pages wear over the
 * look picked on the Look screen, and whether the server's admin chose it for every practice.
 *
 * Adminium says it in the patients' own `surface-config.json` (`skin`, read strictly by the kit's `readSkinConfig`):
 * the package's key, its files, and `set: "server"` when Studio's every-install switch chose it. The served entry
 * carries no name, so the package's own `skin.json` (same origin, beside it) gives one; the key stands in when it
 * can't be read. Nothing here is a decision: a package that fails to load is still named, as Studio names it.
 *
 * Whether this person may open Studio's Skins is the dashboard's bootstrap (`systemActions` holds
 * `manifests.manage`). Discovery only: Studio refuses whoever may not, and a session that can't read the bootstrap
 * (a screens-only one) gets no link.
 */
import { readSkinConfig } from "@adminiumjs/skin-kit/loader";

/** The package worn over the practice's look: its name, and whether the server's admin chose it for every practice. */
export interface SkinPackage {
  name: string;
  server: boolean;
}

/** Where Studio lists the server's skins, opened in a new tab from the desk. */
export const STUDIO_SKINS = "/studio/add-ons#skins";

/** The patients' mount beside this desk's (`/apps/clinic/[<slug>/]staff/…` → `…/customer/`); null anywhere else. */
export function patientsBase(pathname: string): string | null {
  const at = pathname.lastIndexOf("/staff/");
  return at === -1 ? null : `${pathname.slice(0, at)}/customer/`;
}

const record = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/** The package the patients' pages wear, or null: none, or nothing served to say. Never throws. */
export async function readSkinPackage(base: string | null, origin: string, fetchImpl: typeof fetch = fetch): Promise<SkinPackage | null> {
  if (base === null) return null;
  try {
    const res = await fetchImpl(`${base}surface-config.json`, { credentials: "same-origin", cache: "no-store" });
    if (!res.ok) return null;
    const served = (await res.json()) as unknown;
    const entry = readSkinConfig(record(served) ? served["skin"] : null, origin);
    if (entry === null) return null;
    let name = entry.key;
    try {
      const skin = await fetchImpl(`${entry.base}${entry.data.path}`, { credentials: "same-origin" });
      const own = skin.ok ? ((await skin.json()) as unknown) : null;
      if (record(own) && typeof own["name"] === "string" && own["name"].trim() !== "") name = own["name"].trim();
    } catch {
      // The key names it.
    }
    return { name, server: entry.set === "server" };
  } catch {
    return null;
  }
}

/** Whether this person may open Studio's Skins (`manifests.manage` in the bootstrap's `systemActions`). Never throws. */
export async function mayOpenStudioSkins(get: <T>(path: string) => Promise<T>): Promise<boolean> {
  try {
    const boot = await get<{ data?: { systemActions?: unknown } }>("/api/v1/bootstrap");
    const actions = boot.data?.systemActions;
    return Array.isArray(actions) && actions.includes("manifests.manage");
  } catch {
    return false;
  }
}
