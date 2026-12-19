// Studio AI — client-side helpers for the /api/studio/* endpoints.
// The APIs are TanStack server-handler routes (src/routes/api/studio/*); the UI
// only talks to them via fetch, sending the shared admin key from sessionStorage
// (same key/mechanism as the /admin panel).

export interface StudioService {
  id: string;
  name: string;
  description: string | null;
  duration_minutes: number | null;
  price_cents: number | null;
  price_currency: string;
  category: string | null;
  active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface StudioClient {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  instagram: string | null;
  notes: string | null;
  custom_fields: Record<string, string>;
  source: string | null;
  created_at: string;
  updated_at: string;
}

export type AppointmentStatus = "pending" | "confirmed" | "completed" | "cancelled";

export interface StudioAppointment {
  id: string;
  client_id: string | null;
  service_id: string | null;
  starts_at: string;
  duration_minutes: number | null;
  status: AppointmentStatus;
  notes: string | null;
  created_at: string;
  updated_at: string;
  client_name?: string | null;
  service_name?: string | null;
  service_price_cents?: number | null;
}

export interface StudioList {
  id: string;
  name: string;
  description: string | null;
  created_at: string;
  members_count?: number;
}

export interface StudioMember {
  id: string;
  email: string;
  name: string | null;
  created_at: string;
}

export interface StudioEmailSend {
  id: string;
  list_id: string | null;
  list_name: string;
  subject: string;
  total_count: number;
  sent_count: number;
  skipped_count: number;
  error_count: number;
  created_at: string;
}

export interface StudioCustomField {
  id: string;
  label: string;
  field_type: "text" | "number" | "date" | "select";
  options: string[] | null;
  active: boolean;
  sort_order: number;
  created_at: string;
}

export interface StudioSettings {
  [key: string]: unknown;
}

export interface BusinessHours {
  [day: string]: { open: string; close: string; open_day: boolean };
}

export interface StudioAccount {
  id: string;
  email: string;
  first_name: string;
  last_name: string;
  phone: string | null;
  studio_name: string;
  // Piano dell'account (monetizzazione versione gratuita): "free" (default,
  // vede i banner pubblicitari) oppure "no_ads" (upgrade: niente banner).
  plan?: "free" | "no_ads";
}

/** Piano normalizzato: tutto ciò che non è "no_ads" è piano gratuito. */
export function isNoAdsPlan(plan: unknown): boolean {
  return plan === "no_ads";
}

/** Generic authenticated fetch against /api/studio/* paths. */
export async function api<T>(
  path: string,
  init?: { method?: string; body?: unknown },
): Promise<T> {
  const key = sessionStorage.getItem("elevate_admin_key") || "";
  const token = sessionStorage.getItem("studio_session") || "";
  const headers: Record<string, string> = {};
  if (key) headers["x-api-key"] = key;
  if (token) headers["authorization"] = `Bearer ${token}`;
  if (init?.body !== undefined) headers["content-type"] = "application/json";
  const res = await fetch(path, {
    method: init?.method ?? "GET",
    headers,
    body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
  });
  if (!res.ok) {
    let message = `Errore ${res.status}`;
    try {
      const data = await res.json();
      if (data && typeof data.error === "string") message = data.error;
    } catch {
      // keep default message
    }
    throw new Error(message);
  }
  return (await res.json()) as T;
}

export function formatPrice(cents: number | null): string {
  if (cents == null) return "—";
  return `${(cents / 100).toLocaleString("it-IT", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} €`;
}

export function formatDuration(min: number | null): string {
  return min == null ? "—" : `${min} min`;
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("it-IT", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

export function formatTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleTimeString("it-IT", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** Convert a Date to the local "YYYY-MM-DDTHH:mm" format expected by <input type="datetime-local">. */
export function toLocalInput(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(
    d.getHours(),
  )}:${p(d.getMinutes())}`;
}

/** Local YYYY-MM-DD key for grouping appointments into days. */
export function dayKey(iso: string): string {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}