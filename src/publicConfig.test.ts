/**
 * The Clinic's own part of the patients' pages' config: it reads its built-in
 * looks, takes the operator's name from the document, and tells a surface
 * Adminium closed from a missing key. The resolution order and every way a
 * reply degrades to null are the public client's, and tested there.
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import { appName, setAppName } from "./i18n/ambient.ts";
import { resolveSurfaceConfig, surfaceClosed } from "./publicConfig.ts";

const CONFIG = { baseUrl: "", publishableKey: "adm_pub_livekey0.secret" };

const jsonRes = (status: number, body: unknown): Response =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const answering = (res: Response) => vi.fn().mockResolvedValue(res) as unknown as typeof fetch;

const read = async (doc: unknown) =>
  resolveSurfaceConfig({ baked: {}, hostedCustomer: true, base: "/apps/clinic/customer/", origin: "https://practice.example", fetchImpl: answering(jsonRes(200, doc)) });

afterEach(() => setAppName(null));

describe("resolveSurfaceConfig", () => {
  it("asks the base it is given, uncached, and reads a served \"\" base URL as this origin", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonRes(200, CONFIG));
    const config = await resolveSurfaceConfig({ baked: {}, hostedCustomer: true, base: "/apps/clinic/customer/", origin: "https://practice.example", fetchImpl: fetchImpl as unknown as typeof fetch });
    expect(fetchImpl).toHaveBeenCalledWith("/apps/clinic/customer/surface-config.json", { cache: "no-store" });
    expect(config).toEqual({ baseUrl: "https://practice.example", publishableKey: "adm_pub_livekey0.secret" });
  });

  it("reads a look only when it is one of the pages' built-in looks", async () => {
    expect((await read({ ...CONFIG, look: "rowan" }))?.look).toBe("rowan");
    for (const look of ["no-such-look", "", 7, null]) expect(await read({ ...CONFIG, look })).not.toHaveProperty("look");
  });

  it("says a surface Adminium closed as null, and surfaceClosed() tells it from a missing key", async () => {
    const at = { baked: {}, hostedCustomer: true, base: "/apps/clinic/customer/" };
    expect(await resolveSurfaceConfig({ ...at, fetchImpl: answering(jsonRes(503, { error: { code: "SURFACE_CLOSED" } })) })).toBeNull();
    expect(surfaceClosed()).toBe(true);
    expect(await resolveSurfaceConfig({ ...at, fetchImpl: answering(jsonRes(404, { error: { code: "NOT_FOUND" } })) })).toBeNull();
    expect(surfaceClosed()).toBe(false);
  });

  it("takes the operator's name for the pages from the document", async () => {
    await read({ ...CONFIG, appName: "Ashgrove Practice" });
    expect(appName()).toBe("Ashgrove Practice");
  });

  it("anything but a hosted customer build never fetches", async () => {
    const fetchImpl = vi.fn();
    expect(await resolveSurfaceConfig({ baked: {}, hostedCustomer: false, fetchImpl: fetchImpl as unknown as typeof fetch })).toBeNull();
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
