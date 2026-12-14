/**
 * One of the practice's legal pages (`legal/<page>`, a rules screen: a skin draws only the header and the footer
 * round it), drawn by the practice and never in a slot (product research, not legal advice):
 *
 *   - the legal notice: the practice's own text, then the business as Adminium serves it, its profession among it
 *     (title and where granted, chamber, where the rules are read);
 *   - the privacy notice: the practice's own block on health data (Art. 9(2)(h) GDPR) first, then its own text;
 *   - the terms: the practice's own text, then "How your contract is made" open.
 *
 * A text is the practice's own small Markdown (legal-kit's `parse`): every part a text node, never markup. A page not
 * written says so; "Back" returns to the screen it was opened from.
 */
import type { Block, Inline } from "@adminiumjs/legal-kit";
import { ArrowLeft } from "lucide-react";
import { Fragment, type CSSProperties, type MouseEvent, type ReactNode } from "react";

import { Btn } from "../../components/ui.tsx";
import type { LegalIdentity } from "../../data/legal.ts";
import type { Day } from "../../data/types.ts";
import { dayLong } from "../../lib/format.ts";
import { useI18n } from "../../i18n/index.tsx";
import { go, openLegal, useUi } from "../../state/ui.ts";
import { surfaceBase } from "@adminiumjs/app-kit/url";
import { blocksOf, bookingSteps, isLegalPage, KIND_OF, legalPath, offered, pageName, type LegalPage as Page } from "./legal.ts";
import { PageHead, useCatalogue } from "./parts.tsx";

/** A path under the patients' mount as an address (a new tab, a copied link); `#` outside a browser. */
export function siteHref(path: string): string {
  if (typeof window === "undefined") return "#";
  return `${surfaceBase(window.location.pathname, import.meta.env.BASE_URL)}${path}`;
}

/** A link to one of the practice's legal pages: its own address, and the page's own navigation on a plain click. */
export function LegalLink({ page, label, current = false, className = "rh-legal-a", style, children }: { page: Page; label: string; current?: boolean; className?: string; style?: CSSProperties; children?: ReactNode }) {
  const onClick = (e: MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    openLegal(page);
  };
  return (
    <a href={siteHref(legalPath(page))} onClick={onClick} className={className} style={style} {...(current ? { "aria-current": "page" as const } : {})}>
      {children ?? label}
    </a>
  );
}

/** A line's words, its links as real links (a web address in a new tab). */
function Words({ parts }: { parts: readonly Inline[] }) {
  return (
    <>
      {parts.map((part, i) =>
        part.kind === "link" ? (
          <a key={i} href={part.href} className="rh-legal-a" {...(/^https?:/.test(part.href) ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
            {part.text}
          </a>
        ) : (
          <Fragment key={i}>{part.text}</Fragment>
        ),
      )}
    </>
  );
}

/** Blocks of the small Markdown, as text: the text's own headings sit one level under the page's title. */
export function LegalBlocks({ blocks }: { blocks: readonly Block[] }) {
  return (
    <div className="rh-legal-text" dir="auto">
      {blocks.map((block, i) => {
        switch (block.kind) {
          case "heading": {
            // "#" and "##" are the text's own parts, one under the page's title (h2); "###" a part of a part (h3).
            const H = `h${String(Math.min(4, 1 + Math.max(1, block.level - 1)))}` as "h2" | "h3" | "h4";
            return <H key={i}>{block.text}</H>;
          }
          case "para":
            return (
              <p key={i}>
                <Words parts={block.text} />
              </p>
            );
          case "list": {
            const L = block.ordered ? "ol" : "ul";
            return (
              <L key={i}>
                {block.items.map((item, j) => (
                  <li key={j}>
                    <Words parts={item} />
                  </li>
                ))}
              </L>
            );
          }
        }
      })}
    </div>
  );
}

/** One line of the business: its label and value. */
function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="rh-legal-row">
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

/** The business the texts name, its profession among it: the practice's own block after the legal notice. */
export function Business({ identity }: { identity: LegalIdentity | null }) {
  const { t } = useI18n();
  if (identity === null) return null;
  const p = identity.profession;
  const lines = [identity.name, identity.address].filter((x): x is string => typeof x === "string" && x.trim() !== "");
  const hasProfession = p !== undefined && [p.title, p.state, p.chamber, p.rulesUrl].some((x) => typeof x === "string" && x.trim() !== "");
  return (
    <>
      <section className="rh-legal-box" aria-labelledby="lg-business" data-legal="business">
        <h2 id="lg-business">{t("legal.business")}</h2>
        {lines.map((line, i) => (
          <p key={i}>{line}</p>
        ))}
        <dl>
          {identity.representative ? <Row label={t("legal.representative")}>{identity.representative}</Row> : null}
          {identity.email ? (
            <Row label={t("legal.email")}>
              <a className="rh-legal-a" href={`mailto:${identity.email}`}>
                {identity.email}
              </a>
            </Row>
          ) : null}
          {identity.phone ? (
            <Row label={t("legal.phone")}>
              <a className="rh-legal-a" href={`tel:${identity.phone.replace(/[^\d+]/g, "")}`}>
                <bdi>{identity.phone}</bdi>
              </a>
            </Row>
          ) : null}
          {identity.vatId ? <Row label={t("legal.vatId")}>{identity.vatId}</Row> : null}
          {identity.register ? <Row label={t("legal.register")}>{identity.register}</Row> : null}
        </dl>
      </section>
      {hasProfession ? (
        <section className="rh-legal-box" aria-labelledby="lg-profession" data-legal="profession">
          <h2 id="lg-profession">{t("legal.profession")}</h2>
          <dl>
            {p.title ? <Row label={t("legal.professionTitle")}>{p.title}</Row> : null}
            {p.state ? <Row label={t("legal.professionState")}>{p.state}</Row> : null}
            {p.chamber ? <Row label={t("legal.professionChamber")}>{p.chamber}</Row> : null}
            {p.rulesUrl ? (
              <Row label={t("legal.professionRules")}>
                <a className="rh-legal-a" href={p.rulesUrl} target="_blank" rel="noopener noreferrer">
                  {t("legal.professionRulesLink")}
                </a>
              </Row>
            ) : null}
          </dl>
        </section>
      ) : null}
    </>
  );
}

/** The practice's block on health data, before its own privacy notice. */
export function HealthData() {
  const { t } = useI18n();
  return (
    <section className="rh-legal-box" aria-labelledby="lg-health" data-legal="health-basis">
      <h2 id="lg-health">{t("legal.healthTitle")}</h2>
      <p>{t("legal.healthBody")}</p>
    </section>
  );
}

/** "How your contract is made", open (the terms page) or folded (before the press that books a visit with a fee). */
export function ContractSteps({ open }: { open: boolean }) {
  const { t } = useI18n();
  const steps = bookingSteps({ name: t("nav.visits"), href: siteHref("my-visits") });
  const body = (
    <>
      <ol className="rh-legal-steps">
        {steps.steps.map((step, i) => (
          <li key={i}>{step}</li>
        ))}
      </ol>
      {[steps.stored, steps.correct, steps.languages, steps.codes].filter((x): x is string => x !== null).map((line, i) => (
        <p key={i}>{line}</p>
      ))}
    </>
  );
  return open ? (
    <section className="rh-legal-box" aria-labelledby="lg-steps" data-legal="contract-steps">
      <h2 id="lg-steps">{steps.title}</h2>
      {body}
    </section>
  ) : (
    <details className="rh-legal-fold" data-legal="contract-steps">
      <summary>{steps.title}</summary>
      {body}
    </details>
  );
}

export default function LegalPage() {
  const { t } = useI18n();
  const cat = useCatalogue();
  const page = useUi((s) => s.legalPage);
  const from = useUi((s) => s.legalFrom);
  if (!isLegalPage(page) || !offered(cat?.settings ?? null, page)) return null;
  const legal = cat?.legal ?? null;
  const text = legal?.texts[KIND_OF[page]];
  const practice = cat?.settings?.practice_name ?? "";
  const published = legal?.version !== null && legal?.version !== undefined && legal.publishedAt !== null ? dayLong(legal.publishedAt.slice(0, 10) as Day) : null;
  return (
    <div className="rh-screen rh-legal" data-screen="Legal" data-legal-page={page}>
      <Btn kind="ghostSm" icon={ArrowLeft} onClick={() => go(from ?? "find")}>
        {t("legal.back")}
      </Btn>
      <PageHead title={pageName(page)} />
      {published !== null && legal !== null ? <p className="rh-legal-meta">{t("legal.version", { version: String(legal.version), date: published })}</p> : null}
      {page === "privacy" ? <HealthData /> : null}
      {text === undefined ? <p className="rh-legal-meta">{t("legal.notWritten", { practice })}</p> : <LegalBlocks blocks={blocksOf(text)} />}
      {page === "legal-notice" ? <Business identity={legal?.identity ?? null} /> : null}
      {page === "terms" ? <ContractSteps open /> : null}
    </div>
  );
}
