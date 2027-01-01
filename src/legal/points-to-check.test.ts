/** The points to check: whole in every language, about places there are, in the shape Adminium takes. */
import { describe, expect, it } from "vitest";

import { LOCALE_TAGS, type ShippedTag } from "../i18n/locales.ts";
import { SEEDS, buildManifest } from "../manifest/build.ts";
import { POINTS_TO_CHECK } from "./points-to-check.ts";

const { list, repository } = POINTS_TO_CHECK;
const TEXTS = ["title", "does", "why", "choice"] as const;
const words = import.meta.glob<Record<string, string>>("../../translations/{customer,staff,shared}/en-US.json", { eager: true, import: "default" });
const wordsOf = (part: string) => Object.entries(words).find(([path]) => path.includes(`/${part}/`))?.[1] ?? {};
const manifest = buildManifest() as unknown as {
  points: unknown;
  legal: { kinds: string[] };
  emailTemplates: { key: string }[];
  requiredSchema: { tables: { ref: string; columns: { ref: string; default?: unknown; rules?: { validation?: { max?: number } } }[] }[] };
};
const column = (name: string) => {
  const [table, ref] = name.split(".");
  return manifest.requiredSchema.tables.find((t) => t.ref === table)?.columns.find((c) => c.ref === ref);
};

/** No fright, and no promise: not what it costs to be wrong, nor that somebody checked it or nobody need to. */
const NEVER = /\bpenalt|\bfines?\b|strafe|\bbu(ß|ss)geld|pénalit|\bamende|\bbøde|\bpokut|غرامة|罚款|罰款|(no|without an?) (lawyer|tax advis|accountant)|(keinen|ohne) (Anwalt|Steuerberat)|guarantee that|legally (safe|compliant)|rechtssicher|—/i;

describe("the points to check", () => {
  it("are each named once, with who to ask, and nothing Adminium does not take", () => {
    expect(list.length).toBeGreaterThan(0);
    expect(list.length).toBeLessThanOrEqual(100);
    expect(new Set(list.map((p) => p.key)).size).toBe(list.length);
    for (const p of list) {
      expect(p.key).toMatch(/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/);
      expect(Number.isInteger(p.rev) && p.rev >= 1, p.key).toBe(true);
      expect(["lawyer", "tax"], p.key).toContain(p.ask);
      for (const code of p.countries ?? []) expect(code, p.key).toMatch(/^[A-Z]{2}$/);
      expect(Object.keys(p).filter((k) => !["key", "rev", "ask", "countries", "where", ...TEXTS].includes(k)), p.key).toEqual([]);
    }
  });

  it("are written in the eight languages, within the length Adminium takes, with no fright and no promise", () => {
    for (const p of list) {
      for (const field of TEXTS) {
        expect(Object.keys(p[field]).sort(), `${p.key} ${field}`).toEqual([...LOCALE_TAGS].sort());
        for (const tag of LOCALE_TAGS as readonly ShippedTag[]) {
          const text = p[field][tag];
          const at = `${p.key} ${field} ${tag}`;
          expect(text.trim(), at).toBe(text);
          expect(text.length, at).toBeGreaterThan(0);
          expect(text.length, at).toBeLessThanOrEqual(field === "title" ? 120 : 1000);
          expect(text, at).not.toMatch(NEVER);
          if (tag !== "en-US") expect(text, at).not.toBe(p[field]["en-US"]);
        }
      }
    }
  });

  it("are about a text, words, an e-mail or a setting there is", () => {
    for (const p of list) {
      expect((p.where ?? []).length, p.key).toBeLessThanOrEqual(6);
      for (const where of p.where ?? []) {
        const [kind, name = "", key = ""] = where.split(":");
        if (kind === "legal") expect(manifest.legal.kinds, where).toContain(name);
        else if (kind === "email") expect(manifest.emailTemplates.map((t) => t.key), where).toContain(name);
        else if (kind === "setting") expect(column(name), where).toBeDefined();
        else {
          expect(kind, where).toBe("words");
          expect(Object.keys(wordsOf(name)), where).toContain(key);
        }
      }
    }
  });

  it("are in the manifest, suggested to this app's repository", () => {
    expect(manifest.points).toEqual(POINTS_TO_CHECK);
    expect(repository).toBe("https://github.com/Adminiumjs/clinic-desk");
  });

  it("say what the app does", () => {
    const settings = (ref: string) => column(`settings.${ref}`)!.default;
    const says = (key: string, field: (typeof TEXTS)[number], words: string) => expect(list.find((p) => p.key === key)![field]["en-US"], key).toContain(words);
    const built = buildManifest() as unknown as {
      roles: { key: string; permissions: string[] }[];
      publicAccess: { table: string; claim?: { match?: string[] } }[];
      requiredSchema: { tables: { ref: string; keep?: { law: string } }[] };
    };
    expect(["cancel_hours", "reminders_on", "default_lead_hours", "kiosk_on", "auto_refund", "pay_ahead", "reviews_public"].map(settings)).toEqual([24, true, 24, false, true, true, false]);
    expect(column("patients.remind_email")!.default).toBe(true);
    says("late-cancel", "does", "less than 24 hours");
    says("mails-say", "choice", "24 hours ahead");
    // A new practice asks for reviews; an updated one goes on as it was.
    expect(SEEDS[0]!.rows[0]).toMatchObject({ reviews_on: true });
    // No rate anywhere: a visit has one fee.
    for (const table of ["settings", "visit_types", "appointments", "payments"]) for (const ref of ["tax_rate", "vat_rate", "tax"]) expect(column(`${table}.${ref}`), `${table}.${ref}`).toBeUndefined();
    // Reception, clinicians and managers all see a patient's personal columns, the allergy note among them.
    for (const key of ["reception", "clinician", "manager"]) expect(built.roles.find((r) => r.key === key)!.permissions, key).toContain("table:@patients:read_pii");
    // An erasure leaves a patient, a visit and a payment; a registration is no record the law keeps.
    const kept = Object.fromEntries(built.requiredSchema.tables.map((t) => [t.ref, t.keep?.law]));
    expect([kept["patients"], kept["appointments"], kept["payments"], kept["registrations"]]).toEqual(["health", "health", "tax", undefined]);
    for (const claim of built.publicAccess.flatMap((e) => (e.table === "patients" && e.claim?.match !== undefined ? [e.claim.match] : []))) expect(claim).toEqual(["mobile", "born_on"]);
  });

  it("name what each e-mail says, as it says it", () => {
    const words = (key: string) => JSON.stringify((manifest.emailTemplates as { key: string; locales: Record<string, unknown> }[]).find((t) => t.key === key)!.locales["en-US"]);
    expect(words("clinic-confirmation")).toContain("{{visit_type.name}}");
    expect(words("clinic-confirmation")).toContain("{{clinician.name}}");
    expect(words("clinic-reminder")).toContain("{{clinician.name}}");
    expect(words("clinic-reminder")).not.toContain("visit_type");
  });
});
