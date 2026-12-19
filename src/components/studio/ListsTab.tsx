// Studio AI — tab Liste: CRUD liste, membri, import email (singola + CSV/textarea).
import { useEffect, useState } from "react";
import { api, type StudioEmailSend, type StudioList, type StudioMember } from "./api";
import {
  Btn,
  ConfirmModal,
  ErrorNote,
  Field,
  inputCls,
  Modal,
  SuccessNote,
} from "./ui";

interface ImportResult {
  imported: number;
  invalid: number;
  duplicates: number;
  total: number;
}

export function ListsTab() {
  const [lists, setLists] = useState<StudioList[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [open, setOpen] = useState<StudioList | null>(null);
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<StudioList | null>(null);
  const [deleting, setDeleting] = useState<StudioList | null>(null);
  const [sending, setSending] = useState<StudioList | null>(null);
  const [sends, setSends] = useState<StudioEmailSend[]>([]);
  const [busy, setBusy] = useState(false);

  const loadSends = () => {
    api<{ sends: StudioEmailSend[] }>("/api/studio/email-sends")
      .then((d) => setSends(d.sends))
      .catch(() => {});
  };

  const load = () => {
    setLoading(true);
    api<{ lists: StudioList[] }>("/api/studio/lists")
      .then((d) => setLists(d.lists))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  };
  useEffect(load, []);
  useEffect(loadSends, []);

  const doDelete = async () => {
    if (!deleting) return;
    setBusy(true);
    try {
      await api(`/api/studio/lists/${deleting.id}`, { method: "DELETE" });
      setDeleting(null);
      load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section>
      <div className="mb-5 flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Liste</h2>
          <p className="mt-1 text-sm text-slate-500">
            Le tue liste di contatti per email marketing e promozioni.
          </p>
        </div>
        <Btn onClick={() => setCreating(true)}>+ Nuova lista</Btn>
      </div>
      <ErrorNote message={error} />
      {loading ? (
        <p className="py-10 text-center text-slate-400">Caricamento…</p>
      ) : lists.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-300 py-10 text-center text-slate-400">
          Nessuna lista. Creane una per iniziare.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Nome</th>
                <th className="px-4 py-3">Descrizione</th>
                <th className="px-4 py-3">Iscritti</th>
                <th className="px-4 py-3 text-right">Azioni</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {lists.map((l) => (
                <tr key={l.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-semibold text-slate-900">{l.name}</td>
                  <td className="max-w-sm px-4 py-3 text-slate-600">{l.description ?? "—"}</td>
                  <td className="px-4 py-3">
                    <span className="inline-flex rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-700">
                      {l.members_count ?? 0}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      onClick={() => setOpen(l)}
                      className="mr-2 rounded-lg px-2 py-1 text-xs font-semibold text-amber-600 hover:bg-amber-50"
                    >
                      Apri
                    </button>
                    <button
                      onClick={() => setSending(l)}
                      className="mr-2 rounded-lg px-2 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-50"
                    >
                      Invia email
                    </button>
                    <button
                      onClick={() => setEditing(l)}
                      className="mr-2 rounded-lg px-2 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                    >
                      Modifica
                    </button>
                    <button
                      onClick={() => setDeleting(l)}
                      className="rounded-lg px-2 py-1 text-xs font-semibold text-red-600 hover:bg-red-50"
                    >
                      Elimina
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="mt-8">
        <h3 className="text-lg font-bold text-slate-900">Invii email dalle liste</h3>
        <p className="mb-3 mt-1 text-sm text-slate-500">
          Storico degli invii: ogni email parte con il link di disiscrizione; gli indirizzi
          che hanno rinunciato vengono saltati.
        </p>
        {sends.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-300 py-6 text-center text-sm text-slate-400">
            Nessun invio registrato.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="min-w-full divide-y divide-slate-200 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Data</th>
                  <th className="px-4 py-3">Lista</th>
                  <th className="px-4 py-3">Oggetto</th>
                  <th className="px-4 py-3">Inviati</th>
                  <th className="px-4 py-3">Saltati</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sends.map((s) => (
                  <tr key={s.id}>
                    <td className="whitespace-nowrap px-4 py-2 text-slate-500">
                      {new Date(s.created_at).toLocaleString("it-IT", {
                        day: "2-digit",
                        month: "2-digit",
                        year: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </td>
                    <td className="px-4 py-2 font-medium text-slate-800">{s.list_name}</td>
                    <td className="px-4 py-2 text-slate-600">{s.subject}</td>
                    <td className="px-4 py-2 font-semibold text-green-700">{s.sent_count}</td>
                    <td className="px-4 py-2 text-slate-500">
                      {s.skipped_count}
                      {s.error_count > 0 && (
                        <span className="ml-1 text-red-600">(+{s.error_count} errori)</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {sending && (
        <SendEmailModal
          list={sending}
          onClose={() => setSending(null)}
          onSent={() => {
            loadSends();
          }}
        />
      )}
      {creating && (
        <ListModal
          list={null}
          onClose={() => setCreating(false)}
          onSaved={() => {
            setCreating(false);
            load();
          }}
        />
      )}
      {editing && (
        <ListModal
          list={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            load();
          }}
        />
      )}
      {deleting && (
        <ConfirmModal
          title="Elimina lista"
          body={`Vuoi eliminare "${deleting.name}" e tutti i suoi iscritti?`}
          onClose={() => setDeleting(null)}
          onConfirm={doDelete}
          busy={busy}
        />
      )}
      {open && <ListDetail list={open} onClose={() => setOpen(null)} onChanged={load} />}
    </section>
  );
}

function ListModal({
  list,
  onClose,
  onSaved,
}: {
  list: StudioList | null;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(list?.name ?? "");
  const [description, setDescription] = useState(list?.description ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setError("Il nome è obbligatorio.");
    setBusy(true);
    setError("");
    try {
      if (list) {
        await api(`/api/studio/lists/${list.id}`, {
          method: "PUT",
          body: { name: name.trim(), description: description.trim() || null },
        });
      } else {
        await api("/api/studio/lists", {
          method: "POST",
          body: { name: name.trim(), description: description.trim() || null },
        });
      }
      onSaved();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={list ? "Modifica lista" : "Nuova lista"} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Nome *">
          <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Descrizione">
          <textarea
            className={inputCls}
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </Field>
        <ErrorNote message={error} />
        <div className="flex justify-end gap-2">
          <Btn kind="subtle" onClick={onClose}>
            Annulla
          </Btn>
          <Btn type="submit" disabled={busy}>
            {busy ? "Salvataggio…" : list ? "Salva modifiche" : "Crea lista"}
          </Btn>
        </div>
      </form>
    </Modal>
  );
}

function ListDetail({
  list,
  onClose,
  onChanged,
}: {
  list: StudioList;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [members, setMembers] = useState<StudioMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [singleEmail, setSingleEmail] = useState("");
  const [singleName, setSingleName] = useState("");
  const [importText, setImportText] = useState("");
  const [adding, setAdding] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<ImportResult | null>(null);
  const [success, setSuccess] = useState("");

  const loadMembers = () => {
    setLoading(true);
    api<{ members: StudioMember[] }>(`/api/studio/lists/${list.id}/members`)
      .then((d) => setMembers(d.members))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  };
  useEffect(loadMembers, [list.id]);

  const addSingle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!singleEmail.trim()) return;
    setAdding(true);
    setError("");
    setSuccess("");
    try {
      await api(`/api/studio/lists/${list.id}/members`, {
        method: "POST",
        body: { email: singleEmail.trim(), name: singleName.trim() || null },
      });
      setSingleEmail("");
      setSingleName("");
      setSuccess("Email aggiunta alla lista.");
      loadMembers();
      onChanged();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setAdding(false);
    }
  };

  const doImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!importText.trim()) return;
    setImporting(true);
    setError("");
    setImportResult(null);
    try {
      const res = await api<ImportResult>(`/api/studio/lists/${list.id}/members/import`, {
        method: "POST",
        body: { emails: importText },
      });
      setImportResult(res);
      setImportText("");
      loadMembers();
      onChanged();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setImporting(false);
    }
  };

  return (
    <Modal title={`Lista: ${list.name}`} onClose={onClose} wide>
      <div className="space-y-5">
        <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">
          <span>{members.length} iscritti</span>
          {list.description && <span className="truncate pl-4">{list.description}</span>}
        </div>

        <div className="rounded-xl border border-slate-200 p-4">
          <p className="mb-2 text-sm font-semibold text-slate-700">Aggiungi una email</p>
          <form onSubmit={addSingle} className="flex flex-wrap items-end gap-2">
            <div className="min-w-[200px] flex-1">
              <input
                type="email"
                className={inputCls}
                placeholder="email@esempio.it"
                value={singleEmail}
                onChange={(e) => setSingleEmail(e.target.value)}
              />
            </div>
            <div className="min-w-[160px] flex-1">
              <input
                className={inputCls}
                placeholder="Nome (opzionale)"
                value={singleName}
                onChange={(e) => setSingleName(e.target.value)}
              />
            </div>
            <Btn type="submit" disabled={adding}>
              {adding ? "…" : "Aggiungi"}
            </Btn>
          </form>
        </div>

        <div className="rounded-xl border border-slate-200 p-4">
          <p className="mb-2 text-sm font-semibold text-slate-700">
            Import da testo / CSV
          </p>
          <p className="mb-2 text-xs text-slate-400">
            Una email per riga (oppure separate da virgola o punto e virgola).
          </p>
          <form onSubmit={doImport}>
            <textarea
              className={inputCls}
              rows={4}
              placeholder={"anna@esempio.it\nluca@esempio.it\nmario@esempio.it"}
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
            />
            <div className="mt-2 flex items-center gap-3">
              <Btn type="submit" disabled={importing}>
                {importing ? "Importazione…" : "Importa email"}
              </Btn>
              {importResult && (
                <span className="text-sm text-slate-600">
                  <span className="font-bold text-green-700">{importResult.imported} importate</span>
                  , <span className="font-bold text-orange-600">{importResult.invalid} non valide scartate</span>
                  , <span className="font-bold text-slate-600">{importResult.duplicates} duplicate</span>
                </span>
              )}
            </div>
          </form>
        </div>

        <SuccessNote message={success} />
        <ErrorNote message={error} />

        {loading ? (
          <p className="py-4 text-center text-slate-400">Caricamento iscritti…</p>
        ) : members.length === 0 ? (
          <p className="rounded-xl border border-dashed border-slate-300 py-6 text-center text-sm text-slate-400">
            Nessun iscritto in questa lista.
          </p>
        ) : (
          <div className="max-h-72 overflow-y-auto rounded-xl border border-slate-200">
            <table className="min-w-full divide-y divide-slate-100 text-sm">
              <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-2">Email</th>
                  <th className="px-4 py-2">Nome</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {members.map((m) => (
                  <tr key={m.id}>
                    <td className="px-4 py-2 font-medium text-slate-800">{m.email}</td>
                    <td className="px-4 py-2 text-slate-500">{m.name ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </Modal>
  );
}
interface RecipientPreview {
  list: { id: string; name: string };
  total: number;
  recipients: number;
  opted_out: number;
}

interface SendResult {
  total: number;
  sent: number;
  skipped: number;
  errors: number;
}

function SendEmailModal({
  list,
  onClose,
  onSent,
}: {
  list: StudioList;
  onClose: () => void;
  onSent: () => void;
}) {
  const [preview, setPreview] = useState<RecipientPreview | null>(null);
  const [loading, setLoading] = useState(true);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<SendResult | null>(null);

  useEffect(() => {
    setLoading(true);
    api<RecipientPreview>(`/api/studio/lists/${list.id}/send`)
      .then((d) => setPreview(d))
      .catch((e) => setError((e as Error).message))
      .finally(() => setLoading(false));
  }, [list.id]);

  const canSend = subject.trim().length > 0 && body.trim().length > 0;

  const doSend = async () => {
    setSending(true);
    setError("");
    try {
      const res = await api<SendResult>(`/api/studio/lists/${list.id}/send`, {
        method: "POST",
        body: { subject: subject.trim(), body: body.trim() },
      });
      setResult(res);
      setConfirming(false);
      onSent();
    } catch (e) {
      setError((e as Error).message);
      setConfirming(false);
    } finally {
      setSending(false);
    }
  };

  return (
    <Modal title={`Invia email: ${list.name}`} onClose={onClose} wide>
      <div className="space-y-4">
        {loading ? (
          <p className="text-sm text-slate-400">Calcolo destinatari…</p>
        ) : preview ? (
          <div className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">
            <span className="font-bold text-slate-900">
              {preview.recipients} {preview.recipients === 1 ? "destinatario" : "destinatari"}
            </span>{" "}
            ({preview.total} {preview.total === 1 ? "iscritto" : "iscritti"}
            {preview.opted_out > 0
              ? `, ${preview.opted_out} ${preview.opted_out === 1 ? "saltato" : "saltati"} perché disiscritti`
              : ""}
            ).
          </div>
        ) : null}

        {result ? (
          <div className="space-y-3">
            <SuccessNote
              message={`Invio completato: ${result.sent} email inviate, ${result.skipped} saltate (disiscritti)${
                result.errors > 0 ? `, ${result.errors} errori` : ""
              }.`}
            />
            <p className="text-xs text-slate-500">
              Le email sono in coda di invio con il link di disiscrizione.
            </p>
            <div className="flex justify-end">
              <Btn kind="subtle" onClick={onClose}>
                Chiudi
              </Btn>
            </div>
          </div>
        ) : confirming ? (
          <div className="space-y-3 rounded-xl border border-amber-300 bg-amber-50 p-4">
            <p className="text-sm font-semibold text-slate-800">
              Confermi l'invio a {preview?.recipients ?? 0}{" "}
              {(preview?.recipients ?? 0) === 1 ? "destinatario" : "destinatari"}?
            </p>
            <p className="text-xs text-slate-600">
              Oggetto: {subject.trim()}
            </p>
            <ErrorNote message={error} />
            <div className="flex justify-end gap-2">
              <Btn kind="subtle" onClick={() => setConfirming(false)} disabled={sending}>
                Annulla
              </Btn>
              <Btn onClick={doSend} disabled={sending}>
                {sending ? "Invio in corso…" : "Conferma invio"}
              </Btn>
            </div>
          </div>
        ) : (
          <>
            <Field label="Oggetto *">
              <input
                className={inputCls}
                value={subject}
                maxLength={200}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Es. Novità e promozioni del mese"
              />
            </Field>
            <Field label="Messaggio *">
              <textarea
                className={inputCls}
                rows={8}
                value={body}
                maxLength={10000}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Scrivi il testo dell'email…"
              />
            </Field>
            <p className="text-xs text-slate-400">
              Ogni email parte con il link di disiscrizione; chi ha già rinunciato viene
              saltato automaticamente.
            </p>
            <ErrorNote message={error} />
            <div className="flex justify-end gap-2">
              <Btn kind="subtle" onClick={onClose}>
                Annulla
              </Btn>
              <Btn
                onClick={() => setConfirming(true)}
                disabled={!canSend || !preview || preview.recipients === 0}
              >
                Invia
              </Btn>
            </div>
            {preview && preview.recipients === 0 && (
              <p className="text-right text-xs text-red-600">
                Nessun destinatario disponibile in questa lista.
              </p>
            )}
          </>
        )}
      </div>
    </Modal>
  );
}
