import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { configBase } from "../staffConnection.ts";
import { mountBase, mountKey, mountSuffix } from "./mountKey.ts";

const BAKED = "/apps/clinic/customer/";
const at = (pathname: string, baked = BAKED) => mountKey("clinic-desk-locale", mountBase(baked, pathname));

describe("a storage key per install of the patients' pages", () => {
  it("keeps the old key on the bare mount, so what people chose survives the update", () => {
    expect(at("/apps/clinic/customer/")).toBe("clinic-desk-locale");
    expect(at("/apps/clinic/customer/my-visits")).toBe("clinic-desk-locale");
  });
  it("gives a later install's mount its own key, deep links included", () => {
    expect(at("/apps/clinic/ashgrove/customer/")).toBe("clinic-desk-locale:ashgrove");
    expect(at("/apps/clinic/ashgrove/customer/my-visits")).toBe("clinic-desk-locale:ashgrove");
    expect(at("/apps/clinic/harbour/customer/")).not.toBe(at("/apps/clinic/ashgrove/customer/"));
  });
  it("keeps the bare key on a mapped domain, for the demo and a standalone build", () => {
    expect(at("/my-visits")).toBe("clinic-desk-locale");
    expect(at("/demo/clinic-desk/app/", "/demo/clinic-desk/app/")).toBe("clinic-desk-locale");
    expect(mountSuffix("/")).toBe("");
  });
  it("finds the same install as the staff side's configBase, on every kind of path", () => {
    const paths = ["/", "/my-visits", "/apps/clinic/customer/", "/apps/clinic/customer/my-visits", "/apps/clinic/ashgrove/customer/", "/apps/clinic/ashgrove/staff/", "/apps/clinic/staff/customer/", "/apps/other/ashgrove/customer/"];
    for (const baked of [BAKED, "/apps/clinic/staff/", "/demo/clinic-desk/app/", "/"]) {
      for (const path of paths) expect(mountSuffix(mountBase(baked, path)), `${baked} at ${path}`).toBe(mountSuffix(configBase(baked, path)));
    }
  });
});

describe("every key the app keeps in the browser", () => {
  // The language and the visit on its way to the pay page: each install's own. A key written as a bare literal
  // would be shared by every install on the host.
  it("is made by mountKey, never written bare", () => {
    const root = fileURLToPath(new URL("..", import.meta.url));
    const files = readdirSync(root, { recursive: true, encoding: "utf8" }).filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f));
    const keys: string[] = [];
    const bare: string[] = [];
    for (const f of files) {
      const src = readFileSync(join(root, f), "utf8");
      for (const m of src.matchAll(/(mountKey\(\s*)?"(clinic-desk-[a-z-]+|clinic\.[a-z.-]+)"/g)) (m[1] === undefined ? bare : keys).push(`${f}: ${m[2]!}`);
    }
    expect(bare).toEqual([]);
    expect(keys.map((k) => k.split(": ")[1]).sort()).toEqual(["clinic-desk-locale", "clinic.paying"]);
  });
});
