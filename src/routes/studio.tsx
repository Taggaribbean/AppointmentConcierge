// AppointmentConcierge — dashboard titolare dello studio.
// Raggiungibile solo all'URL diretto /studio (volutamente NON linkato dalla nav
// principale del sito e NON presente in sitemap/robots).
// Login: chiave admin condivisa col pannello /admin (sessionStorage
// `elevate_admin_key`), verificata contro l'endpoint esistente /api/studio/services.
// Oppure account titolare: registrazione gratuita (POST /api/studio/register) e
// accesso con email+password (POST /api/studio/login) con token Bearer salvato in
// sessionStorage (`studio_session`) — MAI nel localStorage.
// Tabs controllate dal query param `?tab=overview|services|clients|appointments|lists|leads|connections|demo|settings`.
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { AppointmentsTab } from "~/components/studio/AppointmentsTab";
import { ClientsTab } from "~/components/studio/ClientsTab";
import { ConnectionsTab } from "~/components/studio/ConnectionsTab";
import { DemoChatTab } from "~/components/studio/DemoChatTab";
import { LeadsTab } from "~/components/studio/LeadsTab";
import { ListsTab } from "~/components/studio/ListsTab";
import { OnboardingWizard, useOnboardingState } from "~/components/studio/OnboardingWizard";
import { OverviewTab } from "~/components/studio/OverviewTab";
import { ServicesTab } from "~/components/studio/ServicesTab";
import { SettingsTab } from "~/components/studio/SettingsTab";
import { api, isNoAdsPlan, type StudioAccount } from "~/components/studio/api";
import { PrivacyNoticeModal } from "~/components/studio/PrivacyNotice";
import StudioInstallBanner from "~/components/StudioInstallBanner";
import { StudioAdSlot } from "~/components/studio/StudioAdSlot";

const TABS = [
  { id: "overview", label: "Riepilogo", icon: "📊" },
  { id: "services", label: "Servizi", icon: "✂️" },
  { id: "clients", label: "Clienti", icon: "👥" },
  { id: "appointments", label: "Prenotazioni", icon: "📅" },
  { id: "lists", label: "Liste", icon: "📬" },
  { id: "leads", label: "Lead", icon: "🎯" },
  { id: "connections", label: "Connessioni", icon: "🔌" },
  { id: "demo", label: "Demo chat", icon: "💬" },
  { id: "settings", label: "Impostazioni", icon: "⚙️" },
] as const;

type TabId = (typeof TABS)[number]["id"];

function isValidTab(v: unknown): v is TabId {
  return TABS.some((t) => t.id === v);
}

export const Route = createFileRoute("/studio")({
  validateSearch: (search: Record<string, unknown>) => {
    // Only carry a VALID tab — no default insertion, so /studio answers 200
    // directly instead of 307-redirecting to /studio?tab=services.
    const out: Record<string, unknown> = {};
    if (isValidTab(search.tab)) out.tab = search.tab;
    // Esito del ritorno da "Connetti con Meta" (callback OAuth): portati dietro
    // nel search della route così la tab Connessioni li legge al mount.
    if (typeof search.meta === "string") out.meta = search.meta;
    if (typeof search.reason === "string") out.reason = search.reason;
    if (typeof search.page === "string") out.page = search.page;
    return out;
  },
  component: StudioPage,
});

function StudioPage() {
  const search = Route.useSearch();
  const tab = (search.tab ?? "overview") as TabId;
  const navigate = useNavigate();
  const [authed, setAuthed] = useState(false);
  const [checking, setChecking] = useState(true);
  const [account, setAccount] = useState<StudioAccount | null>(null);
  const [adminKey, setAdminKey] = useState(false);
  // Wizard "5 minuti per partire": solo account titolari (mai chiave admin).
  const onboarding = useOnboardingState(account?.id ?? null, adminKey);
  // Pulsante sidebar che riapre la guida "Installalo sul telefono".
  const [installOpen, setInstallOpen] = useState(false);
  // Sidebar collassabile (desktop): compressa = sole icone, stato in sessionStorage.
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return sessionStorage.getItem("studio_sidebar_collapsed") === "1";
    } catch {
      return false;
    }
  });
  const toggleCollapsed = () => {
    setCollapsed((c) => {
      const next = !c;
      try {
        sessionStorage.setItem("studio_sidebar_collapsed", next ? "1" : "0");
      } catch {
        // storage non disponibile: vale solo per la sessione
      }
      return next;
    });
  };
  // Popup modifica prenotazione (tab Prenotazioni): quando il modale di
  // conferma/modifica e' aperto, la sidebar collassa per dare spazio al
  // calendario; alla chiusura si ripristina lo stato precedente (se l'utente
  // l'aveva gia' collassata, resta collassata). Eventi CustomEvent da
  // AppointmentsTab/CalendarChatView: "studio:collapse-sidebar" /
  // "studio:restore-sidebar".
  const prevCollapsedRef = useRef<boolean | null>(null);
  useEffect(() => {
    const collapse = () => {
      setCollapsed((c) => {
        if (prevCollapsedRef.current == null) prevCollapsedRef.current = c;
        if (!c) {
          try {
            sessionStorage.setItem("studio_sidebar_collapsed", "1");
          } catch {
            // ignora
          }
          return true;
        }
        return c;
      });
    };
    const restore = () => {
      const prev = prevCollapsedRef.current;
      prevCollapsedRef.current = null;
      if (prev === false) {
        setCollapsed(false);
        try {
          sessionStorage.setItem("studio_sidebar_collapsed", "0");
        } catch {
          // ignora
        }
      }
    };
    window.addEventListener("studio:collapse-sidebar", collapse);
    window.addEventListener("studio:restore-sidebar", restore);
    return () => {
      window.removeEventListener("studio:collapse-sidebar", collapse);
      window.removeEventListener("studio:restore-sidebar", restore);
    };
  }, []);

  useEffect(() => {
    const k = sessionStorage.getItem("elevate_admin_key");
    const token = sessionStorage.getItem("studio_session");
    if (!k && !token) {
      setChecking(false);
      return;
    }
    if (token && !k) {
      // Account email+password: verifica la sessione Bearer e mostra il nome del centro.
      api<{ account: StudioAccount }>("/api/studio/me")
        .then((d) => {
          setAccount(d.account);
          setAdminKey(false);
          setAuthed(true);
        })
        .catch(() => setAuthed(false))
        .finally(() => setChecking(false));
      return;
    }
    // Chiave admin (con o senza sessione presente): resta il comportamento attuale.
    fetch("/api/studio/services", { headers: { "x-api-key": k ?? "" } })
      .then((r) => {
        setAdminKey(true);
        setAccount(null);
        setAuthed(r.ok);
      })
      .catch(() => setAuthed(false))
      .finally(() => setChecking(false));
  }, []);

  if (checking) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-950">
        <p className="text-slate-400">Caricamento…</p>
      </main>
    );
  }

  if (!authed) {
    return <Login onAuthed={() => setAuthed(true)} />;
  }

  const active = tab;
  const go = (id: TabId) => {
    void navigate({ to: "/studio", search: { tab: id }, replace: true });
  };

  return (
    <div className="min-h-screen bg-slate-100 lg:flex">
      <aside className={`bg-slate-950 text-white transition-all lg:min-h-screen lg:shrink-0 ${collapsed ? "lg:w-20" : "lg:w-64"}`}>
        <div className={`flex items-center p-5 ${collapsed ? "lg:flex-col lg:justify-center lg:gap-3" : "justify-between"}`}>
          <div className={`flex items-center gap-2.5 ${collapsed ? "lg:flex-col lg:gap-1" : ""}`}>
            <img src="/images/logo-ac.png" alt="AppointmentConcierge logo" className="h-9 w-9 shrink-0 rounded-lg object-contain bg-white" />
            {!collapsed && (
              <>
                <span className="text-base font-black leading-tight tracking-tight">
                  Appointment
                  <br />
                  <span className="text-amber-400">Concierge</span>
                </span>
                {account && (
                  <span className="block max-w-[9rem] truncate text-xs font-semibold text-slate-400">
                    {account.studio_name}
                  </span>
                )}
              </>
            )}
          </div>
          <button
            className="lg:hidden"
            onClick={() => document.getElementById("studio-nav")?.classList.toggle("hidden")}
          >
            ☰
          </button>
          <button
            onClick={toggleCollapsed}
            aria-label={collapsed ? "Espandi menu" : "Comprimi menu"}
            title={collapsed ? "Espandi menu" : "Comprimi menu"}
            className="hidden rounded-lg border border-slate-700 px-2.5 py-1.5 text-sm font-bold text-slate-300 hover:bg-slate-800 lg:block"
          >
            {collapsed ? "\xbb" : "\xab"}
          </button>
        </div>
        <nav id="studio-nav" className="hidden space-y-1 px-3 pb-5 lg:block">
          {TABS.map((t) => (
            <button
              key={t.id}
              onClick={() => go(t.id)}
              title={collapsed ? t.label : undefined}
              aria-label={t.label}
              className={`flex w-full items-center gap-3 rounded-lg py-3 text-sm font-semibold ${
                collapsed ? "justify-center px-0" : "px-4"
              } ${
                active === t.id
                  ? "bg-amber-500 text-slate-950"
                  : "text-slate-300 hover:bg-slate-800"
              }`}
            >
              <span>{t.icon}</span>
              {!collapsed && t.label}
            </button>
          ))}
        </nav>
        <div className={`hidden space-y-2 pb-5 lg:block ${collapsed ? "px-2" : "px-5"}`}>
          <button
            onClick={() => setInstallOpen(true)}
            title="Installalo sul telefono/PC"
            aria-label="Installalo sul telefono/PC"
            className="w-full rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-2 text-sm font-bold text-amber-300 hover:bg-amber-500/20"
          >
            {collapsed ? "📲" : "📲 Installalo sul telefono/PC"}
          </button>
          <button
            onClick={() => {
              sessionStorage.removeItem("elevate_admin_key");
              sessionStorage.removeItem("studio_session");
              setAuthed(false);
              setAccount(null);
              setAdminKey(false);
            }}
            title="Esci"
            aria-label="Esci"
            className="w-full rounded-lg border border-slate-700 px-4 py-2 text-sm font-semibold text-slate-300 hover:bg-slate-800"
          >
            {collapsed ? "\u23fb" : "Esci"}
          </button>
        </div>
      </aside>
      <main className="min-w-0 flex-1">
        <header className="flex items-center justify-between border-b bg-white px-5 py-4">
          <div className="flex items-center gap-3">
            <img src="/images/logo-ac.png" alt="AppointmentConcierge logo" className="hidden h-11 w-11 rounded-xl bg-white object-contain p-1 shadow-sm sm:block" />
            <div className="leading-tight">
              <h1 className="flex flex-wrap items-center gap-x-2 text-xl font-black tracking-tight text-slate-900 sm:text-2xl">
                <span>
                  Appointment
                  <span className="bg-gradient-to-r from-amber-500 to-orange-600 bg-clip-text text-transparent">
                    Concierge
                  </span>
                </span>
                {account && (
                  <span className="rounded-lg bg-amber-100 px-2 py-0.5 text-sm font-bold text-amber-800">
                    {account.studio_name}
                  </span>
                )}
              </h1>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                {TABS.find((t) => t.id === active)?.label}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <button
              onClick={() => setInstallOpen(true)}
              aria-label="Installalo sul telefono/PC"
              title="Installalo sul telefono/PC"
              className="rounded-lg px-3 py-1.5 text-base hover:bg-slate-100 lg:hidden"
            >
              📲
            </button>
            <button
              onClick={() => {
                sessionStorage.removeItem("elevate_admin_key");
                sessionStorage.removeItem("studio_session");
                setAuthed(false);
                setAccount(null);
                setAdminKey(false);
              }}
              className="rounded-lg px-3 py-1.5 text-sm font-semibold text-slate-600 hover:bg-slate-100 lg:hidden"
            >
              Esci
            </button>
          </div>
        </header>
        <div className="p-5 md:p-8">
          {onboarding.show && (
            <OnboardingWizard
              onComplete={onboarding.complete}
              onSnooze={onboarding.snooze}
              onGoConnections={() => go("connections")}
            />
          )}
          {/* Banner pubblicitari (versione gratuita): visibili solo col piano
              free — l'upgrade no_ads li nasconde. Mai nella landing. */}
          {!adminKey && !isNoAdsPlan(account?.plan) && (
            <div className="mb-6">
              <StudioAdSlot format="leaderboard" />
            </div>
          )}
          {active === "overview" && <OverviewTab />}
          {active === "services" && <ServicesTab />}
          {active === "clients" && <ClientsTab />}
          {active === "appointments" && <AppointmentsTab />}
          {active === "lists" && <ListsTab />}
          {active === "leads" && <LeadsTab />}
          {active === "connections" && <ConnectionsTab />}
          {active === "demo" && <DemoChatTab />}
          {active === "settings" && <SettingsTab />}
          {/* Secondo slot in fondo (solo piano free): rettangolo discreto. */}
          {!adminKey && !isNoAdsPlan(account?.plan) && (
            <div className="mt-6">
              <StudioAdSlot format="rectangle" />
            </div>
          )}
        </div>
      </main>
      {installOpen && (
        <StudioInstallBanner force onClose={() => setInstallOpen(false)} />
      )}
    </div>
  );
}

const PORTRAITS = [
  {
    src: "/uploads/studio-landing/professional-1.jpg",
    alt: "Estetista sorridente in luminoso studio color crema",
    label: "Estetica",
  },
  {
    src: "/uploads/studio-landing/professional-2.jpg",
    alt: "Lashmaker al lavoro: applicazione di extension ciglia con pinzetta di precisione",
    label: "Lashmaker",
  },
  {
    src: "/uploads/studio-landing/professional-3.jpg",
    alt: "Hair stylist che acconcia i capelli lucidi di una cliente in un elegante salone",
    label: "Hair styling",
  },
  {
    src: "/uploads/studio-landing/professional-4.jpg",
    alt: "Nail artist che stende uno smalto rosa nude sulle unghie",
    label: "Nail art",
  },
  {
    src: "/uploads/studio-landing/professional-5.jpg",
    alt: "Make-up artist che applica un blush bronzato dal finish naturale",
    label: "Make-up",
  },
  {
    src: "/uploads/studio-landing/professional-6.jpg",
    alt: "Massaggiatrice al lavoro sulle spalle della cliente, tra candele e asciugamani morbidi",
    label: "Massaggi",
  },
];

function PortraitCard({ src, alt, label }: { src: string; alt: string; label: string }) {
  return (
    <figure className="overflow-hidden rounded-2xl bg-white shadow-md ring-1 ring-amber-100">
      <img src={src} alt={alt} loading="lazy" className="aspect-[3/4] w-full object-cover" />
      <figcaption className="px-2 py-2 text-center text-xs font-bold uppercase tracking-wider text-slate-500">
        {label}
      </figcaption>
    </figure>
  );
}

const SCREENSHOTS = [
  {
    src: "/uploads/studio-landing/appconci-dashboard.png",
    alt: "Schermata Dashboard di AppointmentConcierge con riepilogo dello studio",
    label: "Dashboard",
  },
  {
    src: "/uploads/studio-landing/appconci-calendario.png",
    alt: "Schermata Calendario di AppointmentConcierge con gli appuntamenti della settimana",
    label: "Calendario",
  },
  {
    src: "/uploads/studio-landing/appconci-connessioni.png",
    alt: "Schermata Connessioni di AppointmentConcierge per collegare WhatsApp e Instagram",
    label: "Connessioni",
  },
  {
    src: "/uploads/studio-landing/appconci-mailinglist.png",
    alt: "Schermata Mailing list di AppointmentConcierge con la lista dei contatti",
    label: "Mailing list",
  },
  {
    src: "/uploads/studio-landing/appconci-prenotazioni-chat.png",
    alt: "Schermata Prenotazioni e chat di AppointmentConcierge con la conversazione cliente",
    label: "Prenotazioni e chat",
  },
  {
    src: "/uploads/studio-landing/appconci-istruisci-ai.png",
    alt: "Schermata Istruisci l'AI di AppointmentConcierge per insegnare all'assistente come rispondere",
    label: "Istruisci l'AI",
  },
];

function AppCard({ src, alt, label }: { src: string; alt: string; label: string }) {
  return (
    <figure className="overflow-hidden rounded-2xl bg-white shadow-md ring-1 ring-amber-100">
      <img src={src} alt={alt} loading="lazy" className="aspect-square w-full object-cover object-top" />
      <figcaption className="px-2 py-2 text-center text-xs font-bold uppercase tracking-wider text-slate-500">
        {label}
      </figcaption>
    </figure>
  );
}

function Login({ onAuthed }: { onAuthed: () => void }) {
  const [key, setKey] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  // Login email+password (account titolare)
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [loginBusy, setLoginBusy] = useState(false);

  // Registrazione gratuita
  const [reg, setReg] = useState({
    first_name: "",
    last_name: "",
    email: "",
    phone: "",
    studio_name: "",
    password: "",
    password_confirm: "",
  });
  const [regError, setRegError] = useState("");
  const [regBusy, setRegBusy] = useState(false);
  const [regOk, setRegOk] = useState(false);
  const [privacy, setPrivacy] = useState(false);
  const [terms, setTerms] = useState(false);
  const [marketing, setMarketing] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const regComplete =
    reg.first_name.trim() !== "" &&
    reg.last_name.trim() !== "" &&
    reg.email.trim() !== "" &&
    reg.studio_name.trim() !== "" &&
    reg.password.length >= 8 &&
    reg.password === reg.password_confirm &&
    privacy &&
    terms;

  const login = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const r = await fetch("/api/studio/services", { headers: { "x-api-key": key } });
      if (r.ok) {
        sessionStorage.setItem("elevate_admin_key", key);
        sessionStorage.removeItem("studio_session");
        onAuthed();
      } else {
        setError("Chiave non valida. Riprova.");
      }
    } catch {
      setError("Errore di connessione. Riprova.");
    } finally {
      setBusy(false);
    }
  };

  const loginWithEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginBusy(true);
    setLoginError("");
    try {
      const r = await fetch("/api/studio/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: loginEmail, password: loginPassword }),
      });
      const data = await r.json().catch(() => null);
      if (!r.ok) {
        setLoginError(
          data && typeof data.error === "string"
            ? data.error
            : "Email o password non corrette.",
        );
        return;
      }
      if (!data || typeof data.token !== "string") {
        setLoginError("Risposta non valida dal server. Riprova.");
        return;
      }
      sessionStorage.setItem("studio_session", data.token);
      sessionStorage.removeItem("elevate_admin_key");
      onAuthed();
    } catch {
      setLoginError("Errore di connessione. Riprova.");
    } finally {
      setLoginBusy(false);
    }
  };

  const register = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegBusy(true);
    setRegError("");
    setRegOk(false);
    try {
      const r = await fetch("/api/studio/register", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          first_name: reg.first_name,
          last_name: reg.last_name,
          email: reg.email,
          phone: reg.phone,
          studio_name: reg.studio_name,
          password: reg.password,
          password_confirm: reg.password_confirm,
          privacy,
          terms,
          marketing,
        }),
      });
      const data = await r.json().catch(() => null);
      if (!r.ok) {
        setRegError(
          data && typeof data.error === "string"
            ? data.error
            : "Impossibile creare l'account. Riprova.",
        );
        return;
      }
      setRegOk(true);
      setRegError("");
      // Precompila il login email per comodità.
      setLoginEmail(reg.email);
    } catch {
      setRegError("Errore di connessione. Riprova.");
    } finally {
      setRegBusy(false);
    }
  };

  const inputCls =
    "w-full rounded-lg border border-slate-300 px-4 py-3 text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-200";

  return (
    <main className="min-h-screen bg-gradient-to-b from-amber-50 via-white to-amber-50 px-4 pb-14 pt-10 sm:px-6">
      <div className="mx-auto max-w-6xl">
        {/* Wordmark */}
        <header className="flex flex-col items-center text-center">
          <img
            src="/images/logo-ac.png"
            alt="AppointmentConcierge logo"
            className="h-24 w-24 rounded-3xl bg-white object-contain p-2 shadow-lg ring-1 ring-amber-100"
          />
          <p className="mt-4 text-4xl font-black tracking-tight sm:text-5xl">
            <span className="text-slate-950">Appointment</span>
            <span className="bg-gradient-to-r from-amber-500 to-orange-600 bg-clip-text text-transparent">
              Concierge
            </span>
          </p>
          <p className="mt-2 text-base font-medium text-slate-500 sm:text-lg">
            La tua concierge AI per lo studio
          </p>
        </header>

        {/* Content: portraits frame the login card */}
        <div className="mt-10 grid items-start gap-6 lg:grid-cols-[1fr_minmax(0,26rem)_1fr]">
          {/* Left column (desktop) */}
          <div className="hidden flex-col gap-6 lg:flex">
            <AppCard {...SCREENSHOTS[0]} />
            <AppCard {...SCREENSHOTS[1]} />
            <AppCard {...SCREENSHOTS[2]} />
          </div>

          {/* Center column: marketing + login + registration squares */}
          <div className="flex w-full flex-col gap-6">
            {/* Marketing card */}
            <section className="overflow-hidden rounded-2xl bg-white shadow-xl ring-1 ring-amber-100">
              <video
                autoPlay
                muted
                loop
                playsInline
                preload="metadata"
                poster="/uploads/studio-landing/appconci-dashboard.png"
                aria-label="Video dimostrativo di AppointmentConcierge"
                className="aspect-[828/1108] w-full bg-slate-950 object-cover"
              >
                <source src="/uploads/studio-landing/appconci-hero.mp4" type="video/mp4" />
              </video>
              <div className="p-6 sm:p-8">
                <h1 className="text-2xl font-black leading-tight tracking-tight text-slate-900 sm:text-3xl">
                  Non perdere più una richiesta mentre sei impegnato
                </h1>
                <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-base">
                  Appointment Concierge risponde alle domande dei tuoi clienti, raccoglie le informazioni necessarie, aiuta a fissare gli appuntamenti e invia promemoria automatici.
                </p>
                <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-base">
                  Prova gratuitamente il tuo assistente AI e scopri quanto tempo puoi recuperare ogni settimana.
                </p>
                <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-base">
                  Crea il tuo account gratuito e configura il tuo primo flusso di prenotazione in pochi minuti.
                </p>
                <a
                  href="#studio-login"
                  className="mt-5 inline-block w-full rounded-lg bg-gradient-to-r from-amber-500 to-orange-600 px-4 py-3 text-center font-bold text-white shadow-md transition hover:opacity-90 sm:w-auto"
                >
                  Inizia gratuitamente
                </a>
                <p className="mt-2 text-xs text-slate-400">Nessuna carta richiesta.</p>
              </div>
            </section>
            {/* Registrazione gratuita */}
            <section id="studio-register" className="rounded-2xl bg-white p-6 shadow-xl ring-1 ring-amber-100 sm:p-8">
              <h2 className="text-xl font-black tracking-tight text-slate-900">
                Registrati gratuitamente
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Crea il tuo account per gestire clienti, prenotazioni e liste del tuo studio.
              </p>
              <form onSubmit={register} className="mt-5 grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="reg-first-name" className="sr-only">
                    Nome
                  </label>
                  <input
                    id="reg-first-name"
                    value={reg.first_name}
                    onChange={(e) => setReg({ ...reg, first_name: e.target.value })}
                    placeholder="Nome"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label htmlFor="reg-last-name" className="sr-only">
                    Cognome
                  </label>
                  <input
                    id="reg-last-name"
                    value={reg.last_name}
                    onChange={(e) => setReg({ ...reg, last_name: e.target.value })}
                    placeholder="Cognome"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label htmlFor="reg-email" className="sr-only">
                    Email
                  </label>
                  <input
                    id="reg-email"
                    type="email"
                    autoComplete="email"
                    value={reg.email}
                    onChange={(e) => setReg({ ...reg, email: e.target.value })}
                    placeholder="Email"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label htmlFor="reg-phone" className="sr-only">
                    Telefono
                  </label>
                  <input
                    id="reg-phone"
                    type="tel"
                    autoComplete="tel"
                    value={reg.phone}
                    onChange={(e) => setReg({ ...reg, phone: e.target.value })}
                    placeholder="Telefono (facoltativo)"
                    className={inputCls}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="reg-studio-name" className="sr-only">
                    Nome del centro
                  </label>
                  <input
                    id="reg-studio-name"
                    value={reg.studio_name}
                    onChange={(e) => setReg({ ...reg, studio_name: e.target.value })}
                    placeholder="Nome del centro"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label htmlFor="reg-password" className="sr-only">
                    Password
                  </label>
                  <input
                    id="reg-password"
                    type="password"
                    autoComplete="new-password"
                    value={reg.password}
                    onChange={(e) => setReg({ ...reg, password: e.target.value })}
                    placeholder="Password (min 8 caratteri)"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label htmlFor="reg-password-confirm" className="sr-only">
                    Conferma password
                  </label>
                  <input
                    id="reg-password-confirm"
                    type="password"
                    autoComplete="new-password"
                    value={reg.password_confirm}
                    onChange={(e) => setReg({ ...reg, password_confirm: e.target.value })}
                    placeholder="Conferma password"
                    className={inputCls}
                  />
                </div>
                <label className="flex items-start gap-2.5 text-sm text-slate-600 sm:col-span-2">
                  <input
                    type="checkbox"
                    checked={privacy}
                    onChange={(e) => setPrivacy(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-amber-500 focus:ring-amber-400"
                  />
                  <span>
                    Ho letto e accetto l{"'"}informativa sulla privacy (obbligatorio){" "}
                    <button
                      type="button"
                      onClick={() => setPrivacyOpen(true)}
                      className="font-semibold text-amber-600 underline decoration-amber-300 underline-offset-2 hover:text-amber-700"
                    >
                      Leggi l{"'"}informativa privacy
                    </button>
                  </span>
                </label>
                <label className="flex items-start gap-2.5 text-sm text-slate-600 sm:col-span-2">
                  <input
                    type="checkbox"
                    checked={terms}
                    onChange={(e) => setTerms(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-amber-500 focus:ring-amber-400"
                  />
                  <span>
                    Accetto i termini e le condizioni di utilizzo (obbligatorio)
                  </span>
                </label>
                <label className="flex items-start gap-2.5 text-sm text-slate-600 sm:col-span-2">
                  <input
                    type="checkbox"
                    checked={marketing}
                    onChange={(e) => setMarketing(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-amber-500 focus:ring-amber-400"
                  />
                  <span>
                    Ricevi comunicazioni via email/WhatsApp (facoltativo)
                  </span>
                </label>
                {regOk && (
                  <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-700 sm:col-span-2">
                    Account creato! Ora accedi con email e password.
                  </p>
                )}
                {regError && (
                  <p className="mt-1 text-sm font-semibold text-red-600 sm:col-span-2">{regError}</p>
                )}
                <button
                  type="submit"
                  disabled={!regComplete || regBusy}
                  className="sm:col-span-2 mt-4 w-full rounded-lg bg-amber-500 px-4 py-3 font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
                >
                  {regBusy ? "Creazione…" : "Crea il tuo account"}
                </button>
              </form>
            </section>

            {/* Login / registration square */}
            <section id="studio-login" className="rounded-2xl bg-white p-6 shadow-xl ring-1 ring-amber-100 sm:p-8">
              <h2 className="text-xl font-black tracking-tight text-slate-900">
                Accedi al tuo studio
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Inserisci la tua chiave di accesso oppure accedi con email e password.
              </p>
              <form onSubmit={login}>
                <label htmlFor="studio-key" className="sr-only">
                  Chiave di accesso
                </label>
                <input
                  id="studio-key"
                  autoFocus
                  type="password"
                  value={key}
                  onChange={(e) => setKey(e.target.value)}
                  placeholder="Chiave di accesso"
                  className={`mt-5 w-full rounded-lg border border-slate-300 px-4 py-3 text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-200`}
                />
                {error && <p className="mt-3 text-sm font-semibold text-red-600">{error}</p>}
                <button
                  type="submit"
                  disabled={busy}
                  className="mt-4 w-full rounded-lg bg-amber-500 px-4 py-3 font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
                >
                  {busy ? "Accesso…" : "Accedi"}
                </button>
              </form>

              {/* Account titolare: email + password */}
              <form onSubmit={loginWithEmail} className="mt-6 border-t border-slate-100 pt-5">
                <p className="text-sm font-bold text-slate-700">
                  Accedi con email e password
                </p>
                <label htmlFor="studio-login-email" className="sr-only">
                  Email
                </label>
                <input
                  id="studio-login-email"
                  type="email"
                  autoComplete="email"
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="Email"
                  className={`mt-3 w-full rounded-lg border border-slate-300 px-4 py-3 text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-200`}
                />
                <label htmlFor="studio-login-password" className="sr-only">
                  Password
                </label>
                <input
                  id="studio-login-password"
                  type="password"
                  autoComplete="current-password"
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="Password"
                  className="mt-3 w-full rounded-lg border border-slate-300 px-4 py-3 text-slate-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-200"
                />
                {loginError && <p className="mt-3 text-sm font-semibold text-red-600">{loginError}</p>}
                <button
                  type="submit"
                  disabled={loginBusy}
                  className="mt-4 w-full rounded-lg bg-amber-500 px-4 py-3 font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-50"
                >
                  {loginBusy ? "Accesso…" : "Accedi con email"}
                </button>
              </form>

              <p className="mt-4 text-center text-xs text-slate-400">
                Registrazione: contatta il supporto per ricevere la tua chiave di accesso.
              </p>
            </section>
            {privacyOpen && <PrivacyNoticeModal onClose={() => setPrivacyOpen(false)} />}
          </div>

          {/* Right column (desktop) */}
          <div className="hidden flex-col gap-6 lg:flex">
            <AppCard {...SCREENSHOTS[3]} />
            <AppCard {...SCREENSHOTS[4]} />
            <AppCard {...SCREENSHOTS[5]} />
          </div>
        </div>

        {/* Mobile / tablet portrait strip */}
        <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-4 lg:hidden">
          <PortraitCard {...PORTRAITS[0]} />
          <PortraitCard {...PORTRAITS[1]} />
          <PortraitCard {...PORTRAITS[3]} />
          <PortraitCard {...PORTRAITS[4]} />
        </div>

        {/* Mobile / tablet screenshot: Istruisci l'AI (in basso, visibile anche su telefono) */}
        <div className="mx-auto mt-8 max-w-sm lg:hidden">
          <AppCard {...SCREENSHOTS[5]} />
        </div>

        {/* Bottom strip (desktop): all six */}
        <div className="mt-8 hidden grid-cols-6 gap-4 lg:grid">
          {PORTRAITS.map((p) => (
            <PortraitCard key={p.src} {...p} />
          ))}
        </div>
      </div>
      <StudioInstallBanner />
    </main>
  );
}