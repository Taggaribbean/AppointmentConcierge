// Quick i18n parity check: every key present in BOTH en and it.
import fs from "node:fs";

const src = fs.readFileSync(new URL("../src/lib/i18n-strings.ts", import.meta.url), "utf8");
const enMatch = src.match(/en: \{([\s\S]*?)\n  \},/);
const itMatch = src.match(/it: \{([\s\S]*?)\n  \},/);
if (!enMatch || !itMatch) throw new Error("Could not locate en/it blocks in i18n-strings.ts");

// Keys are indented lines like `    "referral.rewardTitle": "..."` — anchor to line start
// so values containing `"...":`-like text are not picked up.
const keys = (block) => [...block.matchAll(/^\s*"([a-zA-Z0-9_.]+)":/gm)].map((m) => m[1]);
const enKeys = keys(enMatch[1]);
const itKeys = keys(itMatch[1]);
const enOnly = enKeys.filter((k) => !itKeys.includes(k));
const itOnly = itKeys.filter((k) => !enKeys.includes(k));

console.log("EN keys:", enKeys.length, "| IT keys:", itKeys.length);
console.log("EN-only:", enOnly.length ? enOnly.join(", ") : "none");
console.log("IT-only:", itOnly.length ? itOnly.join(", ") : "none");
console.log(
  "refereeBenefit -> EN:",
  enKeys.includes("referral.refereeBenefit"),
  "| IT:",
  itKeys.includes("referral.refereeBenefit"),
);
process.exit(enOnly.length || itOnly.length ? 1 : 0);
