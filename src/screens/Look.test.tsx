/**
 * The Look screen's word on the practice's own skin package (plan 86 N14): nothing while none is worn; worn by the
 * practice's own choice, with Admin › Skins linked only for whoever may open it; or chosen by the server's admin for
 * every practice, over the look picked.
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { I18nProvider } from "../i18n/index.tsx";
import { PackageNote } from "./Look.tsx";

const draw = (node: React.ReactNode) => renderToStaticMarkup(<I18nProvider>{node}</I18nProvider>);
const text = (html: string) => html.replace(/<[^>]+>/g, "").replace(/&#x27;|&#39;/g, "'");

describe("the Look screen's skin package note", () => {
  it("says nothing while no package is worn", () => {
    expect(draw(<PackageNote pkg={null} look="clear" studio />)).toBe("");
  });

  it("names a package worn over the look, chosen in Admin › Skins, linked only for whoever may open it", () => {
    const html = draw(<PackageNote pkg={{ name: "Fernlight", server: false }} look="clear" studio={false} />);
    expect(text(html)).toBe("Your own skin package is worn over Clear: Fernlight. Its layout is the package’s; your colours and corners still apply, and its own faces stay. It is chosen in Admin › Skins.");
    expect(html).not.toContain("<a");
    const linked = draw(<PackageNote pkg={{ name: "Fernlight", server: false }} look={null} studio />);
    expect(text(linked)).toContain("worn over the practice’s own look: Fernlight.");
    expect(linked).toContain('href="/studio/add-ons#skins"');
    expect(linked).toContain('target="_blank"');
    expect(linked).toContain('rel="noopener"');
    expect(text(linked)).toContain("Open Admin › Skins");
  });

  it("says when the server's admin chose the package for every practice", () => {
    const html = draw(<PackageNote pkg={{ name: "Fernlight", server: true }} look="editorial" studio={false} />);
    expect(text(html)).toBe("Fernlight was chosen by the server’s admin for every practice, over Editorial. Its layout is the package’s; your colours and corners still apply. Only someone who manages apps in Adminium can change it.");
    expect(html).not.toContain("<a");
    expect(draw(<PackageNote pkg={{ name: "Fernlight", server: true }} look="editorial" studio />)).toContain('href="/studio/add-ons#skins"');
  });
});
