import { createFileRoute, Link } from "@tanstack/react-router";
import { Footer, Navbar } from "~/components/LandingShared";
import { SeoMeta } from "~/components/SeoMeta";

export const Route = createFileRoute("/studio/sponsor")({
  component: SponsorPage,
  head: () => ({
    meta: [
      { title: "Sponsorizza AppointmentConcierge | Elevate Hub" },
      { name: "description", content: "Sponsorizza AppointmentConcierge: raggiungi ogni giorno le titolari di studi di bellezza. Slot e prezzi di lancio a partire da 29 euro al mese." },
      { property: "og:title", content: "Sponsorizza AppointmentConcierge | Elevate Hub" },
      { property: "og:description", content: "Raggiungi ogni giorno le titolari di studi di bellezza: estetiste, lashmaker, onicotecniche. Slot da 29 euro al mese." },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://site-phi-six-14.vercel.app/studio/sponsor" },
      { property: "og:image", content: "https://site-phi-six-14.vercel.app/images/og-image.png" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "Sponsorizza AppointmentConcierge | Elevate Hub" },
      { name: "twitter:description", content: "Raggiungi ogni giorno le titolari di studi di bellezza. Slot da 29 euro al mese." },
      { name: "twitter:image", content: "https://site-phi-six-14.vercel.app/images/og-image.png" },
    ],
    links: [{ rel: "canonical", href: "https://site-phi-six-14.vercel.app/studio/sponsor" }],
  }),
});

const MAILTO =
  "mailto:sponsor@elevatehub.it?subject=" +
  encodeURIComponent("Sponsorizzazione AppointmentConcierge");

const WHY = [
  {
    icon: "🎯",
    title: "Un target B2B specifico",
    body: "Titolari di studi di bellezza: un pubblico professionale e difficile da raggiungere con la pubblicità generica.",
  },
  {
    icon: "🤝",
    title: "Un contesto fiduciario",
    body: "Il tuo brand vive nella dashboard che la titolare usa ogni giorno per lavorare: giornata, prenotazioni, incassi.",
  },
  {
    icon: "🧾",
    title: "Formati semplici, fatturazione pulita",
    body: "Banner e logo con link tracciato, fattura regolare, durata minima di un mese con rinnovo mensile.",
  },
  {
    icon: "✨",
    title: "Sponsorizzazione pilota a prezzo di lancio",
    body: "Entri adesso a prezzo di lancio e costruisci visibilità mentre la rete di studi cresce.",
  },
];

const PLANS = [
  {
    name: "Banner standard",
    place: "Dashboard",
    price: "€29/mese",
    featured: false,
    lines: [
      "Tab principale (dashboard / calendario)",
      "Formato 728×90 o 300×250",
      "1 sponsor per slot, link cliccabile",
    ],
  },
  {
    name: "Sponsor in evidenza",
    place: "Home + calendario",
    price: "€79/mese",
    featured: true,
    lines: [
      "Logo + nome + banner",
      "Visibilità doppia: home e calendario",
      "Massimo 2 sponsor attivi",
    ],
  },
  {
    name: "Partner ufficiale",
    place: "Landing + in-app",
    price: "€129/mese",
    featured: false,
    lines: [
      "Pagine pubbliche (landing /studio) + in-app",
      "Branding più ampio, kit completo",
      "Priorità sui nuovi formati",
    ],
  },
];

const RULES = [
  "Creatività fornita dallo sponsor oppure realizzata da noi (€50 una tantum).",
  "Durata minima 1 mese, rinnovo mensile senza vincoli lunghi.",
  "Fattura regolare per ogni periodo di sponsorizzazione.",
  "Link tracciato con parametri UTM per misurare i click.",
  "Linee guida sui contenuti: niente messaggi ingannevoli, in linea con le policy della piattaforma.",
];

function SponsorPage() {
  return (
    <>
      <SeoMeta
        path="/studio/sponsor"
        title="Sponsorizza AppointmentConcierge | Elevate Hub"
        description="Raggiungi ogni giorno le titolari di studi di bellezza: estetiste, lashmaker, onicotecniche. Slot da 29 euro al mese."
        type="website"
      />
      <Navbar />
      <main className="min-h-screen bg-gradient-to-b from-amber-50 via-white to-amber-50">
        <section className="px-4 pb-12 pt-12 sm:px-6 sm:pt-16">
          <div className="mx-auto max-w-4xl text-center">
            <img
              src="/images/logo-ac.png"
              alt="AppointmentConcierge logo"
              className="mx-auto h-20 w-20 rounded-3xl bg-white object-contain p-2 shadow-lg ring-1 ring-amber-100"
            />
            <h1 className="mt-6 text-4xl font-black tracking-tight text-slate-900 sm:text-5xl">
              Sponsorizza <span className="text-slate-950">Appointment</span>
              <span className="bg-gradient-to-r from-amber-500 to-orange-600 bg-clip-text text-transparent">
                Concierge
              </span>
            </h1>
            <p className="mx-auto mt-4 max-w-2xl text-base font-medium text-slate-500 sm:text-lg">
              Raggiungi ogni giorno le titolari di studi di bellezza: estetiste, lashmaker, onicotecniche.
            </p>
            <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <a
                href={MAILTO}
                className="inline-block w-full rounded-lg bg-gradient-to-r from-amber-500 to-orange-600 px-8 py-3.5 text-center font-bold text-white shadow-md transition hover:opacity-90 sm:w-auto"
              >
                Diventa sponsor
              </a>
              <Link
                to="/studio"
                className="inline-block w-full rounded-lg border border-amber-500 px-8 py-3.5 text-center font-bold text-amber-700 transition hover:bg-amber-50 sm:w-auto"
              >
                Crea il tuo studio
              </Link>
            </div>
          </div>
        </section>

        <section className="px-4 pb-6 sm:px-6">
          <div className="mx-auto max-w-4xl rounded-xl border border-amber-100 bg-white p-6 shadow-sm sm:p-8">
            <h2 className="text-2xl font-black tracking-tight text-slate-900">Chi raggiungi</h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-600 sm:text-base">
              <strong className="font-bold text-slate-800">AppointmentConcierge</strong> è l’app AI per studi professionali di
              bellezza: collega WhatsApp e Instagram, risponde ai clienti, prenota, crea l’anagrafica, invia reminder e link di pagamento.
            </p>
            <ul className="mt-5 grid gap-3 text-sm leading-relaxed text-slate-600 sm:grid-cols-2 sm:text-base">
              <li className="rounded-xl bg-amber-50/60 p-4 ring-1 ring-amber-100">
                <strong className="block font-bold text-slate-800">Chi</strong>
                Titolari (25–55 anni) di studi di estetica, extension ciglia, onicotecnica e centri benessere.
              </li>
              <li className="rounded-xl bg-amber-50/60 p-4 ring-1 ring-amber-100">
                <strong className="block font-bold text-slate-800">Dove</strong>
                Italia: studi e professionisti locali, spesso partita IVA singola o piccole società.
              </li>
              <li className="rounded-xl bg-amber-50/60 p-4 ring-1 ring-amber-100">
                <strong className="block font-bold text-slate-800">Quando</strong>
                Ogni giorno: vedono la giornata, rispondono ai clienti, gestiscono prenotazioni e incassi.
              </li>
              <li className="rounded-xl bg-amber-50/60 p-4 ring-1 ring-amber-100">
                <strong className="block font-bold text-slate-800">Interessi</strong>
                Nuovi clienti, prenotazioni, incassi, formazione professionale, fornitori affidabili e prodotti di qualità.
              </li>
            </ul>
            <p className="mt-5 rounded-xl bg-slate-50 p-4 text-sm leading-relaxed text-slate-500 ring-1 ring-slate-100">
              Nota onesta: l’app è in lancio, i primi studi stanno arrivando e l’audience è in formazione.
            </p>
          </div>
        </section>

        <section className="px-4 py-6 sm:px-6">
          <div className="mx-auto max-w-4xl">
            <h2 className="text-center text-2xl font-black tracking-tight text-slate-900 sm:text-3xl">
              Perché sponsorizzare
            </h2>
            <div className="mt-6 grid gap-4 sm:grid-cols-2">
              {WHY.map((w) => (
                <div key={w.title} className="rounded-xl border border-amber-100 bg-white p-6 shadow-sm">
                  <p className="text-2xl" aria-hidden="true">{w.icon}</p>
                  <h3 className="mt-2 text-lg font-bold text-slate-900">{w.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{w.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="px-4 py-6 sm:px-6">
          <div className="mx-auto max-w-4xl">
            <h2 className="text-center text-2xl font-black tracking-tight text-slate-900 sm:text-3xl">Slot e prezzi</h2>
            <p className="mx-auto mt-2 max-w-2xl text-center text-sm text-slate-500 sm:text-base">
              Prezzi di lancio, rinnovo mensile. Nessun numero inventato: paghi il valore del target, non volumi promessi.
            </p>
            <div className="mt-6 grid gap-4 md:grid-cols-3">
              {PLANS.map((p) => (
                <div
                  key={p.name}
                  className={`flex flex-col rounded-xl border bg-white p-6 shadow-sm ${
                    p.featured ? 'border-amber-400 ring-2 ring-amber-200' : 'border-amber-100'
                  }`}
                >
                  {p.featured && (
                    <span className="mb-3 inline-block w-fit rounded-full bg-amber-500 px-3 py-1 text-xs font-bold uppercase tracking-wider text-white">
                      Più scelto
                    </span>
                  )}
                  <h3 className="text-lg font-black text-slate-900">{p.name}</h3>
                  <p className="mt-1 text-sm font-semibold text-amber-700">{p.place}</p>
                  <p className="mt-3 text-3xl font-black text-slate-900">{p.price}</p>
                  <ul className="mt-4 flex-1 space-y-2 text-sm leading-relaxed text-slate-600">
                    {p.lines.map((l) => (
                      <li key={l} className="flex gap-2">
                        <span aria-hidden="true" className="font-bold text-amber-500">✓</span>
                        <span>{l}</span>
                      </li>
                    ))}
                  </ul>
                  <a
                    href={MAILTO}
                    className={`mt-6 inline-block rounded-lg px-4 py-2.5 text-center text-sm font-bold transition ${
                      p.featured
                        ? 'bg-gradient-to-r from-amber-500 to-orange-600 text-white shadow-md hover:opacity-90'
                        : 'border border-amber-500 text-amber-700 hover:bg-amber-50'
                    }`}
                  >
                    Richiedi questo slot
                  </a>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="px-4 py-6 sm:px-6">
          <div className="mx-auto max-w-4xl rounded-xl border border-amber-100 bg-white p-6 shadow-sm sm:p-8">
            <h2 className="text-2xl font-black tracking-tight text-slate-900">Regole base</h2>
            <ul className="mt-4 space-y-2.5 text-sm leading-relaxed text-slate-600 sm:text-base">
              {RULES.map((r) => (
                <li key={r} className="flex gap-2.5">
                  <span aria-hidden="true" className="font-bold text-amber-500">✓</span>
                  <span>{r}</span>
                </li>
              ))}
            </ul>
            <div className="mt-6 rounded-xl bg-amber-50/70 p-5 text-sm leading-relaxed text-slate-600 ring-1 ring-amber-100">
              <h3 className="font-bold text-slate-800">Trasparenza sui volumi</h3>
              <p className="mt-1.5">
                I volumi di impression oggi sono bassi perché l’audience è in formazione: i prezzi di lancio
                riflettono il valore del target, non i volumi attuali. Quando gli studi attivi cresceranno, i prezzi
                saliranno con i dati alla mano.
              </p>
            </div>
          </div>
        </section>

        <section className="px-4 py-10 sm:px-6 sm:py-12">
          <div className="mx-auto max-w-4xl rounded-2xl bg-slate-950 p-8 text-center shadow-xl sm:p-10">
            <h2 className="text-2xl font-black tracking-tight text-white sm:text-3xl">
              Parliamone: raccontaci il tuo brand
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-slate-300 sm:text-base">
              Scrivici a <span className="font-bold text-amber-400">sponsor@elevatehub.it</span>: ti rispondiamo con disponibilità degli
              slot, formati tecnici e fatturazione.
            </p>
            <a
              href={MAILTO}
              className="mt-6 inline-block rounded-lg bg-gradient-to-r from-amber-500 to-orange-600 px-8 py-3.5 font-bold text-white shadow-md transition hover:opacity-90"
            >
              Contatta sponsor@elevatehub.it
            </a>
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}

