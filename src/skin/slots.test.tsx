import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { I18nProvider } from "../i18n/index.tsx";
import { SURFACE_NAV } from "../surface-nav.ts";
import { FOOTER_LINKS } from "./build.ts";
import { HOSTS, REQUIRED_HOSTS, RULES_SLOTS, SLOT_HOSTS, SLOT_PROPS } from "./props.ts";
import { ROUTES, hrefOf, routeOf, viewOf } from "./routes.ts";
import { Slot } from "./slot.tsx";

const BRAND = { name: "Rowan Health", mark: "RH", logo: null, tagline: null };
const draw = (node: React.ReactNode) => renderToStaticMarkup(<I18nProvider>{node}</I18nProvider>);

describe("the patient side's slots", () => {
  it("are the frame only (tier B): the announcement, the header and the footer", () => {
    expect(Object.keys(SLOT_PROPS).sort()).toEqual(["announcement", "footer", "header"]);
    expect([...RULES_SLOTS].sort()).toEqual(["footer", "header"]);
    for (const hosts of Object.values(SLOT_HOSTS)) for (const h of hosts) expect(HOSTS).toContain(h);
  });

  it("draw the practice's own header with the page's nav and theme switch, inside a box-less wrapper", () => {
    const html = draw(<Slot id="header" props={{ brand: BRAND }} />);
    expect(html).toMatch(/^<[a-z]+ class="rh-slot-in" data-slot="header"/);
    expect(html).toContain('aria-label="Main"');
    expect(html).toContain('aria-label="Switch to dark"');
    expect(html).toContain("Rowan Health · Book");
    for (const need of REQUIRED_HOSTS.header ?? []) expect(need.length).toBeGreaterThan(0);
  });

  it("draw the footer's © line, or the owner's own lines in its place", () => {
    const links = FOOTER_LINKS.map((l) => ({ to: l.to, label: l.key }));
    const plain = draw(<Slot id="footer" props={{ brand: BRAND, line: "© 2026 Rowan Health", lines: [], links, legal: [] }} />);
    expect(plain).toContain("© 2026 Rowan Health");
    const own = draw(<Slot id="footer" props={{ brand: BRAND, line: null, lines: ["12 Rowan Walk", "0117 496 0142"], links, legal: [] }} />);
    expect(own).not.toContain("©");
    expect(own).toContain("12 Rowan Walk");
  });

  it("draw the owner's line with a link to one of the page's routes, or a checked address", () => {
    const html = draw(<Slot id="announcement" props={{ text: "Closed on Friday.", link: { label: "Find us", to: "findus" } }} />);
    expect(html).toContain('role="region"');
    expect(html).toContain('href="find-us"');
    const out = draw(<Slot id="announcement" props={{ text: "News.", link: { label: "Read", to: "https://example.com/news" } }} />);
    expect(out).toContain('rel="noopener noreferrer"');
  });
});

describe("the patient side's routes (N3: from the router)", () => {
  it("are the router's customer entries, the earlier-time list among them, and the legal pages", () => {
    // A review e-mail's page is opened by its link only: no look links to it (plan 91).
    const customer = SURFACE_NAV.filter((e) => e.side === "customer" && e.id !== "review");
    expect(ROUTES.slice(0, customer.length)).toEqual(customer.map((e) => e.id));
    expect(ROUTES).not.toContain("review");
    expect(hrefOf("sooner")).toBe("earlier-times");
    // The practice's published reviews: a route a look may link to, at `reviews`, drawn by its own view.
    expect([hrefOf("practice-reviews"), viewOf("practice-reviews")]).toEqual(["reviews", "practicereviews"]);
    expect(viewOf("sooner")).toBe("sooner");
    expect([...ROUTES].slice(-3)).toEqual(["legal-notice", "privacy", "terms"]);
  });
  it("follow nowhere for anything else", () => {
    expect(routeOf("javascript:alert(1)")).toBeNull();
    expect(routeOf("daysheet")).toBeNull();
    expect(routeOf("prices")).not.toBeNull();
  });
  it("give every footer link a route the router has", () => {
    for (const l of FOOTER_LINKS) expect(viewOf(l.to), l.to).not.toBeNull();
  });
});
