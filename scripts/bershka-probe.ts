// OPS smoke probe for sugarplum #172 (Bershka Akamai bm-verify).
//
// Live run against the DEPLOYED live checkout (HEAD = 28563da). Read-only.
// Uses real fetch against the real Bershka endpoint, then exercises the
// fix path (`detectBotWall` + `scrapeProduct` / `extractProduct`) that the
// live service is running. Prints one verifiable line per step.

import { URL as NodeURL } from "node:url";
import { detectBotWall } from "../src/server/scraper/fetch";
import { extractProduct } from "../src/server/scraper/parse";
import { scrapeProduct } from "../src/server/scraper/index";

const URL = process.argv[2] ?? "https://www.bershka.com/gb/example-product-c0p000000000.html";
const UA = "Mozilla/5.0 (X11; Linux x86_64; rv:130.0) Gecko/20100101 Firefox/130.0";

function fields(v: Record<string, unknown>): string {
  return Object.entries(v)
    .map(([k, val]) => `${k}=${val === undefined ? "null" : JSON.stringify(val)}`)
    .join(" ");
}

console.log(`== probe target: ${URL}`);

// --- step 1: plain fetch -> detectBotWall ---
const r1 = await fetch(URL, {
  headers: { "user-agent": UA, accept: "text/html,application/xhtml+xml" },
  redirect: "follow",
});
const html1 = await r1.text();
const finalUrl1 = r1.url;
const detect1 = detectBotWall(html1);
console.log(
  `step1 plain-fetch status=${r1.status} bytes=${html1.length} final=${finalUrl1} ` +
    `detect=${detect1 ?? "null"} expect=akamai-bm`,
);

// --- step 2: extract bm-verify token from the meta refresh and refetch ---
// Live body shape: <meta http-equiv="refresh" content="5; URL='<path>?bm-verify=<tok>'" />
// Accept the URL= token either inside or outside the attribute quotes.
const meta = html1.match(
  /<meta\s+http-equiv=["']refresh["']\s+content=["'][^"']*url\s*=\s*['"]?([^'"<>\s]+)['"]?/i,
);
const target = meta?.[1];
const parsedTarget = target ? new NodeURL(target, finalUrl1) : null;
const token = parsedTarget?.searchParams.get("bm-verify") ?? null;
console.log(`step2 meta-refresh target=${target ?? "null"} token_present=${token !== null}`);

let step2Line = "step3 refetch skipped (no token in meta refresh)";
if (token !== null && parsedTarget) {
  const refetch = await fetch(parsedTarget.href, {
    headers: { "user-agent": UA, accept: "text/html,application/xhtml+xml" },
    redirect: "follow",
  });
  const html2 = await refetch.text();
  const finalUrl2 = refetch.url;
  const detect2 = detectBotWall(html2);
  const product = await extractProduct(html2, finalUrl2);
  step2Line =
    `step3 refetch status=${refetch.status} bytes=${html2.length} final=${finalUrl2} ` +
    `detect=${detect2 ?? "null"} ${fields({
      title: product.title,
      priceCents: product.priceCents,
      currency: product.currency,
      image: product.image,
      siteName: product.siteName,
    })} expect.priceCents=1299 expect.currency=GBP`;
}
console.log(step2Line);

// --- step 3: run the live scrapeProduct pipeline (registered chain) ---
// Same URL — this is the public surface the server uses. No token baking-in;
// whatever scrapeProduct returns is what a paste-a-link flow would yield.
const started = Date.now();
const scraped = await scrapeProduct(URL, {
  userAgent: UA,
  timeoutMs: 20_000,
});
const ms = Date.now() - started;
if (scraped.ok) {
  console.log(
    `step4 scrapeProduct ok strategy=${scraped.strategy} ms=${ms} ${fields({
      title: scraped.product.title,
      priceCents: scraped.product.priceCents,
      currency: scraped.product.currency,
      image: scraped.product.image,
      siteName: scraped.product.siteName,
    })}`,
  );
} else {
  console.log(
    `step4 scrapeProduct not-ok reason=${scraped.reason} heuristic=${scraped.heuristic ?? "null"} ms=${ms}`,
  );
}