// @vitest-environment happy-dom
/** The desk's band while two currencies are set: who may choose, what they may choose, and what is saved where. */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { I18nProvider } from "../i18n/index.tsx";
import { paysInOne, settleCurrency, useCurrencies, type AtStart } from "../state/currency.ts";
import { useDesk } from "../state/desk.ts";
import { useDeskPay } from "../state/deskPay.ts";
import { setSink } from "../state/writes.ts";
import { TwoCurrencies } from "./TwoCurrencies.tsx";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let host: HTMLDivElement;
let did: string[] = [];
const access = (settings: string[]) => ({ me: { ...useDesk.getState().me, access: { roles: [], tables: { settings } } as never } });
const draw = async () => {
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  await act(async () => root!.render(<I18nProvider><TwoCurrencies again={() => did.push("again")} /></I18nProvider>));
};
const buttons = () => [...host.querySelectorAll("button")];

beforeEach(() => {
  did = [];
  useDesk.setState({ settings: { id: 1, currency: "USD" } as never, ...access(["read", "update"]) });
  useCurrencies.setState({ adminium: "GBP", mayChange: true, runsIn: undefined, setAdminium: async (code) => void did.push(`adminium ${code}`) });
  setSink({ update: async (table: string, _id: unknown, values: { currency?: string }) => (did.push(`${table} ${String(values.currency)}`), { id: 1, ...values }) } as never);
});
afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  document.body.innerHTML = "";
  useDeskPay.setState({ on: false });
});

describe("two currencies at the desk", () => {
  it("are said to a manager, who takes Adminium's: only the settings are saved, and the desk starts again", async () => {
    await draw();
    expect(host.querySelector("[role=alert]")!.textContent).toContain("Your prices are in US Dollar (USD), but Adminium and the e-mails patients get say British Pound (GBP).");
    expect(host.textContent).not.toContain("cannot pay online");
    expect(buttons().map((b) => b.textContent)).toEqual(["British Pound (GBP)", "US Dollar (USD)"]);
    await act(async () => buttons()[0]!.click());
    expect(did).toEqual(["settings GBP", "again"]);
  });
  it("or the settings' own: Adminium's is changed first", async () => {
    await draw();
    await act(async () => buttons()[1]!.click());
    expect(did).toEqual(["adminium USD", "settings USD", "again"]);
  });
  it("where Adminium refuses, nothing else is saved and the desk stays", async () => {
    useCurrencies.setState({ setAdminium: () => Promise.reject(new Error("no")) });
    await draw();
    await act(async () => buttons()[1]!.click());
    expect(did).toEqual([]);
    expect(buttons()).toHaveLength(2);
  });
  it("offer only Adminium's to a manager who may not change Adminium, and nothing to press to anybody else", async () => {
    useCurrencies.setState({ mayChange: false });
    await draw();
    expect(buttons().map((b) => b.textContent)).toEqual(["British Pound (GBP)"]);
    expect(host.textContent).toContain("If it is US Dollar (USD), whoever looks after your Adminium has to set it there.");
    await act(async () => useDesk.setState(access(["read"])));
    expect(buttons()).toHaveLength(0);
    expect(host.textContent).toContain("A practice manager can choose the right one here.");
  });
  it("are read as Adminium reads them, and what is no currency can only be replaced", async () => {
    useDesk.setState({ settings: { id: 1, currency: " gbp " } as never });
    await draw();
    expect(host.textContent).toBe("");
    for (const typed of ["£", "GB"]) {
      await act(async () => useDesk.setState({ settings: { id: 1, currency: typed } as never }));
      expect(host.textContent).toContain(`Your prices are in ${typed}, but`);
      expect(host.textContent).not.toContain("has to set it there");
      expect(buttons().map((b) => b.textContent)).toEqual(["British Pound (GBP)"]);
    }
  });
  it("say that patients cannot pay online, where the practice takes payments; and nothing where the two are one or Adminium has none", async () => {
    useDeskPay.setState({ on: true });
    await draw();
    expect(host.textContent).toContain("Patients cannot pay online until one is chosen.");
    await act(async () => useCurrencies.setState({ adminium: null }));
    expect(host.textContent).toBe("");
    await act(async () => useCurrencies.setState({ adminium: "USD" }));
    expect(host.textContent).toBe("");
  });
});

describe("the desk as it starts", () => {
  const start = (over: Partial<AtStart> = {}) => settleCurrency({ adminium: "GBP", settings: "USD", prices: 0, may: true, save: async (code) => void did.push(`settings ${code}`), transport: { connection: async () => "c 1", get: async (path: string) => (did.push(path), {}) as never, mutate: async () => ({}) as never }, ...over });
  it("takes Adminium's only for a manager, before a price is typed, over the default alone, and where it could be saved", async () => {
    expect([await start(), did]).toEqual(["GBP", ["settings GBP"]]);
    did = [];
    expect([await start({ prices: 1 }), await start({ may: false }), await start({ settings: "EUR" }), await start({ save: () => Promise.reject(new Error("no")) })]).toEqual([null, null, null, null]);
    expect(did).toEqual(Array(4).fill("/api/v1/connections/c%201"));
  });
  it("leaves one currency as it is, and the settings' where Adminium has none", async () => {
    expect([await start({ settings: "GBP" }), await start({ adminium: null }), await start({ settings: "" }), did]).toEqual(["GBP", "USD", "GBP", []]);
  });
  it("draws and mails a pay link only while the settings name what it started in", async () => {
    expect(paysInOne("USD")).toBe(true);
    await start({ settings: "GBP" });
    expect([paysInOne("GBP"), paysInOne(" gbp "), paysInOne("USD"), paysInOne(null)]).toEqual([true, true, false, false]);
    await start({ prices: 1 });
    expect([paysInOne("GBP"), paysInOne("USD")]).toEqual([false, false]);
  });
  it("knows who may change Adminium by whether it lets them read its settings", async () => {
    await start({ prices: 1, transport: { connection: async () => "c", get: () => Promise.reject(new Error("403")), mutate: async () => ({}) as never } });
    expect(useCurrencies.getState().mayChange).toBe(false);
  });
});
