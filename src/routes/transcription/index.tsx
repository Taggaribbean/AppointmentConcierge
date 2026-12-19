import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import TranscriptHeader from "~/components/TranscriptHeader";
import InstallBanner from "~/components/InstallBanner";
import { useAuth } from "~/lib/auth";
import { useLang } from "~/lib/i18n";
import { SeoMeta } from "~/components/SeoMeta";

export const Route = createFileRoute("/transcription/")({
  component: TranscriptionLanding,
  head: () => ({
    meta: [
      { title: "Servizi di Trascrizione AI | ElevateHUB" },
      { name: "description", content: "Trascrizione professionale in 8 lingue: registra o carica l’audio, ottieni trascrizioni AI accurate in pochi minuti con privacy GDPR." },
      { property: "og:title", content: "Servizi di Trascrizione AI | ElevateHUB" },
      { property: "og:description", content: "Trascrizione professionale in 8 lingue: registra o carica l’audio, ottieni trascrizioni AI accurate in pochi minuti con privacy GDPR." },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://site-phi-six-14.vercel.app/transcription" },
      { property: "og:image", content: "https://site-phi-six-14.vercel.app/images/og-image.png" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "Servizi di Trascrizione AI | ElevateHUB" },
      { name: "twitter:description", content: "Trascrizione professionale in 8 lingue: registra o carica l’audio, ottieni trascrizioni AI accurate in pochi minuti con privacy GDPR." },
      { name: "twitter:image", content: "https://site-phi-six-14.vercel.app/images/og-image.png" },
    ],
    links: [{ rel: "canonical", href: "https://site-phi-six-14.vercel.app/transcription" }],
  }),
});

/* ------------------------------- types ------------------------------- */
type Summary = {
  order_id: string;
  status: string;
  total: string | null;
  delivery: string | null;
  test_mode: boolean;
};

const LANGUAGES = [
  { value: "english", label: "English", flag: "🇬🇧" },
  { value: "italian", label: "Italiano", flag: "🇮🇹" },
  { value: "spanish", label: "Español", flag: "🇪🇸" },
  { value: "french", label: "Français", flag: "🇫🇷" },
  { value: "german", label: "Deutsch", flag: "🇩🇪" },
  { value: "portuguese", label: "Português", flag: "🇵🇹" },
  { value: "dutch", label: "Nederlands", flag: "🇳🇱" },
  { value: "russian", label: "Русский", flag: "🇷🇺" },
];
const SPEAKER_KEYS = ["tr.speakers.1", "tr.speakers.2", "tr.speakers.3"];
const FORMAT_KEYS = ["tr.format.1", "tr.format.2", "tr.format.3"];
const TURNAROUND_KEYS = ["tr.turnaround.5d", "tr.turnaround.3d", "tr.turnaround.1d", "tr.turnaround.8h", "tr.turnaround.4h"];

const DELIVERY_OPTIONS = [
  {
    time: "24 hours",
    icon: "⚡",
    descKey: "tr.delivery.24h.desc",
    best: false,
  },
  {
    time: "3 days",
    icon: "🚀",
    descKey: "tr.delivery.3d.desc",
    best: true,
  },
  {
    time: "5 days",
    icon: "🎯",
    descKey: "tr.delivery.5d.desc",
    best: false,
  },
];

const PLANS = [
  {
    nameKey: "tr.pricing.basic",
    price: "€9.90",
    perKey: "tr.pricing.perMonth",
    featureKeys: ["tr.plan.basic.f1", "tr.plan.basic.f2", "tr.plan.basic.f3", "tr.plan.basic.f4"],
    highlight: false,
  },
  {
    nameKey: "tr.pricing.pro",
    price: "€29.90",
    perKey: "tr.pricing.perMonth",
    featureKeys: ["tr.plan.pro.f1", "tr.plan.pro.f2", "tr.plan.pro.f3", "tr.plan.pro.f4", "tr.plan.pro.f5"],
    highlight: true,
  },
  {
    nameKey: "tr.pricing.business",
    price: "€59.90",
    perKey: "tr.pricing.perMonth",
    featureKeys: ["tr.plan.business.f1", "tr.plan.business.f2", "tr.plan.business.f3", "tr.plan.business.f4", "tr.plan.business.f5"],
    highlight: false,
  },
];

const HOW_STEPS = [
  { n: "1", tKey: "tr.how.step1.t", dKey: "tr.how.step1.d" },
  { n: "2", tKey: "tr.how.step2.t", dKey: "tr.how.step2.d" },
  { n: "3", tKey: "tr.how.step3.t", dKey: "tr.how.step3.d" },
];

/* --------------------------- audio recorder --------------------------- */
function pickMimeType(): string {
  if (typeof MediaRecorder === "undefined") return "";
  const candidates = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus", ""];
  for (const c of candidates) {
    if (!c) return "";
    try {
      if (MediaRecorder.isTypeSupported(c)) return c;
    } catch {
      /* ignore */
    }
  }
  return "";
}

function formatTime(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60).toString().padStart(2, "0");
  const s = (totalSeconds % 60).toString().padStart(2, "0");
  return `${m}:${s}`;
}

function Recorder({ onBlob, blob }: { onBlob: (b: Blob | null) => void; blob: Blob | null }) {
  const { t } = useLang();
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [micError, setMicError] = useState("");
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const start = async () => {
    setMicError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mime = pickMimeType();
      const mr = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      chunksRef.current = [];
      mr.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      mr.onstop = () => {
        const type = mr.mimeType || "audio/webm";
        const b = new Blob(chunksRef.current, { type });
        if (previewUrl) URL.revokeObjectURL(previewUrl);
        const url = URL.createObjectURL(b);
        setPreviewUrl(url);
        onBlob(b);
        streamRef.current?.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      };
      mr.start();
      recorderRef.current = mr;
      setRecording(true);
      setSeconds(0);
      timerRef.current = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    } catch {
      setMicError(t("tr.recorder.micError"));
    }
  };

  const stop = () => {
    if (timerRef.current) window.clearInterval(timerRef.current);
    timerRef.current = null;
    recorderRef.current?.stop();
    recorderRef.current = null;
    setRecording(false);
  };

  const discard = () => {
    onBlob(null);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);
    setSeconds(0);
  };

  const download = () => {
    if (!blob) return;
    const url = previewUrl || URL.createObjectURL(blob);
    const ext = (blob.type.includes("ogg") ? "ogg" : blob.type.includes("mp4") ? "mp4" : blob.type.includes("wav") ? "wav" : "webm");
    const a = document.createElement("a");
    a.href = url;
    a.download = `registrazione.${ext}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <div className="rounded-2xl border border-slate-700 bg-slate-800/60 p-6 sm:p-8">
      <div className="flex flex-col items-center justify-between gap-4 sm:flex-row">
        <div className="flex items-center gap-4">
          <div className={`flex h-14 w-14 items-center justify-center rounded-full ${recording ? "bg-red-500/20" : "bg-amber-500/15"}`}>
            <span className={`h-4 w-4 rounded-full ${recording ? "animate-pulse bg-red-500" : "bg-amber-400"}`} />
          </div>
          <div>
            <p className="text-lg font-bold text-white">{recording ? t("tr.recorder.recording") : blob ? t("tr.recorder.ready") : t("tr.recorder.readyToRecord")}</p>
            <p className="font-mono text-2xl font-bold tabular-nums text-amber-400">{formatTime(seconds)}</p>
          </div>
        </div>
        <div className="flex gap-3">
          {!recording ? (
            <button
              onClick={start}
              className="rounded-xl bg-amber-500 px-6 py-3 font-bold text-slate-900 transition-colors hover:bg-amber-400"
            >
              {t("tr.recorder.rec")}
            </button>
          ) : (
            <button
              onClick={stop}
              className="rounded-xl bg-red-500 px-6 py-3 font-bold text-white transition-colors hover:bg-red-400"
            >
              {t("tr.recorder.stop")}
            </button>
          )}
          {blob && !recording && (
            <>
              <button onClick={download} className="rounded-xl border border-amber-500/60 px-5 py-3 font-semibold text-amber-400 transition-colors hover:bg-amber-500/10">
                {t("tr.recorder.download")}
              </button>
              <button onClick={discard} className="rounded-xl border border-slate-600 px-5 py-3 font-semibold text-slate-300 transition-colors hover:bg-slate-700">
                {t("tr.recorder.discard")}
              </button>
            </>
          )}
        </div>
      </div>

      {micError && <p className="mt-4 rounded-lg bg-red-500/10 p-3 text-sm text-red-300">{micError}</p>}

      {previewUrl && (
        <div className="mt-6">
          <p className="mb-2 text-sm font-semibold uppercase tracking-wider text-slate-400">{t("tr.recorder.preview")}</p>
          <audio controls src={previewUrl} className="w-full" />
          {blob && (
            <p className="mt-2 text-xs text-slate-400">
              {blob.type} · {(blob.size / 1024).toFixed(0)} KB
            </p>
          )}
        </div>
      )}
    </div>
  );
}

/* ----------------------- "Crea profilo" modal ----------------------- */
function ProfileModal({ orderEmail, onClose }: { orderEmail: string; onClose: () => void }) {
  const { sendMagicLink } = useAuth();
  const { t } = useLang();
  const navigate = useNavigate();
  const [email, setEmail] = useState(orderEmail);
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");

  const create = async () => {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return;
    setState("sending");
    try {
      await sendMagicLink(email);
      setState("sent");
      setTimeout(() => void navigate({ to: "/transcription/dashboard" }), 1000);
    } catch {
      setState("idle");
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-3xl border border-amber-500/30 bg-slate-900 p-8 shadow-2xl shadow-amber-500/10">
        {state === "sent" ? (
          <div className="text-center">
            <p className="text-5xl">📬</p>
            <h3 className="mt-5 text-2xl font-bold text-white">{t("tr.profile.linkSent")}</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-400">
              {t("tr.profile.checkEmail", { email })}
            </p>
          </div>
        ) : (
          <>
            <div className="flex items-start justify-between gap-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500/15 text-2xl">🎙️</div>
              <button
                onClick={onClose}
                aria-label="Close"
                className="rounded-full p-2 text-slate-400 transition-colors hover:bg-slate-800 hover:text-white"
              >
                <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>
            <h3 className="mt-5 text-2xl font-bold text-white">{t("tr.profile.createTitle")}</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-400">
              {t("tr.profile.trackAll")}
            </p>
            <label className="mt-6 block text-sm font-medium text-slate-300">
              {t("tr.profile.email")}
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@company.com"
                className="mt-2 w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-white placeholder-slate-600 focus:border-amber-400 focus:outline-none"
              />
            </label>
            <button
              onClick={create}
              disabled={state === "sending"}
              className="mt-6 w-full rounded-xl bg-amber-500 px-6 py-3.5 font-bold text-slate-900 transition-colors hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {state === "sending" ? t("tr.profile.sending") : t("tr.profile.createBtn")}
            </button>
            <button
              onClick={onClose}
              className="mt-3 w-full rounded-xl border border-slate-700 px-6 py-3 text-sm font-semibold text-slate-300 transition-colors hover:bg-slate-800"
            >
              {t("tr.profile.noThanks")}
            </button>
            <p className="mt-4 text-center text-xs text-slate-500">{t("tr.profile.free")}</p>
          </>
        )}
      </div>
    </div>
  );
}

/* ---------------------------- main component ---------------------------- */
function TranscriptionLanding() {
  const { user, loading } = useAuth();
  const { t } = useLang();
  const navigate = useNavigate();

  const [source, setSource] = useState<"record" | "upload">("record");
  const [blob, setBlob] = useState<Blob | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [language, setLanguage] = useState("italian");
  const [speakers, setSpeakers] = useState("1_or_2");
  const [textFormat, setTextFormat] = useState("clean_verbatim");
  const [turnaround, setTurnaround] = useState("5_days");
  const [comment, setComment] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [summary, setSummary] = useState<Summary | null>(null);
  const [showProfile, setShowProfile] = useState(false);

  // Logged-in users land on their personal dashboard — unless they arrived with
  // a #recorder / #record anchor (from the dashboard "Nuova trascrizione" button).
  useEffect(() => {
    if (!loading && user && !window.location.hash) {
      void navigate({ to: "/transcription/dashboard" });
    }
  }, [loading, user, navigate]);

  // Prefill the order email for logged-in users.
  useEffect(() => {
    if (user) setEmail(user.email);
  }, [user]);

  const audioReady = source === "record" ? !!blob : !!file;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError("");
    setSummary(null);
    let audio: File | null = null;
    if (source === "record" && blob) {
      const ext = blob.type.includes("mp4") ? "m4a" : "webm";
      audio = new File([blob], `registrazione-${Date.now()}.${ext}`, { type: blob.type });
    } else if (source === "upload" && file) {
      audio = file;
    }
    if (!audio) {
      setSubmitError(source === "record" ? t("tr.err.recordFirst") : t("tr.err.selectFirst"));
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setSubmitError(t("tr.err.email"));
      return;
    }
    setSubmitting(true);
    try {
      // 1) Upload the audio (server stores it and creates the order, status "quoted")
      const fd = new FormData();
      fd.append("file", audio, audio.name);
      fd.append("email", email.trim());
      fd.append("name", name.trim());
      fd.append("language", language);
      fd.append("speakers", speakers);
      fd.append("text_format", textFormat);
      fd.append("turnaround_time", turnaround);
      fd.append("comment", comment.trim());
      const upRes = await fetch("/api/transcription/upload", { method: "POST", body: fd });
      const upData = await upRes.json();
      if (!upRes.ok) throw new Error(upData.error || "Upload failed");

      // 2) Submit to GoTranscript
      const orderRes = await fetch("/api/transcription/order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          order_id: upData.order_id,
          email: email.trim(),
          name: name.trim(),
          file_url: upData.public_url,
          language,
          speakers,
          text_format: textFormat,
          turnaround_time: turnaround,
          comment: comment.trim(),
          mode: "live",
        }),
      });
      const orderData = await orderRes.json();
      if (!orderRes.ok) throw new Error(orderData.error || "Order failed");

      setSummary({
        order_id: orderData.order_id,
        status: orderData.status,
        total: orderData.order_total ?? null,
        delivery: orderData.delivery_estimate ?? null,
        test_mode: orderData.test_mode,
      });
      // Guests get the "Crea profilo" popup to track their transcriptions.
      if (!user) setShowProfile(true);
    } catch (x) {
      setSubmitError(x instanceof Error ? x.message : t("tr.err.generic"));
    } finally {
      setSubmitting(false);
    }
  };

  const inputCls = "mt-1 w-full rounded-lg border border-slate-600 bg-slate-900 px-4 py-3 text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none";

  return (
    <main className="min-h-screen bg-slate-900 text-white">
      <SeoMeta path="/transcription" title={t("meta.transcription.title")} description={t("meta.transcription.description")} type="website" />
      <TranscriptHeader />

      {/* ------------------------------- Hero ------------------------------- */}
      <section className="relative overflow-hidden">
        <div className="pointer-events-none absolute -top-40 left-1/2 h-96 w-[700px] -translate-x-1/2 rounded-full bg-amber-500/10 blur-3xl" />
        <div className="mx-auto max-w-6xl px-4 pb-16 pt-20 text-center sm:px-6 sm:pt-24">
          <p className="mb-4 inline-block rounded-full border border-amber-500/30 bg-amber-500/10 px-4 py-1.5 text-sm font-semibold text-amber-400">
            {t("tr.hero.badge")}
          </p>
          <h1 className="mx-auto max-w-3xl text-4xl font-bold leading-tight tracking-tight sm:text-5xl">
            {t("tr.hero.title1")}<span className="text-amber-400">{t("tr.hero.titleAccent")}</span>
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-lg leading-relaxed text-slate-400">
            {t("tr.hero.desc", { delivery: user ? t("tr.hero.deliveryLoggedIn") : t("tr.hero.deliveryGuest") })}
          </p>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <a href="#record" className="w-full rounded-xl bg-amber-500 px-8 py-4 text-base font-bold text-slate-900 shadow-lg transition-all hover:bg-amber-400 sm:w-auto">
              {t("tr.hero.recordNow")}
            </a>
            {user ? (
              <Link to="/transcription/dashboard" className="w-full rounded-xl border border-slate-600 px-8 py-4 text-base font-semibold text-white transition-colors hover:border-amber-400 hover:text-amber-400 sm:w-auto">
                {t("tr.hero.myDashboard")}
              </Link>
            ) : (
              <a href="#pricing" className="w-full rounded-xl border border-slate-600 px-8 py-4 text-base font-semibold text-white transition-colors hover:border-amber-400 hover:text-amber-400 sm:w-auto">
                {t("tr.hero.seePlans")}
              </a>
            )}
          </div>
          {user && (
            <p className="mt-6 inline-block rounded-full border border-emerald-500/30 bg-emerald-500/10 px-4 py-1.5 text-sm font-semibold text-emerald-300">
              {t("tr.hero.loggedInAs", { email: user.email })}
            </p>
          )}
        </div>
      </section>

      {/* ------------------------------ Languages ------------------------------ */}
      <section id="languages" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-16 sm:px-6">
        <h2 className="text-center text-3xl font-bold tracking-tight">{t("tr.languages.title")}</h2>
        <p className="mx-auto mt-3 max-w-2xl text-center text-slate-400">
          {t("tr.languages.desc")}
        </p>
        <div className="mt-10 grid grid-cols-2 gap-4 sm:grid-cols-4">
          {LANGUAGES.map((l) => (
            <div
              key={l.value}
              className="flex items-center gap-3 rounded-2xl border border-slate-700 bg-slate-800/50 px-5 py-4 transition-colors hover:border-amber-400/60"
            >
              <span className="text-3xl">{l.flag}</span>
              <span className="font-semibold text-white">{l.label}</span>
            </div>
          ))}
        </div>
        <p className="mt-5 text-center text-sm text-slate-500">
          {t("tr.languages.other")}
        </p>
      </section>

      {/* --------------------------- Delivery times --------------------------- */}
      <section id="delivery" className="border-t border-slate-800 bg-slate-800/30">
        <div className="mx-auto max-w-6xl scroll-mt-20 px-4 py-16 sm:px-6">
          <h2 className="text-center text-3xl font-bold tracking-tight">{t("tr.delivery.title")}</h2>
          <p className="mx-auto mt-3 max-w-2xl text-center text-slate-400">
            {t("tr.delivery.desc")}
          </p>
          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {DELIVERY_OPTIONS.map((d) => (
              <div
                key={d.time}
                className={`relative rounded-2xl border p-7 ${
                  d.best ? "border-amber-400 bg-amber-500/5 shadow-xl shadow-amber-500/10" : "border-slate-700 bg-slate-800/50"
                }`}
              >
                {d.best && (
                  <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-amber-500 px-3 py-1 text-xs font-bold text-slate-900">
                    {t("tr.delivery.mostPopular")}
                  </span>
                )}
                <span className="text-3xl">{d.icon}</span>
                <h3 className="mt-3 text-2xl font-bold text-amber-400">{d.time}</h3>
                <p className="mt-3 text-sm leading-relaxed text-slate-300">{t(d.descKey)}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ------------------------------ Pricing ------------------------------ */}
      {!user && (
        <section id="pricing" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-16 sm:px-6">
          <h2 className="text-center text-3xl font-bold tracking-tight">{t("tr.pricing.title")}</h2>
          <p className="mx-auto mt-3 max-w-2xl text-center text-slate-400">
            {t("tr.pricing.desc")}
          </p>
          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {PLANS.map((p) => (
              <div
                key={p.nameKey}
                className={`relative flex flex-col rounded-2xl border p-7 ${
                  p.highlight ? "border-amber-400 bg-amber-500/5 shadow-xl shadow-amber-500/10" : "border-slate-700 bg-slate-800/50"
                }`}
              >
                {p.highlight && (
                  <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-amber-500 px-3 py-1 text-xs font-bold text-slate-900">
                    {t("tr.pricing.bestValue")}
                  </span>
                )}
                <h3 className="text-lg font-bold">{t(p.nameKey)}</h3>
                <p className="mt-3">
                  <span className="text-4xl font-bold text-amber-400">{p.price}</span>
                  <span className="ml-2 text-sm text-slate-400">{t(p.perKey)}</span>
                </p>
                <ul className="mt-6 flex-1 space-y-3">
                  {p.featureKeys.map((f) => (
                    <li key={f} className="flex items-start gap-2 text-sm text-slate-300">
                      <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="mt-0.5 shrink-0 text-amber-400">
                        <polyline points="20 6 9 17 4 12" />
                      </svg>
                      {t(f)}
                    </li>
                  ))}
                </ul>
                <a href="#record" className={`mt-7 rounded-xl px-5 py-3 text-center text-sm font-bold transition-colors ${p.highlight ? "bg-amber-500 text-slate-900 hover:bg-amber-400" : "border border-slate-600 text-white hover:border-amber-400 hover:text-amber-400"}`}>
                  {t("tr.pricing.startNow")}
                </a>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* --------------------------- Record / upload --------------------------- */}
      <div id="record" className="scroll-mt-20" />
      <section id="recorder" className="mx-auto max-w-4xl scroll-mt-20 px-4 pb-20 sm:px-6">
        <h2 className="text-center text-3xl font-bold tracking-tight">{t("tr.recorder.title")}</h2>
        <p className="mx-auto mt-3 max-w-2xl text-center text-slate-400">
          {t("tr.recorder.desc")}
        </p>

        {/* source tabs */}
        <div className="mt-8 flex justify-center">
          <div className="inline-flex rounded-xl border border-slate-700 bg-slate-800 p-1">
            {(
              [
                { id: "record", labelKey: "tr.recorder.recordTab" },
                { id: "upload", labelKey: "tr.recorder.uploadTab" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                onClick={() => setSource(tab.id)}
                className={`rounded-lg px-5 py-2.5 text-sm font-semibold transition-colors ${
                  source === tab.id ? "bg-amber-500 text-slate-900" : "text-slate-300 hover:text-white"
                }`}
              >
                {t(tab.labelKey)}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-6">
          {source === "record" ? (
            <Recorder blob={blob} onBlob={setBlob} />
          ) : (
            <div
              className="cursor-pointer rounded-2xl border-2 border-dashed border-slate-700 bg-slate-800/60 p-10 text-center transition-colors hover:border-amber-400"
              onClick={() => fileInputRef.current?.click()}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="audio/*,.webm,.ogg,.mp3,.wav,.m4a"
                className="hidden"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              />
              {file ? (
                <>
                  <p className="text-lg font-bold text-white">📁 {file.name}</p>
                  <p className="mt-1 text-sm text-slate-400">{(file.size / 1024 / 1024).toFixed(2)} MB · {file.type || "audio"}</p>
                  <p className="mt-3 text-sm text-amber-400">{t("tr.recorder.clickChange")}</p>
                </>
              ) : (
                <>
                  <p className="text-3xl">📁</p>
                  <p className="mt-3 font-semibold text-white">{t("tr.recorder.clickSelect")}</p>
                  <p className="mt-1 text-sm text-slate-400">{t("tr.recorder.fileTypes")}</p>
                </>
              )}
            </div>
          )}
        </div>

        {/* metadata form */}
        <form onSubmit={handleSubmit} className="mt-8 rounded-2xl border border-slate-700 bg-slate-800/60 p-6 sm:p-8">
          <h3 className="text-xl font-bold">{t("tr.order.title")}</h3>
          <div className="mt-6 grid gap-5 sm:grid-cols-2">
            <label className="block text-sm font-medium text-slate-300">
              {t("tr.order.email")}
              <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder={t("tr.order.emailPlaceholder")} className={inputCls} />
            </label>
            <label className="block text-sm font-medium text-slate-300">
              {t("tr.order.name")}
              <input type="text" value={name} onChange={(e) => setName(e.target.value)} placeholder={t("tr.order.namePlaceholder")} className={inputCls} />
            </label>
            <label className="block text-sm font-medium text-slate-300">
              {t("tr.order.language")}
              <select value={language} onChange={(e) => setLanguage(e.target.value)} className={inputCls}>
                {LANGUAGES.map((l) => (
                  <option key={l.value} value={l.value}>{l.flag} {l.label}</option>
                ))}
              </select>
            </label>
            <label className="block text-sm font-medium text-slate-300">
              {t("tr.order.speakers")}
              <select value={speakers} onChange={(e) => setSpeakers(e.target.value)} className={inputCls}>
                {SPEAKER_KEYS.map((key, i) => (
                  <option key={key} value={["1_or_2", "3_or_4", "5_or_more"][i]}>{t(key)}</option>
                ))}
              </select>
            </label>
            <label className="block text-sm font-medium text-slate-300">
              {t("tr.order.format")}
              <select value={textFormat} onChange={(e) => setTextFormat(e.target.value)} className={inputCls}>
                {FORMAT_KEYS.map((key, i) => (
                  <option key={key} value={["clean_verbatim", "full_verbatim", "timestamps"][i]}>{t(key)}</option>
                ))}
              </select>
            </label>
            <label className="block text-sm font-medium text-slate-300">
              {t("tr.order.delivery")}
              <select value={turnaround} onChange={(e) => setTurnaround(e.target.value)} className={inputCls}>
                {TURNAROUND_KEYS.map((key, i) => (
                  <option key={key} value={["5_days", "3_days", "1_day", "8_hours", "4_hours"][i]}>{t(key)}</option>
                ))}
              </select>
            </label>
            <label className="block text-sm font-medium text-slate-300 sm:col-span-2">
              {t("tr.order.notes")}
              <input type="text" value={comment} onChange={(e) => setComment(e.target.value)} placeholder={t("tr.order.notesPlaceholder")} className={inputCls} />
            </label>
          </div>

          {submitError && <p className="mt-5 rounded-lg bg-red-500/10 p-4 text-sm text-red-300">{submitError}</p>}

          <button
            type="submit"
            disabled={submitting || !audioReady}
            className="mt-6 w-full rounded-xl bg-amber-500 px-6 py-4 text-base font-bold text-slate-900 transition-colors hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting ? t("tr.submit.submitting") : audioReady ? t("tr.submit.ready") : source === "record" ? t("tr.submit.recordFirst") : t("tr.submit.selectFirst")}
          </button>
          <p className="mt-3 text-center text-xs text-slate-500">
            {t("tr.acceptPolicy")}{" "}
            <Link to="/transcription/privacy" className="text-amber-400 underline">{t("tr.privacyLink")}</Link>.
          </p>
        </form>

        {/* summary */}
        {summary && (
          <div className="mt-8 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-6 sm:p-8">
            <h3 className="text-xl font-bold text-amber-400">{t("tr.summary.title")}</h3>
            <dl className="mt-5 grid gap-4 text-sm sm:grid-cols-2">
              <div className="rounded-xl bg-slate-900/60 p-4">
                <dt className="text-slate-400">{t("tr.summary.orderId")}</dt>
                <dd className="mt-1 font-mono text-base font-bold text-white">{summary.order_id}</dd>
              </div>
              <div className="rounded-xl bg-slate-900/60 p-4">
                <dt className="text-slate-400">{t("tr.summary.status")}</dt>
                <dd className="mt-1 font-bold text-amber-400">{summary.status}</dd>
              </div>
              {summary.total && (
                <div className="rounded-xl bg-slate-900/60 p-4">
                  <dt className="text-slate-400">{t("tr.summary.total")}</dt>
                  <dd className="mt-1 font-bold text-white">${summary.total}</dd>
                </div>
              )}
              {summary.delivery && (
                <div className="rounded-xl bg-slate-900/60 p-4">
                  <dt className="text-slate-400">{t("tr.summary.delivery")}</dt>
                  <dd className="mt-1 font-bold text-white">{summary.delivery}</dd>
                </div>
              )}
            </dl>
            <div className="mt-6 flex flex-col gap-3 sm:flex-row">
              {user ? (
                <Link to="/transcription/dashboard" className="rounded-xl bg-amber-500 px-6 py-3 text-center font-bold text-slate-900 transition-colors hover:bg-amber-400">
                  {t("tr.summary.goDashboard")}
                </Link>
              ) : (
                <button
                  onClick={() => setShowProfile(true)}
                  className="rounded-xl bg-amber-500 px-6 py-3 text-center font-bold text-slate-900 transition-colors hover:bg-amber-400"
                >
                  {t("tr.summary.createProfile")}
                </button>
              )}
              <a href="#record" className="rounded-xl border border-slate-600 px-6 py-3 text-center font-semibold text-white transition-colors hover:border-amber-400 hover:text-amber-400">
                {t("tr.summary.submitAnother")}
              </a>
            </div>
            <p className="mt-4 text-xs text-slate-400">
              {t("tr.summary.checkStatus")}
            </p>
          </div>
        )}
      </section>

      {/* ------------------------------ How it works ------------------------------ */}
      <section className="border-t border-slate-800 bg-slate-800/30">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
          <h2 className="text-center text-3xl font-bold tracking-tight">{t("tr.how.title")}</h2>
          <div className="mt-10 grid gap-8 sm:grid-cols-3">
            {HOW_STEPS.map((s) => (
              <div key={s.n} className="text-center">
                <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-500 text-xl font-bold text-slate-900">{s.n}</span>
                <h3 className="mt-4 text-lg font-bold">{t(s.tKey)}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-400">{t(s.dKey)}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ------------------------------ Privacy strip ------------------------------ */}
      <section className="mx-auto max-w-4xl px-4 py-14 sm:px-6">
        <div className="flex flex-col items-center justify-between gap-5 rounded-2xl border border-slate-700 bg-slate-800/50 p-7 text-center sm:flex-row sm:text-left">
          <div>
            <h3 className="text-lg font-bold">{t("tr.safe.title")}</h3>
            <p className="mt-1 text-sm text-slate-400">
              {t("tr.safe.desc")}
            </p>
          </div>
          <Link to="/transcription/privacy" className="shrink-0 rounded-xl border border-amber-400 px-5 py-3 text-sm font-bold text-amber-400 transition-colors hover:bg-amber-500 hover:text-slate-900">
            {t("tr.readPrivacy")}
          </Link>
        </div>
      </section>

      <footer className="border-t border-slate-800 py-8 text-center text-sm text-slate-500">
        <p>
          Elevate<span className="text-amber-400">Hub</span> · <Link to="/" className="hover:text-amber-400">{t("tr.footer.back")}</Link> ·{" "}
          <Link to="/transcription/privacy" className="hover:text-amber-400">{t("tr.footer.privacy")}</Link> ·{" "}
          <Link to="/transcription/dashboard" className="hover:text-amber-400">{t("tr.footer.dashboard")}</Link>
        </p>
      </footer>

      {showProfile && <ProfileModal orderEmail={email || ""} onClose={() => setShowProfile(false)} />}

      <InstallBanner />
    </main>
  );
}
