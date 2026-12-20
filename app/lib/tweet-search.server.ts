import type { AdvancedSearchResponse } from "./types.ts";

// One reader per account and sync, so cursors cannot leak between queries.
export function createTweetSearch(
  keys: { blipbird?: string; legacy?: string },
  request: typeof fetch = fetch,
) {
  const blipbird = keys.blipbird?.trim();
  const key = blipbird || keys.legacy;
  if (!key) throw new Error("Set NIGHTWATCH_BLIPBIRD_KEY or TWITTERAPI_API_KEY");
  const origin = blipbird ? "https://api.blipbird.com" : "https://api.twitterapi.io";
  const seen = new Set<string>();

  return async (query: string, cursor: string): Promise<AdvancedSearchResponse> => {
    const url = new URL("/twitter/tweet/advanced_search", origin);
    url.searchParams.set("queryType", "Latest");
    url.searchParams.set("query", query);
    if (cursor) url.searchParams.set("cursor", cursor);
    const response = await request(url, {
      headers: { "X-API-Key": key },
      redirect: "error",
    });
    if (!response.ok) throw new Error(`Twitter search failed (HTTP ${response.status})`);

    const page: AdvancedSearchResponse = await response.json();
    if (!Array.isArray(page?.tweets) || typeof page.has_next_page !== "boolean") {
      throw new Error("Invalid Twitter search page");
    }
    if (page.has_next_page) {
      const next = page.next_cursor;
      if (!next || typeof next !== "string" || seen.has(next)) throw new Error("Invalid or repeated Twitter cursor");
      seen.add(next);
    }
    return page;
  };
}
