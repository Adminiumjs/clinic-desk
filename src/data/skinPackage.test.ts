/**
 * The desk's read of the practice's own skin package (plan 86 N14): the patients' served config names it, its own
 * `skin.json` gives its name, `set: "server"` says the server's admin chose it for every practice, and the bootstrap
 * says whether this person may open Studio's Skins.
 */
import { describe, expect, it } from "vitest";

import { mayOpenStudioSkins, patientsBase, readSkinPackage } from "./skinPackage.ts";

const ORIGIN = "https://clinic.example";
const BASE = "/apps/clinic/customer/_skin/local-fernlight-skin.1.0.0-3f2a9c1b/";
const entry = (more: Record<string, unknown> = {}) => ({ key: "local-fernlight-skin", version: "1.0.0", contract: "1.0", kit: "1.2", base: BASE, files: {}, data: { path: "skin.json", integrity: "sha256-AAAA" }, ...more });

/** A server answering these paths with JSON (anything else a 404), and the paths it was asked. */
function served(answers: Record<string, unknown>): { fetchImpl: typeof fetch; asked: string[] } {
  const asked: string[] = [];
  const fetchImpl = (async (url: string) => {
    asked.push(url);
    return url in answers ? new Response(JSON.stringify(answers[url]), { status: 200 }) : new Response("", { status: 404 });
  }) as unknown as typeof fetch;
  return { fetchImpl, asked };
}

describe("the practice's own skin package, as the desk reads it", () => {
  it("asks the patients' config beside the desk's mount, an instance's too, and nothing off a mount", () => {
    expect(patientsBase("/apps/clinic/staff/look")).toBe("/apps/clinic/customer/");
    expect(patientsBase("/apps/clinic/kiln/staff/")).toBe("/apps/clinic/kiln/customer/");
    expect(patientsBase("/")).toBeNull();
  });

  it("is none while the patients' config names no skin, or can't be read", async () => {
    expect(await readSkinPackage("/apps/clinic/customer/", ORIGIN, served({ "/apps/clinic/customer/surface-config.json": { publishableKey: "adm_pub_x" } }).fetchImpl)).toBeNull();
    expect(await readSkinPackage("/apps/clinic/customer/", ORIGIN, served({}).fetchImpl)).toBeNull();
    expect(await readSkinPackage(null, ORIGIN, served({}).fetchImpl)).toBeNull();
    // An entry the kit would not load from (another origin's files): not worn.
    const foreign = served({ "/apps/clinic/customer/surface-config.json": { skin: entry({ base: `https://elsewhere.example${BASE}` }) } });
    expect(await readSkinPackage("/apps/clinic/customer/", ORIGIN, foreign.fetchImpl)).toBeNull();
  });

  it("names a worn package by its own skin.json, by its key when that can't be read, and says who chose it", async () => {
    const worn = served({ "/apps/clinic/customer/surface-config.json": { skin: entry() }, [`${BASE}skin.json`]: { name: "Fernlight" } });
    expect(await readSkinPackage("/apps/clinic/customer/", ORIGIN, worn.fetchImpl)).toEqual({ name: "Fernlight", server: false });
    expect(worn.asked).toEqual(["/apps/clinic/customer/surface-config.json", `${BASE}skin.json`]);
    const unnamed = served({ "/apps/clinic/customer/surface-config.json": { skin: entry() } });
    expect(await readSkinPackage("/apps/clinic/customer/", ORIGIN, unnamed.fetchImpl)).toEqual({ name: "local-fernlight-skin", server: false });
    const server = served({ "/apps/clinic/customer/surface-config.json": { skin: entry({ set: "server" }) }, [`${BASE}skin.json`]: { name: "Fernlight" } });
    expect(await readSkinPackage("/apps/clinic/customer/", ORIGIN, server.fetchImpl)).toEqual({ name: "Fernlight", server: true });
  });

  it("offers Studio's Skins only to whoever may manage manifests, and to nobody whose session can't read the bootstrap", async () => {
    const boot = (actions: unknown) => async <T>() => ({ data: { systemActions: actions } }) as T;
    expect(await mayOpenStudioSkins(boot(["manifests.manage", "users.manage"]))).toBe(true);
    expect(await mayOpenStudioSkins(boot(["users.manage"]))).toBe(false);
    expect(await mayOpenStudioSkins(boot(undefined))).toBe(false);
    expect(await mayOpenStudioSkins(async () => Promise.reject(new Error("403")))).toBe(false);
  });
});
