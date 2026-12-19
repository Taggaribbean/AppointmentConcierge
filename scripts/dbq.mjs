// Quick DB query helper for Elevate Hub (uses DATABASE_URL from .env).
// Usage: node scripts/dbq.mjs "SQL" or node scripts/dbq.mjs "SQL" args...
// SQL must be plain SQL (no client-side interpolation; values passed as argv are bound as parameters).
import { readFileSync } from "node:fs";
import { neon } from "@neondatabase/serverless";
const env = Object.fromEntries(
  readFileSync(new URL("../.env", import.meta.url), "utf8")
    .split("\n").filter(Boolean).map((l) => {
      const i = l.indexOf("=");
      return [l.slice(0, i), l.slice(i + 1)];
    })
);
const sql = neon(env.DATABASE_URL);
const q = process.argv[2];
const args = process.argv.slice(3);
const rows = await sql.query(q, args);
console.log(JSON.stringify(rows, null, 1));
