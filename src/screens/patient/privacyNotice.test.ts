import { afterEach, describe, expect, it } from "vitest";

import { loadPrivacyNotice, privacyHref, usePrivacyNotice } from "./privacyNotice.ts";

const answer = (status: number, body: unknown): typeof fetch =>
  (async () => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } })) as typeof fetch;

afterEach(() => usePrivacyNotice.setState({ serverUrl: null }));

describe("the privacy notice the booking form links", () => {
  it("links the practice's own notice first", () => {
    expect(privacyHref("https://practice.example/privacy", "https://server.example/notice")).toBe("https://practice.example/privacy");
  });

  it("falls back to the notice the server names, and to none", () => {
    expect(privacyHref(null, "https://server.example/notice")).toBe("https://server.example/notice");
    expect(privacyHref("", "https://server.example/notice")).toBe("https://server.example/notice");
    expect(privacyHref(null, null)).toBeNull();
  });

  it("links only a web address", () => {
    expect(privacyHref("javascript:alert(1)", null)).toBeNull();
    expect(privacyHref("not a link", null)).toBeNull();
    expect(privacyHref("http://practice.example/privacy", null)).toBe("http://practice.example/privacy");
    // The server's notice is https by its own rule; anything else is no link.
    expect(privacyHref(null, "http://server.example/notice")).toBeNull();
  });

  it("asks the server's public notice once, on this origin", async () => {
    const asked: string[] = [];
    const fetcher = (async (url: string) => {
      asked.push(url);
      return new Response(JSON.stringify({ data: { businessName: "Rowan Health", noticeUrl: "https://server.example/notice" } }), { status: 200 });
    }) as unknown as typeof fetch;
    await loadPrivacyNotice("", fetcher);
    expect(asked).toEqual(["/api/v1/privacy/notice/public"]);
    expect(usePrivacyNotice.getState().serverUrl).toBe("https://server.example/notice");
  });

  it("keeps no link when the server has none, refuses, or cannot be reached", async () => {
    await loadPrivacyNotice("https://clinic.example/", answer(200, { data: { businessName: "x", noticeUrl: null } }));
    expect(usePrivacyNotice.getState().serverUrl).toBeNull();
    await loadPrivacyNotice("https://clinic.example", answer(404, { error: { code: "NOT_FOUND" } }));
    expect(usePrivacyNotice.getState().serverUrl).toBeNull();
    await loadPrivacyNotice("https://clinic.example", (async () => {
      throw new TypeError("offline");
    }) as typeof fetch);
    expect(usePrivacyNotice.getState().serverUrl).toBeNull();
  });
});
