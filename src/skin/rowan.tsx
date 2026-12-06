/**
 * THE PRACTICE'S OWN LOOK OF ITS FRAME: the announcement, the header and the
 * footer as Clinic Desk has always drawn them, now from their slot's props.
 * Every value is a token, so a token look (a built-in skin, the owner's
 * theme) restyles these drawings without redrawing them.
 */
import type { ComponentType, CSSProperties, ReactNode } from "react";

import { go, useUi } from "../state/ui.ts";
import { SURFACE_NAV } from "../surface-nav.ts";
import type { SlotId, SlotProps, Target } from "./props.ts";
import { Host } from "./hosts.tsx";
import { follow, hrefOf, type RouteId } from "./routes.ts";

export const brandTile: CSSProperties = {
  width: 29,
  height: 29,
  flexShrink: 0,
  borderRadius: "calc(var(--radius-control) - 3px)",
  background: "var(--accent)",
  color: "var(--accent-fg)",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  fontSize: "calc(var(--text-2xs) + 0.5px)",
  fontWeight: "var(--weight-heavy)",
  letterSpacing: "-.02em",
};

const NAME: CSSProperties = { fontSize: "calc(var(--text-base) + 0.5px)", fontWeight: "var(--weight-heavy)", letterSpacing: "-.035em", color: "var(--fg)", whiteSpace: "nowrap" };

export function BrandMark({ mark, name, logo, tagline }: { mark: string; name: string; logo?: SlotProps["header"]["brand"]["logo"]; tagline?: string | null }): ReactNode {
  return (
    <>
      {logo === undefined || logo === null ? (
        <span aria-hidden="true" style={brandTile}>
          {mark.slice(0, 3)}
        </span>
      ) : (
        <img src={logo.url} alt="" style={{ ...brandTile, background: "transparent", objectFit: "contain" }} />
      )}
      {tagline === undefined || tagline === null ? (
        <span style={NAME}>{name}</span>
      ) : (
        <span style={{ display: "flex", flexDirection: "column", minWidth: 0 }}>
          <span style={NAME}>{name}</span>
          <span style={{ fontSize: "var(--text-2xs)", fontWeight: "var(--weight-semibold)", color: "var(--fg-subtle)", whiteSpace: "nowrap" }}>{tagline}</span>
        </span>
      )}
    </>
  );
}

/** A link the owner typed: a route of the page's, or a checked `https:` / `mailto:` address. */
export function TargetLink({ link, style }: { link: Target; style: CSSProperties }): ReactNode {
  if (/^(https|mailto):/i.test(link.to)) {
    return (
      <a href={link.to} style={style} {...(link.to.toLowerCase().startsWith("https:") ? { rel: "noopener noreferrer" } : {})}>
        {link.label}
      </a>
    );
  }
  return (
    <a
      href={hrefOf(link.to as RouteId)}
      style={style}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
        e.preventDefault();
        follow(link.to);
      }}
    >
      {link.label}
    </a>
  );
}

function Announcement({ text, link, t }: SlotProps["announcement"]): ReactNode {
  return (
    <div role="region" aria-label={t.label} style={{ background: "var(--accent)", color: "var(--accent-fg)" }}>
      <p style={{ width: "100%", maxWidth: 980, margin: "0 auto", padding: "8px clamp(16px,3vw,26px)", fontSize: "calc(var(--text-xs) + 0.5px)", fontWeight: "var(--weight-bold)", lineHeight: 1.5, textAlign: "center" }}>
        <span>{text}</span>
        {link === null ? null : (
          <>
            {" "}
            <TargetLink link={link} style={{ color: "inherit", fontWeight: "var(--weight-heavy)", textDecoration: "underline", textUnderlineOffset: 2 }} />
          </>
        )}
      </p>
    </div>
  );
}

function Header({ brand, t }: SlotProps["header"]): ReactNode {
  return (
    <header style={{ position: "sticky", insetBlockStart: 0, zIndex: 400, background: "var(--surface)", borderBlockEnd: "1px solid var(--border)" }}>
      <div style={{ width: "100%", maxWidth: 980, marginInline: "auto", padding: "14px clamp(16px,3vw,26px)", display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
        <button
          type="button"
          className="rh-nav"
          onClick={() => go("find")}
          aria-label={brand.name === "" ? t.home : `${brand.name} · ${t.home}`}
          style={{ display: "flex", alignItems: "center", gap: 9, border: "none", background: "transparent", cursor: "pointer", padding: "4px 6px", borderRadius: "calc(var(--radius-control) - 2px)", marginInlineStart: -6, flexShrink: 0 }}
        >
          <BrandMark mark={brand.mark} name={brand.name} logo={brand.logo} tagline={brand.tagline} />
        </button>
        <Host id="nav" />
        <Host id="theme" />
      </div>
    </header>
  );
}

function Footer({ line, lines, links, t }: SlotProps["footer"]): ReactNode {
  return (
    <footer style={{ borderBlockStart: "1px solid var(--border)", background: "var(--surface)" }}>
      <div style={{ width: "100%", maxWidth: 980, marginInline: "auto", padding: "20px clamp(16px,3vw,26px) 26px", display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap", justifyContent: "space-between" }}>
        {lines.length > 0 ? (
          <span style={{ display: "flex", flexDirection: "column", gap: 2, fontSize: "calc(var(--text-xs) + 0.5px)", fontWeight: "var(--weight-semibold)", color: "var(--fg-subtle)" }}>
            {lines.map((l, i) => (
              <span key={i}>{l}</span>
            ))}
          </span>
        ) : (
          <span style={{ fontSize: "calc(var(--text-xs) + 0.5px)", fontWeight: "var(--weight-semibold)", color: "var(--fg-subtle)" }}>{line}</span>
        )}
        <nav aria-label={t.more} style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
          {links.map((l) => (
            <FooterLink key={l.to} to={l.to} label={l.label} />
          ))}
        </nav>
      </div>
    </footer>
  );
}

/** A footer link, a button as the practice has always drawn it: `aria-current` on the page it names. */
function FooterLink({ to, label }: { to: RouteId; label: string }): ReactNode {
  const current = useCurrentRoute();
  return (
    <button
      type="button"
      className="rh-nav"
      onClick={() => follow(to)}
      aria-current={current === to ? "page" : undefined}
      style={{ border: "none", background: "transparent", color: "var(--accent)", fontSize: "calc(var(--text-xs) + 0.5px)", fontWeight: "var(--weight-heavy)", cursor: "pointer", padding: "2px 0" }}
    >
      {label}
    </button>
  );
}

/** The route id of the screen showing, if it is one. */
function useCurrentRoute(): string | null {
  const view = useUi((s) => s.view);
  return SURFACE_NAV.find((e) => e.side === "customer" && e.view === view)?.id ?? null;
}

export const ROWAN: { readonly [K in SlotId]: ComponentType<SlotProps[K]> } = {
  announcement: Announcement,
  header: Header,
  footer: Footer,
};
