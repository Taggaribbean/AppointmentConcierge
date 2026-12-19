// Studio AI — tab Servizi (listino): CRUD via /api/studio/services.
import { useEffect, useState } from "react";
import {
  api,
  formatDuration,
  formatPrice,
  type StudioService,
} from "./api";
import {
  ActiveBadge,
  Btn,
  ConfirmModal,
  ErrorNote,
  Field,
  inputCls,
  Modal,
} from "./ui";

export function ServicesTab() {
  const [services, setServices] = useState<StudioService[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<StudioService | null>(null);
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState<StudioService | null>(null);
  const [busy, setBusy] = useState(false);

  const load = () => {
    setLoading(true);
    api<{ services: StudioService[] }>("/api/studio/services")
      .then((d) => setServices(d.services))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  };
  useEffect(load, []);

  const doDelete = async () => {
    if (!deleting) return;
    setBusy(true);
    try {
      await api(`/api/studio/services/${deleting.id}`, { method: "DELETE" });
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
          <h2 className="text-2xl font-bold text-slate-900">Servizi</h2>
          <p className="mt-1 text-sm text-slate-500">
            Listino del tuo studio: durata, prezzo e stato di ogni servizio.
          </p>
        </div>
        <Btn onClick={() => setCreating(true)}>+ Nuovo servizio</Btn>
      </div>
      <ErrorNote message={error} />
      {loading ? (
        <p className="py-10 text-center text-slate-400">Caricamento…</p>
      ) : services.length === 0 ? (
        <p className="rounded-xl border border-dashed border-slate-300 py-10 text-center text-slate-400">
          Nessun servizio. Creane uno per iniziare.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-4 py-3">Nome</th>
                <th className="px-4 py-3">Categoria</th>
                <th className="px-4 py-3">Durata</th>
                <th className="px-4 py-3">Prezzo</th>
                <th className="px-4 py-3">Stato</th>
                <th className="px-4 py-3 text-right">Azioni</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {services.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-semibold text-slate-900">{s.name}</td>
                  <td className="px-4 py-3 text-slate-600">{s.category ?? "—"}</td>
                  <td className="px-4 py-3 text-slate-600">
                    {formatDuration(s.duration_minutes)}
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    {formatPrice(s.price_cents)}
                  </td>
                  <td className="px-4 py-3">
                    <ActiveBadge active={s.active} />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      onClick={() => setEditing(s)}
                      className="mr-2 rounded-lg px-2 py-1 text-xs font-semibold text-amber-600 hover:bg-amber-50"
                    >
                      Modifica
                    </button>
                    <button
                      onClick={() => setDeleting(s)}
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
        <ServiceModal
          service={editing}
          onClose={() => {
            setCreating(false);
            setEditing(null);
          }}
          onSaved={(msg) => {
            setCreating(false);
            setEditing(null);
            setError(msg);
            load();
          }}
        />
      )}
      {deleting && (
        <ConfirmModal
          title="Elimina servizio"
          body={`Vuoi eliminare "${deleting.name}"? L'operazione non può essere annullata.`}
          onClose={() => setDeleting(null)}
          onConfirm={doDelete}
          busy={busy}
        />
      )}
    </section>
  );
}

function ServiceModal({
  service,
  onClose,
  onSaved,
}: {
  service: StudioService | null;
  onClose: () => void;
  onSaved: (msg: string) => void;
}) {
  const [name, setName] = useState(service?.name ?? "");
  const [description, setDescription] = useState(service?.description ?? "");
  const [duration, setDuration] = useState(
    service?.duration_minutes != null ? String(service.duration_minutes) : "",
  );
  const [price, setPrice] = useState(
    service?.price_cents != null ? String(service.price_cents / 100) : "",
  );
  const [category, setCategory] = useState(service?.category ?? "");
  const [active, setActive] = useState(service?.active ?? true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setError("Il nome è obbligatorio.");
    setBusy(true);
    setError("");
    const payload = {
      name: name.trim(),
      description: description.trim() || null,
      duration_minutes: duration ? Math.round(Number(duration)) : null,
      price_cents: price ? Math.round(parseFloat(price.replace(",", ".")) * 100) : null,
      category: category.trim() || null,
      active,
    };
    try {
      if (service) {
        await api(`/api/studio/services/${service.id}`, { method: "PUT", body: payload });
        onSaved("");
      } else {
        await api("/api/studio/services", { method: "POST", body: payload });
        onSaved("");
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title={service ? "Modifica servizio" : "Nuovo servizio"} onClose={onClose}>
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
        <div className="grid grid-cols-2 gap-4">
          <Field label="Durata (minuti)">
            <input
              type="number"
              min={0}
              className={inputCls}
              value={duration}
              onChange={(e) => setDuration(e.target.value)}
              placeholder="es. 90"
            />
          </Field>
          <Field label="Prezzo (€)">
            <input
              type="number"
              min={0}
              step="0.01"
              className={inputCls}
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              placeholder="es. 45"
            />
          </Field>
        </div>
        <Field label="Categoria">
          <input
            className={inputCls}
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            placeholder="es. Estetica"
          />
        </Field>
        <label className="flex items-center gap-2 text-sm font-semibold text-slate-700">
          <input
            type="checkbox"
            checked={active}
            onChange={(e) => setActive(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300 text-amber-500 focus:ring-amber-500"
          />
          Servizio attivo
        </label>
        <ErrorNote message={error} />
        <div className="flex justify-end gap-2">
          <Btn kind="subtle" onClick={onClose}>
            Annulla
          </Btn>
          <Btn type="submit" disabled={busy}>
            {busy ? "Salvataggio…" : service ? "Salva modifiche" : "Crea servizio"}
          </Btn>
        </div>
      </form>
    </Modal>
  );
}