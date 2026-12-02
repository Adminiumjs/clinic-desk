/**
 * The booking button's words. A booking with a fee obliges the patient to pay
 * (online now or at the desk on the day: paying later still counts), so in
 * German its button must read the law's words, § 312j(3) BGB; without them no
 * contract is formed. A visit with no fee keeps its plain words. In no
 * language does the button carry the amount: the fee stands in the rail above.
 */
import { describe, expect, it } from "vitest";

import { LOCALE_TAGS } from "../../i18n/locales.ts";
import { MESSAGES } from "../../i18n/messages/index.ts";
import { bookButtonKey } from "./logic.ts";

describe("the booking button's words", () => {
  it("books a visit with a fee in the law's words, a free one plainly", () => {
    expect(bookButtonKey(45)).toBe("details.bookFee");
    expect(bookButtonKey(0.5)).toBe("details.bookFee");
    expect(bookButtonKey(0)).toBe("details.book");
    expect(MESSAGES["de-DE"]["details.bookFee"]).toBe("Zahlungspflichtig buchen");
    expect(MESSAGES["en-US"]["details.bookFee"]).toBe("Book and pay");
    expect(MESSAGES["de-DE"]["details.book"]).toBe("Diese Zeit buchen");
  });

  it("is written in every language and never carries an amount", () => {
    for (const tag of LOCALE_TAGS) {
      const words = MESSAGES[tag]["details.bookFee"];
      expect(words, tag).toBeTruthy();
      expect(words, tag).not.toMatch(/\{|\d/);
    }
  });

  it("gives the privacy line at the visit's reason in every language, with its link in place", () => {
    for (const tag of LOCALE_TAGS) {
      expect(MESSAGES[tag]["details.privacy"], tag).toContain("{link}");
      expect(MESSAGES[tag]["details.privacyLink"], tag).toBeTruthy();
      expect(MESSAGES[tag]["details.privacyNoLink"], tag).not.toContain("{");
    }
  });
});
