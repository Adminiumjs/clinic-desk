/**
 * The desk-day words (the day sheet, the waiting room, the week, a visit's
 * panel, moving and cancelling, the desk's frame), checked the way a
 * translator's slip would show on a screen: every language names the same
 * placeholders as English, a plural has exactly one variant per plural
 * category of its language (as `Intl` names them, what Adminium checks a `|`
 * word against), and no string says anything the release sweep refuses — in
 * English or in the language's own words.
 */
import { describe, expect, it } from "vitest";

import { IDEA_IN_LANGUAGE, OTHER_LANGUAGES, SUBSTRING_BANNED, type OtherLanguage } from "../testing/kit/lexicon.ts";
import { pluralOrder } from "./index.tsx";
import { MESSAGES } from "./messages/index.ts";

/** The desk-day screens, by the first part of their keys. */
const SCREENS = ["cancel", "daysheet", "deskDenied", "deskNotFound", "move", "panel", "shell", "waiting", "week"];
const ofDeskDay = (key: string): boolean => SCREENS.includes(key.split(".")[0]!);

const placeholders = (text: string): string[] => [...new Set(text.match(/\{\w+\}/g) ?? [])].sort();

const english = Object.fromEntries(Object.entries(MESSAGES["en-US"]).filter(([key]) => ofDeskDay(key)));
const all = Object.entries(MESSAGES).map(([tag, bundle]) => [tag, Object.fromEntries(Object.entries(bundle).filter(([key]) => ofDeskDay(key)))] as [string, Record<string, string>]);

it("reads the desk-day words", () => {
  expect(Object.keys(english).length).toBeGreaterThan(90);
});

describe("the desk-day strings", () => {
  it("name the same placeholders as English, in every language", () => {
    const wrong: string[] = [];
    for (const [tag, bundle] of all) {
      for (const [key, en] of Object.entries(english)) {
        // Read over all of a plural's variants: Arabic spells out zero, one and two ("زيارتان"), the rest carry {n}.
        const want = placeholders(en);
        const got = placeholders(bundle[key] ?? "");
        if (JSON.stringify(got) !== JSON.stringify(want)) wrong.push(`${tag} ${key}: ${got.join()} ≠ ${want.join()}`);
      }
    }
    expect(wrong).toEqual([]);
  });

  it("give a plural one variant per plural category of its language", () => {
    const wrong: string[] = [];
    for (const [tag, bundle] of all) {
      for (const [key, text] of Object.entries(bundle)) {
        const variants = text.split("|").length;
        const plural = english[key]!.includes("|");
        if (plural ? variants !== pluralOrder(tag).length : variants !== 1) wrong.push(`${tag} ${key}: ${String(variants)} variants`);
      }
    }
    expect(wrong).toEqual([]);
  });

  it("say nothing the release sweep refuses", () => {
    const hits: string[] = [];
    for (const [tag, bundle] of all) {
      for (const [key, text] of Object.entries(bundle)) {
        for (const word of SUBSTRING_BANNED) if (text.toLowerCase().includes(word)) hits.push(`${tag} ${key}: "${word}"`);
        if ((OTHER_LANGUAGES as readonly string[]).includes(tag)) {
          for (const [idea, patterns] of Object.entries(IDEA_IN_LANGUAGE[tag as OtherLanguage])) {
            for (const pattern of patterns) if (pattern.test(text)) hits.push(`${tag} ${key}: ${idea}`);
          }
        }
      }
    }
    expect(hits).toEqual([]);
  });

  it("are translated, not English copied across", () => {
    const copied: string[] = [];
    // Patterns with no words in them are the same in every language; "min" is the French, Danish and Czech
    // abbreviation for minutes too, and "Menu" the French and Danish word.
    const wordless = (text: string) => !/[A-Za-z]{2,}/.test(text.replace(/\{\w+\}/g, "").replace(/\bmin\b/g, ""));
    for (const [tag, bundle] of all) {
      if (tag === "en-US") continue;
      for (const [key, text] of Object.entries(bundle)) if (text === english[key] && !wordless(text) && key !== "shell.menu") copied.push(`${tag} ${key}`);
    }
    expect(copied).toEqual([]);
  });
});
