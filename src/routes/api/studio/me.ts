import { createFileRoute } from "@tanstack/react-router";
import { studioAuth } from "~/lib/studio-auth";
import { planForAccount, sessionAccount } from "~/lib/studio-accounts";

// GET /api/studio/me — header `Authorization: Bearer <token>` oppure
// chiave admin `x-api-key`.
// 200 { account } se la sessione è valida, 401 altrimenti.
// L'account include `plan`: "free" (default, vede i banner pubblicitari)
// oppure "no_ads" (upgrade: niente banner). La chiave admin risponde
// is_admin=true con plan "no_ads" (all'admin i banner non si mostrano mai).
// Il piano vive in studio_settings SENZA cambi di schema: chiave namespaced
// `plan:<account_id>`, fallback alla chiave globale storica `plan`.
export const Route = createFileRoute("/api/studio/me")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        if (studioAuth(request)) {
          return Response.json({ account: null, is_admin: true, plan: "no_ads" });
        }
        const account = await sessionAccount(request);
        if (!account) {
          return Response.json({ error: "Sessione non valida o scaduta" }, { status: 401 });
        }
        const plan = await planForAccount(account.id);
        const { id, email, first_name, last_name, phone, studio_name } = account;
        return Response.json({
          account: { id, email, first_name, last_name, phone, studio_name, plan },
          plan,
        });
      },
    },
  },
});
