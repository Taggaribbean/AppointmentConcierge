// Studio AI — tab Liste: CRUD liste, membri, import email (singola + CSV/textarea).
import { useEffect, useState } from "react";
import { api, type StudioList, type StudioMember } from "./api";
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
  const [busy, setBusy] = useState(false);

  const load = () => {
    setLoading(true);
    api<{ lists: StudioList[] }>("/api/studio/lists")
      .then((d) => setLists(d.lists))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  };
  useEffect(load, []);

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