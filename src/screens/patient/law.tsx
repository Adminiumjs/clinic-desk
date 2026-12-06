/**
 * The press that books a visit with a fee: the kit's contract button.
 *
 * A treatment contract carries no right of withdrawal (§ 312(2) Nr. 7 BGB),
 * but a booking that makes a fee payable is still the press that makes the
 * duty to pay, so it is drawn as the kit's locked button: the kit's own
 * words for a booking ("Book and pay" / "Zahlungspflichtig buchen", never
 * the amount), in the practice's own face and colours, outside every skin's
 * reach. A visit with no fee keeps the plain "Book this time".
 *
 * Never natively disabled: while the form is not ready it is
 * `aria-disabled`, greyed, its reason tied to it (`reasonId`); while it
 * books it is `aria-busy` with the spinner in the icon's place.
 */
import { buttonWords } from "@adminiumjs/legal-kit";
import { ContractButton } from "@adminiumjs/skin-kit/react";
import { CalendarCheck, Loader2, Lock } from "lucide-react";
import type { ReactNode } from "react";

import { useI18n } from "../../i18n/index.tsx";
import { isLocaleTag } from "../../i18n/locales.ts";

/** The kit's words for booking with a fee, in the page's language (English where the kit has none). */
export function bookWords(locale: string): string {
  return buttonWords("book", isLocaleTag(locale) ? locale : "en-US");
}

export function BookButton({ payNow, ready, busy, onClick, reasonId }: { payNow: boolean; ready: boolean; busy: boolean; onClick: () => void; reasonId?: string | undefined }): ReactNode {
  const { locale } = useI18n();
  const Icon = busy ? Loader2 : payNow ? Lock : CalendarCheck;
  return (
    <ContractButton
      type="button"
      className={`rh-book${ready ? "" : " is-off"}`}
      onClick={onClick}
      unavailable={!ready}
      busy={busy}
      {...(reasonId === undefined ? {} : { reasonId })}
      icon={<Icon size={16} aria-hidden="true" {...(busy ? { style: { animation: "rh-spin 0.9s linear infinite" } } : {})} />}
    >
      {bookWords(locale)}
    </ContractButton>
  );
}
