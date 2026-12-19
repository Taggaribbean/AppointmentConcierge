// AppointmentConcierge — tendina "Informativa privacy" mostrata nella colonna di
// registrazione di /studio, PRIMA che il titolare spunti i consensi. Contenuto
// puramente informativo: nessuna chiamata API, nessuna modifica al flusso register.
import { Btn, Modal } from "./ui";

const SECTIONS: { title: string; body: string }[] = [
  {
    title: "Responsabilità condivisa",
    body: "La piattaforma fornisce e mantiene l'infrastruttura (app, database, collegamenti con WhatsApp e Instagram), mentre lo studio resta il titolare dei dati dei propri clienti. Ognuno fa la sua parte: noi custodiamo la tecnologia, tu gestisci il rapporto con i tuoi clienti.",
  },
  {
    title: "Server UE",
    body: "I dati sono conservati su server situati nell'Unione Europea. Nessun trasferimento verso paesi fuori dall'UE senza le garanzie previste dalla normativa.",
  },
  {
    title: "Isolamento per studio",
    body: "I dati di ogni studio sono separati da quelli degli altri studi: clienti, appuntamenti e conversazioni del tuo centro non si mescolano mai con quelli di nessun altro. Ogni titolare vede solo i propri dati.",
  },
  {
    title: "Lo studio è titolare del trattamento (GDPR)",
    body: "Ai sensi del GDPR, sei tu — lo studio — il titolare del trattamento dei dati dei tuoi clienti: decidi perché e come vengono usati (prenotazioni, promemoria, comunicazioni). La piattaforma agisce come responsabile del trattamento: tratta i dati solo per fornirti il servizio e solo secondo le tue istruzioni.",
  },
  {
    title: "Conservazione minima",
    body: "Conserviamo i dati solo per il tempo necessario: gestione degli appuntamenti, promemoria, obblighi fiscali e di legge. Quando non servono più, vengono cancellati. Niente archivi infiniti, niente dati dimenticati.",
  },
  {
    title: "Cifratura e protezione",
    body: "La trasmissione dei dati avviene sempre in forma cifrata (HTTPS). Le password non vengono mai salvate in chiaro: sono protette con funzioni di hash sicure. L'accesso all'area titolare richiede autenticazione e ogni studio vede solo il proprio pannello.",
  },
  {
    title: "Portabilità: esportazione e cancellazione",
    body: "I tuoi dati restano tuoi. In ogni momento puoi esportare l'elenco dei clienti e delle prenotazioni del tuo studio e puoi chiedere la cancellazione completa di tutti i tuoi dati dalla piattaforma. Ti forniamo gli strumenti per farlo, senza vincoli.",
  },
  {
    title: "Contatti per le richieste privacy",
    body: "Per qualsiasi richiesta sui tuoi dati — accesso, rettifica, esportazione, cancellazione — scrivici a elevate-hub-e338c57d@ctomail.io indicando il nome del tuo studio. Ti risponderemo al più presto.",
  },
];

export function PrivacyNoticeModal({ onClose }: { onClose: () => void }) {
  return (
    <Modal title="Informativa privacy" onClose={onClose} wide>
      <div className="max-h-[65vh] overflow-y-auto pr-1">
        <div className="rounded-xl bg-gradient-to-r from-amber-50 to-orange-50 p-4 ring-1 ring-amber-200">
          <p className="text-sm font-bold text-slate-900">In breve: i punti chiave</p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-700">
            <li>Tu (lo studio) sei il titolare dei dati dei tuoi clienti; noi gestiamo la tecnologia.</li>
            <li>Dati su server UE, separati per studio, trasmessi in forma cifrata.</li>
            <li>Conservati solo il tempo necessario, poi cancellati.</li>
            <li>Puoi esportare tutto e chiedere la cancellazione completa in ogni momento.</li>
          </ul>
        </div>
        <div className="mt-4 space-y-4">
          {SECTIONS.map((s) => (
            <section key={s.title}>
              <h4 className="text-sm font-bold text-slate-900">{s.title}</h4>
              <p className="mt-1 text-sm leading-relaxed text-slate-600">{s.body}</p>
            </section>
          ))}
        </div>
        <p className="mt-4 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-500">
          Spuntando la casella “Ho letto e accetto l’informativa sulla privacy” nel modulo di
          registrazione confermi di aver letto questa informativa. Senza quella spunta non è
          possibile creare l’account.
        </p>
      </div>
      <div className="mt-5 flex justify-end">
        <Btn onClick={onClose}>Ho capito</Btn>
      </div>
    </Modal>
  );
}
