// AppointmentConcierge — testi legali (Fase 1 conformita GDPR).
// Trascritti fedelmente da /home/team/shared/legal/*.md (bozze da validare
// con l'avvocato). I segnaposto [ ... ] vanno compilati in quella sede:
// NON modificare il testo legale qui senza revisione legale.
export type LegalSection = { heading: string; body: string };

export type LegalDoc = {
  id: "dpa" | "privacy_titolari" | "privacy_clienti" | "messaggio_social";
  title: string;
  shortTitle: string;
  version: string;
  requireAcceptance: boolean;
  sections: LegalSection[];
};

export const LEGAL_VERSION = "2026-09-09";

export const LEGAL_DOCS: LegalDoc[] = [
  {
    id: "dpa",
    title: "Accordo sul Trattamento dei Dati Personali (art. 28 GDPR)",
    shortTitle: "Accordo trattamento dati (DPA)",
    version: LEGAL_VERSION,
    requireAcceptance: true,
    sections: [
      {
        heading: "Premessa — Le Parti",
        body: `Tra

- Il Titolare del trattamento (di seguito "Titolare" o "Studio"): il professionista / centro che si registra e utilizza la piattaforma, identificato dai dati forniti in fase di registrazione (nome, cognome, nome del centro, email, telefono). [COMPILARE: se il Titolare è una persona giuridica, indicare ragione sociale, P.IVA, sede legale.]

e

- Il Responsabile del trattamento (di seguito "Responsabile" o "Fornitore"): AppointmentConcierge, servizio fornito da Elevate Hub [COMPILARE: ragione sociale completa, P.IVA, sede legale, contatti.]

Il Titolare e il Responsabile, congiuntamente "le Parti", convengono quanto segue.`,
      },
      {
        heading: "Art. 1 — Definizioni",
        body: `Ai fini del presente Accordo valgono le definizioni di cui all'art. 4 del Regolamento (UE) 2016/679 ("GDPR"). In particolare: "dati personali", "trattamento", "titolare", "responsabile", "sub-responsabile", "interessato", "violazione dei dati personali".`,
      },
      {
        heading: "Art. 2 — Oggetto e durata",
        body: `Il presente Accordo disciplina il trattamento dei dati personali effettuato dal Responsabile per conto del Titolare nell'ambito dell'erogazione del servizio AppointmentConcierge.

L'Accordo ha la stessa durata dell'utilizzo del servizio da parte del Titolare: decorre dall'accettazione (spunta di presa visione) e cessa con la chiusura dell'account e la conseguente cancellazione o restituzione dei dati.`,
      },
      {
        heading: "Art. 3 — Natura e finalità del trattamento",
        body: `Il Responsabile tratta i dati personali esclusivamente per le finalità necessarie a fornire, mantenere e migliorare il servizio, e in particolare per:

- gestire le conversazioni dei clienti sui canali collegati (WhatsApp, Instagram);
- creare e aggiornare l'anagrafica clienti;
- acquisire informazioni sugli appuntamenti (servizio, durata, campi personalizzati);
- proporre disponibilità, confermare e inserire appuntamenti nel calendario;
- inviare promemoria e comunicazioni di servizio;
- gestire pagamenti tramite Stripe (ove richiesto);
- fornire assistenza tecnica e manutenzione.

È escluso qualsiasi trattamento per finalità proprie del Responsabile non collegate al servizio, salvo obblighi di legge.`,
      },
      {
        heading: "Art. 4 — Tipologie di dati personali",
        body: `Il trattamento può riguardare:

- dati identificativi e di contatto dei clienti: nome, numero di telefono, handle social (username), eventuale email;
- contenuto delle conversazioni: messaggi inviati e ricevuti su WhatsApp e Instagram;
- dati degli appuntamenti: data, ora, servizio richiesto, eventuali note;
- eventuali dati particolari (art. 9 GDPR) che il cliente comunica spontaneamente (es. informazioni relative alla salute): il Titolare si impegna a raccogliere tali dati solo con idonea base giuridica e a istruire il Responsabile di conseguenza;
- dati del Titolare e del suo personale: nome, cognome, email, telefono, nome del centro, credenziali di accesso.`,
      },
      {
        heading: "Art. 5 — Categorie di interessati",
        body: `- clienti del Titolare (persone che contattano lo studio);
- Titolare e personale autorizzato dello studio.`,
      },
      {
        heading: "Art. 6 — Obblighi del Responsabile",
        body: `Il Responsabile, ai sensi dell'art. 28, par. 3, GDPR:

1. tratta i dati solo su istruzioni documentate del Titolare, incluse quelle impartite tramite la configurazione dell'app (orari, servizi, campi personalizzati, testi dei messaggi e dei promemoria);
2. garantisce che le persone autorizzate al trattamento si siano impegnate alla riservatezza o abbiano un adeguato obbligo legale di riservatezza;
3. adotta le misure tecniche e organizzative adeguate di cui all'art. 32 GDPR (v. Art. 8);
4. rispetta le condizioni per il ricorso a sub-responsabili (v. Art. 9);
5. assiste il Titolare, nella misura del possibile, nell'adempimento degli obblighi relativi ai diritti degli interessati (accesso, rettifica, cancellazione, portabilità, opposizione) e agli obblighi di sicurezza e notifica;
6. mette a disposizione del Titolare le informazioni necessarie per dimostrare il rispetto degli obblighi e consente e contribuisce alle verifiche (v. Art. 14);
7. informa senza ingiustificato ritardo il Titolare qualora un'istruzione violi il GDPR o altra normativa applicabile.`,
      },
      {
        heading: "Art. 7 — Istruzioni documentate",
        body: `La configurazione effettuata dal Titolare nella piattaforma (orari di lavoro, elenco servizi, campi personalizzati, testo dei promemoria e del messaggio di benvenuto, istruzioni per l'AI) costituisce istruzione documentata di trattamento. Ogni modifica della configurazione aggiorna le istruzioni. Il Responsabile non usa i dati per finalità diverse da quelle configurate.`,
      },
      {
        heading: "Art. 8 — Misure tecniche e organizzative (art. 32 GDPR)",
        body: `Il Responsabile adotta misure adeguate al rischio, tra cui:

- cifratura dei dati in transito (TLS/HTTPS) e cifratura dei dati a riposo;
- controllo degli accessi con autenticazione e autorizzazioni per ruolo;
- isolamento logico per studio: ogni Titolare accede esclusivamente ai propri dati;
- minimizzazione e limitazione della conservazione (i dati sono conservati solo per il tempo necessario, poi cancellati);
- protezione delle credenziali: le password non sono mai salvate in chiaro (hash sicuri);
- gestione degli incidenti e procedure di ripristino/backup;
- formazione e istruzioni di riservatezza per il personale e i collaboratori del Responsabile.`,
      },
      {
        heading: "Art. 9 — Sub-responsabili",
        body: `Il Titolare autorizza il Responsabile a ricorrere ai seguenti sub-responsabili per l'erogazione del servizio:

- Meta Platforms (WhatsApp Business / Instagram) — consegna e ricezione dei messaggi;
- Stripe — gestione dei pagamenti;
- OpenAI — funzioni di intelligenza artificiale per la gestione delle conversazioni;
- Neon — database (PostgreSQL) in hosting;
- Vercel — hosting dell'applicazione;
- il team di assistenza e supporto tecnico del Fornitore, limitatamente alle attività necessarie (es. configurazione della connessione dei canali su richiesta del Titolare).

Il Responsabile vincola ogni sub-responsabile a obblighi di protezione dei dati non meno rigorosi di quelli del presente Accordo e informa il Titolare di eventuali modifiche dell'elenco. Su richiesta, il Titolare può ottenere informazioni sui sub-responsabili utilizzati per i propri dati.`,
      },
      {
        heading: "Art. 10 — Trasferimenti internazionali",
        body: `I dati sono conservati su server situati nell'Unione Europea. Il Responsabile può ricorrere a sub-responsabili situati al di fuori dello Spazio Economico Europeo solo in presenza di garanzie adeguate ai sensi degli artt. 44-49 GDPR (clausole contrattuali tipo della Commissione, decisioni di adeguatezza o meccanismi equivalenti), informandone il Titolare.`,
      },
      {
        heading: "Art. 11 — Diritti degli interessati e assistenza al Titolare",
        body: `Il Responsabile, tenuto conto della natura del trattamento, assiste il Titolare con misure tecniche e organizzative adeguate per consentire la risposta alle richieste di esercizio dei diritti degli interessati (artt. 15-22 GDPR). La piattaforma mette a disposizione del Titolare strumenti di esportazione (portabilità) e di cancellazione completa dei dati.`,
      },
      {
        heading: "Art. 12 — Violazioni dei dati personali",
        body: `In caso di violazione dei dati personali, il Responsabile notifica al Titolare senza ingiustificato ritardo (e, ove possibile, entro 48 ore dalla scoperta), fornendo le informazioni necessarie perché il Titolare adempia ai propri obblighi di notifica all'autorità di controllo e agli interessati (artt. 33-34 GDPR).`,
      },
      {
        heading: "Art. 13 — Cancellazione e restituzione dei dati alla cessazione",
        body: `Alla cessazione del servizio, il Responsabile cancella o restituisce tutti i dati personali trattati per conto del Titolare, salvo obblighi di conservazione previsti dalla legge. Il Titolare può in ogni momento richiedere la cancellazione completa tramite gli strumenti della piattaforma.`,
      },
      {
        heading: "Art. 14 — Verifiche e audit",
        body: `Il Responsabile mette a disposizione del Titolare le informazioni necessarie per dimostrare il rispetto degli obblighi del presente Accordo e consente e contribuisce alle verifiche, anche tramite ispezioni, ragionevolmente richieste dal Titolare o da un revisore da questi incaricato e vincolato a riservatezza.`,
      },
      {
        heading: "Art. 15 — Responsabilità",
        body: `Le Parti rispondono del trattamento secondo quanto previsto dagli artt. 82 e seguenti del GDPR. Il Responsabile risponde del danno causato dal trattamento solo se non ha adempiuto agli obblighi del GDPR specificamente diretti ai responsabili o ha agito in modo difforme o contrario alle istruzioni del Titolare.`,
      },
      {
        heading: "Art. 16 — Disposizioni finali",
        body: `Il presente Accordo prevale su eventuali clausole incompatibili relative al trattamento dei dati personali. L'invalidità di una disposizione non comporta l'invalidità delle restanti. Per ogni controversia si applica la legge italiana, con foro competente [COMPILARE].

Accettazione: spuntando la casella di accettazione del presente Accordo durante il percorso di attivazione del servizio, il Titolare dichiara di averlo letto e di accettarlo. La piattaforma registra data e ora dell'accettazione.`,
      },
    ],
  },
  {
    id: "privacy_titolari",
    title: "Informativa privacy per i Titolari (gli studi)",
    shortTitle: "Informativa privacy studio",
    version: LEGAL_VERSION,
    requireAcceptance: true,
    sections: [
      {
        heading: "Premessa",
        body: `Versione estesa dell'informativa mostrata alla registrazione, ai sensi degli artt. 13 e 14 del GDPR.`,
      },
      {
        heading: "1. Chi tratta i tuoi dati",
        body: `AppointmentConcierge è un servizio fornito da Elevate Hub [COMPILARE: ragione sociale, P.IVA, sede legale], che agisce come Responsabile del trattamento per i dati dei clienti del tuo studio.

Tu, in qualità di studio, sei il Titolare del trattamento dei dati dei tuoi clienti: decidi perché e come vengono usati (prenotazioni, promemoria, comunicazioni). La piattaforma tratta quei dati solo per fornirti il servizio e secondo le tue istruzioni (la configurazione che imposti nell'app).`,
      },
      {
        heading: "2. Quali dati trattiamo",
        body: `- Dati del tuo account: nome, cognome, email, telefono, nome del centro, credenziali di accesso.
- Dati dei tuoi clienti (trattati per tuo conto): nome, numero di telefono, handle social, contenuto delle conversazioni, appuntamenti, eventuali note e campi personalizzati che configuri.`,
      },
      {
        heading: "3. Finalità e basi giuridiche",
        body: `Fornire e mantenere il servizio (gestione appuntamenti, conversazioni, promemoria) — Esecuzione del contratto (art. 6.1.b GDPR)

Gestire i pagamenti (ove richiesto) — Esecuzione del contratto

Assistenza tecnica e manutenzione — Esecuzione del contratto / legittimo interesse

Adempiere a obblighi di legge (es. fiscali) — Obbligo legale (art. 6.1.c GDPR)

Marketing verso di te (solo se hai dato consenso) — Consenso (art. 6.1.a GDPR)`,
      },
      {
        heading: "4. Conservazione",
        body: `Conserviamo i dati solo per il tempo necessario alle finalità sopra indicate e per adempiere agli obblighi di legge. Quando non servono più, vengono cancellati.`,
      },
      {
        heading: "5. Destinatari e sub-responsabili",
        body: `Per erogare il servizio ci avvaliamo di fornitori che trattano i dati per nostro conto: Meta (WhatsApp/Instagram), Stripe (pagamenti), OpenAI (AI), Neon (database), Vercel (hosting) e il nostro team di supporto. Ognuno è vincolato a obblighi di riservatezza e protezione dei dati. L'elenco dettagliato è nell'Accordo sul Trattamento dei Dati (DPA).`,
      },
      {
        heading: "6. Trasferimenti internazionali",
        body: `I dati sono conservati su server nell'Unione Europea. Eventuali trasferimenti fuori dallo Spazio Economico Europeo avvengono solo con garanzie adeguate (clausole contrattuali tipo o decisioni di adeguatezza).`,
      },
      {
        heading: "7. Sicurezza",
        body: `Adottiamo misure tecniche e organizzative adeguate: cifratura in transito (HTTPS) e a riposo, controllo degli accessi, isolamento dei dati per studio, protezione delle password con hash sicuri, conservazione minima.`,
      },
      {
        heading: "8. I tuoi diritti",
        body: `In ogni momento puoi: accedere ai tuoi dati, rettificarli, chiederne la cancellazione, limitare il trattamento, opporti al trattamento, chiedere la portabilità (esportazione) e revocare il consenso. Trovi gli strumenti di esportazione e cancellazione nella sezione "Impostazioni → I tuoi dati — portabilità" dell'app.

Puoi proporre reclamo al Garante per la protezione dei dati personali.`,
      },
      {
        heading: "9. Contatti",
        body: `Per qualsiasi richiesta privacy scrivici a elevate-hub-e338c57d@ctomail.io [COMPILARE: eventuale indirizzo privacy dedicato / RPD] indicando il nome del tuo studio.`,
      },
    ],
  },
  {
    id: "privacy_clienti",
    title: "Informativa privacy per i clienti degli studi",
    shortTitle: "Informativa privacy clienti",
    version: LEGAL_VERSION,
    requireAcceptance: true,
    sections: [
      {
        heading: "Premessa",
        body: `Template che lo studio mostra/invia ai propri clienti quando iniziano una conversazione su WhatsApp o Instagram.`,
      },
      {
        heading: "Come trattiamo i tuoi dati",
        body: `Chi siamo. Il titolare del trattamento è lo studio che stai contattando: [NOME STUDIO], [indirizzo / recapiti dello studio].

Cosa trattiamo. Quando ci scrivi su WhatsApp o Instagram, trattiamo i dati che ci fornisci: il tuo nome, il tuo numero di telefono o handle social, il contenuto dei tuoi messaggi e le informazioni necessarie all'appuntamento (servizio richiesto, data, ora).

Perché. Usiamo questi dati per risponderti, organizzare e gestire il tuo appuntamento e inviarti eventuali promemoria.

Assistente automatico (AI). I tuoi messaggi possono essere letti da un assistente automatico che ci aiuta a fissare l'appuntamento più in fretta. Se preferisci parlare con una persona, scrivici e ti metteremo in contatto con il nostro staff.

Base giuridica. Trattiamo i tuoi dati per dare seguito alla tua richiesta e per eseguire il contratto relativo al servizio richiesto (art. 6.1.b GDPR).

Conservazione. Conserviamo i tuoi dati solo per il tempo necessario a gestire gli appuntamenti e adempiere agli obblighi di legge; poi li cancelliamo.

Con chi li condividiamo. I tuoi dati sono gestiti tramite la piattaforma AppointmentConcierge (fornita da Elevate Hub), che agisce come responsabile del trattamento per conto dello studio, e tramite i fornitori necessari al servizio (WhatsApp/Instagram, sistemi di pagamento, hosting, intelligenza artificiale). Nessuno di questi usa i tuoi dati per finalità proprie.

I tuoi diritti. Puoi chiedere in ogni momento l'accesso ai tuoi dati, la rettifica, la cancellazione, la limitazione, l'opposizione e la portabilità, contattando lo studio all'indirizzo sopra indicato. Puoi proporre reclamo al Garante per la protezione dei dati personali.

Contatti privacy dello studio: [COMPILARE: email / telefono dello studio per richieste privacy].`,
      },
    ],
  },
  {
    id: "messaggio_social",
    title: "Messaggio di benvenuto — prima risposta nella chat",
    shortTitle: "Messaggio di benvenuto",
    version: LEGAL_VERSION,
    requireAcceptance: false,
    sections: [
      {
        heading: "Premessa",
        body: `Messaggio che l'assistente invia al cliente all'inizio della conversazione (prima risposta automatica). È la versione "di cortesia" dell'informativa clienti: informa in modo trasparente che c'è un assistente automatico e offre la possibilità di parlare con una persona.`,
      },
      {
        heading: "Testo proposto (personalizzabile dallo studio)",
        body: `Ciao! Sono l'assistente di [NOME STUDIO] 🤖 Ti aiuto a prenotare il tuo appuntamento.

Per trasparenza: i tuoi messaggi vengono letti da un assistente automatico che ci aiuta a fissare l'appuntamento. Se preferisci parlare con una persona, scrivi "umano" e ti mettiamo subito in contatto con il nostro staff.

I tuoi dati sono trattati secondo la nostra informativa privacy (puoi chiedermela in qualsiasi momento e te la invio).

Come posso aiutarti?`,
      },
      {
        heading: "Note",
        body: `- [NOME STUDIO] viene sostituito automaticamente con il nome del centro configurato.
- Il riferimento "scrivi 'umano'" è coerente con la funzione di escalation umana già presente nel cervello AI.
- Lo studio può personalizzare il testo nelle Impostazioni; la parte sulla trasparenza (assistente automatico + diritto di parlare con una persona + riferimento all'informativa) va mantenuta per adempiere all'obbligo di informativa (art. 13 GDPR).`,
      },
    ],
  },
];
