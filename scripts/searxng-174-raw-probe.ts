// Try a few related queries to confirm the lyst /designer/next/ page (the
// issue's wrong-hint bait) is still indexed on the live searxng, so we
// know the fix is actively gating it out, not just "no results at all".

const SEARXNG = "http://192.168.0.200:35000";

interface RawResult {
  url: string;
  title: string;
  content?: string;
}
interface SearxngResponse {
  results: RawResult[];
}

async function rawSearch(q: string): Promise<RawResult[]> {
  const u = new URL("/search", SEARXNG);
  u.searchParams.set("q", q);
  u.searchParams.set("format", "json");
  const res = await fetch(u.toString(), {
    headers: { Accept: "application/json" },
  });
  if (!res.ok) {
    throw new Error(`searxng HTTP ${res.status}`);
  }
  const body = (await res.json()) as SearxngResponse;
  return body.results ?? [];
}

const queries = [
  "next.co.uk style su956648",
  "next.co.uk green knitted hoodie",
  "next uk style su956648",
  "lyst next designer",
  "site:lyst.co.uk designer next",
];

async function main(): Promise<void> {
  for (const q of queries) {
    process.stdout.write(`q=${q}\n`);
    try {
      const results = await rawSearch(q);
      console.log(`  count: ${results.length}`);
      const lyst = results.filter((r) => /lyst\.co\.uk/i.test(r.url));
      for (const r of lyst.slice(0, 5)) {
        console.log(`    L: ${r.title}`);
        console.log(`       ${r.url}`);
      }
    } catch (e) {
      console.log(`  ERROR: ${String(e)}`);
    }
  }
}

main().catch((e) => {
  console.error("raw probe failed:", e);
  process.exit(1);
});
