import { createTweetSearch } from "./tweet-search.server.ts";

Deno.test("keeps the search window and opaque cursor intact", async () => {
  const query = "from:demo since_id:123";
  const cursor = "a+/&=b";
  let calls = 0;
  const read = createTweetSearch({ blipbird: " new ", legacy: "old" }, (input, init) => {
    const url = new URL(String(input));
    if (url.href.split("?")[0] !== "https://api.blipbird.com/twitter/tweet/advanced_search") throw Error("URL");
    if (init?.redirect !== "error" || new Headers(init.headers).get("X-API-Key") !== "new") throw Error("key");
    if (url.searchParams.get("query") !== query || url.searchParams.get("queryType") !== "Latest") throw Error("query");
    if (url.searchParams.get("cursor") !== (calls ? cursor : null)) throw Error("cursor");
    return Promise.resolve(Response.json({ tweets: [], has_next_page: ++calls === 1, next_cursor: cursor }));
  });
  const first = await read(query, "");
  await read(query, first.next_cursor!);
});

Deno.test("a repeated cursor fails the sync before another paid request", async () => {
  const read = createTweetSearch({ blipbird: "new" }, () =>
    Promise.resolve(Response.json({ tweets: [], has_next_page: true, next_cursor: "again" }))
  );
  await read("from:demo", "");
  try {
    await read("from:demo", "again");
  } catch (error) {
    if (String(error).includes("repeated")) return;
    throw error;
  }
  throw Error("accepted duplicate cursor");
});

Deno.test("legacy 410 is terminal", async () => {
  let calls = 0;
  const read = createTweetSearch({ legacy: "old", blipbird: " " }, (url, init) => {
    if (new URL(String(url)).host !== "api.twitterapi.io" || new Headers(init?.headers).get("X-API-Key") !== "old") {
      throw Error("wrong provider");
    }
    calls++;
    return Promise.resolve(new Response(null, { status: 410 }));
  });
  try {
    await read("from:demo max_id:42", "");
  } catch (error) {
    if (String(error).includes("410") && calls === 1) return;
    throw error;
  }
  throw Error("accepted 410");
});
