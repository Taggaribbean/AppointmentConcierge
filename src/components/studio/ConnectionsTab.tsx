// Studio AI — tab Connessioni: collega i canali social (WhatsApp Business,
// Instagram e altri in arrivo). Le credenziali vengono salvate in
// studio_settings con chiave "social_connections" (value jsonb); serviranno
// alla AI quando le connessioni reali verranno attivate (Fase 2).
import { useEffect, useState } from "react";
import { api, type StudioSettings } from "./api";
import { Btn, ErrorNote, Field, inputCls, SuccessNote } from "./ui";
import { ConnectRequestForm, ConnectRequestStatus } from "./ConnectAssist";
import { LegalConsentPanel, type LegalState } from "./LegalConsentPanel";

export interface SocialConnections {
  whatsapp: {
    waba_id: string;
    phone_number_id: string;
    access_token: string;
    app_id: string;
    app_secret: string;
    // Pagina Facebook collegata con "Connetti con Meta" (OAuth).
    page_id?: string;
    page_name?: string;
    // Numero WhatsApp Business (display) restituito da Meta, se concesso.
    display_phone_number?: string;
    verified_name?: string;
  };
  instagram: {
    username: string;
    user_id: string;
    access_token: string;
    app_id: string;
    app_secret: string;
    page_id?: string;
    page_name?: string;
  };
}

const EMPTY: SocialConnections = {
  whatsapp: { waba_id: "", phone_number_id: "", access_token: "", app_id: "", app_secret: "", page_id: "", page_name: "", display_phone_number: "", verified_name: "" },
  instagram: { username: "", user_id: "", access_token: "", app_id: "", app_secret: "", page_id: "", page_name: "" },
};

const hasSecret = (o: { access_token?: string; app_secret?: string }) =>
  Boolean(o.access_token?.trim()) || Boolean(o.app_secret?.trim());
const maskSaved = (v: unknown) => (typeof v === "string" && v.trim() !== "" ? "•••••••• salvato" : "");

export function ConnectionsTab() {
  const [conn, setConn] = useState<SocialConnections>(EMPTY);
  // Valori segreti già salvati nel DB: non vengono mai riscaricati nei campi
  // password, ma servono per mantenere il valore se l'utente lascia vuoto.
  const [savedSecrets, setSavedSecrets] = useState<{
    whatsapp: Partial<SocialConnections["whatsapp"]>;
    instagram: Partial<SocialConnections["instagram"]>;
  }>({ whatsapp: {}, instagram: {} });
  const [hasSaved, setHasSaved] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  const [saving, setSaving] = useState(false);
  // Gate legale (Fase 2 GDPR): con sessione titolare, le card di connessione
  // restano nascoste finche DPA + informative non sono accettate. Con sola
  // chiave admin (nessun studio_session) il gate non si applica: le API
  // legali richiedono l'account e risponderebbero 401.
  const [hasSession] = useState(
    () =>
      typeof sessionStorage !== "undefined" &&
      Boolean(sessionStorage.getItem("studio_session")),
  );
  const [legalOk, setLegalOk] = useState<boolean | null>(
    typeof sessionStorage !== "undefined" &&
      Boolean(sessionStorage.getItem("studio_session"))
      ? null
      : true,
  );
  // Esito del ritorno da "Connetti con Meta" (/api/studio/meta/callback
  // redirige qui con ?meta=connected|error): messaggio una tantum, poi l'URL
  // torna pulito.
  const [metaMsg, setMetaMsg] = useState("");
  const [metaErr, setMetaErr] = useState("");
  const [metaBusy, setMetaBusy] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined") return;
    const q = new URLSearchParams(window.location.search);
    const meta = q.get("meta");
    if (!meta) return;
    if (meta === "connected") {
      const page = q.get("page");
      setMetaMsg(
        page
          ? `Meta collegato: WhatsApp e Instagram sono connessi alla Pagina \u201c${page}\u201d.`
          : "Meta collegato: WhatsApp e Instagram sono connessi.",
      );
    } else if (meta === "error") {
      setMetaErr(q.get("reason") || "Connessione con Meta non riuscita. Riprova.");
    }
    q.delete("meta");
    q.delete("reason");
    q.delete("page");
    const rest = q.toString();
    window.history.replaceState(
      {},
      "",
      `${window.location.pathname}${rest ? `?${rest}` : ""}${window.location.hash}`,
    );
  }, []);

  const startMetaConnect = async () => {
    setMetaBusy(true);
    setMetaErr("");
    setMetaMsg("");
    try {
      const d = await api<{ url: string }>("/api/studio/meta/connect");
      window.location.href = d.url;
    } catch (e) {
      setMetaErr((e as Error).message);
      setMetaBusy(false);
    }
  };

  useEffect(() => {
    if (!hasSession) return;
    api<LegalState>("/api/studio/legal")
      .then((d) =>
        setLegalOk(Boolean(d.accepted.dpa && d.accepted.privacy && d.accepted.clients)),
      )
      .catch(() => setLegalOk(false));
  }, [hasSession]);

  const load = () => {
    setLoading(true);
    api<{ settings: StudioSettings }>("/api/studio/settings")
      .then((d) => {
        const s = d.settings.social_connections as
          | {
              whatsapp?: Partial<SocialConnections["whatsapp"]>;
              instagram?: Partial<SocialConnections["instagram"]>;
            }
          | undefined;
        if (s) {
          setHasSaved(true);
          const w = s.whatsapp ?? {};
          const ig = s.instagram ?? {};
          setConn({
            whatsapp: {
              waba_id: typeof w.waba_id === "string" ? w.waba_id : "",
              phone_number_id: typeof w.phone_number_id === "string" ? w.phone_number_id : "",
              access_token: "", // campo password: mai riscaricato
              app_id: typeof w.app_id === "string" ? w.app_id : "",
              app_secret: "", // campo password: mai riscaricato
              page_id: typeof w.page_id === "string" ? w.page_id : "",
              page_name: typeof w.page_name === "string" ? w.page_name : "",
              display_phone_number:
                typeof w.display_phone_number === "string" ? w.display_phone_number : "",
              verified_name: typeof w.verified_name === "string" ? w.verified_name : "",
            },
            instagram: {
              username: typeof ig.username === "string" ? ig.username : "",
              user_id: typeof ig.user_id === "string" ? ig.user_id : "",
              access_token: "",
              app_id: typeof ig.app_id === "string" ? ig.app_id : "",
              app_secret: "",
              page_id: typeof ig.page_id === "string" ? ig.page_id : "",
              page_name: typeof ig.page_name === "string" ? ig.page_name : "",
            },
          });
          setSavedSecrets({
            whatsapp: {
              access_token: typeof w.access_token === "string" ? w.access_token : "",
              app_secret: typeof w.app_secret === "string" ? w.app_secret : "",
            },
            instagram: {
              access_token: typeof ig.access_token === "string" ? ig.access_token : "",
              app_secret: typeof ig.app_secret === "string" ? ig.app_secret : "",
            },
          });
        }
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  };
  useEffect(load, []);

  const setW = (k: keyof SocialConnections["whatsapp"], v: string) =>
    setConn((prev) => ({ ...prev, whatsapp: { ...prev.whatsapp, [k]: v } }));
  const setI = (k: keyof SocialConnections["instagram"], v: string) =>
    setConn((prev) => ({ ...prev, instagram: { ...prev.instagram, [k]: v } }));

  const save = async () => {
    setSaving(true);
    setError("");
    setSaved("");
    try {
      // Token/secret: campo vuoto = mantieni il valore già salvato. Per
      // Instagram, se non ne ha uno tutto suo, riusa quello di WhatsApp.
      const waToken = conn.whatsapp.access_token.trim() || savedSecrets.whatsapp.access_token || "";
      const waSecret = conn.whatsapp.app_secret.trim() || savedSecrets.whatsapp.app_secret || "";
      const igToken =
        conn.instagram.access_token.trim() || savedSecrets.instagram.access_token || waToken || "";
      const igSecret =
        conn.instagram.app_secret.trim() || savedSecrets.instagram.app_secret || waSecret || "";
      const payload: SocialConnections = {
        whatsapp: {
          waba_id: conn.whatsapp.waba_id.trim(),
          phone_number_id: conn.whatsapp.phone_number_id.trim(),
          access_token: waToken,
          app_id: conn.whatsapp.app_id.trim(),
          app_secret: waSecret,
          page_id: (conn.whatsapp.page_id ?? "").trim(),
          page_name: (conn.whatsapp.page_name ?? "").trim(),
          display_phone_number: (conn.whatsapp.display_phone_number ?? "").trim(),
          verified_name: (conn.whatsapp.verified_name ?? "").trim(),
        },
        instagram: {
          username: conn.instagram.username.trim(),
          user_id: conn.instagram.user_id.trim(),
          access_token: igToken,
          // App ID riusato da WhatsApp se lasciato vuoto
          app_id: conn.instagram.app_id.trim() || conn.whatsapp.app_id.trim(),
          app_secret: igSecret,
          page_id: (conn.instagram.page_id ?? "").trim(),
          page_name: (conn.instagram.page_name ?? "").trim(),
        },
      };
      await api("/api/studio/settings", {
        method: "PUT",
        body: { key: "social_connections", value: payload },
      });
      setHasSaved(true);
      setSavedSecrets({
        whatsapp: { access_token: waToken, app_secret: waSecret },
        instagram: { access_token: igToken, app_secret: igSecret },
      });
      // I campi password tornano vuoti: rimangono mascherati ("••••• salvato").
      setConn((prev) => ({
        ...prev,
        whatsapp: { ...prev.whatsapp, access_token: "", app_secret: "" },
        instagram: { ...prev.instagram, access_token: "", app_secret: "" },
      }));
      setSaved("Connessioni salvate.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const waConnected =
    hasSaved &&
    (conn.whatsapp.waba_id.trim() !== "" ||
      conn.whatsapp.phone_number_id.trim() !== "" ||
      conn.whatsapp.app_id.trim() !== "" ||
      hasSecret(savedSecrets.whatsapp));
  const igConnected =
    hasSaved &&
    (conn.instagram.username.trim() !== "" ||
      conn.instagram.user_id.trim() !== "" ||
      conn.instagram.app_id.trim() !== "" ||
      hasSecret(savedSecrets.instagram));

  return (
    <section>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Connessioni</h2>
          <p className="mt-1 max-w-2xl text-sm text-slate-500">
            Collega i tuoi canali social: la AI li userà per leggere le conversazioni,
            aggiornare l&apos;anagrafica clienti e rispondere al posto tuo. Puoi salvare le
            credenziali fin da ora: le connessioni reali si attiveranno in Fase 2.
          </p>
        </div>
        <Btn onClick={save} disabled={saving}>
          {saving ? "Salvataggio…" : "Salva connessioni"}
        </Btn>
      </div>
      <ErrorNote message={error} />
      <SuccessNote message={saved} />
      <ErrorNote message={metaErr} />
      <SuccessNote message={metaMsg} />
      {loading ? (
        <p className="py-10 text-center text-slate-400">Caricamento…</p>
      ) : hasSession && legalOk === false ? (
        <div className="rounded-2xl border-2 border-amber-300 bg-amber-50 p-5">
          <h3 className="text-lg font-bold text-slate-900">
            Prima di collegare i social: legale e privacy
          </h3>
          <p className="mt-1 text-sm text-slate-600">
            Leggi e accetta l&apos;accordo sul trattamento dei dati (DPA) e le
            informative privacy: solo dopo potrai collegare WhatsApp e Instagram.
          </p>
          <div className="mt-3 rounded-xl bg-white p-4">
            <LegalConsentPanel onAccepted={() => setLegalOk(true)} />
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {hasSession && (
            <MetaConnectCard
              busy={metaBusy}
              onConnect={startMetaConnect}
              conn={conn}
              waConnected={waConnected}
              igConnected={igConnected}
            />
          )}
          <AssistedCard />
          <WhatsAppCard
            conn={conn}
            savedSecrets={savedSecrets.whatsapp}
            connected={waConnected}
            setField={setW}
          />
          <InstagramCard
            conn={conn}
            savedSecrets={savedSecrets.instagram}
            connected={igConnected}
            setField={setI}
            whatsappConnected={waConnected}
          />
          <ComingSoonCard />
        </div>
      )}
    </section>
  );
}

function ConnBadge({ connected }: { connected: boolean }) {
  return connected ? (
    <span className="inline-flex shrink-0 rounded-full bg-green-100 px-2.5 py-0.5 text-xs font-semibold text-green-700">
      ✓ Collegato
    </span>
  ) : (
    <span className="inline-flex shrink-0 rounded-full bg-slate-200 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
      Non collegato
    </span>
  );
}

function SecretInput({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
}) {
  return (
    <input
      type="password"
      autoComplete="off"
      spellCheck={false}
      className={inputCls}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
    />
  );
}

function Guide({ steps }: { steps: { title: string; body: string }[] }) {
  return (
    <div className="mt-5 rounded-xl bg-slate-50 p-4">
      <p className="mb-3 text-sm font-bold text-slate-700">
        📖 Dove trovare questi dati — istruzioni passo passo
      </p>
      <ol className="space-y-2.5">
        {steps.map((s, i) => (
          <li key={i} className="flex gap-2 text-sm text-slate-600">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-amber-500 text-[11px] font-bold text-slate-950">
              {i + 1}
            </span>
            <span>
              <strong className="font-semibold text-slate-800">{s.title}</strong> — {s.body}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

function WhatsAppCard({
  conn,
  savedSecrets,
  connected,
  setField,
}: {
  conn: SocialConnections;
  savedSecrets: Partial<SocialConnections["whatsapp"]>;
  connected: boolean;
  setField: (k: keyof SocialConnections["whatsapp"], v: string) => void;
}) {
  const tokenSaved = maskSaved(savedSecrets?.access_token) !== "";
  const secretSaved = maskSaved(savedSecrets?.app_secret) !== "";
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="text-2xl">💬</span>
          <div>
            <h3 className="text-lg font-bold text-slate-900">WhatsApp Business</h3>
            <p className="text-sm text-slate-500">
              Ricevi e rispondi ai messaggi dei clienti dal tuo numero aziendale.
            </p>
          </div>
        </div>
        <ConnBadge connected={connected} />
      </div>
      <div className="space-y-3">
        <div className="grid gap-3 md:grid-cols-2">
          <Field label="ID Azienda WhatsApp (WABA ID)">
            <input
              className={inputCls}
              value={conn.whatsapp.waba_id}
              onChange={(e) => setField("waba_id", e.target.value)}
              placeholder="es. 112345678901234"
            />
          </Field>
          <Field label="Phone Number ID">
            <input
              className={inputCls}
              value={conn.whatsapp.phone_number_id}
              onChange={(e) => setField("phone_number_id", e.target.value)}
              placeholder="es. 123456789012345"
            />
          </Field>
        </div>
        <Field
          label="Token di accesso (utente di sistema)"
          hint={
            tokenSaved
              ? "Lascia vuoto per mantenere il valore salvato."
              : "Valore sensibile: dopo il salvataggio non verrà più mostrato."
          }
        >
          <SecretInput
            value={conn.whatsapp.access_token}
            onChange={(v) => setField("access_token", v)}
            placeholder={tokenSaved ? "•••••••• salvato" : "Incolla il token generato"}
          />
        </Field>
        <div className="grid gap-3 md:grid-cols-2">
          <Field label="App Meta ID">
            <input
              className={inputCls}
              value={conn.whatsapp.app_id}
              onChange={(e) => setField("app_id", e.target.value)}
              placeholder="es. 1234567890123456"
            />
          </Field>
          <Field
            label="App Meta Secret"
            hint={
              secretSaved
                ? "Lascia vuoto per mantenere il valore salvato."
                : "Valore sensibile: dopo il salvataggio non verrà più mostrato."
            }
          >
            <SecretInput
              value={conn.whatsapp.app_secret}
              onChange={(v) => setField("app_secret", v)}
              placeholder={secretSaved ? "•••••••• salvato" : "Chiave segreta dell'app"}
            />
          </Field>
        </div>
      </div>
      <Guide
        steps={[
          {
            title: "ID Azienda WhatsApp (WABA ID)",
            body: `Apri Meta Business Suite su business.facebook.com (o l'app Meta Business) → seleziona la tua Azienda → vai a WhatsApp Manager dal menu a sinistra → Impostazioni account → Informazioni aziendali. L'ID Azienda è il numero mostrato lì (es. 112345678901234).`,
          },
          {
            title: "Phone Number ID",
            body: `Sempre in WhatsApp Manager: Impostazioni account → Numeri di telefono → apri il numero del tuo studio. Il Phone Number ID compare nella schermata del numero (es. 123456789012345): è un codice diverso dal numero stesso.`,
          },
          {
            title: "Token di accesso (utente di sistema)",
            body: `In WhatsApp Manager: Impostazioni account → Utenti → Utenti di sistema → se non esiste, Aggiungi un utente → Genera token. Seleziona il numero e spunta le autorizzazioni: whatsapp_business_messaging, whatsapp_business_management, instagram_basic, instagram_manage_messages, pages_read_engagement, business_management. Imposta Scadenza: Mai → Genera token. Copia subito il token: non verrà più mostrato.`,
          },
          {
            title: "App Meta ID & App Meta Secret",
            body: `Vai su developers.facebook.com → Le mie app → apri la tua app (se non ce l'hai: Crea app → tipo Business). In Impostazioni → Base trovi l'ID App; per la Chiave segreta app clicca su "Mostra" e copia il valore (serve la password del tuo account Facebook).`,
          },
        ]}
      />
    </div>
  );
}

function InstagramCard({
  conn,
  savedSecrets,
  connected,
  setField,
  whatsappConnected,
}: {
  conn: SocialConnections;
  savedSecrets: Partial<SocialConnections["instagram"]>;
  connected: boolean;
  setField: (k: keyof SocialConnections["instagram"], v: string) => void;
  whatsappConnected: boolean;
}) {
  const tokenSaved = maskSaved(savedSecrets?.access_token) !== "";
  const secretSaved = maskSaved(savedSecrets?.app_secret) !== "";
  const tokenPh = tokenSaved
    ? "•••••••• salvato"
    : whatsappConnected
      ? "Riusa il token di WhatsApp — lascia vuoto"
      : "Incolla il token generato";
  const secretPh = secretSaved
    ? "•••••••• salvato"
    : whatsappConnected
      ? "Riusa il secret di WhatsApp — lascia vuoto"
      : "Chiave segreta dell'app";
  const reusePh = whatsappConnected
    ? "App e token Meta di WhatsApp — lascia vuoto per riusarli"
    : "App e token Meta (le stesse di WhatsApp)";
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="text-2xl">📸</span>
          <div>
            <h3 className="text-lg font-bold text-slate-900">Instagram</h3>
            <p className="text-sm text-slate-500">
              Leggi i messaggi in arrivo sul profilo e rispondi ai clienti.
            </p>
          </div>
        </div>
        <ConnBadge connected={connected} />
      </div>
      <div className="space-y-3">
        <div className="grid gap-3 md:grid-cols-2">
          <Field label="Username Instagram">
            <input
              className={inputCls}
              value={conn.instagram.username}
              onChange={(e) => setField("username", e.target.value)}
              placeholder="es. tuostudio.nails"
            />
          </Field>
          <Field label="ID numerico account Instagram">
            <input
              className={inputCls}
              value={conn.instagram.user_id}
              onChange={(e) => setField("user_id", e.target.value)}
              placeholder="Recuperato via API in Fase 2"
            />
          </Field>
        </div>
        <Field
          label="Token di accesso"
          hint={
            whatsappConnected
              ? "Lascia vuoto: verrà riusato il token di WhatsApp."
              : tokenSaved
                ? "Lascia vuoto per mantenere il valore salvato."
                : "Valore sensibile: dopo il salvataggio non verrà più mostrato."
          }
        >
          <SecretInput
            value={conn.instagram.access_token}
            onChange={(v) => setField("access_token", v)}
            placeholder={tokenPh}
          />
        </Field>
        <div className="grid gap-3 md:grid-cols-2">
          <Field label="App Meta ID" hint={whatsappConnected ? "Se vuoto, riusa quello di WhatsApp." : undefined}>
            <input
              className={inputCls}
              value={conn.instagram.app_id}
              onChange={(e) => setField("app_id", e.target.value)}
              placeholder={reusePh}
            />
          </Field>
          <Field
            label="App Meta Secret"
            hint={
              whatsappConnected
                ? "Se vuoto, riusa il secret di WhatsApp."
                : secretSaved
                  ? "Lascia vuoto per mantenere il valore salvato."
                  : "Valore sensibile: dopo il salvataggio non verrà più mostrato."
            }
          >
            <SecretInput
              value={conn.instagram.app_secret}
              onChange={(v) => setField("app_secret", v)}
              placeholder={secretPh}
            />
          </Field>
        </div>
        <div className="rounded-lg border border-indigo-100 bg-indigo-50 px-3 py-2 text-sm text-indigo-800">
          <strong className="font-semibold">Nota:</strong> per Instagram servono le stesse app e
          token Meta di WhatsApp. Se le hai già compilate nella card sopra, lascia vuoti App ID,
          Secret e Token: al salvataggio vengono riusati automaticamente.
        </div>
      </div>
      <Guide
        steps={[
          {
            title: "Username Instagram",
            body: `Il nome utente del profilo da collegare (es. tuostudio.nails), senza la @.`,
          },
          {
            title: "ID numerico dell'account Instagram",
            body: `Non è visibile nell'app: si recupera tramite API. In Fase 2 lo preleviamo in automatico, quindi puoi lasciare il campo vuoto.`,
          },
          {
            title: "App Meta ID & App Meta Secret",
            body: `Sono le stesse della connessione WhatsApp: developers.facebook.com → Le mie app → Impostazioni → Base → ID App e Chiave segreta app (clic su "Mostra").`,
          },
          {
            title: "Token di accesso",
            body: `Lo stesso token generato per WhatsApp come utente di sistema (permessi instagram_basic e instagram_manage_messages, scadenza Mai). Se hai già compilato la card WhatsApp, lascia vuoto: lo riusiamo noi.`,
          },
        ]}
      />
    </div>
  );
}

function MetaConnectCard({
  busy,
  onConnect,
  conn,
  waConnected,
  igConnected,
}: {
  busy: boolean;
  onConnect: () => void;
  conn: SocialConnections;
  waConnected: boolean;
  igConnected: boolean;
}) {
  const pageName = (conn.whatsapp.page_name || conn.instagram.page_name || "").trim();
  const pageId = (conn.whatsapp.page_id || conn.instagram.page_id || "").trim();
  const igHandle = conn.instagram.username.trim();
  const waNumber = (conn.whatsapp.display_phone_number || "").trim();
  const waId = (conn.whatsapp.phone_number_id || "").trim();
  const waLabel = (conn.whatsapp.verified_name || "").trim();
  return (
    <div className="rounded-xl border-2 border-blue-300 bg-blue-50 p-5">
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-2xl">🔗</span>
        <div className="min-w-0 flex-1">
          <h3 className="text-lg font-bold text-slate-900">Connetti con Meta</h3>
          <p className="text-sm text-slate-600">
            Un solo accesso a Facebook: collega in automatico la tua Pagina e l&apos;account
            Instagram business (token della Pagina, ID e username), senza copiare credenziali.
            Dopo il collegamento potrai sempre ritoccare i campi qui sotto.
          </p>
        </div>
        <button
          type="button"
          onClick={onConnect}
          disabled={busy}
          className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:opacity-60"
        >
          {busy ? "Apertura di Facebook…" : "Connetti con Meta"}
        </button>
      </div>
      {(waConnected || igConnected) && (
        <div className="mt-4 rounded-xl bg-white p-4 text-sm">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
            Collegamento attivo
          </p>
          <ul className="space-y-1.5 text-slate-700">
            <li>
              <span className="font-semibold text-slate-900">Pagina Facebook:</span>{" "}
              {pageName || (pageId ? `ID ${pageId}` : "—")}
            </li>
            <li>
              <span className="font-semibold text-slate-900">Instagram:</span>{" "}
              {igHandle ? `@${igHandle}` : conn.instagram.user_id ? `ID ${conn.instagram.user_id}` : "—"}
            </li>
            <li>
              <span className="font-semibold text-slate-900">WhatsApp Business:</span>{" "}
              {waNumber || waId
                ? `${waNumber || waId}${waLabel ? ` (${waLabel})` : ""}`
                : waConnected
                  ? "Meta non ha concesso l\u2019accesso WhatsApp: inserisci WABA ID e Phone Number ID a mano qui sotto."
                  : "—"}
            </li>
          </ul>
        </div>
      )}
    </div>
  );
}

function AssistedCard() {
  const [sentTick, setSentTick] = useState(0);
  return (
    <div className="rounded-xl border-2 border-amber-300 bg-amber-50 p-5">
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-2xl">✨</span>
        <div>
          <h3 className="text-lg font-bold text-slate-900">Ti connettiamo noi</h3>
          <p className="text-sm text-slate-600">
            Non vuoi impazzire con le credenziali Meta? Lascia il tuo numero WhatsApp e
            la tua pagina Instagram: il nostro team completa la connessione dietro le
            quinte e ti scrive quando è pronta.
          </p>
        </div>
      </div>
      <div className="mt-3 rounded-lg bg-white p-4">
        <ConnectRequestForm
          onSent={() => {
            setSentTick((t) => t + 1);
            window.dispatchEvent(new Event("studio:connect-request-sent"));
          }}
        />
      </div>
      <div className="mt-3" key={sentTick}>
        <ConnectRequestStatus />
      </div>
    </div>
  );
}

function ComingSoonCard() {
  return (
    <div className="rounded-xl border-2 border-dashed border-slate-300 bg-white p-5">
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-2xl">📱</span>
        <div>
          <h3 className="text-lg font-bold text-slate-900">Altri social (in arrivo)</h3>
          <p className="text-sm text-slate-500">
            Telegram, Facebook Messenger e altri canali saranno disponibili nelle prossime
            versioni, con lo stesso pannello di connessione.
          </p>
        </div>
        <span className="ml-auto inline-flex rounded-full bg-indigo-100 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
          Disponibile prossimamente
        </span>
      </div>
    </div>
  );
}