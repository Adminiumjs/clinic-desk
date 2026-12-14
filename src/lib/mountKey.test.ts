import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { mountBase } from "@adminiumjs/app-kit/staff";
import { describe, expect, it } from "vitest";

import { mountKey } from "./mountKey.ts";

describe("a storage key per install of the patients' pages", () => {
  // The kit holds the mount rules; this is the app's wrapper handing them the page's mount.
  it("keeps the old key on the bare mount and gives a later install's mount its own", () => {
    expect(mountKey("clinic-desk-locale", mountBase("/apps/clinic/customer/", "/apps/clinic/customer/my-visits"))).toBe("clinic-desk-locale");
    expect(mountKey("clinic-desk-locale", mountBase("/apps/clinic/customer/", "/apps/clinic/ashgrove/customer/my-visits"))).toBe("clinic-desk-locale:ashgrove");
    // No page here (a test, a worker): the baked base, which has no slug.
    expect(mountKey("clinic-desk-locale")).toBe("clinic-desk-locale");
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
