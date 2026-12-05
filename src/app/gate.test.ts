/**
 * The patients' pages behind their surface's gate (the engine's module, `@adminiumjs/public-client/gate`): the served
 * surface sets it, a refusal moves it (closed is the last word), and behind every gate the legal pages stay open while
 * every other screen is the gated one.
 */
import { gateOfCode } from "@adminiumjs/public-client/gate";
import { afterEach, describe, expect, it } from "vitest";

import { GATE, gateFromSurface, OPEN_PAST_GATE, shownView } from "./gate.ts";

afterEach(() => GATE.set(null));

describe("the patients' pages behind their surface's gate", () => {
  it("is set by the served surface: none for an open one or none named, closed while it is switched off", () => {
    gateFromSurface(undefined);
    expect(GATE.now()).toBeNull();
    gateFromSurface({ id: "main", name: null, audience: "open", open: true, primary: null });
    expect(GATE.now()).toBeNull();
    gateFromSurface({ id: "winter", name: "Winter", audience: "open", open: false, primary: null });
    expect(GATE.now()).toBe("closed");
  });

  it("moves on a refusal for the surface's own reason, and closed stays closed", () => {
    GATE.refused("not-member");
    expect(GATE.now()).toBe("not-member");
    GATE.refused("closed");
    GATE.refused("sign-in");
    expect(GATE.now()).toBe("closed");
    expect(gateOfCode("SURFACE_CLOSED")).toBe("closed");
  });

  it("draws the gated screen for every screen but the legal pages, behind every gate", () => {
    for (const gate of ["closed", "sign-in", "not-member"] as const) {
      expect(OPEN_PAST_GATE[gate]).toEqual(["legal"]);
      for (const view of ["find", "details", "confirm", "visits", "register", "notfound"] as const) expect(shownView(view, gate), `${gate} ${view}`).toBe("gated");
      expect(shownView("legal", gate)).toBe("legal");
    }
    expect(shownView("find", null)).toBe("find");
  });
});
