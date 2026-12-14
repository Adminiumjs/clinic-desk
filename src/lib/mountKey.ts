/**
 * A browser-storage key of THIS install of the app: the kit's `mountKey`,
 * given the mount this page was opened at (a later install's keys carry its
 * slug, the bare mount keeps the key it always had).
 *
 * The page's mount is read here, once, because the stores compute their keys
 * at load: outside Vite (Playwright's loader, plain node) `import.meta.env` is
 * undefined and reading it throws, and in a test or a worker there is no page.
 */
import { mountBase, mountKey as keyAt } from "@adminiumjs/app-kit/staff";

/**
 * The base Vite baked in; `/` where nothing did. Kept as the literal
 * `import.meta.env.BASE_URL` so a build still swaps in the string.
 */
function bakedBase(): string {
  try {
    return import.meta.env.BASE_URL;
  } catch {
    return "/";
  }
}

/** The mount this page was opened at; the baked base where there is no page (a test, a worker). */
function currentBase(): string {
  const baked = bakedBase();
  return typeof location === "undefined" ? baked : mountBase(baked, location.pathname);
}

/** `name` for the bare mount, `name:<slug>` for a later install's. */
export function mountKey(name: string, base: string = currentBase()): string {
  return keyAt(name, base);
}
