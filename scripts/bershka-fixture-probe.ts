// Local-fixture probe: prove the live code on the deployed HEAD extracts
// price=1299, currency=GBP from the captured Bershka PDP fixture (this is
// the value the regression test asserts). The live public URL is a synthetic
// product path whose edge always re-issues a fresh challenge — the relevant
// proof on the live server is step4 of bershka-probe.ts (one request, botwall
// verdict). This probe covers the parser half of the fix.

import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { extractProduct } from "../src/server/scraper/parse";
import { detectBotWall } from "../src/server/scraper/fetch";

const ROOT = import.meta.dir ? join(import.meta.dir, "..") : process.cwd();

const pdp = await readFile(join(ROOT, "tests/fixtures/bershka-pdp.html"), "utf8");
const wall = await readFile(join(ROOT, "tests/fixtures/bershka-interstitial.html"), "utf8");

const pageUrl = "https://www.bershka.com/gb/example-product-c0p000000000.html";

console.log(`bershka-interstitial detectBotWall=${detectBotWall(wall)} expect=akamai-bm`);

const product = await extractProduct(pdp, pageUrl);
const ok =
  product.priceCents === 1299 &&
  product.currency === "GBP" &&
  typeof product.title === "string" &&
  product.title.length > 0 &&
  typeof product.image === "string" &&
  product.image.includes("static.bershka.net");

console.log(
  `bershka-pdp extractProduct price=${product.priceCents} currency=${product.currency} ` +
    `title=${JSON.stringify(product.title)} image_host=${(product.image ?? "").match(/^https:\/\/([^/]+)/)?.[1] ?? "null"} ` +
    `site=${product.siteName} expect=ok=${ok}`,
);

const wallProduct = await extractProduct(wall, pageUrl);
const wallOk =
  wallProduct.priceCents === null &&
  wallProduct.currency === null &&
  wallProduct.image === null;
console.log(
  `bershka-interstitial extractProduct price=${wallProduct.priceCents} currency=${wallProduct.currency} ` +
    `image=${wallProduct.image} expect=ok=${wallOk}`,
);

if (!ok || !wallOk) process.exit(1);