import { BUTTON_WORDS } from "@adminiumjs/legal-kit";
import { contractLabelProblem } from "@adminiumjs/skin-kit";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { I18nProvider } from "../../i18n/index.tsx";
import { LOCALE_TAGS } from "../../i18n/locales.ts";
import { BookButton, bookWords } from "./law.tsx";

describe("the press that books a visit with a fee", () => {
  it("says the kit's locked words in every language, never a figure", () => {
    for (const tag of LOCALE_TAGS) {
      const words = bookWords(tag);
      expect(words, tag).toBe(BUTTON_WORDS[tag].book);
      expect(contractLabelProblem(words), tag).toBeNull();
      expect(words, tag).not.toMatch(/\d/);
    }
    expect(bookWords("de-DE")).toBe("Zahlungspflichtig buchen");
    expect(bookWords("en-US")).toBe("Book and pay");
  });

  it("is the kit's contract button, never natively disabled: aria-disabled with its reason while the form is not ready", () => {
    const off = renderToStaticMarkup(
      <I18nProvider>
        <BookButton payNow ready={false} busy={false} onClick={() => undefined} reasonId="why" />
      </I18nProvider>,
    );
    expect(off).toMatch(/class="[^"]*\bkit-contract\b[^"]*\brh-book\b[^"]*\bis-off\b/);
    expect(off).toContain("data-kit-contract");
    expect(off).toContain('aria-disabled="true"');
    expect(off).toContain('aria-describedby="why"');
    expect(off).not.toMatch(/\sdisabled(=|\s|>)/);
    const on = renderToStaticMarkup(
      <I18nProvider>
        <BookButton payNow={false} ready busy={false} onClick={() => undefined} />
      </I18nProvider>,
    );
    expect(on).not.toContain("is-off");
    expect(on).not.toContain("aria-disabled");
  });
});
