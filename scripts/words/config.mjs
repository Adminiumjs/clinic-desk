// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THIS APP'S WORDS: WHERE THEY WERE, AND WHICH FILES ARE WHICH SIDE'S.
 *
 * `convert.mjs` reads this. The other scripts here are the same in every app;
 * an app that copies them writes its own of this file.
 */

/** The desk's own screens: every screen under `src/screens/` that is not one of the patients' pages. */
const DESK_SCREENS = [
  'Accounts', 'Daysheet', 'Endofday', 'Hours', 'Kiosk', 'Look', 'NotFound', 'Outbox', 'Patients', 'Recalls',
  'Registrations', 'Settings', 'Waiting', 'Waitlist', 'Week',
].map((name) => `src/screens/${name}.tsx`);

export default {
  /** `|` plural forms, one per plural category of the language. */
  plural: 'pipe',

  /**
   * The plural categories the app's own runtime wrote each language's `|` forms in before the folder (its
   * `PLURAL_ORDER`): a word moves with every category given the form that runtime showed (`pipe.mjs`).
   */
  pluralOrder: {
    'en-US': ['one', 'other'],
    'de-DE': ['one', 'other'],
    'fr-FR': ['one', 'other'],
    'da-DK': ['one', 'other'],
    'cs-CZ': ['one', 'few', 'other'],
    'zh-CN': ['other'],
    'zh-TW': ['other'],
    'ar-EG': ['zero', 'one', 'two', 'few', 'many', 'other'],
  },

  /** The screens' words before the folder: area modules, every language in one (layout `areas`), in the registry's order. */
  screens: {
    layout: 'areas',
    dir: 'src/i18n/strings',
    areas: ['nav', 'common', 'desk-day', 'desk-work', 'desk-sheets', 'patient', 'demo', 'waitlist', 'kiosk', 'supplies', 'payments', 'texts'],
  },

  /** The manifest's labels before the folder: a module keyed by the English label (layout `english-keyed`). */
  manifest: { layout: 'english-keyed', modules: [{ file: 'src/manifest/words.ts', name: 'WORDS' }] },

  /**
   * The source files a key is looked for in, and those that name nothing (tests, the words' own modules, test kits,
   * the vendored add-ons, whose words are their own).
   */
  scan: { root: 'src', skip: ['src/i18n', 'src/manifest', 'src/testing', 'src/contract', 'src/add-ons/vendor'] },

  /**
   * The files only one side draws. The patients' pages are the customer side, the desk the staff side; every other
   * file (the app's frame, the shared state, the components both use, the demo) may be drawn by either, so its
   * words are `shared`.
   */
  sides: {
    customer: [
      'src/screens/patient/',
      'src/components/PatientShell.tsx',
      'src/components/PatientOverlays.tsx',
      'src/state/patients.ts',
      'src/data/publicPatients.ts',
    ],
    staff: [
      ...DESK_SCREENS,
      'src/screens/daysheet/',
      'src/screens/deskwork/',
      'src/screens/kiosk/',
      'src/screens/outbox/',
      'src/screens/patients/',
      'src/screens/waitlist/',
      'src/sheets/',
      'src/components/desk/',
      'src/components/pay/',
      'src/components/DeskShell.tsx',
      'src/components/Overlays.tsx',
      'src/components/SheetHost.tsx',
      'src/components/SuppliesList.tsx',
      'src/components/SuppliesTab.tsx',
      'src/state/desk.ts',
      'src/state/deskPay.ts',
      'src/state/supplies.ts',
      'src/lib/desk.ts',
      'src/lib/outbox.ts',
      'src/lib/waitlist.ts',
    ],
  },

  /** No review ledger: the app kept none before the folder, so there is no `translations/status/` to write. */
  status: undefined,

  /**
   * Keys nobody may change on a server: the texts box's words, which Adminium's text consent log keeps as shipped
   * with each yes (`boxWording`, `TEXT_BOX_VERSION`), so a patient reads exactly the sentence that is logged. A first
   * run writes these into `index.json`; after that the folder's own list stands. And the review requests' box
   * (plan 91), whose words Adminium's consent log keeps with each no (`NO_REVIEWS_WORDING`).
   */
  locked: ['texts.box.label', 'texts.box.sub', 'texts.box.optional', 'reviews.box.label'],

  /** Keys read on signed-out screens, or announced: none of this app's own. */
  sensitive: [],
  accessibleNames: [],
};
