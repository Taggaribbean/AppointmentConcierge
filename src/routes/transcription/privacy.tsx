import { createFileRoute, Link } from "@tanstack/react-router";
import TranscriptHeader from "~/components/TranscriptHeader";

export const Route = createFileRoute("/transcription/privacy")({ component: PrivacyPage });

const SECTIONS = [
  {
    icon: "🔒",
    title: "How your audio files are handled",
    body: "The audio files you record or upload are transmitted to our server over an encrypted connection (HTTPS/TLS): no one can read them while in transit. Once your audio has been transcribed, the file is deleted from our servers. We don't use your audio to train models, we don't analyze it for advertising purposes, and we don't show it to anyone outside the transcription process.",
  },
  {
    icon: "🤝",
    title: "Who has access to your data",
    body: "Only two parties touch your files: Elevate Hub (which receives and temporarily stores them) and GoTranscript, our transcription partner, which processes them as a data processor. GoTranscript operates under a Data Processing Agreement (DPA) and may use the files solely to produce the requested transcript. No other party — advertisers, commercial partners, third parties — has access to your audio.",
  },
  {
    icon: "⚖️",
    title: "Legal basis (GDPR)",
    body: "We process your data on the basis of the General Data Protection Regulation (GDPR, EU Reg. 2016/679). The legal bases are: the performance of the service contract you activate by placing an order (Art. 6, para. 1, letter b) and, where required, your consent for collecting the email needed to deliver the result. We do not sell your data and we do not transfer it outside the European Economic Area without adequate safeguards (standard contractual clauses).",
  },
  {
    icon: "⏳",
    title: "How long we keep your data",
    body: "The source audio is deleted automatically within 30 days of transcript delivery. Order data (email, language, format, date) is kept for 24 months for administrative and accounting purposes, after which it is deleted or anonymized. If an order is never submitted (status 'quoted' or 'error'), you can delete it yourself at any time from your dashboard — the audio file is removed immediately.",
  },
  {
    icon: "🛡️",
    title: "Your rights",
    body: "You have the right to: access your data (ask us what we hold about you), rectify it (correct your email or name), erase it (delete orders and audio), restrict its processing, receive your data in a portable format, and object to its processing. You can exercise these rights at any time by emailing us or using the site's contact form: we reply within 30 days. You also have the right to lodge a complaint with a supervisory authority (in Italy, the Garante per la protezione dei dati personali).",
  },
];

function PrivacyPage() {
  return (
    <main className="min-h-screen bg-slate-900 text-white">
      <TranscriptHeader />

      <section className="mx-auto max-w-3xl px-4 py-14 sm:px-6">
        <p className="mb-3 inline-block rounded-full border border-amber-500/30 bg-amber-500/10 px-4 py-1.5 text-sm font-semibold text-amber-400">
          Transcriptions · Privacy
        </p>
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Your audio, protected</h1>
        <p className="mt-4 text-lg leading-relaxed text-slate-400">
          We know recordings contain personal information — sometimes confidential conversations.
          That's why we built the transcription service with privacy at its core. Here, in plain words,
          is how we handle your data.
        </p>

        <div className="mt-10 space-y-6">
          {SECTIONS.map((s) => (
            <section key={s.title} className="rounded-2xl border border-slate-700 bg-slate-800/50 p-6 sm:p-8">
              <h2 className="flex items-center gap-3 text-xl font-bold">
                <span aria-hidden>{s.icon}</span>
                {s.title}
              </h2>
              <p className="mt-4 leading-relaxed text-slate-300">{s.body}</p>
            </section>
          ))}
        </div>

        <div className="mt-8 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-6 sm:p-8">
          <h2 className="text-lg font-bold text-amber-400">In short</h2>
          <ul className="mt-4 space-y-2 text-slate-300">
            {[
              "Encryption in transit across the whole connection",
              "Only GoTranscript (and us) touches your files",
              "Audio deleted after transcription",
              "One-click deletion from the dashboard for unsubmitted orders",
              "Full GDPR rights: access, rectification, erasure, portability",
            ].map((t) => (
              <li key={t} className="flex items-start gap-2">
                <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="mt-1 shrink-0 text-amber-400">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
                {t}
              </li>
            ))}
          </ul>
        </div>

        <div className="mt-10 flex flex-col gap-3 rounded-2xl border border-slate-700 bg-slate-800/50 p-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-semibold">Questions or requests about your data?</p>
            <p className="mt-1 text-sm text-slate-400">Write to us — we reply within 30 days.</p>
          </div>
          <div className="flex gap-3">
            <a href="mailto:thebeautycircle@libero.it" className="rounded-xl bg-amber-500 px-5 py-3 text-sm font-bold text-slate-900 transition-colors hover:bg-amber-400">
              thebeautycircle@libero.it
            </a>
            <Link to="/privacy" className="rounded-xl border border-slate-600 px-5 py-3 text-sm font-semibold text-white transition-colors hover:border-amber-400 hover:text-amber-400">
              General Privacy Policy
            </Link>
          </div>
        </div>

        <p className="mt-10 text-center text-sm text-slate-500">
          <Link to="/transcription" className="text-amber-400 hover:underline">← Back to the recorder</Link> ·{" "}
          <Link to="/transcription/dashboard" className="text-amber-400 hover:underline">Dashboard</Link>
        </p>
      </section>
    </main>
  );
}
