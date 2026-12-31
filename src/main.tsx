import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/rh.css";
import "./styles/looks.css";

import { I18nProvider, initialLocale, preloadChangedWords, setHostLocale } from "./i18n/index.tsx";
import { appName, setTenantCurrency, setTimezoneClaim } from "./i18n/ambient.ts";
import { DEMO, HOSTED, SURFACE_SIDE } from "./surface.ts";
import { setClockSource, setZone } from "./lib/clock.ts";
import { setServerZone } from "./data/venueTime.ts";
import { overlayOpen, useUi } from "./state/ui.ts";
import { showStartupFailure as drawStartupFailure, type StartupDetail } from "./startupFailure.ts";

const container = document.getElementById("root");
if (!container) throw new Error("Missing #root — check index.html");
const mount: HTMLElement = container;

/** A startup that failed: the card, in the page's language, in place of the app. */
function showStartupFailure(detail: StartupDetail, code: string | null): void {
  drawStartupFailure(mount, detail, code, initialLocale());
}

const codeOf = (error: unknown): string | null => {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === "string" ? code : null;
};
const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

function render(App: () => React.JSX.Element | null): void {
  const named = appName();
  if (named !== null) document.title = named;
  createRoot(mount).render(
    <StrictMode>
      <I18nProvider>
        <App />
      </I18nProvider>
    </StrictMode>,
  );
}

/** The theme the operating system asks for, until a host or the demo says otherwise. */
function systemTheme(): "light" | "dark" {
  return typeof matchMedia === "function" && matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

/**
 * THE PATIENTS' PAGES — the customer side: finding a time, booking, a
 * patient's own visits and reminders. No desk, no staff session: only the
 * public API through the practice's browser key, which Adminium serves beside
 * the bundle. `SURFACE_SIDE` folds to a literal, so nothing of the desk is in
 * this bundle, and nothing of this in the desk's.
 */
async function bootPatients(): Promise<void> {
  const { resolveSurfaceConfig } = await import("./publicConfig.ts");
  const [{ surfaceClosed }, { GATE, gateFromSurface }] = await Promise.all([import("./publicConfig.ts"), import("./app/gate.ts")]);
  const config = await resolveSurfaceConfig();
  if (config === null) {
    // A surface Adminium closed with nothing to serve (its key taken back) says so; anything else is a missing key.
    if (surfaceClosed()) showStartupFailure({ key: "startup.surfaceClosed" }, "SURFACE_CLOSED");
    else showStartupFailure({ key: "startup.noBookingKey" }, "NO_BACKEND");
    return;
  }
  // Behind the gate the served surface asks for (closed while the owner has it switched off), moved by every refusal
  // the public client hears for the surface's own reason.
  gateFromSurface(config.surface);
  const { createPublicClient } = await import("@adminiumjs/public-client");
  // Every write this page makes (a claim, a booking, a registration) asks for the
  // human check: solve it first rather than be refused once and try again.
  // A staff member rehearsing payments in test mode writes with their own sign-in's token beside the key.
  const client = createPublicClient({
    baseUrl: config.baseUrl,
    publishableKey: config.publishableKey,
    humanCheck: true,
    onSurfaceRefused: GATE.refused,
    ...(config.rehearsal === undefined ? {} : { csrfToken: config.rehearsal.csrfToken }),
  });
  if (client === null) {
    showStartupFailure({ key: "startup.noServer" }, "NO_BACKEND");
    return;
  }
  const [{ publicPatientsPort }, { setPatientsPort, loadCatalogue }] = await Promise.all([import("./data/publicPatients.ts"), import("./state/patients.ts")]);
  try {
    // The review link's two calls and the reviews' reads go on the same key with the page's own fetch (plan 91).
    const port = await publicPatientsPort(client, config.tables ?? {}, { baseUrl: config.baseUrl, publishableKey: config.publishableKey });
    setPatientsPort(port);
    setZone(port.timeZone());
    setTimezoneClaim(port.timeZone(), "operator");
  } catch (error) {
    showStartupFailure({ text: messageOf(error) }, codeOf(error));
    return;
  }
  // A preview or throwaway server's built-in look, worn for this page load only (stored nowhere); a package draws over it.
  (await import("./app/looks.ts")).takeServedLook(config.look);
  // The install's own skin, when it has one: loaded within the kit's budget or not at all, before the first paint.
  // An open tab asks the config again when it is shown: a skin taken away drops at once.
  if (config.skin !== undefined) {
    const { bootSkin } = await import("./skin/kit.tsx");
    await bootSkin(config.skin, async () => (await resolveSurfaceConfig())?.skin ?? null);
  }
  useUi.setState({ persona: "patient", view: "find", theme: systemTheme() });
  void loadCatalogue();
  // A manager's unsaved look, when the desk's Look screen opened this tab as its preview: from the page's own origin
  // and the Adminium's it talks to (the served config), never from the address. Nothing at all for any other tab.
  if (window.opener !== null) {
    const { startLookPreview } = await import("./app/lookPreview.ts");
    startLookPreview([window.location.origin, new URL(config.baseUrl, window.location.origin).origin]);
  }
  // The privacy notice this Adminium names for public pages: linked where the practice keeps no notice of its own.
  void import("./screens/patient/privacyNotice.ts")
    .then(({ loadPrivacyNotice }) => loadPrivacyNotice(config.baseUrl))
    .catch(() => undefined);
  // Whether "Pay now" shows; and a patient back from the pay page is taken to where they left.
  const { loadPayments, comeBackFromPaying } = await import("./screens/patient/paying.ts");
  void loadPayments();

  const [{ attachUrlSync }, { connectToHost }, { SURFACE_NAV, APP_KEY }, { go, openLegal }] = await Promise.all([
    import("@adminiumjs/app-kit/url"),
    import("@adminiumjs/app-kit/embed"),
    import("./surface-nav.ts"),
    import("./state/ui.ts"),
  ]);
  let bridge: { navigated: (path: string) => void } | null = null;
  // The practice's legal pages live at `legal/<page>`: one screen, a page each, kept in the address as the router's own.
  const { LEGAL_PAGES, legalPath } = await import("./screens/patient/legal.ts");
  const LEGAL_NAV = LEGAL_PAGES.map((page) => ({ id: `legal-${page}`, path: legalPath(page), view: `legal:${page}`, side: "customer" as const }));
  const sync = attachUrlSync<string>({
    nav: [...SURFACE_NAV, ...LEGAL_NAV],
    side: "customer",
    bakedBase: import.meta.env.BASE_URL,
    go: (view) => (view.startsWith("legal:") ? openLegal(view.slice("legal:".length) as (typeof LEGAL_PAGES)[number]) : go(view as import("./data/types.ts").View)),
    current: () => {
      const s = useUi.getState();
      return s.view === "legal" && s.legalPage !== null ? `legal:${s.legalPage}` : s.view;
    },
    onPath: (path) => bridge?.navigated(path),
  });
  bridge = await connectToHost(APP_KEY, "customer", sync.path(), {
    onTheme: (theme) => useUi.setState({ theme: theme === "dark" ? "dark" : "light" }),
    onLocale: setHostLocale,
    onPath: (path) => sync.applyPath(path),
  });
  useUi.subscribe(sync.reflect);
  void comeBackFromPaying();

  // The words people changed in Adminium for the language the page opens in, before the first frame (none asked
  // when the config names no folder).
  await preloadChangedWords();
  const { default: App } = await import("./app/App.tsx");
  render(App);
}

/**
 * THE DESK — the staff side, served by Adminium to the signed-in person.
 *
 * It boots from the staff config alone: the database, the tables' real names,
 * the practice's clock and currency, who is signed in (and what they may do),
 * and the token their saves carry. Every read and write is that person's,
 * under their grants and the audit trail.
 */
async function bootDesk(): Promise<void> {
  const [{ loadStaffConfig }, { createSessionTransport, PAYMENTS_OFF }, { realTables }, { REQUIRED, sessionDeskReads }, { sessionSink }] = await Promise.all([
    import("./staffConnection.ts"),
    import("@adminiumjs/app-kit/staff"),
    import("./data/tableOfRef.ts"),
    import("./data/adminiumSource.ts"),
    import("./data/sink.ts"),
  ]);
  const staff = await loadStaffConfig();
  if (staff === null) {
    showStartupFailure({ key: "startup.noConfig" }, "NO_BACKEND");
    return;
  }
  // The kiosk's sign-in reads no table: it never loads the desk, only the kiosk's own key.
  // Only when the kiosk is all the person is: a manager who also holds the kiosk
  // role (and so is handed its key) still opens the desk. A server that did not
  // say which roles someone holds sends the key only to a kiosk sign-in.
  const desk = await import("./state/desk.ts");
  if (desk.roleOf(staff.access).role === "kiosk" || (staff.access === null && staff.publicKeys["kiosk"] !== undefined)) {
    await bootKiosk(staff);
    return;
  }
  if (staff.serverTimezone !== null) setServerZone(staff.serverTimezone);
  const tables = realTables(staff.tables);
  const transport = createSessionTransport({
    tableOfRef: tables,
    ...(staff.connectionId === null ? {} : { connectionId: staff.connectionId }),
    installId: staff.installId,
    ...(staff.csrfToken === null
      ? {}
      : {
          staff: {
            csrfToken: staff.csrfToken,
            timezone: staff.timezone,
            timezoneSource: staff.timezoneSource,
            serverTimezone: staff.serverTimezone,
            currency: staff.currency,
          },
          refreshToken: async () => (await loadStaffConfig())?.csrfToken ?? null,
        }),
  });
  let zone = "UTC";
  try {
    const config = await transport.port.config();
    zone = config.timezone;
    setTimezoneClaim(config.timezone, config.timezoneSource ?? null);
    setTenantCurrency(config.currency ?? staff.currency ?? "USD");
    await transport.port.assertRefs(REQUIRED);
  } catch (error) {
    showStartupFailure({ text: messageOf(error) }, codeOf(error));
    return;
  }
  setZone(zone);
  setClockSource(() => Date.now());

  const [{ setDeskReads, loadDesk, roleOf, useDesk, can }, { setSink }] = await Promise.all([import("./state/desk.ts"), import("./state/writes.ts")]);
  const { role, roleName } = roleOf(staff.access);
  useDesk.setState({
    me: { name: staff.user?.name ?? "", email: staff.user?.email ?? null, role, roleName, access: staff.access },
  });
  // Forms & surveys' reviews table by Adminium's name for it, where the config says one (plan 91).
  setDeskReads(sessionDeskReads(transport, tables, (ref) => can(ref, "read"), staff.tables["forms:reviews"] ?? "forms_reviews"));
  setSink(sessionSink(transport, tables));
  // Paying online, as the staff config says; all off when it says nothing, and the desk reads as it always has.
  const { setDeskPay } = await import("./state/deskPay.ts");
  const payments = staff.payments ?? PAYMENTS_OFF;
  setDeskPay({ ...payments, kit: staff.kit, connectionId: staff.connectionId, csrfToken: staff.csrfToken });
  // A visit is named to Adminium's payments by its table as Adminium knows it (with its schema).
  if (payments.on) {
    void Promise.all([transport.connection(), transport.tableId(tables.appointments)]).then(
      ([connectionId, visitsTable]) => setDeskPay({ connectionId, visitsTable }),
      () => undefined,
    );
  }
  // The add-ons connected to this app: Invoices & Receipts (receipts for insurers), Holiday calendars (its days).
  const [{ loadConnectedAddOns }, { setConnectedAddOns }] = await Promise.all([import("./data/connectedAddOns.ts"), import("./state/features.ts")]);
  const connected = await loadConnectedAddOns();
  setConnectedAddOns(connected);
  // A visit's supplies are read through Inventory, and only where it is connected to this app.
  if (connected["inventory"] !== undefined) {
    const [{ sessionStockReads, suppliesPort }, { setSuppliesPort }] = await Promise.all([import("./data/supplies.ts"), import("./state/supplies.ts")]);
    setSuppliesPort(suppliesPort(sessionStockReads(transport)));
  }
  useUi.setState({ persona: "clinic", view: "daysheet", theme: systemTheme() });
  await loadDesk();
  if (useDesk.getState().load === "failed") {
    const loadError = useDesk.getState().loadError;
    showStartupFailure(loadError === null ? { key: "startup.deskUnread" } : { text: loadError }, null);
    return;
  }
  // One currency, or the desk asks which, and nothing is paid online until somebody has said.
  const { settings, visitTypes } = useDesk.getState();
  if (settings !== null) {
    const [{ codeOf, isCode, settleCurrency }, { saveSettings }] = await Promise.all([import("./state/currency.ts"), import("./state/actions.ts")]);
    const save = async (currency: string) => {
      const saved = await saveSettings({ currency });
      if (!saved.ok) throw new Error(saved.reason);
    };
    const one = await settleCurrency({ adminium: staff.currency, settings: settings.currency, prices: visitTypes.length, may: can("settings", "update"), save, transport });
    // The settings take any three letters: what is no currency would stop every amount, and the question with it.
    setTenantCurrency([one, codeOf(settings.currency), staff.currency].find((code) => code != null && isCode(code)) ?? "USD");
    // Another one, chosen at another desk: this one starts again in it, once nothing is open that somebody is typing in.
    const started = codeOf(settings.currency);
    const again = () => {
      if (codeOf(useDesk.getState().settings?.currency) !== started && !overlayOpen(useUi.getState())) window.location.reload();
    };
    useDesk.subscribe(again);
    useUi.subscribe(again);
  }

  /*
   * LIVE UPDATES: other desks, the clinicians' screens and patients booking
   * online. Off (with a warning) if the stream cannot start: the desk still
   * works, it just follows other computers only when it reads again.
   */
  const [{ startLive }, { applyFrame, resync }] = await Promise.all([import("./data/live.ts"), import("./state/live.ts")]);
  void startLive({ transport, tables, readable: (ref) => can(ref, "read"), onFrame: applyFrame, onReconnect: () => void resync() }).catch((error: unknown) =>
    console.warn("[clinic] live updates are off:", error),
  );

  await wireAddOns(connected);
  // An add-on's values are saved to Adminium (its own settings), as the staff role's grant allows.
  {
    const [{ setAddOnSaver }, { toast }, { t }] = await Promise.all([import("./state/addOns.ts"), import("./state/ui.ts"), import("./i18n/ambient.ts")]);
    setAddOnSaver(
      async (addOn, values) => {
        await transport.mutate(`/api/v1/add-ons/${encodeURIComponent(addOn)}/settings`, "PUT", { values });
      },
      () => toast(t("refusal.offline"), { tone: "danger" }),
    );
  }
  await wireHost("staff");
  startTicking();
  // The words people changed in Adminium for the language the page opens in, before the first frame (none asked
  // when the config names no folder).
  await preloadChangedWords();
  const { default: App } = await import("./app/App.tsx");
  render(App);
}

/**
 * THE ARRIVALS KIOSK — the tablet in the waiting room, signed in with the
 * kiosk role. That role may read no table, so nothing of the desk loads: the
 * kiosk works through its own browser key, which the staff config hands only
 * to this sign-in and which the server honours only beside it (the sign-in's
 * cookie and its token on every write). The screen is the kiosk and nothing
 * else, whatever the address asks for.
 */
async function bootKiosk(staff: import("./staffConnection.ts").StaffConfig): Promise<void> {
  const [{ createPublicClient }, { publicKioskPort, setKioskPort, staffSignOut, unavailableKioskPort }, { useDesk, roleOf }, { surfaceBase }] = await Promise.all([
    import("@adminiumjs/public-client"),
    import("./data/kiosk.ts"),
    import("./state/desk.ts"),
    import("@adminiumjs/app-kit/url"),
  ]);
  // The practice's clock: "today" and the times the kiosk says are the practice's, not the tablet's.
  const zone = staff.timezone ?? "UTC";
  setZone(zone);
  const source = staff.timezoneSource;
  setTimezoneClaim(zone, staff.timezone === null ? "fallback" : source === "host" || source === "fallback" ? source : "operator");
  setClockSource(() => Date.now());

  const csrfToken = staff.csrfToken;
  // Whoever signs in after "Staff" comes back to this app: a member of staff lands on the desk.
  const leave = () => staffSignOut({ csrfToken, next: surfaceBase(window.location.pathname, import.meta.env.BASE_URL) });
  const key = staff.publicKeys["kiosk"];
  const client = () =>
    createPublicClient({ baseUrl: window.location.origin, publishableKey: key ?? "", csrfToken: () => csrfToken });
  const first = key === undefined ? null : client();
  setKioskPort(first === null ? unavailableKioskPort(leave) : publicKioskPort(() => client() ?? first, staff.tables, leave));

  const { roleName } = roleOf(staff.access);
  useDesk.setState({ me: { name: staff.user?.name ?? "", email: staff.user?.email ?? null, role: "kiosk", roleName, access: staff.access } });
  useUi.setState({ persona: "clinic", view: "kiosk", theme: systemTheme() });
  await wireHost("staff");
  useUi.setState({ view: "kiosk" });
  // The words people changed in Adminium for the language the page opens in, before the first frame (none asked
  // when the config names no folder).
  await preloadChangedWords();
  const { default: App } = await import("./app/App.tsx");
  render(App);
}

/**
 * THE DEMO — the website's card, with no server: the sample practice in
 * memory, on a pinned Tuesday morning, run by the same screens and the same
 * rules. `DEMO` folds to a literal, so no other build contains any of it.
 */
async function bootDemo(): Promise<void> {
  const [{ demoClock, DEMO_ZONE, DEMO_START }, { resolveSample }, bundle, { createDemoDb, scanReminders }, ports, { DEMO_DESK }] = await Promise.all([
    import("./lib/clock.ts"),
    import("./data/sampleRows.ts"),
    import("../seeds/clinic.sample.json"),
    import("./demo/db.ts"),
    import("./demo/ports.ts"),
    import("./data/demo.ts"),
  ]);
  const clock = demoClock();
  setZone(DEMO_ZONE);
  setClockSource(clock.now);
  setTimezoneClaim(DEMO_ZONE, "operator");
  setTenantCurrency("GBP");
  const resolve = (locale: string) => resolveSample(bundle.default as never, { now: DEMO_START, zone: DEMO_ZONE, locale });
  const db = createDemoDb(resolve("en-US") as never, clock.now, DEMO_ZONE);
  const { relabeller } = await import("./demo/relabel.ts");
  const relabel = relabeller(db, resolve, "en-US");
  // The demo's practice sends visit texts, to the patients who said yes to them (nothing leaves the browser).
  const { demoTexts } = await import("./demo/texts.ts");
  demoTexts(db);
  // The reminders already due on the pinned morning have gone, as they would have on a real install.
  scanReminders(db);
  // The patients' pages behind a surface's gate, asked for by the address (`?gate=closed`), as Adminium would put them.
  const askedGate = new URLSearchParams(window.location.search).get("gate");
  if (askedGate === "closed" || askedGate === "sign-in" || askedGate === "not-member") (await import("./app/gate.ts")).GATE.set(askedGate);
  // One of the practice's built-in looks, asked for by the address (`?look=clear`): as if the practice had picked it.
  const askedLook = new URLSearchParams(window.location.search).get("look");
  if ((askedLook === "editorial" || askedLook === "clear") && db.rows.settings[0] !== undefined) db.rows.settings[0].look = askedLook;

  const [{ setDeskReads, loadDesk, useDesk }, { setSink }, { setPatientsPort, loadCatalogue }] = await Promise.all([
    import("./state/desk.ts"),
    import("./state/writes.ts"),
    import("./state/patients.ts"),
  ]);
  setDeskReads(ports.demoDeskReads(db));
  setSink(ports.demoSink(db, () => ({ origin: "desk", name: DEMO_DESK.name })));
  // The demo takes payments (no money moves): the desk shows online money and what is owed back. It loads no kit,
  // so Adminium's own refund and pay-link parts are not drawn.
  const { setDeskPay } = await import("./state/deskPay.ts");
  setDeskPay({ on: true, online: true, refund: true });
  setPatientsPort(ports.demoPatientsPort(db));
  // The demo takes payments, with no money moving: "Pay now" shows, and the pay step plays out in the browser.
  void import("./screens/patient/paying.ts").then(({ loadPayments }) => loadPayments());
  // The demo's kiosk keeps the real one's rules; its "Staff" goes straight back to the desk (there is no sign-in to leave).
  const [{ setKioskPort }, { demoKioskPort }, { go }] = await Promise.all([import("./data/kiosk.ts"), import("./demo/kiosk.ts"), import("./state/ui.ts")]);
  setKioskPort(demoKioskPort(db, async () => go("daysheet")));
  /*
   * A visit's supplies, on the demo's own shelf. A real practice connects
   * Inventory for this; the demo says it is connected so the same screens
   * show, and answers them from its own fixed figures — nothing is asked of
   * any add-on.
   */
  const [{ demoSuppliesPort, seedDemoSupplies, DEMO_SUPPLIES_VISIT }, { setSuppliesPort }, { setConnectedAddOns }] = await Promise.all([import("./demo/supplies.ts"), import("./state/supplies.ts"), import("./state/features.ts")]);
  const jab = db.rows.appointments.find((visit) => visit.ref === DEMO_SUPPLIES_VISIT);
  const nurse = jab === undefined ? undefined : db.rows.clinicians.find((clinician) => clinician.id === jab.clinician_id);
  if (jab !== undefined) seedDemoSupplies(db, { id: jab.id, seenAt: jab.seen_at, by: nurse?.name ?? DEMO_DESK.name });
  setSuppliesPort(demoSuppliesPort(db));
  // What a practice that takes payments would hold this morning: a visit paid ahead, and one owed back.
  const { seedDemoPayments } = await import("./demo/payments.ts");
  seedDemoPayments(db);
  // And Forms & surveys, which keeps the patients' reviews (plan 91): the desk's Reviews reads the demo's own sample
  // reviews (`demo/reviews.ts`), and the practice may turn its review requests on in Desk settings.
  setConnectedAddOns({ inventory: { version: "", settings: {} }, forms: { version: "", settings: {} } });
  useDesk.setState({
    me: {
      name: DEMO_DESK.name,
      email: DEMO_DESK.email,
      role: "manager",
      roleName: DEMO_DESK.roleName,
      access: null,
    },
  });
  useUi.setState({ persona: "patient", view: "find", theme: systemTheme() });
  /*
   * The demo on its own (no card around it) opens where its address says:
   * `?persona=clinic&view=waiting&theme=dark&lang=ar-EG`. It is how a
   * screenshot, a test or a reviewer reaches one screen directly.
   */
  const asked = new URLSearchParams(window.location.search);
  const persona = asked.get("persona");
  if (persona === "patient" || persona === "clinic") useUi.setState({ persona, view: persona === "patient" ? "find" : "daysheet" });
  const view = asked.get("view");
  if (view !== null && view !== "") useUi.setState({ view: view as never });
  // One of the practice's legal pages: `?view=legal&page=privacy`.
  const legalPage = asked.get("page");
  if (view === "legal") useUi.setState({ legalPage: legalPage === "terms" || legalPage === "privacy" ? legalPage : "legal-notice" });
  const theme = asked.get("theme");
  if (theme === "light" || theme === "dark") useUi.setState({ theme });
  const lang = asked.get("lang");
  if (lang !== null) setHostLocale(lang);
  // The practice's words in the page's language, before anything reads them.
  relabel(initialLocale());
  await Promise.all([loadDesk(), loadCatalogue()]);
  // The demo's database announces its changes as the live stream would: a
  // booking made on the patients' side is on the day sheet when you switch.
  const { applyFrame } = await import("./state/live.ts");
  db.subscribe((table, change) => applyFrame({ table, kind: change.kind, id: change.id }));
  await wireAddOns();

  const { startDemoBridge } = await import("./demoBridge.ts");
  startDemoBridge({ db, clock, relabel });
  // The demo's own handles, for a run with no card around it (`e2e/visual/`): the card's moves, the stores, the words.
  {
    const [{ demoHandles }, { t }, { usePatients }, { useFlow }] = await Promise.all([
      import("./demoBridge.ts"),
      import("./i18n/ambient.ts"),
      import("./state/patients.ts"),
      import("./screens/patient/flow.ts"),
    ]);
    const { demoReviews } = await import("./demo/reviews.ts");
    (window as unknown as { __clinic: unknown }).__clinic = { card: demoHandles({ db, clock, relabel }), t, ui: useUi, patients: usePatients, flow: useFlow, db, reviews: demoReviews(db) };
  }
  // The words people changed in Adminium for the language the page opens in, before the first frame (none asked
  // when the config names no folder).
  await preloadChangedWords();
  const { default: App } = await import("./app/App.tsx");
  render(App);
}

/**
 * The add-ons this build carries, registered once (their days suggest closures
 * on Hours & closures) — and, in a desk Adminium serves, the ones it says are
 * connected to this app switched on with the values it keeps for them.
 */
async function wireAddOns(connected: import("./data/connectedAddOns.ts").ConnectedAddOns = {}): Promise<void> {
  const [{ demoAddOns }, { useAddOns }] = await Promise.all([import("./add-ons/registry.ts"), import("./state/addOns.ts")]);
  useAddOns.getState().registerAddOns(demoAddOns());
  useAddOns.getState().connectFromServer(connected);
}

/**
 * URL ⇄ screen and the dashboard bridge (hosted builds only): a reload of
 * `/apps/clinic/staff/waiting` opens the waiting room, the dashboard's address
 * bar follows the desk, and its theme and language reach the desk.
 */
async function wireHost(side: "staff" | "customer"): Promise<void> {
  if (!HOSTED) return;
  const [{ attachUrlSync }, { connectToHost }, { SURFACE_NAV, APP_KEY }, { go }] = await Promise.all([
    import("@adminiumjs/app-kit/url"),
    import("@adminiumjs/app-kit/embed"),
    import("./surface-nav.ts"),
    import("./state/ui.ts"),
  ]);
  let bridge: { navigated: (path: string) => void } | null = null;
  const sync = attachUrlSync({
    nav: SURFACE_NAV,
    side,
    bakedBase: import.meta.env.BASE_URL,
    go: (view) => go(view),
    current: () => useUi.getState().view,
    onPath: (path) => bridge?.navigated(path),
  });
  bridge = await connectToHost(APP_KEY, side, sync.path(), {
    onTheme: (theme) => useUi.setState({ theme: theme === "dark" ? "dark" : "light" }),
    onLocale: setHostLocale,
    onPath: (path) => sync.applyPath(path),
  });
  useUi.subscribe(sync.reflect);
}

/** The real clock ticks on screen every 30 seconds: waits, "hasn't arrived", the now line. */
function startTicking(): void {
  setInterval(() => {
    import("./lib/clock.ts").then(({ clockJumped }) => clockJumped()).catch(() => undefined);
  }, 30_000);
}

async function boot(): Promise<void> {
  if (SURFACE_SIDE === "customer") {
    await bootPatients();
    return;
  }
  if (DEMO) {
    await bootDemo();
    return;
  }
  if (HOSTED && SURFACE_SIDE === "staff") {
    await bootDesk();
    return;
  }
  // A developer's mistake, not an operator's: said once, in English.
  showStartupFailure(
    {
      text: "The desk saves as the person signed in to Adminium, so it runs only inside Adminium. Build it with `npm run build:surface` and open it from the Clinic section.",
    },
    "NO_BACKEND",
  );
}

void boot();
