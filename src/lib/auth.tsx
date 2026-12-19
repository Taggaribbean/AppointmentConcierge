import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useNavigate } from "@tanstack/react-router";

type User = { email: string };
type AuthContextValue = { user: User | null; loading: boolean; magicConfigured: boolean; sendMagicLink: (email: string, marketingConsent?: boolean) => Promise<void>; logout: () => void };
const AuthContext = createContext<AuthContextValue | null>(null);
const KEY = "elevatehub_user";

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const magicConfigured = true;
  useEffect(() => { try { const saved = localStorage.getItem(KEY); if (saved) setUser(JSON.parse(saved)); } catch { /* empty */ } setLoading(false); }, []);
  const sendMagicLink = async (email: string, marketingConsent?: boolean) => {
    // In production this call is exchanged for a Magic DID token by the server.
    // Keep the preview usable until Magic keys are connected: the callback is simulated locally.
    const next = { email: email.trim() };
    localStorage.setItem(KEY, JSON.stringify(next));
    setUser(next);
    // Server-side sync: registers the user on first login and queues the
    // welcome email ONLY when marketing consent was explicitly given (GDPR).
    // Non-blocking — never fails the login flow.
    try {
      await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: next.email, marketingConsent: marketingConsent === true }),
      });
    } catch {
      /* non-blocking */
    }
  };
  const logout = () => { localStorage.removeItem(KEY); setUser(null); };
  return <AuthContext.Provider value={{ user, loading, magicConfigured, sendMagicLink, logout }}>{children}</AuthContext.Provider>;
}
export function useAuth() { const value = useContext(AuthContext); if (!value) throw new Error("useAuth must be used inside AuthProvider"); return value; }
export function Protected({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth(); const navigate = useNavigate();
  useEffect(() => { if (!loading && !user) void navigate({ to: "/login" }); }, [loading, user, navigate]);
  if (loading || !user) return <div className="flex min-h-screen items-center justify-center bg-slate-50 text-slate-500">Loading your hub…</div>;
  return <>{children}</>;
}
