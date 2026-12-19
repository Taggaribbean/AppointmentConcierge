import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useLang } from "~/lib/i18n";

export const Route = createFileRoute("/admin/mailing")({ component: MailingPage });

type Contact = {
  id: string;
  email: string;
  name: string | null;
  source: string | null;
  created_at: string;
};
type List = { id: string; name: string; member_count: number; created_at: string };
type Campaign = {
  id: string;
  name: string;
  subject: string;
  list_id: string | null;
  list_name: string | null;
  status: string;
  total_count: number;
  sent_count: number;
  skipped_count: number;
  created_at: string;
  sent_at: string | null;
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function parseCsvLines(text: string): { email: string; name: string }[] {
  const out: { email: string; name: string }[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    const parts = line.split(/[;,]/).map((p) => p.trim().replace(/^"+|"+$/g, ""));
    let email = "";
    let name = "";
    if (parts.length >= 2) {
      email = parts[0];
      name = parts[1];
    } else {
      email = line.replace(/^"+|"+$/g, "").trim();
    }
    email = email.toLowerCase();
    if (!EMAIL_RE.test(email)) continue; // skips header lines and junk rows
    out.push({ email, name });
  }
  return out;
}

function fmtDate(iso: string | null, lang: string): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(lang === "it" ? "it-IT" : "en-GB", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

function MailingPage() {
  const { t, lang } = useLang();
  const L = (it: string, en: string) => (lang === "it" ? it : en);
  const k = () => sessionStorage.getItem("elevate_admin_key") || "";
  const fileRef = useRef<HTMLInputElement>(null);

  const [contacts, setContacts] = useState<Contact[]>([]);
  const [lists, setLists] = useState<List[]>([]);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [busy, setBusy] = useState(false);

  // contacts
  const [newEmail, setNewEmail] = useState("");
  const [newName, setNewName] = useState("");
  const [csvText, setCsvText] = useState("");
  const [importResult, setImportResult] = useState<{ imported: number; duplicates: number; invalid: number } | null>(null);
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  // lists
  const [listName, setListName] = useState("");
  const [selectedList, setSelectedList] = useState("");
  const [members, setMembers] = useState<Set<string>>(new Set());
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [memberResult, setMemberResult] = useState("");

  // campaigns
  const [campName, setCampName] = useState("");
  const [campSubject, setCampSubject] = useState("");
  const [campHtml, setCampHtml] = useState("<p>Ciao,</p>\n<p>...</p>");
  const [campText, setCampText] = useState("");
  const [campList, setCampList] = useState("");
  const [campResult, setCampResult] = useState("");
  const [sendingId, setSendingId] = useState("");

  const flash = (kind: "ok" | "err", text: string) => {
    setMsg({ kind, text });
    window.setTimeout(() => setMsg(null), 6000);
  };

  const loadContacts = async () => {
    const r = await fetch("/api/admin/mailing/contacts", { headers: { "x-api-key": k() } });
    const d = await r.json().catch(() => ({}));
    if (r.ok) setContacts(d.contacts || []);
  };
  const loadLists = async () => {
    const r = await fetch("/api/admin/mailing/lists", { headers: { "x-api-key": k() } });
    const d = await r.json().catch(() => ({}));
    if (r.ok) setLists(d.lists || []);
  };
  const loadCampaigns = async () => {
    const r = await fetch("/api/admin/mailing/campaigns", { headers: { "x-api-key": k() } });
    const d = await r.json().catch(() => ({}));
    if (r.ok) setCampaigns(d.campaigns || []);
  };
  const loadMembers = async (listId: string) => {
    if (!listId) {
      setMembers(new Set());
      return;
    }
    const r = await fetch(`/api/admin/mailing/lists/${listId}/members`, { headers: { "x-api-key": k() } });
    const d = await r.json().catch(() => ({}));
    setMembers(new Set((d.memberIds || []).map((x: string) => String(x))));
  };

  useEffect(() => {
    loadContacts();
    loadLists();
    loadCampaigns();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const addContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEmail.trim()) return;
    setBusy(true);
    try {
      const r = await fetch("/api/admin/mailing/contacts", {
        method: "POST",
        headers: { "x-api-key": k(), "content-type": "application/json" },
        body: JSON.stringify({ email: newEmail, name: newName }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || "save failed");
      setNewEmail("");
      setNewName("");
      await loadContacts();
      flash("ok", L("Contatto salvato.", "Contact saved."));
    } catch (e2) {
      flash("err", e2 instanceof Error ? e2.message : String(e2));
    } finally {
      setBusy(false);
    }
  };

  const onPickFile = (f: File | null) => {
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => setCsvText(String(reader.result || ""));
    reader.readAsText(f);
  };

  const runImport = async () => {
    const rows = parseCsvLines(csvText);
    if (rows.length === 0) {
      flash("err", L("Nessuna riga valida: serve almeno una riga \"email,nome\".", "No valid rows: need at least one \"email,name\" line."));
      return;
    }
    setBusy(true);
    setImportResult(null);
    try {
      const r = await fetch("/api/admin/mailing/contacts-import", {
        method: "POST",
        headers: { "x-api-key": k(), "content-type": "application/json" },
        body: JSON.stringify({ contacts: rows }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || "import failed");
      setImportResult({ imported: d.imported ?? 0, duplicates: d.duplicates ?? 0, invalid: d.invalid ?? 0 });
      setCsvText("");
      if (fileRef.current) fileRef.current.value = "";
      await loadContacts();
    } catch (e2) {
      flash("err", e2 instanceof Error ? e2.message : String(e2));
    } finally {
      setBusy(false);
    }
  };

  const deleteContact = async (id: string) => {
    if (!window.confirm(L("Eliminare questo contatto?", "Delete this contact?"))) return;
    setBusy(true);
    try {
      const r = await fetch(`/api/admin/mailing/contacts/${id}`, {
        method: "DELETE",
        headers: { "x-api-key": k() },
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || "delete failed");
      await loadContacts();
    } catch (e2) {
      flash("err", e2 instanceof Error ? e2.message : String(e2));
    } finally {
      setBusy(false);
    }
  };

  const createList = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!listName.trim()) return;
    setBusy(true);
    try {
      const r = await fetch("/api/admin/mailing/lists", {
        method: "POST",
        headers: { "x-api-key": k(), "content-type": "application/json" },
        body: JSON.stringify({ name: listName }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || "create failed");
      setListName("");
      const newId = d.list?.id || "";
      await loadLists();
      if (newId) {
        setSelectedList(newId);
        await loadMembers(newId);
      }
    } catch (e2) {
      flash("err", e2 instanceof Error ? e2.message : String(e2));
    } finally {
      setBusy(false);
    }
  };

  const changeList = async (id: string) => {
    setSelectedList(id);
    setChecked(new Set());
    setMemberResult("");
    await loadMembers(id);
  };

  const toggleCheck = (id: string) => {
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const manageMembers = async (action: "add" | "remove") => {
    if (!selectedList || checked.size === 0) return;
    setBusy(true);
    setMemberResult("");
    try {
      const r = await fetch(`/api/admin/mailing/lists/${selectedList}/members`, {
        method: action === "add" ? "POST" : "DELETE",
        headers: { "x-api-key": k(), "content-type": "application/json" },
        body: JSON.stringify({ contactIds: [...checked] }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || "members update failed");
      setMemberResult(
        action === "add"
          ? L(`Aggiunti ${d.added ?? 0} contatti alla lista.`, `Added ${d.added ?? 0} contacts to the list.`)
          : L(`Rimossi ${d.removed ?? 0} contatti dalla lista.`, `Removed ${d.removed ?? 0} contacts from the list.`)
      );
      setChecked(new Set());
      await loadMembers(selectedList);
      await loadLists();
      await loadContacts();
    } catch (e2) {
      flash("err", e2 instanceof Error ? e2.message : String(e2));
    } finally {
      setBusy(false);
    }
  };

  const createCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!campName.trim() || !campSubject.trim() || !campHtml.trim()) {
      flash("err", L("Nome, oggetto e corpo HTML sono obbligatori.", "Name, subject and HTML body are required."));
      return;
    }
    setBusy(true);
    try {
      const r = await fetch("/api/admin/mailing/campaigns", {
        method: "POST",
        headers: { "x-api-key": k(), "content-type": "application/json" },
        body: JSON.stringify({
          name: campName,
          subject: campSubject,
          body_html: campHtml,
          body_text: campText,
          list_id: campList || null,
        }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || "campaign create failed");
      setCampName("");
      setCampSubject("");
      setCampHtml("<p>Ciao,</p>\n<p>...</p>");
      setCampText("");
      setCampList("");
      await loadCampaigns();
      flash("ok", L("Campagna creata (bozza).", "Campaign created (draft)."));
    } catch (e2) {
      flash("err", e2 instanceof Error ? e2.message : String(e2));
    } finally {
      setBusy(false);
    }
  };

  const sendCampaign = async (c: Campaign) => {
    if (c.status === "queued") return; // never re-call queued campaigns
    if (!window.confirm(L(`Inviare la campagna "${c.name}" a tutti i destinatari?`, `Send campaign "${c.name}" to all recipients?`))) return;
    setSendingId(c.id);
    setCampResult("");
    try {
      const r = await fetch(`/api/admin/mailing/campaigns/${c.id}/send`, {
        method: "POST",
        headers: { "x-api-key": k(), "content-type": "application/json" },
        body: JSON.stringify({}),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || "send failed");
      setCampResult(
        L(
          `Inviate ${d.sent ?? 0}, saltate ${d.skipped ?? 0}, errori ${d.errors ?? 0} (totale ${d.total ?? 0}).`,
          `Sent ${d.sent ?? 0}, skipped ${d.skipped ?? 0}, errors ${d.errors ?? 0} (total ${d.total ?? 0}).`
        )
      );
      await loadCampaigns();
    } catch (e2) {
      setCampResult(L("Errore invio: ", "Send error: ") + (e2 instanceof Error ? e2.message : String(e2)));
    } finally {
      setSendingId("");
    }
  };

  const inputCls =
    "w-full rounded-lg border border-gray-300 px-3 py-2 text-sm text-slate-900 focus:border-amber-500 focus:outline-none";
  const btnAmber =
    "rounded-lg bg-amber-500 px-4 py-2 text-sm font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-50 disabled:cursor-not-allowed";
  const btnGhost =
    "rounded-lg border border-gray-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed";

  return (
    <div className="space-y-8">
      <div>
        <p className="text-sm font-semibold uppercase tracking-widest text-amber-600">{L("Newsletter / Email", "Newsletter / Email")}</p>
        <h2 className="mt-2 text-3xl font-bold text-slate-900">{L("Mailing", "Mailing")}</h2>
        <p className="mt-2 max-w-3xl text-sm text-slate-500">
          {L(
            "Gestisci contatti, liste e campagne email del team.",
            "Manage the team's email contacts, lists and campaigns."
          )}
        </p>
      </div>

      <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
        <p className="font-bold">⚠️ {L("Invia solo a contatti che hanno dato il consenso (opt-in).", "Only send to contacts who gave their consent (opt-in).")}</p>
        <p className="mt-1">
          <span className="font-semibold">{L("Ogni email include il link di disiscrizione.", "Every email includes the unsubscribe link.")}</span>{" "}
          {L(
            "Le risposte dei destinatari arrivano all'indirizzo del team (elevate-hub-e338c57d@ctomail.io).",
            "Recipient replies arrive at the team inbox (elevate-hub-e338c57d@ctomail.io)."
          )}
        </p>
      </div>

      {msg && (
        <div
          className={`rounded-lg px-4 py-3 text-sm font-semibold ${
            msg.kind === "ok" ? "bg-green-100 text-green-800" : "bg-red-100 text-red-700"
          }`}
        >
          {msg.text}
        </div>
      )}

      {/* ------------------------------------------------ CONTACTS */}
      <section className="rounded-2xl bg-white p-6 shadow-sm">
        <h3 className="text-lg font-bold text-slate-900">{L("Contatti", "Contacts")}</h3>
        <p className="mt-1 text-sm text-slate-500">
          {L(`${contacts.length} contatti totali.`, `${contacts.length} total contacts.`)}
        </p>

        <form onSubmit={addContact} className="mt-4 flex flex-wrap items-end gap-3">
          <div className="min-w-[220px] flex-1">
            <label className="mb-1 block text-xs font-semibold text-slate-500">{L("Email", "Email")}</label>
            <input value={newEmail} onChange={(e) => setNewEmail(e.target.value)} placeholder="nome@esempio.it" className={inputCls} />
          </div>
          <div className="min-w-[160px] flex-1">
            <label className="mb-1 block text-xs font-semibold text-slate-500">{L("Nome", "Name")}</label>
            <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder={L("Nome (opzionale)", "Name (optional)")} className={inputCls} />
          </div>
          <button disabled={busy} className={btnAmber}>{L("Aggiungi contatto", "Add contact")}</button>
        </form>

        <div className="mt-6 rounded-xl border border-dashed border-gray-300 p-4">
          <p className="text-sm font-bold text-slate-700">{L("Importa CSV", "Import CSV")}</p>
          <p className="mt-1 text-xs text-slate-500">
            {L(
              'Una riga per contatto nel formato "email,nome" (va bene anche il punto-e-virgola). Le righe non valide e l\'eventuale intestazione vengono saltate.',
              'One contact per line in "email,name" format (semicolons also work). Invalid rows and any header line are skipped.'
            )}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <input
              ref={fileRef}
              type="file"
              accept=".csv,.txt,text/csv,text/plain"
              onChange={(e) => onPickFile(e.target.files?.[0] ?? null)}
              className="text-sm text-slate-600"
            />
            <button type="button" onClick={() => setCsvText("")} className={btnGhost}>
              {L("Svuota", "Clear")}
            </button>
          </div>
          <textarea
            value={csvText}
            onChange={(e) => setCsvText(e.target.value)}
            rows={4}
            placeholder={"mario.rossi@example.com, Mario Rossi\nlucia@example.com, Lucia Bianchi"}
            className={`${inputCls} mt-3 font-mono text-xs`}
          />
          <div className="mt-3 flex items-center gap-3">
            <button type="button" onClick={runImport} disabled={busy || !csvText.trim()} className={btnAmber}>
              {L("Importa CSV", "Import CSV")}
            </button>
            {importResult && (
              <span className="text-sm font-semibold text-slate-700">
                <span className="text-green-700">{L(`✓ ${importResult.imported} importati`, `✓ ${importResult.imported} imported`)}</span>
                {" · "}
                <span className="text-amber-700">{L(`${importResult.duplicates} duplicati`, `${importResult.duplicates} duplicates`)}</span>
                {" · "}
                <span className="text-red-700">{L(`${importResult.invalid} non validi`, `${importResult.invalid} invalid`)}</span>
              </span>
            )}
          </div>
        </div>

        <div className="mt-5 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b text-xs uppercase tracking-wide text-slate-400">
                <th className="py-2 pr-4 font-semibold">{L("Email", "Email")}</th>
                <th className="py-2 pr-4 font-semibold">{L("Nome", "Name")}</th>
                <th className="py-2 pr-4 font-semibold">{L("Origine", "Source")}</th>
                <th className="py-2 pr-4 font-semibold">{L("Data", "Date")}</th>
                <th className="py-2" />
              </tr>
            </thead>
            <tbody>
              {contacts.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-slate-400">
                    {L("Nessun contatto. Aggiungine uno o importa un CSV.", "No contacts yet. Add one or import a CSV.")}
                  </td>
                </tr>
              )}
              {contacts.map((c) => (
                <tr key={c.id} className="border-b border-gray-100">
                  <td className="py-2 pr-4 font-medium text-slate-800">{c.email}</td>
                  <td className="py-2 pr-4 text-slate-600">{c.name || "—"}</td>
                  <td className="py-2 pr-4 text-slate-600">{c.source || "—"}</td>
                  <td className="py-2 pr-4 text-slate-500">{fmtDate(c.created_at, lang)}</td>
                  <td className="py-2 text-right">
                    <button
                      onClick={() => deleteContact(c.id)}
                      disabled={busy}
                      className="text-xs font-bold text-red-600 hover:text-red-800 disabled:opacity-50"
                    >
                      {L("Elimina", "Delete")}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* ------------------------------------------------ LISTS */}
      <section className="rounded-2xl bg-white p-6 shadow-sm">
        <h3 className="text-lg font-bold text-slate-900">{L("Liste", "Lists")}</h3>
        <p className="mt-1 text-sm text-slate-500">
          {L("Raggruppa i contatti per campagne mirate.", "Group contacts into lists for targeted campaigns.")}
        </p>

        <form onSubmit={createList} className="mt-4 flex flex-wrap items-end gap-3">
          <div className="min-w-[220px] flex-1">
            <label className="mb-1 block text-xs font-semibold text-slate-500">{L("Nome lista", "List name")}</label>
            <input
              value={listName}
              onChange={(e) => setListName(e.target.value)}
              placeholder={L("Es. Clienti Beauty", "e.g. Beauty Clients")}
              className={inputCls}
            />
          </div>
          <button disabled={busy || !listName.trim()} className={btnAmber}>{L("Crea lista", "Create list")}</button>
        </form>

        <div className="mt-5 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b text-xs uppercase tracking-wide text-slate-400">
                <th className="py-2 pr-4 font-semibold">{L("Nome", "Name")}</th>
                <th className="py-2 pr-4 font-semibold">{L("Membri", "Members")}</th>
                <th className="py-2 pr-4 font-semibold">{L("Creata", "Created")}</th>
                <th className="py-2" />
              </tr>
            </thead>
            <tbody>
              {lists.length === 0 && (
                <tr>
                  <td colSpan={4} className="py-6 text-center text-slate-400">
                    {L("Nessuna lista. Creane una per iniziare.", "No lists yet. Create one to get started.")}
                  </td>
                </tr>
              )}
              {lists.map((l) => (
                <tr key={l.id} className="border-b border-gray-100">
                  <td className="py-2 pr-4 font-medium text-slate-800">{l.name}</td>
                  <td className="py-2 pr-4 text-slate-600">{l.member_count}</td>
                  <td className="py-2 pr-4 text-slate-500">{fmtDate(l.created_at, lang)}</td>
                  <td className="py-2 text-right">
                    <button onClick={() => changeList(l.id)} disabled={busy} className="text-xs font-bold text-amber-600 hover:text-amber-800">
                      {selectedList === l.id ? L("✓ Selezionata", "✓ Selected") : L("Gestisci membri", "Manage members")}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {selectedList && (
          <div className="mt-6 rounded-xl border border-gray-200 p-4">
            <p className="text-sm font-bold text-slate-800">
              {L("Membri di:", "Members of:")}{" "}
              <span className="text-amber-600">{lists.find((l) => l.id === selectedList)?.name || selectedList}</span>
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {L(
                "Spunta i contatti da aggiungere o rimuovere, poi usa i pulsanti qui sotto.",
                "Tick the contacts to add or remove, then use the buttons below."
              )}
            </p>
            <div className="mt-3 max-h-64 overflow-y-auto rounded-lg border border-gray-200">
              {contacts.length === 0 && <p className="p-4 text-sm text-slate-400">{L("Nessun contatto disponibile.", "No contacts available.")}</p>}
              {contacts.map((c) => {
                const inList = members.has(c.id);
                return (
                  <label
                    key={c.id}
                    className={`flex cursor-pointer items-center justify-between gap-3 border-b border-gray-100 px-3 py-2 text-sm ${
                      inList ? "bg-amber-50" : ""
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <input type="checkbox" checked={checked.has(c.id) || false} onChange={() => toggleCheck(c.id)} className="h-4 w-4 accent-amber-500" />
                      <span className="font-medium text-slate-800">{c.email}</span>
                      {c.name && <span className="text-slate-500">({c.name})</span>}
                    </span>
                    <span className={`text-xs font-bold ${inList ? "text-green-700" : "text-slate-400"}`}>
                      {inList ? L("nella lista", "in list") : L("fuori lista", "not in list")}
                    </span>
                  </label>
                );
              })}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <button type="button" onClick={() => manageMembers("add")} disabled={busy || checked.size === 0} className={btnAmber}>
                {L("Aggiungi selezionati", "Add selected")}
              </button>
              <button type="button" onClick={() => manageMembers("remove")} disabled={busy || checked.size === 0} className={btnGhost}>
                {L("Rimuovi selezionati", "Remove selected")}
              </button>
              {memberResult && <span className="text-sm font-semibold text-slate-700">{memberResult}</span>}
            </div>
          </div>
        )}
      </section>

      {/* ------------------------------------------------ CAMPAIGNS */}
      <section className="rounded-2xl bg-white p-6 shadow-sm">
        <h3 className="text-lg font-bold text-slate-900">{L("Campagne", "Campaigns")}</h3>
        <p className="mt-1 text-sm text-slate-500">
          {L(
            "Crea una campagna email: corpo HTML (puoi usare tag <p>, <a>, <strong>…) e testo alternativo.",
            "Create an email campaign: HTML body (you can use <p>, <a>, <strong>… tags) and plain-text alternative."
          )}
        </p>

        <form onSubmit={createCampaign} className="mt-4 grid gap-3 lg:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-500">{L("Nome campagna", "Campaign name")}</label>
            <input value={campName} onChange={(e) => setCampName(e.target.value)} placeholder={L("Es. Newsletter Novembre", "e.g. November Newsletter")} className={inputCls} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-500">{L("Oggetto", "Subject")}</label>
            <input value={campSubject} onChange={(e) => setCampSubject(e.target.value)} placeholder={L("Es. Le novità di questo mese", "e.g. This month's news")} className={inputCls} />
          </div>
          <div className="lg:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-slate-500">{L("Corpo HTML", "HTML body")}</label>
            <textarea value={campHtml} onChange={(e) => setCampHtml(e.target.value)} rows={6} className={`${inputCls} font-mono text-xs`} />
          </div>
          <div className="lg:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-slate-500">
              {L("Corpo testo (opzionale, per client email senza HTML)", "Plain text body (optional, for non-HTML email clients)")}
            </label>
            <textarea value={campText} onChange={(e) => setCampText(e.target.value)} rows={3} className={`${inputCls} font-mono text-xs`} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-500">{L("Lista destinatari", "Recipient list")}</label>
            <select value={campList} onChange={(e) => setCampList(e.target.value)} className={inputCls}>
              <option value="">{L("Tutti i contatti", "All contacts")}</option>
              {lists.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name} ({l.member_count})
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-end">
            <button disabled={busy} className={btnAmber}>{L("Crea campagna", "Create campaign")}</button>
          </div>
        </form>

        {campResult && (
          <div className="mt-4 rounded-lg bg-slate-100 px-4 py-3 text-sm font-semibold text-slate-800">{campResult}</div>
        )}

        <div className="mt-6 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b text-xs uppercase tracking-wide text-slate-400">
                <th className="py-2 pr-4 font-semibold">{L("Nome", "Name")}</th>
                <th className="py-2 pr-4 font-semibold">{L("Oggetto", "Subject")}</th>
                <th className="py-2 pr-4 font-semibold">{L("Stato", "Status")}</th>
                <th className="py-2 pr-4 font-semibold">{L("Inviate/Saltate", "Sent/Skipped")}</th>
                <th className="py-2 pr-4 font-semibold">{L("Lista", "List")}</th>
                <th className="py-2 text-right">{L("Azioni", "Actions")}</th>
              </tr>
            </thead>
            <tbody>
              {campaigns.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-slate-400">
                    {L("Nessuna campagna ancora.", "No campaigns yet.")}
                  </td>
                </tr>
              )}
              {campaigns.map((c) => {
                const queued = c.status === "queued";
                return (
                  <tr key={c.id} className="border-b border-gray-100 align-top">
                    <td className="py-2 pr-4 font-medium text-slate-800">{c.name}</td>
                    <td className="max-w-[240px] py-2 pr-4 truncate text-slate-600">{c.subject}</td>
                    <td className="py-2 pr-4">
                      <span
                        className={`inline-block rounded-full px-2 py-0.5 text-xs font-bold ${
                          queued ? "bg-green-100 text-green-800" : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {queued ? L("Inviata", "Sent") : L("Bozza", "Draft")}
                      </span>
                    </td>
                    <td className="py-2 pr-4 text-slate-600">
                      {c.total_count > 0 || queued ? `${c.total_count} · ${c.sent_count}/${c.skipped_count}` : "—"}
                    </td>
                    <td className="py-2 pr-4 text-slate-600">{c.list_name || L("Tutti i contatti", "All contacts")}</td>
                    <td className="py-2 text-right">
                      {queued ? (
                        <span className="text-xs font-semibold text-green-700">{L("✓ In coda", "✓ Queued")}</span>
                      ) : (
                        <button
                          onClick={() => sendCampaign(c)}
                          disabled={busy || sendingId === c.id}
                          className="text-xs font-bold text-amber-600 hover:text-amber-800 disabled:opacity-50"
                        >
                          {sendingId === c.id ? L("Invio…", "Sending…") : L("Invia", "Send")}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}