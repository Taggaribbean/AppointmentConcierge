// Studio accounts — password hashing (node:crypto scrypt) + session tokens.
// Server-only: imported by /api/studio/* routes. No new dependencies.
import { randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { sql } from "~/db";

const scryptAsync = promisify(scryptCb);

// Format: `scrypt$<saltHex>$<hashHex>` (N=16384, r=8, p=1, 64-byte key).
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = (await scryptAsync(password, salt, 64)) as Buffer;
  return `scrypt$${salt.toString("hex")}$${key.toString("hex")}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  try {
    const parts = stored.split("$");
    if (parts.length !== 3 || parts[0] !== "scrypt") return false;
    const salt = Buffer.from(parts[1], "hex");
    const expected = Buffer.from(parts[2], "hex");
    const key = (await scryptAsync(password, salt, 64)) as Buffer;
    if (key.length !== expected.length) return false;
    return timingSafeEqual(key, expected);
  } catch {
    return false;
  }
}

export interface StudioAccountRow {
  id: string;
  email: string;
  first_name: string;
  last_name: string;
  phone: string | null;
  studio_name: string;
}

export function publicAccount(a: StudioAccountRow) {
  return {
    id: a.id,
    email: a.email,
    first_name: a.first_name,
    last_name: a.last_name,
    phone: a.phone,
    studio_name: a.studio_name,
  };
}

// Session tokens: 32 random bytes (hex), 30-day expiry.
export const SESSION_TTL_DAYS = 30;

export async function createSession(studioAccountId: string): Promise<string> {
  const token = randomBytes(32).toString("hex");
  await sql`
    INSERT INTO studio_sessions (token, studio_account_id, expires_at)
    VALUES (${token}, ${studioAccountId}, now() + (${SESSION_TTL_DAYS} || ' days')::interval)
  `;
  return token;
}

function bearerToken(request: Request): string | null {
  const h = request.headers.get("authorization") ?? "";
  const m = /^Bearer\s+(\S+)$/i.exec(h.trim());
  return m ? m[1] : null;
}

// Returns the account behind a valid (non-expired) session token, or null.
export async function sessionAccount(request: Request): Promise<StudioAccountRow | null> {
  const token = bearerToken(request);
  if (!token) return null;
  try {
    const rows = (await sql`
      SELECT a.id, a.email, a.first_name, a.last_name, a.phone, a.studio_name
      FROM studio_sessions s
      JOIN studio_accounts a ON a.id = s.studio_account_id
      WHERE s.token = ${token} AND s.expires_at > now()
    `) as unknown as StudioAccountRow[];
    return rows[0] ?? null;
  } catch {
    return null;
  }
}

export async function deleteSession(token: string): Promise<void> {
  await sql`DELETE FROM studio_sessions WHERE token = ${token}`;
}

// Opportunistic cleanup of expired sessions (fire-and-forget safe to fail).
export async function pruneExpiredSessions(): Promise<void> {
  try {
    await sql`DELETE FROM studio_sessions WHERE expires_at <= now()`;
  } catch {
    // best effort only
  }
}

// Piano monetizzazione (versione gratuita con banner): chiave namespaced in
// studio_settings — `plan:<account_id>` per l'account, fallback alla chiave
// globale storica `plan`. NESSUN cambio schema (PRIMARY KEY (key) intatta).
export function planKeyFor(accountId: string): string {
  return `plan:${accountId}`;
}

/** "no_ads" solo dopo upgrade verificato, altrimenti "free" (vede i banner). */
export async function planForAccount(accountId: string): Promise<"free" | "no_ads"> {
  try {
    const key = planKeyFor(accountId);
    // NOTA Neon: niente OR con `${}` nella stessa query — due statement espliciti.
    const own = (await sql`SELECT value FROM studio_settings WHERE key = ${key}`) as unknown as {
      value: unknown;
    }[];
    const global = (await sql`SELECT value FROM studio_settings WHERE key = 'plan'`) as unknown as {
      value: unknown;
    }[];
    const raw = String((own[0] ?? global[0])?.value ?? "free")
      .replace(/^"|"$/g, "")
      .trim();
    if (raw === "no_ads") return "no_ads";
  } catch {
    // tabella assente o errore: resta il default gratuito
  }
  return "free";
}
