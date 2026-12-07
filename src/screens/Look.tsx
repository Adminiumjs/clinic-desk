/**
 * THE PRACTICE'S LOOK (A4-lite, tier B): how the patients' pages look, set by a manager.
 *
 *   - The brand: the logo (an https address of a picture) and the line under the practice's name.
 *   - The accent, light and dark: typed as #rrggbb. Each is held to AA by the kit (`brand.ts`, over the look picked):
 *     the screen shows the colour that will be drawn, and says when it was moved to read.
 *   - The look: the practice's own, Editorial or Clear (tokens only: colours, faces, corners; Clear's larger words).
 *   - Preview: the patients' pages in a new tab with these values, unsaved ("Preview: not live"); "Make it live" there
 *     saves as Save does. In the website's demo the preview is shown in place.
 *   - The practice's own skin package, when the patients' pages wear one over the look (`data/skinPackage.ts`): its
 *     name, and who chose it (the practice in Studio › Skins, or the server's admin for every practice), with a link
 *     to Studio › Skins for whoever may open it.
 *
 * Only a manager may change it (Adminium refuses anyone else's write, and offers the screen's row only to who may
 * write the settings, `requires`); everyone else reads it as it is.
 */
import { ArrowUpRight, Eye, Save } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { CLINIC_LOOK, heldAccent } from "../app/brand.ts";
import { isLook, LOOKS } from "../app/looks.ts";
import { lookHost, patientsAddress, showPreview, type LookValues } from "../app/lookPreview.ts";
import { Btn, Chip, fieldStyle } from "../components/ui.tsx";
import { STUDIO_SKINS, type SkinPackage } from "../data/skinPackage.ts";
import type { Settings } from "../data/types.ts";
import { useI18n } from "../i18n/index.tsx";
import { saveSettings } from "../state/actions.ts";
import { deskReads, useCan, useDesk } from "../state/desk.ts";
import { go, setPersona, toast } from "../state/ui.ts";
import { DEMO } from "../surface.ts";
import { Screen, ScreenHead, cardStyle } from "./deskwork/parts.tsx";

const LOOK_CHOICES = [
  { id: "rowan", key: "look.own" },
  { id: "editorial", key: "look.editorial" },
  { id: "clear", key: "look.clear" },
] as const;

const valuesOf = (s: Settings): LookValues => ({ logo: s.logo ?? null, tagline: s.tagline ?? null, accent: s.accent ?? null, accent_dark: s.accent_dark ?? null, look: s.look ?? null });
const blank = (v: string): string | null => (v.trim() === "" ? null : v.trim());

function Field({ id, label, hint, children }: { id: string; label: string; hint?: string; children: ReactNode }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <label htmlFor={id} style={{ fontSize: 12.5, fontWeight: 800, color: "var(--fg-muted)" }}>
        {label}
      </label>
      {children}
      {hint === undefined ? null : (
        <p id={`${id}-hint`} style={{ margin: 0, fontSize: 12, fontWeight: 600, color: "var(--fg-muted)" }}>
          {hint}
        </p>
      )}
    </div>
  );
}

const LOOK_NAME_KEY = { rowan: "look.package.own", editorial: "look.editorial", clear: "look.clear" } as const;

/**
 * The skin package worn over the look, said where the look is picked: worn by the practice's own choice (made in Studio
 * › Skins), or chosen by the server's admin for every practice, over the look. The link only for whoever may open
 * Studio's Skins; nothing at all while no package is worn.
 */
export function PackageNote({ pkg, look, studio }: { pkg: SkinPackage | null; look: string | null; studio: boolean }) {
  const { t } = useI18n();
  if (pkg === null) return null;
  const skin = t(LOOK_NAME_KEY[isLook(look) ? look : "rowan"]);
  return (
    <div data-part="look-package" role="note" style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 6, padding: "11px 13px", borderRadius: 12, background: "var(--surface-2)", border: "1px solid var(--border)" }}>
      <p style={{ margin: 0, fontSize: 12.5, fontWeight: 700, color: "var(--fg-muted)" }}>{t(pkg.server ? "look.package.server" : "look.package.worn", { skin, name: pkg.name })}</p>
      {studio && (
        <a className="rh-gi" href={STUDIO_SKINS} target="_blank" rel="noopener" style={{ display: "inline-flex", alignItems: "center", gap: 5, color: "var(--accent)", fontSize: 12.5, fontWeight: 800, textDecoration: "none" }}>
          {t("look.package.open")}
          <ArrowUpRight size={14} aria-hidden="true" />
        </a>
      )}
    </div>
  );
}

export default function Look() {
  const { t } = useI18n();
  const settings = useDesk((s) => s.settings);
  const manager = useCan("settings", "update");
  const [draft, setDraft] = useState<LookValues | null>(null);
  const [saving, setSaving] = useState(false);
  const [pkg, setPkg] = useState<{ pkg: SkinPackage | null; studio: boolean }>({ pkg: null, studio: false });
  useEffect(() => {
    if (settings !== null && draft === null) setDraft(valuesOf(settings));
  }, [settings, draft]);
  // The package the patients' pages wear over the look, and whether this person may open Studio's Skins.
  useEffect(() => {
    let live = true;
    const reads = deskReads();
    void (async () => {
      const worn = (await reads.skinPackage?.()) ?? null;
      const studio = worn !== null && ((await reads.studioSkins?.()) ?? false);
      if (live) setPkg({ pkg: worn, studio });
    })().catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);

  const current = useRef<LookValues | null>(null);
  current.current = draft;
  const save = async (): Promise<boolean> => {
    const values = current.current;
    if (!manager || values === null) return false;
    setSaving(true);
    const outcome = await saveSettings(values as Partial<Omit<Settings, "id">>);
    setSaving(false);
    if (!outcome.ok) toast(t(`refusal.${outcome.reason}`), { icon: "circle-alert", tone: "danger" });
    else toast(t("look.saved"), { icon: "check", tone: "pos" });
    return outcome.ok;
  };
  // The preview tabs this screen opened: answered with the values on screen now, pushed again as they change.
  const host = useMemo(() => (DEMO || typeof window === "undefined" ? null : lookHost(() => current.current ?? valuesOf(settings!), save)), [settings === null]);
  useEffect(() => () => host?.stop(), [host]);
  useEffect(() => host?.push(), [host, draft]);

  if (settings === null || draft === null) return null;
  const set = (patch: Partial<LookValues>) => setDraft({ ...draft, ...patch });
  const held = heldAccent({ accent: draft.accent, accent_dark: draft.accent_dark }, draft.look);
  // With no accent typed, the look's own is drawn.
  const own = (isLook(draft.look) ? LOOKS[draft.look] : CLINIC_LOOK).accent;
  const moved = (typed: string | null, shown: string | undefined) => typed !== null && shown !== undefined && typed.toLowerCase() !== shown.toLowerCase();
  const dirty = JSON.stringify(draft) !== JSON.stringify(valuesOf(settings));

  const preview = () => {
    if (DEMO) {
      // The demo: one page for both sides. The patients' pages, with these values, until "Close preview".
      showPreview({ ...draft }, { makeLive: save, close: () => (setPersona("clinic"), go("look")) });
      setPersona("patient");
      return;
    }
    if (host === null) return;
    // Opened by this page (no `noopener`): the tab asks its opener for the values.
    window.open(`${patientsAddress(window.location.pathname, window.location.origin)}#look-preview=${host.issue()}`, "_blank");
  };

  const swatch = (colour: string | undefined, label: string) => (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 12.5, fontWeight: 700, color: "var(--fg-muted)" }}>
      <span aria-hidden="true" style={{ width: 22, height: 22, borderRadius: 6, border: "1px solid var(--border-strong)", background: colour ?? "transparent" }} />
      {label}
    </span>
  );

  return (
    <Screen name="Look" style={{ maxWidth: 720 }}>
      <ScreenHead kicker={t("nav.look")} title={t("look.title")} lede={t("look.lede")} ledeWidth="56ch" />
      <section aria-label={t("look.title")} style={{ ...cardStyle, display: "flex", flexDirection: "column", gap: 18 }}>
        {!manager && (
          <p role="note" style={{ margin: 0, padding: "11px 13px", borderRadius: 12, background: "var(--surface-2)", border: "1px solid var(--border)", fontSize: 12.5, fontWeight: 700, color: "var(--fg-muted)" }}>
            {t("look.managerOnly")}
          </p>
        )}
        <h2 style={{ margin: 0, fontSize: 14, fontWeight: 800 }}>{t("look.brand")}</h2>
        <Field id="lk-logo" label={t("look.logo")} hint={t("look.logoHint")}>
          <input id="lk-logo" type="url" inputMode="url" disabled={!manager} value={draft.logo ?? ""} onChange={(e) => set({ logo: blank(e.target.value) })} aria-describedby="lk-logo-hint" style={fieldStyle()} />
        </Field>
        <Field id="lk-tagline" label={t("look.tagline")}>
          <input id="lk-tagline" maxLength={60} disabled={!manager} value={draft.tagline ?? ""} onChange={(e) => set({ tagline: blank(e.target.value) })} style={fieldStyle()} />
        </Field>

        <h2 style={{ margin: "6px 0 0", fontSize: 14, fontWeight: 800 }}>{t("look.accentTitle")}</h2>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 14 }}>
          <Field id="lk-accent" label={t("look.accent")} hint={moved(draft.accent, held?.light.accent) ? t("look.moved", { colour: held!.light.accent }) : undefined}>
            <input id="lk-accent" placeholder="#0369a1" disabled={!manager} value={draft.accent ?? ""} onChange={(e) => set({ accent: blank(e.target.value) })} style={fieldStyle(true)} />
            {swatch(held?.light.accent ?? own.light, t("look.drawn"))}
          </Field>
          <Field id="lk-accent-dark" label={t("look.accentDark")} hint={moved(draft.accent_dark ?? draft.accent, held?.dark.accent) ? t("look.moved", { colour: held!.dark.accent }) : undefined}>
            <input id="lk-accent-dark" placeholder="#5fb2e8" disabled={!manager} value={draft.accent_dark ?? ""} onChange={(e) => set({ accent_dark: blank(e.target.value) })} style={fieldStyle(true)} />
            {swatch(held?.dark.accent ?? own.dark, t("look.drawn"))}
          </Field>
        </div>

        <h2 id="lk-look" style={{ margin: "6px 0 0", fontSize: 14, fontWeight: 800 }}>
          {t("look.look")}
        </h2>
        <div role="group" aria-labelledby="lk-look" style={{ display: "flex", gap: 7, flexWrap: "wrap" }}>
          {LOOK_CHOICES.map((c) => (
            <Chip key={c.id} on={(draft.look ?? "rowan") === c.id} disabled={!manager} onClick={() => set({ look: c.id === "rowan" ? null : c.id })}>
              {t(c.key)}
            </Chip>
          ))}
        </div>
        <p style={{ margin: 0, fontSize: 12.5, fontWeight: 600, color: "var(--fg-muted)" }}>{t("look.lookHint")}</p>
        <PackageNote pkg={pkg.pkg} look={draft.look} studio={pkg.studio} />

        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", paddingBlockStart: 6 }}>
          <Btn icon={Save} busy={saving} disabled={!manager || !dirty} onClick={() => void save()}>
            {t("look.save")}
          </Btn>
          <Btn kind="ghost" icon={Eye} onClick={preview}>
            {t("look.preview")}
          </Btn>
        </div>
      </section>
    </Screen>
  );
}
