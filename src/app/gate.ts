/**
 * The patients' pages behind their customer surface's gate, with the engine's own module
 * (`@adminiumjs/public-client/gate`, Adminium 0.3.91; no copy of another app's): one gate per page, set from the
 * served config's surface (closed while the owner has it switched off) and moved by every refusal the public client
 * hears for the surface's own reason (`onSurfaceRefused: GATE.refused`).
 *
 * The practice's pages have no sign-in of their own (a patient is found by their details and a code, never an
 * account), so a surface for signed-in or invited visitors draws the same gated screen as a closed one, with its own
 * words. The legal pages stay open behind every gate.
 */
import { createGate, drawnView, gateOfSurface, type Gate, type ServedSurface } from "@adminiumjs/public-client/gate";
import { useSyncExternalStore } from "react";

import type { PatientView } from "../data/types.ts";

export const GATE = createGate();

/** The screens the practice's pages still draw behind each gate: the legal pages. */
export const OPEN_PAST_GATE: Readonly<Record<Gate, readonly string[]>> = { closed: ["legal"], "sign-in": ["legal"], "not-member": ["legal"] };

/** Put the page behind the gate its served surface asks for (none for an open one, or a config that names none). */
export const gateFromSurface = (surface: ServedSurface | null | undefined): void => GATE.set(gateOfSurface(surface ?? null));

export const useGate = (): Gate | null => useSyncExternalStore(GATE.subscribe, GATE.now, () => null);

/** The screen the page draws: the one asked for, or the gated one while the visitor may not see it. */
export const shownView = (view: PatientView, gate: Gate | null): PatientView => drawnView<PatientView>(view, gate, OPEN_PAST_GATE, { signIn: "gated", gate: "gated" });
