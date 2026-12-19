// Shared auth guard for the /api/studio/* endpoints.
// Same protection as the existing /admin panel: the caller must present the
// admin API key via the `x-api-key` header (the admin UI stores it in
// sessionStorage under `elevate_admin_key`).
export const STUDIO_ADMIN_KEY = "elevate-admin-2026";

import { sessionAccount } from "./studio-accounts";

export function studioAuth(request: Request): boolean {
  return request.headers.get("x-api-key") === STUDIO_ADMIN_KEY;
}

// Async guard for the existing /api/studio/* endpoints: the admin key still
// works exactly as before; a valid `Authorization: Bearer <token>` session
// (studio_accounts login) grants the same access.
export async function studioAuthAsync(request: Request): Promise<boolean> {
  if (studioAuth(request)) return true;
  return (await sessionAccount(request)) !== null;
}