/**
 * The practice's prices, and what patients pay online, are in the currency of its settings; Adminium itself, and every
 * e-mail a patient gets, say Adminium's own. Where the two differ nobody can tell from here which one is right: the desk
 * asks, and until someone has said it, nothing is paid online (`publicPatients.ts` holds the patients' pages to the same).
 */
import type { SessionTransport } from "@adminiumjs/app-kit/staff";
import { create } from "zustand";

export interface Currencies {
  /** Adminium's own, for the database this practice is in; null where none is set. */
  adminium: string | null;
  /** Whether this person may change Adminium's own. */
  mayChange: boolean;
  setAdminium: (code: string) => Promise<void>;
  /** The one this desk has worked in since it started; null while two are set, undefined where nothing has been settled (the demo). */
  runsIn: string | null | undefined;
}

export const useCurrencies = create<Currencies>(() => ({ adminium: null, mayChange: false, runsIn: undefined, setAdminium: () => Promise.reject(new Error("no Adminium to set")) }));

/** A currency as Adminium reads what somebody typed: " gbp" is GBP. */
export const codeOf = (typed: string | null | undefined): string | null => (typed ?? "").trim().toUpperCase() || null;
/** Whether it is a currency's code: the settings take any three letters, and "£" too. */
export const isCode = (code: string): boolean => /^[A-Z]{3}$/.test(code);

/** Whether the two name different currencies. Where Adminium has none, the settings' is the only one. */
export const differ = (adminium: string | null | undefined, settings: string | null | undefined): boolean => codeOf(adminium) !== null && codeOf(settings) !== null && codeOf(adminium) !== codeOf(settings);

/**
 * Whether a patient would be asked to pay in the currency this desk works in: not while two are set, and not once the
 * settings name another than when it started. Until then no pay link is drawn or mailed.
 */
export const paysInOne = (settings: string | null | undefined): boolean => {
  const { runsIn } = useCurrencies.getState();
  return runsIn === undefined || (runsIn !== null && runsIn === codeOf(settings));
};

/** One currency in both places. Adminium's own first: only some may change it, and the settings alone would leave the two apart. */
export async function chooseCurrency(code: string, save: (code: string) => Promise<void>): Promise<void> {
  const { adminium, setAdminium } = useCurrencies.getState();
  if (adminium !== code) await setAdminium(code);
  await save(code);
}

/** What the desk settles the two with: what it read as it started, and the person's own session. */
export interface AtStart {
  adminium: string | null;
  settings: string | null;
  /** How many kinds of visit there are: each has a price somebody typed. */
  prices: number;
  /** Whether this person may change the practice's settings. */
  may: boolean;
  save: (code: string) => Promise<void>;
  transport: Pick<SessionTransport, "connection" | "get" | "mutate">;
}

/**
 * As the desk starts: the practice's one currency, or null while two are set and somebody has to choose. Before a single
 * price is typed, the settings' "USD" is only the default a new practice starts with: Adminium's own is taken.
 */
export async function settleCurrency(start: AtStart): Promise<string | null> {
  const runsIn = await settled(start);
  useCurrencies.setState({ runsIn });
  return runsIn;
}
async function settled({ adminium, settings, prices, may, save, transport }: AtStart): Promise<string | null> {
  if (!differ(adminium, settings)) return codeOf(settings) ?? codeOf(adminium);
  const own = codeOf(adminium)!;
  if (may && prices === 0 && settings === "USD") {
    try {
      await save(own);
      return own;
    } catch {
      // Not saved: the two still differ, and the desk says so.
    }
  }
  const at = `/api/v1/connections/${encodeURIComponent(await transport.connection())}`;
  // Only who may change a database's settings is let read them.
  const mayChange = await transport.get(at).then(() => true, () => false);
  useCurrencies.setState({ adminium: own, mayChange, setAdminium: async (code) => void (await transport.mutate(at, "PATCH", { currency: code })) });
  return null;
}
