import { useEffect, useState } from "react";
import { isDesktopDevice, usePwaInstall } from "~/lib/usePwaInstall";

const DISMISS_KEY = "elevate_install_dismiss_studio";

/**
 * Banner "Installalo sul telefono o computer" di AppointmentConcierge.
 *
 * - Montato nella landing pubblica /studio (componente Login) come bottom
 *   banner fisso: visibile a tutti finche' non dismissato o installato.
 * - Riusato dentro l'app autenticata come bottom sheet/modale
 *   (<StudioInstallBanner force onClose={...} />) dal pulsante nella sidebar.
 *
 * Mostra SEMPRE la guida in 3 passi adattata al dispositivo (mobile: via
 * Condividi di Safari o menu del browser; PC/desktop: Chrome/Edge,
 * icona installa nella barra degli indirizzi o menu "Installa app") e,
 * quando il browser puo' farlo (beforeinstallprompt, Chrome/Edge
 * desktop e Android), anche il pulsante "Installa" nativo.
 */
const IOS_STEPS = [
  "Tocca il pulsante Condividi (il quadrato con la freccia verso l'alto) nella barra di Safari.",
  'Scorri e tocca "Aggiungi a Home" (o "Aggiungi a schermata Home").',
  'Tocca "Aggiungi" in alto a destra: l\u2019icona di AppointmentConcierge compare sul desktop del telefono.',
];

const GENERIC_STEPS = [
  "Apri il menu del browser (i tre puntini in alto).",
  'Tocca "Aggiungi a schermata Home" (Chrome) o "Aggiungi a Home" (Safari).',
  'Conferma con "Aggiungi": l\u2019icona compare sul desktop del telefono.',
];

const DESKTOP_STEPS = [
  'Premi il pulsante "Installa" qui sotto: Chrome ed Edge su Windows e Mac supportano l\u2019installazione nativa e aggiungono l\u2019app al tuo computer.',
  'Se il pulsante non compare, clicca l\u2019icona di installazione nella barra degli indirizzi (oppure apri il menu del browser e scegli "Installa AppointmentConcierge" / "Installa app").',
  'Conferma l\u2019installazione: l\u2019icona di AppointmentConcierge viene aggiunta al menu Start (Windows) oppure a Launchpad/Dock (Mac).',
];

function GuideBody({
  canInstall,
  isIOS,
  isDesktop,
  installing,
  onInstall,
}: {
  canInstall: boolean;
  isIOS: boolean;
  isDesktop: boolean;
  installing: boolean;
  onInstall: () => void;
}) {
  const steps = isDesktop ? DESKTOP_STEPS : isIOS ? IOS_STEPS : GENERIC_STEPS;
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-3">
      <div className="flex items-center gap-3">
        <img
          src="/images/logo-ac.png"
          alt="AppointmentConcierge"
          className="h-11 w-11 shrink-0 rounded-xl bg-white object-contain p-1"
        />
        <div className="min-w-0">
          <p className="font-bold text-white">Installa sul telefono/PC</p>
          <p className="text-sm text-slate-300">
            Aggiungi AppointmentConcierge alla schermata Home o al tuo
            computer:
            {isDesktop
              ? " installala sul PC in pochi clic, come un\u2019app."
              : " 3 tocchi e l\u2019icona \u00e8 sul tuo telefono, come un\u2019app."}
          </p>
        </div>
      </div>
      <ol className="space-y-1.5">
        {steps.map((s, i) => (
          <li key={i} className="flex items-start gap-2.5 text-sm text-slate-200">
            <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-amber-500 text-[11px] font-black text-slate-950">
              {i + 1}
            </span>
            <span>{s}</span>
          </li>
        ))}
      </ol>
      {canInstall && (
        <button
          onClick={onInstall}
          disabled={installing}
          className="mt-1 w-full rounded-lg bg-amber-500 px-5 py-2.5 text-sm font-bold text-slate-950 transition-colors hover:bg-amber-400 disabled:opacity-50 sm:w-auto"
        >
          {installing ? "Installazione…" : "Installa"}
        </button>
      )}
    </div>
  );
}

export default function StudioInstallBanner({
  force,
  onClose,
}: {
  /** Quando true, mostra il contenuto come overlay anche se dismissato/installato. */
  force?: boolean;
  /** Chiamato alla chiusura in modalita' force (se omesso, fa dismiss persistito). */
  onClose?: () => void;
}) {
  const { canInstall, installed, isIOS, dismissed, dismiss, install } =
    usePwaInstall(DISMISS_KEY);
  const [installing, setInstalling] = useState(false);
  /* Desktop (PC) detection is client-only: SSR renders the mobile copy,
     then swaps to the desktop guide on wide fine-pointer screens. */
  const [isDesktop, setIsDesktop] = useState(false);
  useEffect(() => {
    setIsDesktop(isDesktopDevice());
  }, []);

  if (!force && (installed || dismissed)) return null;

  const close = () => {
    if (force && onClose) onClose();
    else dismiss();
  };

  const handleInstall = () => {
    setInstalling(true);
    void install().finally(() => setInstalling(false));
  };

  const sheet = (
    <div
      data-testid="studio-install-banner"
      className="mx-auto w-full max-w-3xl rounded-2xl border border-amber-500/30 bg-slate-900/95 px-4 py-4 shadow-2xl backdrop-blur sm:px-5"
    >
      <div className="flex items-start gap-2">
        <GuideBody
          canInstall={canInstall}
          isIOS={isIOS}
          isDesktop={isDesktop}
          installing={installing}
          onInstall={handleInstall}
        />
        <button
          onClick={close}
          aria-label="Chiudi"
          className="shrink-0 rounded-lg border border-slate-700 p-2 text-slate-300 transition-colors hover:bg-slate-800"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
      </div>
    </div>
  );

  if (force) {
    return (
      <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-3 sm:items-center sm:p-4">
        {sheet}
      </div>
    );
  }

  return <div className="fixed inset-x-0 bottom-0 z-50 p-3 sm:p-4">{sheet}</div>;
}
