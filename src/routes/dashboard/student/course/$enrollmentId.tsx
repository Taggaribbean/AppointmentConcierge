import { createFileRoute, Link } from "@tanstack/react-router";
import RichText from "~/components/RichText";
import { Protected, useAuth } from "~/lib/auth";
import { useLang, pickField } from "~/lib/i18n";
import { DashboardShell } from "~/components/DashboardShell";
import { useEffect, useMemo, useRef, useState } from "react";
export const Route = createFileRoute("/dashboard/student/course/$enrollmentId")({ component: Page });

/* ------------------------------------------------------------------ */
/* Video helpers                                                       */
/* ------------------------------------------------------------------ */
type PlayerKind = "native" | "youtube" | "vimeo" | "none";

function getYouTubeEmbed(url: string): string | null {
  if (!url) return null;
  const watchMatch = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/)([a-zA-Z0-9_-]+)/);
  if (watchMatch) return "https://www.youtube.com/embed/" + watchMatch[1];
  const embedMatch = url.match(/youtube\.com\/embed\/([a-zA-Z0-9_-]+)/);
  if (embedMatch) return url;
  const vimeoMatch = url.match(/vimeo\.com\/(\d+)/);
  if (vimeoMatch) return "https://player.vimeo.com/video/" + vimeoMatch[1];
  if (url.includes("embed") || url.includes("player")) return url;
  return null;
}

function isUploadedVideo(url: string): boolean {
  return Boolean(url && /\.(mp4|webm)(\?|$)/i.test(url));
}

function videoKind(url: string): PlayerKind {
  if (!url) return "none";
  if (/(youtube\.com|youtu\.be)/i.test(url)) return "youtube";
  if (/vimeo\.com/i.test(url)) return "vimeo";
  if (/\.(mp4|webm)(\?|$)/i.test(url)) return "native";
  return "none";
}

function getYouTubeId(url: string): string | null {
  const m = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([a-zA-Z0-9_-]{6,})/);
  return m ? m[1] : null;
}

function fmtTime(s: number): string {
  if (!isFinite(s) || s < 0) s = 0;
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return m + ":" + String(sec).padStart(2, "0");
}

let ytApiPromise: Promise<any> | null = null;
function loadYouTubeAPI(): Promise<any> {
  if (typeof window === "undefined") return Promise.reject(new Error("no window"));
  const w = window as any;
  if (w.YT && w.YT.Player) return Promise.resolve(w.YT);
  if (ytApiPromise) return ytApiPromise;
  ytApiPromise = new Promise((resolve) => {
    const prev = w.onYouTubeIframeAPIReady;
    w.onYouTubeIframeAPIReady = () => {
      if (typeof prev === "function") prev();
      resolve(w.YT);
    };
    const s = document.createElement("script");
    s.src = "https://www.youtube.com/iframe_api";
    document.head.appendChild(s);
  });
  return ytApiPromise;
}

let vimeoApiPromise: Promise<any> | null = null;
function loadVimeoAPI(): Promise<any> {
  if (typeof window === "undefined") return Promise.reject(new Error("no window"));
  const w = window as any;
  if (w.Vimeo && w.Vimeo.Player) return Promise.resolve(w.Vimeo);
  if (vimeoApiPromise) return vimeoApiPromise;
  vimeoApiPromise = new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://player.vimeo.com/api/player.js";
    s.onload = () => (w.Vimeo ? resolve(w.Vimeo) : reject(new Error("Vimeo API missing")));
    s.onerror = () => reject(new Error("Failed to load Vimeo API"));
    document.head.appendChild(s);
  });
  return vimeoApiPromise;
}

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */
type Lesson = { id: string; title: string; description: string; video_url: string; content_text: string; pdf_url: string; duration_minutes: number; sort_order: number; title_it?: string; description_it?: string; content_text_it?: string };
type Module = { id: string; title: string; description: string; sort_order: number; lessons: Lesson[]; title_it?: string; description_it?: string };

const PROGRESS_KEY = (enrollmentId: string) => "elevate_progress_" + enrollmentId;

/* ------------------------------------------------------------------ */
/* Lesson row in the chapter accordion                                 */
/* ------------------------------------------------------------------ */
function LessonRow({ lesson, completed, isCurrent, onToggle, onSelect }: { lesson: Lesson; completed: boolean; isCurrent: boolean; onToggle: () => void; onSelect: () => void }) {
  const { lang, t } = useLang();
  const lTitle = pickField(lang, lesson.title, lesson.title_it, lesson.title_en);
  const lDesc = pickField(lang, lesson.description, lesson.description_it, lesson.description_en);
  const lContent = pickField(lang, lesson.content_text, lesson.content_text_it, lesson.content_text_en);
  const hasVideo = Boolean(lesson.video_url && videoKind(lesson.video_url) !== "none");
  const [open, setOpen] = useState(false);
  return (
    <div className={"rounded-xl border p-4 transition " + (isCurrent ? "border-amber-400 bg-amber-50/80 ring-1 ring-amber-300" : completed ? "border-green-200 bg-green-50/50" : "border-slate-200 bg-white")}>
      <div className="flex items-center gap-3">
        <button
          onClick={onToggle}
          title={completed ? t("dash.enroll.notDone") : t("dash.enroll.done")}
          aria-label={completed ? t("dash.enroll.notDone") : t("dash.enroll.done")}
          className={"flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 text-sm font-bold transition " + (completed ? "border-green-500 bg-green-500 text-white" : "border-slate-300 text-transparent hover:border-amber-400 hover:text-amber-400")}
        >
          ✓
        </button>
        <button onClick={() => { setOpen(!open); onSelect(); }} className="flex min-w-0 flex-1 items-center justify-between gap-3 text-left">
          <span className="flex min-w-0 items-center gap-2">
            {isCurrent && <span className="shrink-0 animate-pulse text-amber-500">▶</span>}
            <span className={"truncate font-semibold " + (isCurrent ? "text-amber-700" : "text-slate-800")}>{lTitle}</span>
          </span>
          <span className="flex shrink-0 items-center gap-3 text-xs text-slate-400">
            {hasVideo && <span className="rounded-full bg-slate-100 px-2 py-0.5 font-semibold text-slate-500">🎬 {t("dash.enroll.video")}</span>}
            {lesson.duration_minutes > 0 && <span>{t("dash.enroll.min", { n: lesson.duration_minutes })}</span>}
            <span className={"transition-transform " + (open ? "rotate-180" : "")}>▾</span>
          </span>
        </button>
      </div>
      {open && (
        <div className="mt-4 space-y-4 border-t border-slate-100 pt-4">
          {lDesc && <p className="text-sm leading-relaxed text-slate-600">{lDesc}</p>}
          {lContent && <RichText html={lContent} className="prose prose-slate max-w-none whitespace-pre-line text-sm leading-relaxed text-slate-700" />}
          {lesson.pdf_url && (
            <a href={lesson.pdf_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-lg border-2 border-amber-200 bg-amber-50 px-4 py-2 text-sm font-bold text-amber-800 hover:bg-amber-100">
              {t("dash.enroll.pdf")}
            </a>
          )}
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Player: native mp4/webm, YouTube (IFrame API), Vimeo (Player API)   */
/* ------------------------------------------------------------------ */
function VideoPlayer({ lesson, autoPlay, onEnded }: { lesson: Lesson | null; autoPlay: boolean; onEnded: () => void }) {
  const { lang, t } = useLang();
  const videoRef = useRef<HTMLVideoElement>(null);
  const ytWrapRef = useRef<HTMLDivElement>(null);
  const vimeoRef = useRef<HTMLIFrameElement>(null);
  const ytPlayerRef = useRef<any>(null);
  const vimeoApiRef = useRef<any>(null);

  const kind: PlayerKind = lesson ? videoKind(lesson.video_url) : "none";
  const embedUrl = lesson && (kind === "youtube" || kind === "vimeo") ? getYouTubeEmbed(lesson.video_url) : null;
  const lessonTitle = lesson ? pickField(lang, lesson.title, lesson.title_it, lesson.title_en) : "";

  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [blocked, setBlocked] = useState(false);

  /* (Re)create the player whenever the lesson changes. */
  useEffect(() => {
    setPlaying(false);
    setTime(0);
    setDuration(0);
    setBlocked(false);
    if (!lesson || kind === "none") return;
    let cancelled = false;
    const ended = () => { if (!cancelled) onEnded(); };

    if (kind === "native") {
      const v = videoRef.current;
      if (!v) return;
      const onMeta = () => { if (v.duration && isFinite(v.duration)) setDuration(v.duration); };
      const onTime = () => { setTime(v.currentTime); if (v.duration && isFinite(v.duration)) setDuration(v.duration); };
      const onPlay = () => setPlaying(true);
      const onPause = () => setPlaying(false);
      v.addEventListener("loadedmetadata", onMeta);
      v.addEventListener("timeupdate", onTime);
      v.addEventListener("play", onPlay);
      v.addEventListener("pause", onPause);
      v.addEventListener("ended", ended);
      if (autoPlay) {
        const p = v.play();
        if (p && typeof p.catch === "function") p.catch(() => { if (!cancelled) setBlocked(true); });
      }
      return () => {
        cancelled = true;
        v.removeEventListener("loadedmetadata", onMeta);
        v.removeEventListener("timeupdate", onTime);
        v.removeEventListener("play", onPlay);
        v.removeEventListener("pause", onPause);
        v.removeEventListener("ended", ended);
      };
    }

    if (kind === "youtube") {
      const id = lesson ? getYouTubeId(lesson.video_url) : null;
      if (!id || !ytWrapRef.current) return;
      let player: any = null;
      let started = false;
      loadYouTubeAPI()
        .then((YT: any) => {
          if (cancelled || !ytWrapRef.current) return;
          try {
            player = new YT.Player(ytWrapRef.current, {
              videoId: id,
              playerVars: { rel: 0, playsinline: 1, controls: 0, modestbranding: 1 },
              events: {
                onReady: () => {
                  ytPlayerRef.current = player;
                  try { const d = player.getDuration(); if (d && isFinite(d)) setDuration(d); } catch { /* ignore */ }
                  if (autoPlay) {
                    try { player.playVideo(); } catch { /* ignore */ }
                    // YouTube does not reject playVideo(): if no gesture was seen the
                    // PLAYING state never fires — surface the big ▶ overlay.
                    window.setTimeout(() => { if (!cancelled && !started) setBlocked(true); }, 1500);
                  }
                },
                onStateChange: (e: any) => {
                  if (!player) return;
                  if (e.data === YT.PlayerState.PLAYING) {
                    started = true;
                    setPlaying(true);
                    setBlocked(false);
                    try { const d = player.getDuration(); if (d && isFinite(d)) setDuration(d); } catch { /* ignore */ }
                  } else if (e.data === YT.PlayerState.PAUSED) {
                    setPlaying(false);
                  } else if (e.data === YT.PlayerState.ENDED) {
                    setPlaying(false);
                    ended();
                  }
                },
              },
            });
          } catch { /* ignore */ }
        })
        .catch(() => { /* ignore */ });
      return () => {
        cancelled = true;
        try { if (player) player.destroy(); } catch { /* ignore */ }
        ytPlayerRef.current = null;
      };
    }

    if (kind === "vimeo") {
      if (!vimeoRef.current || !lesson) return;
      let api: any = null;
      loadVimeoAPI()
        .then((Vimeo: any) => {
          if (cancelled || !vimeoRef.current) return;
          try {
            api = new Vimeo.Player(vimeoRef.current, { url: lesson.video_url, controls: false });
            vimeoApiRef.current = api;
            api.ready()
              .then(() => {
                api.getDuration().then((d: number) => { if (isFinite(d)) setDuration(d); }).catch(() => { /* ignore */ });
                if (autoPlay) {
                  api.play().then(() => { if (!cancelled) setPlaying(true); }).catch(() => { if (!cancelled) setBlocked(true); });
                }
              })
              .catch(() => { /* ignore */ });
            api.on("play", () => { setPlaying(true); setBlocked(false); });
            api.on("pause", () => setPlaying(false));
            api.on("ended", () => { setPlaying(false); ended(); });
          } catch { /* ignore */ }
        })
        .catch(() => { /* ignore */ });
      return () => {
        cancelled = true;
        try { if (api) api.destroy(); } catch { /* ignore */ }
        vimeoApiRef.current = null;
      };
    }
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lesson ? lesson.id : null]);

  /* Poll current time while playing for YouTube/Vimeo (no timeupdate event). */
  useEffect(() => {
    if (kind !== "youtube" && kind !== "vimeo") return;
    if (!playing) return;
    const iv = window.setInterval(() => {
      if (kind === "youtube") {
        try {
          const p = ytPlayerRef.current;
          if (!p) return;
          const tm = p.getCurrentTime();
          if (typeof tm === "number") setTime(tm);
        } catch { /* ignore */ }
      } else {
        try {
          const p = vimeoApiRef.current;
          if (!p) return;
          p.getCurrentTime().then((tm: number) => setTime(tm)).catch(() => { /* ignore */ });
        } catch { /* ignore */ }
      }
    }, 500);
    return () => window.clearInterval(iv);
  }, [kind, playing, lesson ? lesson.id : null]);

  const playPause = () => {
    if (kind === "native") {
      const v = videoRef.current;
      if (!v) return;
      if (v.paused) {
        setBlocked(false);
        const p = v.play();
        if (p && typeof p.catch === "function") p.catch(() => setBlocked(true));
      } else {
        v.pause();
      }
    } else if (kind === "youtube") {
      const p = ytPlayerRef.current;
      if (!p) return;
      try {
        if (playing) p.pauseVideo();
        else { p.playVideo(); setBlocked(false); }
      } catch { /* ignore */ }
    } else if (kind === "vimeo") {
      const p = vimeoApiRef.current;
      if (!p) return;
      try {
        if (playing) p.pause();
        else { setBlocked(false); p.play().catch(() => { /* ignore */ }); }
      } catch { /* ignore */ }
    }
  };

  const seekTo = (sec: number) => {
    const target = Math.max(0, sec);
    if (kind === "native") {
      const v = videoRef.current;
      if (!v) return;
      v.currentTime = Math.min(target, v.duration || target);
    } else if (kind === "youtube") {
      try { const p = ytPlayerRef.current; if (p) p.seekTo(target, true); } catch { /* ignore */ }
    } else if (kind === "vimeo") {
      try { const p = vimeoApiRef.current; if (p) p.setCurrentTime(target).catch(() => { /* ignore */ }); } catch { /* ignore */ }
    }
  };

  return (
    <div>
      <div className="relative aspect-video overflow-hidden bg-black">
        {kind === "native" && lesson && (
          <video ref={videoRef} src={lesson.video_url} className="h-full w-full" playsInline preload="auto" />
        )}
        {kind === "youtube" && <div ref={ytWrapRef} className="h-full w-full" />}
        {kind === "vimeo" && (
          <iframe ref={vimeoRef} className="h-full w-full" title={lessonTitle || "video"} allow="autoplay; fullscreen; picture-in-picture" allowFullScreen />
        )}
        {kind === "none" && (
          <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-slate-900 px-6 text-center">
            <span className="text-5xl">🎬</span>
            <p className="text-lg font-bold text-white">{t("dash.enroll.videoUnavailable")}</p>
            <p className="text-sm text-slate-400">{t("dash.enroll.videoUnavailableHint")}</p>
          </div>
        )}
        {blocked && kind !== "none" && (
          <button onClick={playPause} aria-label={t("dash.enroll.play")} className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-4 bg-black/70 transition hover:bg-black/60">
            <span className="flex h-20 w-20 items-center justify-center rounded-full bg-amber-500 pl-1 text-4xl text-slate-900 shadow-2xl shadow-amber-500/30 transition hover:scale-105">▶</span>
            <span className="text-lg font-bold text-white">{t("dash.enroll.play")}</span>
          </button>
        )}
      </div>
      {kind !== "none" && (
        <div className="border-t border-white/10 bg-slate-900 px-4 py-3">
          <input
            type="range"
            min={0}
            max={duration || 0}
            step={0.1}
            value={Math.min(time, duration || 0)}
            onChange={(e) => seekTo(parseFloat(e.target.value))}
            className="w-full accent-amber-500"
            aria-label={t("dash.enroll.seek")}
          />
          <div className="mt-2 flex items-center justify-between">
            <div className="flex items-center gap-1">
              <button onClick={() => seekTo(0)} title={t("dash.enroll.restart")} aria-label={t("dash.enroll.restart")} className="rounded-lg p-2 text-sm font-bold text-slate-300 transition hover:bg-white/10">⏮</button>
              <button onClick={() => seekTo(time - 10)} title={t("dash.enroll.back10")} aria-label={t("dash.enroll.back10")} className="rounded-lg px-2 py-2 text-xs font-bold text-slate-300 transition hover:bg-white/10">-10s</button>
              <button onClick={playPause} aria-label={playing ? t("dash.enroll.pause") : t("dash.enroll.play")} className="mx-1 flex h-11 w-11 items-center justify-center rounded-full bg-amber-500 text-lg text-slate-900 transition hover:bg-amber-400">{playing ? "⏸" : "▶"}</button>
              <button onClick={() => seekTo(time + 10)} title={t("dash.enroll.fwd10")} aria-label={t("dash.enroll.fwd10")} className="rounded-lg px-2 py-2 text-xs font-bold text-slate-300 transition hover:bg-white/10">+10s</button>
            </div>
            <span className="text-xs tabular-nums text-slate-300">{fmtTime(time)} / {fmtTime(duration)}</span>
          </div>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */
function Page() {
  const { enrollmentId } = Route.useParams();
  const { user } = useAuth();
  const { lang, t } = useLang();
  const [data, setData] = useState<any>(null);
  const [modules, setModules] = useState<Module[]>([]);
  const [loading, setLoading] = useState(true);
  const [openModules, setOpenModules] = useState<Record<string, boolean>>({});
  const [completed, setCompleted] = useState<string[]>([]);
  const [currentLesson, setCurrentLesson] = useState<Lesson | null>(null);
  const [allVideosDone, setAllVideosDone] = useState(false);

  const allLessons = useMemo(() => modules.flatMap((m) => m.lessons), [modules]);
  const completedCount = allLessons.filter((l) => completed.includes(l.id)).length;
  const progress = allLessons.length ? Math.round((completedCount / allLessons.length) * 100) : 0;

  /* Flat playlist of every lesson with a video, in module/lesson order. */
  const playlist = useMemo(() => {
    const items: { lesson: Lesson; moduleId: string }[] = [];
    for (const m of modules) {
      for (const l of m.lessons) {
        if (l.video_url && videoKind(l.video_url) !== "none") items.push({ lesson: l, moduleId: m.id });
      }
    }
    return items;
  }, [modules]);

  useEffect(() => {
    const email = user?.email || sessionStorage.getItem("elevate_enrollment_email") || "";
    if (!email) { setLoading(false); return; }
    let cancelled = false;
    (async () => {
      try {
        const r = await fetch(`/api/enrollments?email=${encodeURIComponent(email)}`);
        const d = await r.json();
        const enrollment = (d.enrollments || []).find((e: any) => e.id === enrollmentId);
        if (cancelled) return;
        setData(enrollment || null);
        if (enrollment) {
          const m = await fetch(`/api/courses/${enrollment.course_id}/modules`).then((res) => res.json()).catch(() => ({ modules: [] }));
          if (!cancelled) setModules(m.modules || []);
          // Server-persisted progress (lesson_progress table) is the source of
          // truth; localStorage below only paints fast before this arrives.
          const pr = await fetch(`/api/progress?email=${encodeURIComponent(email)}&courseId=${enrollment.course_id}`)
            .then((res) => (res.ok ? res.json() : null))
            .catch(() => null);
          if (!cancelled && pr && Array.isArray(pr.lesson_ids)) setCompleted(pr.lesson_ids);
        }
      } catch { /* ignore */ }
      if (!cancelled) setLoading(false);
    })();
    return () => { cancelled = true; };
  }, [enrollmentId, user?.email]);

  // Progress from localStorage once enrollment is known
  useEffect(() => {
    if (!data) return;
    try {
      const raw = localStorage.getItem(PROGRESS_KEY(data.id));
      if (raw) setCompleted(JSON.parse(raw));
    } catch { /* empty */ }
  }, [data?.id]);

  // On course open: open the module of the first video (or module 1 when the
  // course has no videos) and load the first video into the player.
  useEffect(() => {
    if (!modules.length) return;
    if (playlist.length) {
      setCurrentLesson(playlist[0].lesson);
      setOpenModules({ [playlist[0].moduleId]: true });
    } else {
      setCurrentLesson(null);
      setOpenModules({ [modules[0].id]: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [modules]);

  const applyProgress = (lessonId: string, done: boolean) => {
    if (!data) return;
    const wasDone = completed.includes(lessonId);
    if (wasDone === done) return;
    setCompleted((prev) => {
      if (done === prev.includes(lessonId)) return prev;
      const nxt = done ? [...prev, lessonId] : prev.filter((id) => id !== lessonId);
      try { localStorage.setItem(PROGRESS_KEY(data.id), JSON.stringify(nxt)); } catch { /* empty */ }
      return nxt;
    });
    const email = user?.email || sessionStorage.getItem("elevate_enrollment_email") || "";
    if (!email) return;
    fetch("/api/progress", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, lessonId }),
    })
      .then(async (r) => {
        if (!r.ok) throw new Error("progress save failed");
        const body = await r.json();
        // Sync state with the server in case of races/conflicts.
        setCompleted((prev) => {
          const updated = body.completed
            ? prev.includes(lessonId) ? prev : [...prev, lessonId]
            : prev.filter((id) => id !== lessonId);
          try { localStorage.setItem(PROGRESS_KEY(data.id), JSON.stringify(updated)); } catch { /* empty */ }
          return updated;
        });
      })
      .catch(() => {
        // Revert the optimistic change so the UI never claims persisted
        // progress the server didn't record.
        setCompleted((prev) => {
          const reverted = wasDone
            ? prev.includes(lessonId) ? prev : [...prev, lessonId]
            : prev.filter((id) => id !== lessonId);
          try { localStorage.setItem(PROGRESS_KEY(data.id), JSON.stringify(reverted)); } catch { /* empty */ }
          return reverted;
        });
      });
  };
  const toggleLesson = (lessonId: string) => applyProgress(lessonId, !completed.includes(lessonId));
  const completeLesson = (lessonId: string) => applyProgress(lessonId, true);

  const selectLesson = (l: Lesson) => {
    // Only lessons with a video drive the player; text-only lessons just expand.
    if (l.video_url && videoKind(l.video_url) !== "none") {
      setAllVideosDone(false);
      setCurrentLesson(l);
    }
  };

  const openModule = (m: Module) => {
    setOpenModules({ [m.id]: true }); // single-open accordion
    setAllVideosDone(false);
    const first = m.lessons.find((l) => l.video_url && videoKind(l.video_url) !== "none");
    if (first) setCurrentLesson(first);
    else setCurrentLesson(null);
  };

  const handleEnded = () => {
    if (!currentLesson) return;
    completeLesson(currentLesson.id);
    const idx = playlist.findIndex((p) => p.lesson.id === currentLesson.id);
    const next = idx >= 0 ? playlist[idx + 1] : undefined;
    if (next) {
      setCurrentLesson(next.lesson);
      setOpenModules({ [next.moduleId]: true }); // next module opens (same module → stays open)
    } else {
      setCurrentLesson(null);
      setAllVideosDone(true);
    }
  };

  const restartPlaylist = () => {
    if (!playlist.length) return;
    setAllVideosDone(false);
    setCurrentLesson(playlist[0].lesson);
    setOpenModules({ [playlist[0].moduleId]: true });
  };

  if (loading) return <Protected><DashboardShell title={t("dash.enroll.loading")}><div className="mt-8 flex justify-center"><div className="h-10 w-10 animate-spin rounded-full border-4 border-amber-500 border-t-transparent" /></div></DashboardShell></Protected>;
  if (!data) return <Protected><DashboardShell title={t("dash.enroll.notFound")}><div className="mt-8 rounded-2xl bg-white p-8 text-center shadow-sm"><p className="text-lg text-slate-600">{t("dash.enroll.notFoundDesc")}</p><Link to="/dashboard/student" className="mt-4 inline-block font-bold text-amber-600">{t("dash.enroll.back")}</Link></div></DashboardShell></Protected>;
  const course = data.course;

  const currentModule = currentLesson ? modules.find((m) => m.lessons.some((l) => l.id === currentLesson.id)) : undefined;
  const nowPlayingTitle = currentLesson
    ? pickField(lang, currentLesson.title, currentLesson.title_it, currentLesson.title_en)
    : allVideosDone
      ? t("dash.enroll.allVideosDone")
      : t("dash.enroll.videoUnavailable");

  const headerCard = (
    <div className="rounded-2xl bg-white p-6 shadow-sm">
      <Link to="/dashboard/student" className="text-sm font-bold text-amber-600">{t("dash.enroll.back")}</Link>
      <h2 className="mt-5 text-2xl font-bold text-slate-900">{pickField(lang, course.title, course.title_it, course.title_en)}</h2>
      {pickField(lang, course.subtitle, course.subtitle_it, course.subtitle_en) && <p className="mt-2 text-slate-500">{pickField(lang, course.subtitle, course.subtitle_it, course.subtitle_en)}</p>}
      <div className="mt-4 flex items-center gap-3">
        <span className={"rounded-full px-3 py-1 text-xs font-bold " + (data.status === 'active' ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-700')}>
          {data.status === 'active' ? t('dash.student.status.active') : t('dash.student.status.pending')}
        </span>
        <span className="text-sm text-slate-500">{t("dash.enroll.enrolledOn", { date: new Date(data.created_at).toLocaleDateString() })}</span>
      </div>
      {data.status === 'active' && allLessons.length > 0 && (
        <div className="mt-6">
          <div className="flex items-center justify-between text-sm">
            <span className="font-semibold text-slate-700">{t("dash.enroll.progress")}</span>
            <span className="font-bold text-amber-600">{progress}%</span>
          </div>
          <div className="mt-2 h-3 overflow-hidden rounded-full bg-slate-100">
            <div className="h-full rounded-full bg-gradient-to-r from-amber-500 to-amber-400 transition-all" style={{ width: `${progress}%` }} />
          </div>
          <p className="mt-1 text-xs text-slate-400">{t("dash.enroll.lessonsDone", { done: completedCount, total: allLessons.length })}</p>
        </div>
      )}
      {data.status === 'active' && allLessons.length > 0 && completedCount === allLessons.length && (
        <div className="mt-6 rounded-2xl border-2 border-amber-200 bg-gradient-to-r from-amber-50 to-amber-100/60 p-6 text-center">
          <span className="text-4xl">🎉</span>
          <p className="mt-3 text-lg font-bold text-slate-900">{t("dash.enroll.certTitle")}</p>
          <p className="mt-1 text-sm text-slate-600">{t("dash.enroll.certDesc", { total: allLessons.length })}</p>
          <a
            href={`/api/certificate/${data.course_id}?email=${encodeURIComponent(user?.email || sessionStorage.getItem("elevate_enrollment_email") || "")}&lang=${lang}`}
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-amber-400 px-8 py-3 text-base font-bold text-slate-900 shadow-lg shadow-amber-200 transition hover:from-amber-400 hover:to-amber-300"
          >
            {t("dash.enroll.certBtn")}
          </a>
          <p className="mt-3 text-xs text-slate-400">{t("dash.enroll.certHint")}</p>
        </div>
      )}
    </div>
  );

  const playerCard = (
    <div className="overflow-hidden rounded-2xl bg-slate-900 shadow-2xl">
      <div className="flex items-center justify-between gap-3 border-b border-white/10 px-5 py-3">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-widest text-amber-400">{t("dash.enroll.nowPlaying")}</p>
          <p className="truncate font-bold text-white">{nowPlayingTitle}</p>
        </div>
        {currentModule && <span className="hidden shrink-0 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-slate-300 sm:block">{pickField(lang, currentModule.title, currentModule.title_it, currentModule.title_en)}</span>}
      </div>
      {allVideosDone ? (
        <div className="flex aspect-video flex-col items-center justify-center gap-3 bg-slate-900 px-6 text-center">
          <span className="text-5xl">🎉</span>
          <p className="text-lg font-bold text-white">{t("dash.enroll.allVideosDone")}</p>
          <p className="text-sm text-slate-400">{t("dash.enroll.allVideosDoneHint")}</p>
          {playlist.length > 0 && (
            <button onClick={restartPlaylist} className="mt-2 rounded-xl bg-amber-500 px-5 py-2 font-bold text-slate-900 transition hover:bg-amber-400">
              {t("dash.enroll.replay")}
            </button>
          )}
        </div>
      ) : (
        <VideoPlayer lesson={currentLesson} autoPlay onEnded={handleEnded} />
      )}
    </div>
  );

  /* "Contenuti extra" box: rich text (localized) + downloadable PDFs managed by the admin. */
  const extraText = course ? pickField(lang, course.extra_content_text, course.extra_content_text_it, course.extra_content_text_en) : "";
  const extraPdfs: string[] = (() => {
    const raw = course?.extra_pdf_urls;
    if (Array.isArray(raw)) return raw;
    if (typeof raw === "string") {
      try { const p = JSON.parse(raw); if (Array.isArray(p)) return p; } catch { /* ignore */ }
    }
    return [];
  })();
  const hasExtra = Boolean((extraText || "").trim() || extraPdfs.length);
  const siteOrigin = typeof window !== "undefined" ? window.location.origin : "https://site-phi-six-14.vercel.app";
  const extraBox = hasExtra ? (
    <div className="overflow-hidden rounded-2xl bg-white shadow-sm">
      <div className="border-b border-slate-100 bg-amber-50 px-5 py-4">
        <p className="text-sm font-bold uppercase tracking-widest text-amber-700">📦 {t("dash.enroll.extraTitle")}</p>
      </div>
      <div className="space-y-4 p-5">
        {extraText && <RichText html={extraText} className="prose prose-slate max-w-none text-sm leading-relaxed text-slate-700" />}
        {extraPdfs.length > 0 && (
          <div className="space-y-2">
            {extraPdfs.map((url, i) => {
              const filename = (url.split("/").pop() || `download-${i + 1}.pdf`).replace(/[?#].*$/, "");
              const absUrl = /^https?:\/\//i.test(url) ? url : siteOrigin + (url.startsWith("/") ? url : "/" + url);
              return (
                <a
                  key={url + i}
                  href={absUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  download={filename}
                  className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 font-semibold text-slate-800 transition hover:border-amber-300 hover:bg-amber-50 hover:text-amber-800"
                >
                  <span className="text-amber-600">📄</span>
                  <span className="min-w-0 flex-1 truncate text-sm">{filename}</span>
                  <span className="shrink-0 rounded-lg bg-slate-900 px-3 py-1 text-xs font-bold text-white">⬇ {t("dash.enroll.extraDownload")}</span>
                </a>
              );
            })}
          </div>
        )}
      </div>
    </div>
  ) : null;
  /* "Immagini corso" gallery box: up to 3 images (language-neutral, managed by
   * the admin). Fully hidden when no images are set. Click opens full-size. */
  const courseImages: string[] = (() => {
    const raw = course?.course_images;
    if (Array.isArray(raw)) return raw.filter((u) => typeof u === "string" && u.trim() !== "");
    if (typeof raw === "string") {
      try { const p = JSON.parse(raw); if (Array.isArray(p)) return p.filter((u) => typeof u === "string" && u.trim() !== ""); } catch { /* ignore */ }
    }
    return [];
  })();
  const imagesBox = courseImages.length > 0 ? (
    <div className="overflow-hidden rounded-2xl bg-white shadow-sm">
      <div className="border-b border-slate-100 bg-amber-50 px-5 py-4">
        <p className="text-sm font-bold uppercase tracking-widest text-amber-700">🖼️ {t("dash.enroll.imagesTitle")}</p>
      </div>
      <div className="grid grid-cols-2 gap-3 p-5 sm:grid-cols-3">
        {courseImages.map((url, i) => {
          const absUrl = /^https?:\/\//i.test(url) ? url : siteOrigin + (url.startsWith("/") ? url : "/" + url);
          return (
            <a key={url + i} href={absUrl} target="_blank" rel="noopener noreferrer" title={t("dash.enroll.imagesOpen")}
              className="group block overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
              <img src={absUrl} alt={`${t("dash.enroll.imagesTitle")} ${i + 1}`} loading="lazy"
                className="aspect-video w-full object-cover transition duration-300 group-hover:scale-[1.03]" />
            </a>
          );
        })}
      </div>
    </div>
  ) : null;
  return (
    <Protected>
      <DashboardShell title={pickField(lang, course.title, course.title_it, course.title_en)}>
        {data.status === 'pending' ? (
          <div className="mt-8 space-y-8">
            {headerCard}
            <div className="rounded-2xl border-2 border-amber-200 bg-amber-50 p-8 text-center">
              <p className="text-lg font-bold text-amber-800">{t("dash.enroll.payTitle")}</p>
              <p className="mt-2 text-amber-700">{t("dash.enroll.payDesc")}</p>
              {data.stripe_payment_link && (
                <a href={data.stripe_payment_link} target="_blank" rel="noopener noreferrer" className="mt-6 inline-block rounded-lg bg-amber-500 px-6 py-3 font-bold text-slate-900 shadow transition hover:bg-amber-400">
                  {t("dash.enroll.payBtn")}
                </a>
              )}
            </div>
          </div>
        ) : allLessons.length === 0 ? (
          <div className="mt-8 space-y-8">
            {headerCard}
            <div className="rounded-2xl border-2 border-dashed border-slate-200 bg-white p-8 text-center">
              <span className="text-4xl">🎓</span>
              <p className="mt-4 text-lg font-bold text-slate-900">{t("dash.enroll.soonTitle")}</p>
              <p className="mt-1 text-slate-500">{t("dash.enroll.soonDesc")}</p>
            </div>
          </div>
        ) : (
          <div className="mt-8 grid items-start gap-8 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
            <div className="min-w-0 space-y-6 lg:sticky lg:top-6">{playerCard}{extraBox}{imagesBox}</div>
            <div className="min-w-0 space-y-6">
              {headerCard}
              <div className="space-y-4">
                {modules.map((m, idx) => {
                  const open = Boolean(openModules[m.id]);
                  const modHasVideo = m.lessons.some((l) => l.video_url && videoKind(l.video_url) !== "none");
                  return (
                    <div key={m.id} className={"overflow-hidden rounded-2xl bg-white shadow-sm " + (open ? "ring-1 ring-amber-200" : "")}>
                      <button onClick={() => openModule(m)} className="flex w-full items-center justify-between gap-3 bg-slate-900 px-6 py-4 text-left transition hover:bg-slate-800">
                        <span className="flex items-center gap-3">
                          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500 text-sm font-bold text-slate-900">{idx + 1}</span>
                          <span className="font-bold text-white">{pickField(lang, m.title, m.title_it, m.title_en)}</span>
                          {!modHasVideo && <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-300">📝 {t("dash.enroll.textOnly")}</span>}
                        </span>
                        <span className="flex items-center gap-3 text-xs text-gray-400">
                          <span>{t("dash.enroll.lessons", { n: m.lessons.length })}</span>
                          <span className={"transition-transform " + (open ? "rotate-180" : "")}>▾</span>
                        </span>
                      </button>
                      {open && (
                        <div className="space-y-3 p-5">
                          {pickField(lang, m.description, m.description_it, m.description_en) && <p className="text-sm text-slate-500">{pickField(lang, m.description, m.description_it, m.description_en)}</p>}
                          {m.lessons.map((l) => (
                            <LessonRow
                              key={l.id}
                              lesson={l}
                              completed={completed.includes(l.id)}
                              isCurrent={Boolean(currentLesson && !allVideosDone && currentLesson.id === l.id)}
                              onToggle={() => toggleLesson(l.id)}
                              onSelect={() => selectLesson(l)}
                            />
                          ))}
                          {m.lessons.length === 0 && <p className="text-sm text-slate-400">{t("dash.enroll.noLessons")}</p>}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </DashboardShell>
    </Protected>
  );
}
