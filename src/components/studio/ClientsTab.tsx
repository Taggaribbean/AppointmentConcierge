// Studio AI — tab Clienti: ricerca, CRUD, campi custom dinamici.
import { useEffect, useMemo, useState } from "react";
import {
  api,
  type StudioClient,
  type StudioCustomField,
} from "./api";
import {
  Btn,
  ConfirmModal,
  ErrorNote,
  Field,
  inputCls,
  Modal,
} from "./ui";

export function ClientsTab() {
  const [clients, setClients] = useState<StudioClient[]>([]);
  const [fields, setFields] = useState<StudioCustomField[]>([]);
  const [q, setQ] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<StudioClient | null>(null);
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<StudioClient | null>(null);
  const [busy, setBusy] = useState(false);

  // Debounce la barra di ricerca (300ms) → GET /api/studio/clients?q=
  useEffect(() => {
    const t = setTimeout(() => setDebouncedQ(q), 300);
    return () => clearTimeout(t);
  }, [q]);

  useEffect(() => {
    api<{ fields: StudioCustomField[] }>("/api/studio/custom-fields")
      .then((d) => setFields(d.fields.filter((f) => f.active)))
      .catch(() => {});
  }, []);

  const load = () => {
    setLoading(true);
    const qs = debouncedQ
      ? `/api/studio/clients?q=${encodeURIComponent(debouncedQ)}`
      : "/api/studio/clients";
    api<{ clients: StudioClient[] }>(qs)
      .then((d) => setClients(d.clients))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  };
  useEffect(load, [debouncedQ]);

  const activeFields = useMemo(() => fields.filter((f) => f.active), [fields]);

  const doDelete = async () => {
    if (!deleting) return;
    setBusy(true);
    try {
      await api(`/api/studio/clients/${deleting.id}`, { method: "DELETE" });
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
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Clienti</h2>
          <p className="mt-1 text-sm text-slate-500">
            Anagrafica clienti, canale di origine e campi personalizzati.
          </p>
        </div>
        <Btn onClick={() => setCreating(true)}>+ Nuovo cliente</Btn>
      </div>
      <div className="mb-4">
        <input
          className={`${inputCls} max-w-md`}
          placeholder="Cerca per nome, email, telefono o Instagram…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>
      <ErrorNote message={error} />
      {loading ? (
        <p className="py-10 text-center text-slate-400">Caricamento…</p>
      ) : clients.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-300 py-10 text-center text-slate-400">
          {debouncedQ ? "Nessun cliente trovato." : "Nessun cliente. Creane uno per iniziare."}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Nome</th>
                <th className="px-4 py-3">Telefono</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Instagram</th>
                <th className="px-4 py-3">Origine</th>
                <th className="px-4 py-3">Campi custom</th>
                <th className="px-4 py-3 text-right">Azioni</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {clients.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-semibold text-slate-900">{c.name}</td>
                  <td className="px-4 py-3 text-slate-600">{c.phone ?? "—"}</td>
                  <td className="px-4 py-3 text-slate-600">{c.email ?? "—"}</td>
                  <td className="px-4 py-3 text-slate-600">
                    {c.instagram ? `@${c.instagram}` : "—"}
                  </td>
                  <td className="px-4 py-3 text-slate-600">{c.source ?? "—"}</td>
                  <td className="max-w-xs px-4 py-3 text-xs text-slate-500">
                    {renderCustomFields(c.custom_fields)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      onClick={() => setEditing(c)}
                      className="mr-2 rounded-lg px-2 py-1 text-xs font-semibold text-amber-600 hover:bg-amber-50"
                    >
                      Modifica
                    </button>
                    <button
                      onClick={() => setDeleting(c)}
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
      {(creating || editing) && (
        <ClientModal
          client={editing}
          fields={activeFields}
          onClose={() => {
            setCreating(false);
            setEditing(null);
          }}
          onSaved={() => {
            setCreating(false);
            setEditing(null);
            load();
          }}
        />
      )}
      {deleting && (
        <ConfirmModal
          title="Elimina cliente"
          body={`Vuoi eliminare "${deleting.name}"? Verranno eliminati anche i suoi appuntamenti.`}
          onClose={() => setDeleting(null)}
          onConfirm={doDelete}
          busy={busy}
        />
      )}
    </section>
  );
}

function renderCustomFields(data: Record<string, string>): string {
  const entries = Object.entries(data ?? {}).filter(([, v]) => v !== "" && v != null);
  return entries.length
    ? entries.map(([k, v]) => `${k}: ${v}`).join(", ")
    : "—";
}

function ClientModal({
  client,
  fields,
  onClose,
  onSaved,
}: {
  client: StudioClient | null;
  fields: StudioCustomField[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [name, setName] = useState(client?.name ?? "");
  const [phone, setPhone] = useState(client?.phone ?? "");
  const [email, setEmail] = useState(client?.email ?? "");
  const [instagram, setInstagram] = useState(client?.instagram ?? "");
  const [notes, setNotes] = useState(client?.notes ?? "");
  const [source, setSource] = useState(client?.source ?? "");
  const [custom, setCustom] = useState<Record<string, string>>(() => {
    const base: Record<string, string> = {};
    for (const f of fields) {
      base[f.label] = client?.custom_fields?.[f.label] ?? "";
    }
    return base;
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setError("Il nome è obbligatorio.");
    setBusy(true);
    setError("");
    const cleaned: Record<string, string> = {};
    for (const f of fields) {
      const v = (custom[f.label] ?? "").trim();
      if (v !== "") cleaned[f.label] = v;
    }
    const payload = {
      name: name.trim(),
      phone: phone.trim() || null,
      email: email.trim() || null,
      instagram: instagram.trim().replace(/^@/, "") || null,
      notes: notes.trim() || null,
      source: source.trim() || null,
      custom_fields: cleaned,
    };
    try {
      if (client) {
        await api(`/api/studio/clients/${client.id}`, { method: "PUT", body: payload });
      } else {
        await api("/api/studio/clients", { method: "POST", body: payload });
      }
      onSaved();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={client ? "Modifica cliente" : "Nuovo cliente"} onClose={onClose} wide>
      <form onSubmit={submit} className="space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <Field label="Nome *">
            <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label="Telefono">
            <input className={inputCls} value={phone} onChange={(e) => setPhone(e.target.value)} />
          </Field>
          <Field label="Email">
            <input type="email" className={inputCls} value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <Field label="Instagram">
            <input className={inputCls} value={instagram} onChange={(e) => setInstagram(e.target.value)} placeholder="senza @" />
          </Field>
        </div>
        <Field label="Origine (canale)">
          <input
            className={inputCls}
            value={source}
            onChange={(e) => setSource(e.target.value)}
            placeholder="es. Instagram, Passaparola, Google…"
          />
        </Field>
        {fields.length > 0 && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <p className="mb-3 text-sm font-semibold text-slate-700">Campi personalizzati</p>
            <div className="grid grid-cols-2 gap-4">
              {fields.map((f) => (
                <Field key={f.id} label={f.label}>
                  <CustomFieldInput
                    field={f}
                    value={custom[f.label] ?? ""}
                    onChange={(v) => setCustom((prev) => ({ ...prev, [f.label]: v }))}
                  />
                </Field>
              ))}
            </div>
          </div>
        )}
        <Field label="Note">
          <textarea
            className={inputCls}
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </Field>
        <ErrorNote message={error} />
        <div className="flex justify-end gap-2">
          <Btn kind="subtle" onClick={onClose}>
            Annulla
          </Btn>
          <Btn type="submit" disabled={busy}>
            {busy ? "Salvataggio…" : client ? "Salva modifiche" : "Crea cliente"}
          </Btn>
        </div>
      </form>
    </Modal>
  );
}

function CustomFieldInput({
  field,
  value,
  onChange,
}: {
  field: StudioCustomField;
  value: string;
  onChange: (v: string) => void;
}) {
  if (field.field_type === "number") {
    return (
      <input
        type="number"
        className={inputCls}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    );
  }
  if (field.field_type === "date") {
    return (
      <input
        type="date"
        className={inputCls}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    );
  }
  if (field.field_type === "select") {
    return (
      <select className={inputCls} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">— Seleziona —</option>
        {(field.options ?? []).map((o) => (
          <option key={o} value={o}>
            {o}
          </option>
        ))}
      </select>
    );
  }
  return (
    <input className={inputCls} value={value} onChange={(e) => onChange(e.target.value)} />
  );
}