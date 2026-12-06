/**
 * The patients' pages behind their surface's gate (`../../app/gate.ts`): closed (the owner switched this address
 * off), or for invited patients only (this practice keeps no patient accounts to sign in with). The practice's name
 * and phone, read on every surface; the legal band stays under it.
 */
import { useGate } from "../../app/gate.ts";
import { useI18n } from "../../i18n/index.tsx";
import { PageHead, useCatalogue, WithPhone } from "./parts.tsx";

export default function Gated() {
  const { t } = useI18n();
  const gate = useGate();
  const settings = useCatalogue()?.settings ?? null;
  const practice = settings?.practice_name ?? "";
  const closed = gate === "closed";
  return (
    <div className="rh-screen" data-screen="Gated" data-gate={gate ?? ""} style={{ display: "flex", flexDirection: "column", gap: 14, maxWidth: 560, paddingBlock: "clamp(20px,6vw,60px)" }}>
      <PageHead title={closed ? t("gate.closedTitle") : t("gate.invitedTitle")} />
      <p style={{ margin: 0, fontSize: "calc(var(--text-md) + 0.5px)", fontWeight: "var(--weight-medium)", lineHeight: 1.65, color: "var(--fg-muted)" }}>
        {settings?.phone ? <WithPhone text={t("gate.callUs", { practice, phone: "{phone}" })} phone={settings.phone} /> : t("gate.contactUs", { practice })}
      </p>
    </div>
  );
}
