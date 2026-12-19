import { createFileRoute } from "@tanstack/react-router";
import { requireStudioAccount } from "~/lib/studio-leads";
import {
  META_CONFIG_MISSING_MESSAGE,
  buildAuthUrl,
  createMetaState,
  metaConfig,
  redirectUriFor,
} from "~/lib/studio-meta";

const err = (m: string, s = 400) => Response.json({ error: m }, { status: s });

// GET /api/studio/meta/connect — avvia il dialog OAuth di Facebook ("Connetti
// con Meta"). Richiede la sessione del titolare (Bearer). Crea uno state
// monouso legato all'account e restituisce { url } del dialog: il client
// naviga su quell'URL (un click). Al ritorno Meta chiama
// /api/studio/meta/callback, che consuma lo state e salva Pagina + Instagram.
export const Route = createFileRoute("/api/studio/meta/connect")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const __acc = await requireStudioAccount(request);
        if (__acc instanceof Response) return __acc;
        const account = __acc as { id: string };

        const cfg = metaConfig();
        if (!cfg) return err(META_CONFIG_MISSING_MESSAGE, 503);

        try {
          const redirectUri = redirectUriFor();
          const state = await createMetaState(account.id, redirectUri);
          const url = buildAuthUrl(cfg, redirectUri, state);
          return Response.json({ url });
        } catch (e) {
          console.error("studio meta connect error", e);
          return err("Impossibile avviare la connessione con Meta. Riprova tra poco.", 500);
        }
      },
    },
  },
});
