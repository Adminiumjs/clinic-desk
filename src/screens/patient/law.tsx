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
import { BUTTON_WORDS, kitSetIn } from "@adminiumjs/legal-kit";
import { ContractButton } from "@adminiumjs/skin-kit/react";
import { CalendarCheck, Loader2, Lock } from "lucide-react";
import type { ReactNode } from "react";

import { useI18n } from "../../i18n/index.tsx";

/**
 * The kit's words for booking with a fee, in the page's language, read through the kit's resolver (`kitSetIn`, handed
 * the one set this page reads, so the bundle carries no other): in the kit's eight languages its own words, locked
 * whatever anyone wrote; in a language the server added (Adminium 0.3.99), the words a person wrote there for the kit
 * (`buttons.book`, from `useI18n().legal`) over its English.
 */
export function bookWords(locale: string, written: Readonly<Record<string, string>> = {}): string {
  return kitSetIn(BUTTON_WORDS, "buttons", locale, written).book;
}

export function BookButton({ payNow, ready, busy, onClick, reasonId }: { payNow: boolean; ready: boolean; busy: boolean; onClick: () => void; reasonId?: string | undefined }): ReactNode {
  const { locale, legal } = useI18n();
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
      {bookWords(locale, legal)}
    </ContractButton>
  );
}
