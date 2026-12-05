// OPS smoke probe for sugarplum #170 (Next ProductGroup sibling variants).
//
// Live run against the DEPLOYED live checkout (HEAD = 40dcea5). Read-only.
// Uses scripts/stealth-fetch.py for transport (plain fetch hits Next's
// bot wall), then exercises the deployed extractProduct path. Prints one
// verifiable line per step.

import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { extractProduct } from "../src/server/scraper/parse";

const URL = process.argv[2] ?? "https://www.next.co.uk/style/su956648/w13137";
const TIMEOUT_MS = "90000";

console.log(`== probe target: ${URL}`);

// --- step 1: stealth-fetch the Next PDP ---
const probe = spawnSync(
  "/home/agent/.local/share/.stealth-venv/bin/python",
  ["/home/agent/.local/share/sugarplum/scripts/stealth-fetch.py", URL, "--timeout-ms", TIMEOUT_MS],
  {
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    timeout: Number(TIMEOUT_MS) + 15_000,
  },
);
if (probe.error) {
  console.log(`step1 stealth-fetch error=${probe.error.message}`);
  process.exit(2);
}
if (probe.status !== 0) {
  console.log(`step1 stealth-fetch status=${probe.status} stderr_tail=${(probe.stderr ?? "").slice(-400)}`);
  process.exit(2);
}
const stdout = probe.stdout;
let lastBrace = -1;
for (let i = stdout.length - 1; i >= 0; i--) {
  if (stdout[i] === "}") {
    lastBrace = i;
    break;
  }
}
if (lastBrace < 0) {
  console.log(`step1 stealth-fetch no-json stdout_tail=${stdout.slice(-400)}`);
  process.exit(2);
}
const jsonText = stdout.slice(0, lastBrace + 1);
let verdict: {
  ok?: boolean;
  reason?: string;
  status?: number | null;
  html?: string;
  finalUrl?: string;
};
try {
  verdict = JSON.parse(jsonText);
} catch (e) {
  console.log(`step1 stealth-fetch parse-error=${(e as Error).message} json_head=${jsonText.slice(0, 200)}`);
  process.exit(2);
}

if (!verdict.ok || !verdict.html) {
  console.log(
    `step1 stealth-fetch not-ok reason=${verdict.reason ?? "null"} status=${verdict.status ?? "null"} html_bytes=null`,
  );
  process.exit(0);
}
console.log(
  `step1 stealth-fetch ok status=${verdict.status ?? "null"} bytes=${verdict.html.length} final=${verdict.finalUrl ?? "null"}`,
);

// --- step 2: extractProduct on the live capture (this is the deployed path) ---
const started = Date.now();
const product = await extractProduct(verdict.html, verdict.finalUrl ?? URL);
const ms = Date.now() - started;
function fields(v: Record<string, unknown>): string {
  return Object.entries(v)
    .map(([k, val]) => `${k}=${val === undefined ? "null" : JSON.stringify(val)}`)
    .join(" ");
}
console.log(
  `step2 extractProduct ms=${ms} ${fields({
    title: product.title,
    priceCents: product.priceCents,
    currency: product.currency,
    image: product.image,
    siteName: product.siteName,
  })} expect.priceCents=1500 expect.currency=GBP`,
);