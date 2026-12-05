/**
 * The patient side's `Slot`: `<Slot id="header" props={…} />` draws the look
 * in force's drawing of a slot (the practice's own, `rowan.tsx`, until a skin
 * is worn), inside a `display: contents` wrapper that carries `data-slot`.
 */
import { makeSlot } from "@adminiumjs/skin-kit/react";
import type { ComponentType } from "react";

import { useI18n, type TFunction } from "../i18n/index.tsx";
import { ROWAN } from "./rowan.tsx";
import type { SlotId, SlotProps } from "./props.ts";

/** Each slot's own words, in the patient's language. */
export const WORDS: { [K in SlotId]: (t: TFunction) => SlotProps[K]["t"] } = {
  announcement: (t) => ({ label: t("pShell.announcement") }),
  header: (t) => ({ home: t("nav.book") }),
  footer: (t) => ({ more: t("pShell.more") }),
};

const useT = (): TFunction => useI18n().t;
const useDrawing = <K extends SlotId>(id: K): ComponentType<SlotProps[K]> => ROWAN[id] as unknown as ComponentType<SlotProps[K]>;

export const Slot = makeSlot<SlotProps, TFunction>({ className: "rh-slot-in", words: WORDS, useT, useDrawing });
