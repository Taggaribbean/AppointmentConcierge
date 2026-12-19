import { neon } from "@neondatabase/serverless";
const getClient = () => { const url = process.env.DATABASE_URL; if (!url) throw new Error("DATABASE_URL is not set"); return neon(url); };
export const db = getClient;
// Tagged-template sql helper. When invoked as sql`SELECT ...` it runs a query
// on a fresh client; when invoked bare (sql.transaction / sql.unsafe / sql.query)
// it returns the client itself so the driver's non-interactive transaction and
// raw-SQL helpers keep working. This matches the long-deployed bundle behavior.
const sql: any = (strings?: any, ...values: any[]) => {
  const client = getClient();
  if (Array.isArray(strings)) return client(strings, ...values);
  return client;
};
Object.defineProperty(sql, "transaction", { get: () => getClient().transaction });
Object.defineProperty(sql, "unsafe", { get: () => getClient().unsafe });
Object.defineProperty(sql, "query", { get: () => getClient().query });
export { sql };
