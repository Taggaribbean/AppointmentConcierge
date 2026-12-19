import { neon, type NeonQueryFunction } from "@neondatabase/serverless";

function getClient(): NeonQueryFunction<any, any> {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  return neon(url);
}

/**
 * Server-only handle to the team's database.
 * Use as a tagged template: `await sql`SELECT * FROM users``
 * Or get a client: `const c = sql(); await c`SELECT * FROM users``
 */
export const sql = ((strings?: any, ...values: any[]) => {
  const client = getClient();
  // If called as a tagged template (strings is an array), forward to neon
  if (Array.isArray(strings)) return client(strings as any, ...values);
  // Otherwise return the raw client for chaining: sql()`...`
  return client;
}) as any;
