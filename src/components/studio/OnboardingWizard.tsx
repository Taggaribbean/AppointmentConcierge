// Studio — wizard post-registrazione "5 minuti per partire".
// Solo per account titolari (login email+password): pannello sopra i tab che guida
// in 3 passi (Servizi → Orari → Connessione). Stato su studio_accounts via
// /api/studio/onboarding; "Più tardi" rimanda, "Completa" chiude per sempre.
import { useEffect, useState } from "react";
import {
  api,
  formatDuration,
  formatPrice,
  type BusinessHours,
  type StudioService,
} from "./api";
import { ConnectRequestForm } from "./ConnectAssist";
import { LegalConsentPanel } from "./LegalConsentPanel";
import { Btn, ErrorNote, SuccessNote, inputCls } from "./ui";

const DAYS: { key: string; label: string }[] = [
  { key: "monday", label: "Lunedì" },
  { key: "tuesday", label: "Martedì" },
  { key: "wednesday", label: "Mercoledì" },
  { key: "thursday", label: "Giovedì" },
  { key: "friday", label: "Venerdì" },
  { key: "saturday", label: "Sabato" },
  { key: "sunday", label: "Domenica" },
];

const DEFAULT_DAYS: BusinessHours = {
  monday: { open: "09:00", close: "18:00", open_day: true },
  tuesday: { open: "09:00", close: "18:00", open_day: true },
  wednesday: { open: "09:00", close: "18:00", open_day: true },
  thursday: { open: "09:00", close: "18:00", open_day: true },
  friday: { open: "09:00", close: "18:00", open_day: true },
  saturday: { open: "09:00", close: "13:00", open_day: true },
  sunday: { open: "09:00", close: "13:00", open_day: false },
};

const STEPS = ["Servizi", "Orari", "Legale", "Connessione"];

export function useOnboardingState(accountId: string | null, isAdminKey: boolean) {
  // Ritorna: show (wizard visibile?), snoozed/done, azioni. Mai per chiave admin.
  const [state, setState] = useState<"loading" | "show" | "hidden">("loading");
  useEffect(() => {
    if (isAdminKey || !accountId) {
      setState("hidden");
      return;
    }
    setState("loading");
    api<{ onboarding_done: boolean; snoozed: boolean }>("/api/studio/onboarding")
      .then((d) => setState(d.onboarding_done || d.snoozed ? "hidden" : "show"))
      .catch(() => setState("hidden"));
  }, [accountId, isAdminKey]);
  // La tab Impostazioni può riaprire il wizard ("Completa l'onboarding").
  useEffect(() => {
    const h = () => {
      if (!isAdminKey && accountId) setState("show");
    };
    window.addEventListener("studio:onboarding-reopen", h);
    return () => window.removeEventListener("studio:onboarding-reopen", h);
  }, [accountId, isAdminKey]);
  const complete = async () => {
    try {
      await api("/api/studio/onboarding", { method: "POST", body: { done: true } });
    } catch {
      // best effort: chiudi comunque il wizard
    }
    setState("hidden");
  };
  const snooze = async () => {
    try {
      await api("/api/studio/onboarding", { method: "POST", body: { snooze: true } });
    } catch {
      // best effort
    }
    setState("hidden");
  };
  const reopen = async () => {
    try {
      await api("/api/studio/onboarding", { method: "POST", body: { reopen: true } });
    } catch {
      // best effort
    }
    setState("show");
  };
  return { show: state === "show", complete, snooze, reopen };
}

export function OnboardingWizard({
  onComplete,
  onSnooze,
  onGoConnections,
}: {
  onComplete: () => void;
  onSnooze: () => void;
  onGoConnections: () => void;
}) {
  const [step, setStep] = useState(0);

  const finish = async () => {
    await onComplete();
  };

  return (
    <div className="mb-6 overflow-hidden rounded-2xl bg-white shadow-md ring-2 ring-amber-300">
      <div className="bg-gradient-to-r from-amber-500 to-orange-500 px-5 py-4 text-white">
        <p className="text-sm font-semibold uppercase tracking-wider opacity-90">
          Benvenuto nel tuo studio
        </p>
        <h2 className="text-xl font-black">5 minuti per partire 🚀</h2>
        <div className="mt-3 flex gap-1.5">
          {STEPS.map((s, i) => (
            <div key={s} className="flex-1">
              <div
                className={`h-1.5 rounded-full ${i <= step ? "bg-white" : "bg-white/40"}`}
              />
              <p className={`mt-1 text-[11px] font-semibold ${i <= step ? "" : "opacity-70"}`}>
                {i + 1}. {s}
              </p>
            </div>
          ))}
        </div>
      </div>
      <div className="p-5">
        {step === 0 && <StepServices onNext={() => setStep(1)} />}
        {step === 1 && (
          <StepHours onNext={() => setStep(2)} onBack={() => setStep(0)} />
        )}
        {step === 2 && (
          <StepLegal onNext={() => setStep(3)} onBack={() => setStep(1)} />
        )}
        {step === 3 && (
          <StepConnect
            onBack={() => setStep(2)}
            onFinish={finish}
            onGoConnections={onGoConnections}
          />
        )}
        <button
          onClick={onSnooze}
          className="mt-4 text-sm font-semibold text-slate-400 hover:text-slate-600"
        >
          Più tardi
        </button>
      </div>
    </div>
  );
}

function StepServices({ onNext }: { onNext: () => void }) {
  const [services, setServices] = useState<StudioService[]>([]);
  const [name, setName] = useState("");
  const [duration, setDuration] = useState("60");
  const [price, setPrice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);

  const load = () => {
    api<{ services: StudioService[] }>("/api/studio/services")
      .then((d) => setServices(d.services))
      .catch((e) => setError(e.message));
  };
  useEffect(load, []);

  const add = async () => {
    if (name.trim() === "") return;
    setBusy(true);
    setError("");
    try {
      const dur = duration.trim() === "" ? null : Math.max(0, Math.round(Number(duration)));
      const eur = price.trim() === "" ? null : Math.round(Number(price.replace(",", ".")) * 100);
      await api("/api/studio/services", {
        method: "POST",
        body: {
          name: name.trim(),
          duration_minutes: Number.isFinite(dur) ? dur : null,
          price_cents: Number.isFinite(eur) ? eur : null,
        },
      });
      setName("");
      setDuration("60");
      setPrice("");
      load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: string) => {
    setDeleting(id);
    try {
      await api(`/api/studio/services/${id}`, { method: "DELETE" });
      load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setDeleting(null);
    }
  };

  return (
    <div>
      <h3 className="font-bold text-slate-900">Passo 1 — I tuoi servizi</h3>
      <p className="mt-1 text-sm text-slate-500">
        {services.length > 0
          ? `Hai già ${services.length} servizi. Aggiungi altri o continua.`
          : "Aggiungi il primo servizio del tuo listino: nome, durata e prezzo."}
      </p>
      <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_5rem_6rem_auto]">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Nome servizio (es. Pulizia viso)"
          className={inputCls}
        />
        <input
          value={duration}
          onChange={(e) => setDuration(e.target.value)}
          placeholder="Min"
          inputMode="numeric"
          title="Durata in minuti"
          className={inputCls}
        />
        <input
          value={price}
          onChange={(e) => setPrice(e.target.value)}
          placeholder="Prezzo €"
          inputMode="decimal"
          className={inputCls}
        />
        <Btn onClick={add} disabled={busy || name.trim() === ""}>
          {busy ? "…" : "Aggiungi"}
        </Btn>
      </div>
      {services.length > 0 && (
        <ul className="mt-3 divide-y divide-slate-100 rounded-lg border border-slate-100">
          {services.map((s) => (
            <li key={s.id} className="flex items-center justify-between px-3 py-2 text-sm">
              <span className="font-semibold text-slate-800">
                {s.name}{" "}
                <span className="font-normal text-slate-400">
                  {formatDuration(s.duration_minutes)} · {formatPrice(s.price_cents)}
                </span>
              </span>
              <button
                onClick={() => remove(s.id)}
                disabled={deleting === s.id}
                className="text-xs font-semibold text-red-500 hover:text-red-700 disabled:opacity-50"
              >
                {deleting === s.id ? "…" : "Rimuovi"}
              </button>
            </li>
          ))}
        </ul>
      )}
      <ErrorNote message={error} />
      <div className="mt-4 flex justify-end">
        <Btn onClick={onNext}>Continua →</Btn>
      </div>
    </div>
  );
}

function StepHours({ onNext, onBack }: { onNext: () => void; onBack: () => void }) {
  const [hours, setHours] = useState<BusinessHours>(DEFAULT_DAYS);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api<{ settings: { business_hours?: BusinessHours } }>("/api/studio/settings")
      .then((d) => {
        if (d.settings.business_hours && typeof d.settings.business_hours === "object") {
          const merged: BusinessHours = { ...DEFAULT_DAYS };
          for (const day of Object.keys(merged)) {
            const v = d.settings.business_hours[day];
            if (v) merged[day] = { ...merged[day], ...v };
          }
          setHours(merged);
        }
      })
      .catch((e) => setError(e.message));
  }, []);

  const save = async () => {
    setSaving(true);
    setError("");
    setSaved("");
    try {
      await api("/api/studio/settings", {
        method: "PUT",
        body: { key: "business_hours", value: hours },
      });
      setSaved("Orari salvati ✓");
      onNext();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <h3 className="font-bold text-slate-900">Passo 2 — I tuoi orari</h3>
      <p className="mt-1 text-sm text-slate-500">
        Quando sei aperto? La AI proporrà appuntamenti solo in queste fasce.
      </p>
      <div className="mt-3 space-y-2">
        {DAYS.map((d) => {
          const h = hours[d.key] ?? DEFAULT_DAYS[d.key];
          return (
            <div key={d.key} className="flex items-center gap-3 text-sm">
              <label className="flex w-32 items-center gap-2 font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={h.open_day}
                  onChange={(e) =>
                    setHours({ ...hours, [d.key]: { ...h, open_day: e.target.checked } })
                  }
                  className="h-4 w-4 rounded border-slate-300 text-amber-500 focus:ring-amber-400"
                />
                {d.label}
              </label>
              {h.open_day ? (
                <span className="flex items-center gap-2">
                  <input
                    type="time"
                    value={h.open}
                    onChange={(e) => setHours({ ...hours, [d.key]: { ...h, open: e.target.value } })}
                    className={inputCls}
                  />
                  <span className="text-slate-400">–</span>
                  <input
                    type="time"
                    value={h.close}
                    onChange={(e) =>
                      setHours({ ...hours, [d.key]: { ...h, close: e.target.value } })
                    }
                    className={inputCls}
                  />
                </span>
              ) : (
                <span className="text-xs font-semibold text-slate-400">Chiuso</span>
              )}
            </div>
          );
        })}
      </div>
      <ErrorNote message={error} />
      <SuccessNote message={saved} />
      <div className="mt-4 flex justify-between">
        <Btn kind="ghost" onClick={onBack}>
          ← Indietro
        </Btn>
        <Btn onClick={save} disabled={saving}>
          {saving ? "Salvataggio…" : "Salva e continua →"}
        </Btn>
      </div>
    </div>
  );
}

function StepLegal({ onNext, onBack }: { onNext: () => void; onBack: () => void }) {
  const [done, setDone] = useState(false);
  return (
    <div>
      <h3 className="font-bold text-slate-900">Passo 3 — Legale e privacy</h3>
      <p className="mt-1 text-sm text-slate-500">
        Prima di collegare i social, leggi e accetta l&apos;accordo sul trattamento
        dei dati (DPA) e le informative privacy: servono per usare la AI sui messaggi
        dei clienti in regola col GDPR.
      </p>
      <div className="mt-3">
        <LegalConsentPanel compact onAccepted={() => setDone(true)} />
      </div>
      {done ? (
        <p className="mt-2 text-sm font-semibold text-emerald-600">
          Documenti già accettati ✓
        </p>
      ) : null}
      <div className="mt-4 flex justify-between">
        <Btn kind="ghost" onClick={onBack}>
          ← Indietro
        </Btn>
        <Btn onClick={onNext} disabled={!done}>
          Continua →
        </Btn>
      </div>
    </div>
  );
}

function StepConnect({
  onBack,
  onFinish,
  onGoConnections,
}: {
  onBack: () => void;
  onFinish: () => void;
  onGoConnections: () => void;
}) {
  const [sent, setSent] = useState(false);
  return (
    <div>
      <h3 className="font-bold text-slate-900">Passo 4 — Collega WhatsApp e Instagram</h3>
      <p className="mt-1 text-sm text-slate-500">
        Due strade: colleghi tu le credenziali Meta, oppure{" "}
        <strong>ti connettiamo noi</strong> — lasci i tuoi contatti e il nostro team
        completa tutto dietro le quinte.
      </p>
      <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4">
        <p className="font-bold text-slate-900">✨ Ti connettiamo noi (consigliato)</p>
        {sent ? (
          <p className="mt-2 rounded-lg bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-700">
            Ricevuto! Il nostro team ti scrive per completare la connessione.
          </p>
        ) : (
          <div className="mt-2">
            <ConnectRequestForm
              onSent={() => {
                setSent(true);
                window.dispatchEvent(new Event("studio:connect-request-sent"));
              }}
            />
          </div>
        )}
      </div>
      <div className="mt-3 text-center">
        <button
          onClick={onGoConnections}
          className="text-sm font-semibold text-amber-700 underline hover:text-amber-600"
        >
          Oppure collegami io → vai alla tab Connessioni
        </button>
      </div>
      <div className="mt-2 flex justify-between">
        <Btn kind="ghost" onClick={onBack}>
          ← Indietro
        </Btn>
        <Btn onClick={onFinish}>Completa ✓</Btn>
      </div>
    </div>
  );
}
