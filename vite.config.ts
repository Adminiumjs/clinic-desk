import { surfaceJsonPlugin } from "./surface-emit.ts";
import { demoJsonPlugin } from "./demo-emit.ts";
import { DEMO_APP_KEY, DEMO_CLOCK, DEMO_DIR, DEMO_FRAMES, DEMO_PERSONAS, DEMO_SCREENS } from "./src/demo-card.ts";
import { APP_KEY, APP_LABEL_KEY, SURFACE_NAV } from "./src/surface-nav.ts";
import { MESSAGES } from "./src/i18n/messages/index.ts";

import { defineConfig } from "vite";
import { configDefaults } from "vitest/config";
import react from "@vitejs/plugin-react";

// https://vite.dev/config/
// `base` defaults to "/" (root deploy on Vercel / DigitalOcean). The
// `build:demo` script overrides it with --base=/demo/clinic-desk/ so the app
// can be served from the Adminium demo sub-path.
/*
 * Every build-time flag is defined here, ALWAYS, even when unset.
 *
 * This is not belt-and-braces — it is the difference between the flag folding
 * and not. Vite replaces `import.meta.env` with an object literal holding only
 * the vars it actually loaded, so an UNSET var compiles to a runtime property
 * lookup on that object (`const x = {}; x.VITE_ADMINIUM_SURFACE_SIDE`) which no
 * minifier will fold. The branch then survives, and code meant for one build
 * ships in another. Measured: the demo bundle carried the whole same-origin
 * session transport for exactly this reason, and defining the var to `""`
 * dropped it.
 *
 * `define` always emits a literal, so absence becomes `""` rather than a lookup
 * and `SURFACE_SIDE`/`HOSTED`/`DEMO` in `src/surface.ts` fold in every build.
 */
const FLAGS = [
  "VITE_ADMINIUM_SURFACE_SIDE",
  "VITE_ADMINIUM_API_BASE_URL",
  "VITE_ADMINIUM_PUBLISHABLE_KEY",
] as const;

const define = Object.fromEntries(
  FLAGS.map((name) => [
    `import.meta.env.${name}`,
    JSON.stringify(process.env[name] ?? ""),
  ]),
);

/*
 * THE HOSTED DEV LOOP.
 *
 * A hosted surface is served BY Adminium precisely so it shares an origin with
 * the session cookie — which is what a separate Vite dev server breaks, and why
 * hosted mode looked like it had no HMR. It does: this proxies the API back to
 * a local Adminium, so `vite dev` serves the screens with hot reload while the
 * session and the data still come from the real server.
 *
 * `changeOrigin: false` IS the mechanism, and the common default would break
 * it. CSRF leg A derives the expected origin from the request's own `Host`
 * (`apps/server/src/security/csrf.ts`); `changeOrigin: true` rewrites Host to
 * the target, leaving `Origin: localhost:5217` against `Host: localhost:4715`
 * and 403ing every write. Leaving Host alone keeps them equal.
 *
 * MEASURED, not assumed — reads, writes and HMR all verified against a live
 * instance. With the token a write returns its normal validation response; the
 * same write without one still returns `403 CSRF_FAILED`, so the proxy relaxes
 * nothing. The cookie crosses the port because cookies are host-scoped and
 * ignore ports, which is also why you sign in ONCE on Adminium's own origin and
 * the dev server is already authenticated.
 */
const ADMINIUM_DEV_API = process.env.ADMINIUM_DEV_API ?? "http://127.0.0.1:4600";

const server = {
  proxy: { "/api": { target: ADMINIUM_DEV_API, changeOrigin: false } },
};

const test = {
  /*
   * THE REVIEWS MODULE'S OWN TEST IS THE MASTER'S, NOT THIS RUN'S (plan 91).
   * It is copied byte for byte (`scripts/reviews-module-hash.mjs --check`
   * holds every file to `HASHES`) and renders in jsdom; this host declares
   * host-kit tier 1, whose guard refuses a DOM among its dependencies
   * (`src/add-ons/host-kit.config.ts`). So the module's behaviour is proved
   * where it is written, in the Shop's run, and here by its hashes; the
   * Clinic's own glue around it is tested without a DOM.
   */
  exclude: [...configDefaults.exclude, "src/reviews-module/reviews-module.test.tsx"],
};

export default defineConfig({
  define,
  server,
  // Vitest reads its own block from here (`test`, typed by vitest, not by vite).
  ...{ test },
  plugins: [
    react(),
    /*
     * `surface.json` beside `index.html`, on surface builds only.
     * Adminium reads it to offer this app's sections in its own sidebar; a
     * build without `VITE_ADMINIUM_SURFACE_SIDE` writes nothing, so the demo
     * and standalone artifacts stay byte-identical.
     *
     * The nav is imported from `src/surface-nav.ts` — the SAME module the app
     * routes with — so the emitted file cannot describe a screen the bundle
     * does not have.
     */
    surfaceJsonPlugin({
      appKey: APP_KEY,
      appLabelKey: APP_LABEL_KEY,
      nav: SURFACE_NAV,
      messages: MESSAGES,
    }),
    /*
     * `demo.json` beside the demo build — only the build whose base is
     * `/demo/clinic-desk/app/` (`build:demo`). The website's card reads it;
     * every other build writes nothing.
     */
    demoJsonPlugin({
      appKey: DEMO_APP_KEY,
      dir: DEMO_DIR,
      frames: DEMO_FRAMES,
      screens: DEMO_SCREENS,
      personas: DEMO_PERSONAS,
      clock: DEMO_CLOCK,
      messages: MESSAGES,
    }),
  ],
  build: {
    rollupOptions: {
      output: {
        /*
         * Two vendor chunks. React barely changes between releases and the
         * icon set is the biggest dependency, so splitting them keeps the app
         * chunk under Rollup's 500 kB warning and lets a browser reuse both
         * across deploys.
         */
        manualChunks: {
          react: ["react", "react-dom", "react-dom/client"],
          icons: ["lucide-react"],
        },
      },
    },
  },
});
