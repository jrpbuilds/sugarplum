// ops capability smoke for the #174 deploy — confirms SearXNG hint gating
// works end-to-end against the live searxng.
//
// Targets the same fixture the parent task used to prove RED against
// pre-fix main: buildSearchQuery on a real Next product URL must not let
// a lyst.co.uk /designer/next/ (or any other category page) sneak through
// as a price hint.

import { buildSearchQuery, searchPriceHint } from "../src/server/searxng";

const SEARXNG = "http://192.168.0.200:35000";

const fixtures: Array<{ label: string; url: string }> = [
  {
    label: "Next product URL",
    url: "https://www.next.co.uk/style/su956648/w13137",
  },
];

async function probeOne(label: string, url: string): Promise<{
  label: string;
  url: string;
  query: string;
  hint: unknown;
  rejectedAsExpected: boolean;
  error?: string;
}> {
  const query = buildSearchQuery(url);
  try {
    const hint = await searchPriceHint(query, { baseUrl: SEARXNG });
    // The lyst /designer/next/ result has a £38 hint that the OLD code
    // accepted. After the fix, either no hint, OR a non-£38 hint.
    const isLystCategoryHint =
      hint !== null &&
      typeof (hint as { sourceUrl?: string }).sourceUrl === "string" &&
      /lyst\.co\.uk\/designer\/next\//i.test((hint as { sourceUrl: string }).sourceUrl);
    return {
      label,
      url,
      query,
      hint,
      rejectedAsExpected: !isLystCategoryHint,
    };
  } catch (e) {
    return {
      label,
      url,
      query,
      hint: null,
      rejectedAsExpected: false,
      error: String(e),
    };
  }
}

async function main(): Promise<void> {
  console.log("searxng baseUrl:", SEARXNG);
  for (const fx of fixtures) {
    const r = await probeOne(fx.label, fx.url);
    console.log("\n=== fixture:", r.label, "===");
    console.log("url:    ", r.url);
    console.log("query:  ", r.query);
    if (r.error) {
      console.log("ERROR:  ", r.error);
    } else {
      console.log("hint:   ", JSON.stringify(r.hint));
    }
    console.log("rejectedAsExpected:", r.rejectedAsExpected);
  }
}

main().catch((e) => {
  console.error("probe failed:", e);
  process.exit(1);
});
