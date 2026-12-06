/**
 * The page's own controls a look may place in its frame (a host): the main
 * nav (Book, Clinicians, My visits, Find us) and the theme switch. A look
 * places them; it never draws its own, so their names, their current marks
 * and their keyboard paths stay the page's.
 */
import { HOST_OFF } from "@adminiumjs/skin-kit/react";
import { Moon, Sun } from "lucide-react";
import type { ReactNode } from "react";

import type { PatientView } from "../data/types.ts";
import type { MessageKey } from "../i18n/messages/index.ts";
import { useI18n } from "../i18n/index.tsx";
import { useNarrow } from "../screens/patient/parts.tsx";
import { go, useUi } from "../state/ui.ts";
import type { HostId } from "./props.ts";

export const NAV: { view: PatientView; key: MessageKey }[] = [
  { view: "find", key: "nav.book" },
  { view: "team", key: "nav.team" },
  { view: "visits", key: "nav.visits" },
  { view: "findus", key: "nav.findus" },
];

/** Whether a nav entry is the current page (booking's later steps count as Book). */
export const navOn = (current: string, v: PatientView): boolean => current === v || (v === "find" && (current === "details" || current === "confirm"));

function NavHost() {
  const { t } = useI18n();
  const view = useUi((s) => s.view);
  const narrow = useNarrow();
  return (
    <nav
      aria-label={t("pShell.nav")}
      className="rh-hide"
      style={
        narrow
          ? { order: 3, flex: "1 1 100%", display: "flex", alignItems: "center", gap: 2, overflowX: "auto", paddingBlockStart: 4 }
          : { marginInlineStart: "auto", display: "flex", alignItems: "center", gap: 2 }
      }
    >
      {NAV.map((n) => {
        const on = navOn(view, n.view);
        return (
          <button
            key={n.view}
            type="button"
            className="rh-nav"
            onClick={() => go(n.view)}
            aria-current={on ? "page" : undefined}
            style={{
              height: 33,
              paddingInline: 12,
              borderRadius: "calc(var(--radius-control) - 2px)",
              border: "none",
              cursor: "pointer",
              whiteSpace: "nowrap",
              flexShrink: 0,
              fontSize: "var(--text-sm)",
              fontWeight: on ? "var(--weight-heavy)" : "var(--weight-bold)",
              background: on ? "var(--accent-soft)" : "transparent",
              color: on ? "var(--accent)" : "var(--fg-muted)",
            }}
          >
            {t(n.key)}
          </button>
        );
      })}
    </nav>
  );
}

function ThemeHost() {
  const { t } = useI18n();
  const dark = useUi((s) => s.theme === "dark");
  const narrow = useNarrow();
  return (
    <span style={narrow ? { marginInlineStart: "auto" } : undefined}>
      <button
        type="button"
        className="rh-gi"
        onClick={() => useUi.setState({ theme: dark ? "light" : "dark" })}
        aria-label={dark ? t("pShell.light") : t("pShell.dark")}
        title={dark ? t("pShell.light") : t("pShell.dark")}
        style={{ width: 33, height: 33, flexShrink: 0, borderRadius: "calc(var(--radius-control) - 2px)", border: "1px solid var(--border-control)", background: "var(--surface)", color: "var(--fg-muted)", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer" }}
      >
        {dark ? <Sun size={15} aria-hidden="true" /> : <Moon size={15} aria-hidden="true" />}
      </button>
    </span>
  );
}

export const HOST_DRAWERS: { readonly [K in HostId]: () => ReactNode | typeof HOST_OFF } = {
  nav: () => <NavHost />,
  theme: () => <ThemeHost />,
};

export function Host({ id }: { id: HostId }): ReactNode {
  const drawn = HOST_DRAWERS[id]();
  return drawn === HOST_OFF ? null : drawn;
}
