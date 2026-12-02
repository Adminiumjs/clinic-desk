/**
 * Where the patients' pages link "Privacy".
 *
 * The practice's own notice comes first: the link it keeps in its settings
 * (`privacy_link`). Without one, the privacy notice this Adminium names for
 * the pages strangers see (`GET /api/v1/privacy/notice/public`, an https
 * address the server's owner sets). Without either, nothing is linked and the
 * line says only what the answer is used for.
 *
 * Only a web address is ever linked: anything else in either place reads as
 * no link at all.
 */
import { create } from "zustand";

export const usePrivacyNotice = create<{ serverUrl: string | null }>(() => ({ serverUrl: null }));

/** A web address, or null. */
function webAddress(value: unknown, httpsOnly: boolean): string | null {
  if (typeof value !== "string" || value.trim() === "") return null;
  try {
    const url = new URL(value.trim());
    if (url.protocol === "https:" || (!httpsOnly && url.protocol === "http:")) return url.href;
  } catch {
    // Not an address.
  }
  return null;
}

/** The notice to link: the practice's own, else the server's, else none. */
export function privacyHref(own: string | null | undefined, serverUrl: string | null): string | null {
  return webAddress(own, false) ?? webAddress(serverUrl, true);
}

/**
 * Ask the server once for the notice it names on public pages. A failed or
 * empty answer leaves no link from the server, and the pages as ever.
 */
export async function loadPrivacyNotice(baseUrl: string, fetcher: typeof fetch = fetch): Promise<void> {
  try {
    const res = await fetcher(`${baseUrl.replace(/\/+$/, "")}/api/v1/privacy/notice/public`, { headers: { accept: "application/json" } });
    if (!res.ok) return;
    const body = (await res.json()) as { data?: { noticeUrl?: unknown } } | null;
    usePrivacyNotice.setState({ serverUrl: webAddress(body?.data?.noticeUrl, true) });
  } catch {
    // No answer: no link from the server.
  }
}
