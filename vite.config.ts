import { adminiumApp } from "@adminiumjs/app-kit/vite";
import { defineConfig, type UserConfig } from "vite";
import { configDefaults } from "vitest/config";
import type { InlineConfig } from "vitest/node";
import react from "@vitejs/plugin-react";

import { DEMO_APP_KEY, DEMO_CLOCK, DEMO_DIR, DEMO_FRAMES, DEMO_PERSONAS, DEMO_SCREENS } from "./src/demo-card.ts";
import { APP_KEY, APP_LABEL_KEY, SURFACE_NAV } from "./src/surface-nav.ts";
import { MESSAGES } from "./src/i18n/messages/index.ts";

// https://vite.dev/config/
// `base` defaults to "/" (root deploy on Vercel / DigitalOcean). The
// `build:demo` script overrides it with --base=/demo/clinic-desk/ so the app
// can be served from the Adminium demo sub-path.
/*
 * The suite's settings sit beside the build's. Vitest carries its own Vite, so
 * its `test` key is typed here rather than by its augmentation of that copy.
 */
const config: UserConfig & { test: InlineConfig } = {
  plugins: [
    react(),
    /*
     * The kit's plugin: every build flag defined (so `SURFACE_SIDE`, `HOSTED`
     * and `DEMO` in `src/surface.ts` fold in every build), the hosted dev
     * proxy (`/api` back to the local Adminium `ADMINIUM_DEV_API` names),
     * `surface.json` beside a surface build's index from the same nav the app
     * routes with, and `demo.json` beside the demo build only (the build whose
     * base is `/demo/clinic-desk/app/`).
     */
    adminiumApp({
      emit: {
        surface: { appKey: APP_KEY, appLabelKey: APP_LABEL_KEY, nav: SURFACE_NAV, messages: MESSAGES },
        demo: {
          appKey: DEMO_APP_KEY,
          dir: DEMO_DIR,
          frames: DEMO_FRAMES,
          screens: DEMO_SCREENS,
          personas: DEMO_PERSONAS,
          clock: DEMO_CLOCK,
          messages: MESSAGES,
        },
      },
    }),
  ],
  test: {
    /*
     * THE REVIEWS MODULE'S OWN TEST IS THE MASTER'S, NOT THIS RUN'S.
     * It is copied byte for byte (`scripts/reviews-module-hash.mjs --check`
     * holds every file to `HASHES`) and renders in jsdom; this host declares
     * host-kit tier 1, whose guard refuses a DOM among its dependencies
     * (`src/add-ons/host-kit.config.ts`). So the module's behaviour is proved
     * where it is written, in the Shop's run, and here by its hashes; the
     * Clinic's own glue around it is tested without a DOM.
     */
    exclude: [...configDefaults.exclude, "src/reviews-module/reviews-module.test.tsx"],
    // The kit's shared suites run the published validator over the whole manifest: on a loaded machine that takes more than 5 s.
    testTimeout: 30_000,
  },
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
};

export default defineConfig(config);
