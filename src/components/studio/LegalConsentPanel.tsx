// Studio — pannello riusabile di accettazione legale (Fase 2 conformita GDPR).
// Incapsula la logica di presa visione (DPA + informative) gia presente inline
// in SettingsTab: accordion leggibili + checkbox + GET/POST /api/studio/legal.
// Usato in Impostazioni (card "Legale e privacy"), wizard onboarding (compact)
// e gate della tab Connessioni. Con sola chiave admin (nessun studio_session)
// mostra i testi in sola lettura: le API legali richiedono l'account titolare.
import { useEffect, useState } from "react";
import { api } from "./api";
import { LEGAL_DOCS, type LegalDoc } from "./legal-docs";
import { Btn, ErrorNote, SuccessNote } from "./ui";

export type LegalKey = "dpa" | "privacy" | "clients";

export interface LegalState {
  accepted: Record<LegalKey, string | null>;
  version: string | null;
}

export const LEGAL_KEYS: LegalKey[] = ["dpa", "privacy", "clients"];

export function legalKeyOf(id: LegalDoc["id"]): LegalKey | null {
  return id === "dpa"
    ? "dpa"
    : id === "privacy_titolari"
      ? "privacy"
      : id === "privacy_clienti"
        ? "clients"
        : null;
}

export function formatAcceptedDate(iso: string | null | undefined): string {
  if (!iso) return "Non ancora accettato";
  return `Accettato il ${new Date(iso).toLocaleDateString("it-IT", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  })}`;
}

const acceptDocs = LEGAL_DOCS.filter((d) => d.requireAcceptance);
const readonlyDocs = LEGAL_DOCS.filter((d) => !d.requireAcceptance);

export function LegalConsentPanel({
  onAccepted,
  compact,
  showReadonly,
}: {
  onAccepted?: () => void;
  compact?: boolean;
  showReadonly?: boolean;
}) {
  const [legal, setLegal] = useState<LegalState | null>(null);
  const [hasSession, setHasSession] = useState<boolean | null>(null);
  const [checks, setChecks] = useState<Record<LegalKey, boolean>>({
    dpa: false,
    privacy: false,
    clients: false,
  });
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState("");
  const [error, setError] = useState("");
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    const token = sessionStorage.getItem("studio_session");
    if (!token) {
      setHasSession(false);
      return;
    }
    setHasSession(true);
    api<LegalState>("/api/studio/legal")
      .then((d) => setLegal(d))
      .catch((e) => setError((e as Error).message));
  }, []);

  const missing: LegalKey[] =
    hasSession !== true || !legal
      ? [...LEGAL_KEYS]
      : LEGAL_KEYS.filter((k) => !legal.accepted[k]);

  useEffect(() => {
    if (hasSession === true && legal && missing.length === 0) onAccepted?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [legal, hasSession]);

  const accept = async () => {
    const picked = LEGAL_KEYS.filter((k) => checks[k] && !(legal?.accepted[k] ?? null));
    if (picked.length === 0) {
      setError("Spunta almeno un documento da accettare.");
      return;
    }
    setBusy(true);
    setError("");
    setSaved("");
    try {
      const d = await api<LegalState>("/api/studio/legal", {
        method: "POST",
        body: { accept: picked },
      });
      setLegal(d);
      setChecks({ dpa: false, privacy: false, clients: false });
      setSaved("Presa visione registrata. Grazie!");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const headPad = compact ? "px-3 py-2" : "px-4 py-3";
  const bodyBox = compact ? "max-h-48 px-3 py-3" : "max-h-96 px-4 py-4";

  const renderDoc = (doc: LegalDoc) => {
    const key = legalKeyOf(doc.id);
    const isOpen = open === doc.id;
    const acceptedIso = key ? legal?.accepted[key] ?? null : null;
    return (
      <div key={doc.id}>
        <button
          onClick={() => setOpen(isOpen ? null : doc.id)}
          className={`flex w-full items-center justify-between gap-3 text-left hover:bg-slate-50 ${headPad}`}
        >
          <span>
            <span className="block text-sm font-bold text-slate-900">{doc.title}</span>
            <span className="mt-0.5 block text-xs text-slate-500">
              {doc.requireAcceptance && key
                ? formatAcceptedDate(acceptedIso)
                : "Solo lettura — non richiede accettazione"}
              {` · v. ${doc.version}`}
            </span>
          </span>
          <span className="text-lg text-slate-400">{isOpen ? "▾" : "▸"}</span>
        </button>
        {isOpen && (
          <div
            className={`space-y-4 overflow-y-auto border-t border-slate-100 bg-slate-50 ${bodyBox}`}
          >
            {doc.sections.map((s) => (
              <div key={s.heading}>
                <h4 className="text-sm font-bold text-slate-900">{s.heading}</h4>
                <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed text-slate-600">
                  {s.body}
                </p>
              </div>
            ))}
          </div>
        )}
        {doc.requireAcceptance && key && hasSession === true && legal ? (
          acceptedIso ? (
            <p className={`text-xs font-semibold text-emerald-600 ${headPad} pt-0`}>
              ✓ {formatAcceptedDate(acceptedIso)}
            </p>
          ) : (
            <label className={`flex items-start gap-2 text-sm text-slate-700 ${headPad} pt-0`}>
              <input
                type="checkbox"
                checked={checks[key]}
                onChange={(e) => setChecks((prev) => ({ ...prev, [key]: e.target.checked }))}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-amber-500 focus:ring-amber-500"
              />
              <span>
                Ho letto{" "}
                {doc.shortTitle.toLowerCase().startsWith("accordo") ? "l'" : "la "}
                <strong>{doc.shortTitle}</strong> (v. {doc.version})
              </span>
            </label>
          )
        ) : null}
      </div>
    );
  };

  return (
    <div>
      <div
        className={`divide-y divide-slate-100 rounded-xl border border-slate-200 ${compact ? "" : "mt-3"}`}
      >
        {acceptDocs.map(renderDoc)}
        {showReadonly ? readonlyDocs.map(renderDoc) : null}
      </div>
      {hasSession !== true ? (
        <p className="mt-3 text-xs text-slate-400">
          La presa visione richiede l&apos;accesso con email e password del titolare (la
          chiave admin è in sola lettura).
        </p>
      ) : !legal && !error ? (
        <p className="py-4 text-center text-sm text-slate-400">Caricamento…</p>
      ) : missing.length > 0 ? (
        <div
          className={
            compact
              ? "mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3"
              : "mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4"
          }
        >
          <p className="text-sm font-semibold text-slate-800">
            Conferma di aver letto i documenti:
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Spunta le caselle sopra accanto a ciascun documento, poi conferma.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <Btn onClick={accept} disabled={busy}>
              {busy ? "Salvataggio…" : "Accetta e conferma"}
            </Btn>
            {saved ? (
              <span className="text-sm font-medium text-emerald-600">{saved}</span>
            ) : null}
          </div>
        </div>
      ) : (
        <p className="mt-3 rounded-lg bg-emerald-50 px-3 py-2 text-sm font-semibold text-emerald-700">
          Tutti i documenti risultano accettati
          {legal?.version ? ` (versione ${legal.version})` : ""}.
        </p>
      )}
      <ErrorNote message={error} />
      <SuccessNote message={hasSession === true && missing.length === 0 ? saved : ""} />
    </div>
  );
}
