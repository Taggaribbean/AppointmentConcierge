import { Link } from "@tanstack/react-router";
import { useAuth } from "~/lib/auth";

function LoggedInLinks({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <>
      <Link to="/transcription/dashboard" onClick={onNavigate} className="text-sm font-medium text-slate-300 transition-colors hover:text-amber-400">
        My Transcriptions
      </Link>
      <a href="/transcription#recorder" onClick={onNavigate} className="text-sm font-medium text-slate-300 transition-colors hover:text-amber-400">
        New transcription
      </a>
      <Link to="/transcription/privacy" onClick={onNavigate} className="text-sm font-medium text-slate-300 transition-colors hover:text-amber-400">
        Privacy
      </Link>
    </>
  );
}

function GuestLinks({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <>
      <a href="/transcription#pricing" onClick={onNavigate} className="text-sm font-medium text-slate-300 transition-colors hover:text-amber-400">
        Plans & Pricing
      </a>
      <a href="/transcription#record" onClick={onNavigate} className="text-sm font-medium text-slate-300 transition-colors hover:text-amber-400">
        Record
      </a>
      <Link to="/transcription/privacy" onClick={onNavigate} className="text-sm font-medium text-slate-300 transition-colors hover:text-amber-400">
        Privacy
      </Link>
    </>
  );
}

export default function TranscriptHeader() {
  const { user, logout } = useAuth();
  const loggedIn = !!user;
  return (
    <header className="sticky top-0 z-40 border-b border-slate-800 bg-slate-900/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <Link to="/transcription" className="shrink-0 text-lg font-bold tracking-tight text-white">
          Elevate<span className="text-amber-400">Hub</span>
          <span className="ml-2 hidden rounded-full bg-amber-500/15 px-2 py-0.5 text-xs font-semibold text-amber-400 sm:inline">Transcriptions</span>
        </Link>
        <nav className="hidden items-center gap-6 md:flex">
          {loggedIn ? <LoggedInLinks /> : <GuestLinks />}
          {loggedIn && (
            <button onClick={logout} className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-300 transition-colors hover:border-amber-400 hover:text-amber-400">
              Log out
            </button>
          )}
        </nav>
        <Link to="/" className="shrink-0 text-sm font-medium text-slate-400 transition-colors hover:text-amber-400">
          ← Back to site
        </Link>
      </div>
      {/* Mobile nav */}
      <nav className="flex flex-wrap items-center justify-around gap-x-4 border-t border-slate-800 px-4 py-2 md:hidden">
        {loggedIn ? <LoggedInLinks onNavigate={() => undefined} /> : <GuestLinks onNavigate={() => undefined} />}
        {loggedIn && (
          <button onClick={logout} className="text-sm font-medium text-slate-300 transition-colors hover:text-amber-400">
            Log out
          </button>
        )}
      </nav>
    </header>
  );
}
