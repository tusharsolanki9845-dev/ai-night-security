import { useState } from "react";
import { CheckCircle2, Database, Lock, Shield, Sparkles, UserPlus } from "lucide-react";
import { supabase } from "../lib/supabase";

export function AuthView({ onAuthenticated }: { onAuthenticated: () => void }) {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setInfo("");
    setBusy(true);
    const { error: signInErr } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    setBusy(false);
    if (signInErr) {
      setError(signInErr.message);
      return;
    }
    onAuthenticated();
  }

  async function handleSignUp(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setInfo("");
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    setBusy(true);
    const { data, error: signUpErr } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: { full_name: name.trim() || "Security Operator" },
      },
    });
    setBusy(false);
    if (signUpErr) {
      setError(signUpErr.message);
      return;
    }
    if (data.session) {
      onAuthenticated();
    } else {
      setInfo("Account created! Check your email inbox to verify your address, then sign in.");
      setMode("login");
    }
  }

  async function handleDemoSignIn() {
    setError("");
    setInfo("");
    setBusy(true);
    const { error: demoErr } = await supabase.auth.signInWithPassword({
      email: "tushar.nightguard.test@gmail.com",
      password: "NightGuard2026!",
    });
    setBusy(false);
    if (demoErr) {
      setError(demoErr.message);
      return;
    }
    onAuthenticated();
  }

  return (
    <div className="auth-shell">
      <header className="auth-header">
        <div className="brand">
          <span className="brand-shield"><Shield size={19} /></span>
          <span className="brand-wordmark mono">AI Night Security</span>
        </div>
        <span className="pill ok mono">
          <Database size={12} /> Supabase Live Connected
        </span>
      </header>

      <main className="auth-grid">
        <section className="card auth-hero">
          <span className="pill cyan mono"><Sparkles size={12} /> 24/7 AI Night Operations</span>
          <h1>{mode === "login" ? "Protect the quiet hours." : "Start protected."}</h1>
          <p className="muted" style={{ fontSize: 15, lineHeight: 1.6, margin: 0 }}>
            {mode === "login"
              ? "24/7 AI-powered monitoring for homes, shops, offices, and campuses — now connected directly to Supabase Postgres, Auth, and token-gated camera viewing."
              : "Create a customer operator account. Launch Guard includes 6 protected cameras, bcrypt server-side viewer passwords, and AI night incident triage."}
          </p>

          <div className="stack" style={{ gap: 10 }}>
            <div className="stat-tile">
              <strong className="mono" style={{ fontSize: 13, color: "var(--cyan)" }}>ZERO-EXPOSURE CAMERA AUTH</strong>
              <span className="muted">Camera viewer passwords are hashed server-side with bcrypt in Postgres; RTSP details never leave the server.</span>
            </div>
            <div className="stat-tile">
              <strong className="mono" style={{ fontSize: 13, color: "var(--magenta)" }}>AI NIGHT INCIDENT TRIAGE</strong>
              <span className="muted">Automatically scores perimeter breaches, loitering, and vehicle entries with severity and recommended action.</span>
            </div>
            <div className="stat-tile">
              <strong className="mono" style={{ fontSize: 13, color: "var(--mint)" }}>PERSISTENT POSTGRES + RLS</strong>
              <span className="muted">Every camera, quiet-hours rule, alert log, and short-lived viewer session is isolated per authenticated account.</span>
            </div>
          </div>

          <div className="chips">
            <button type="button" className="btn" disabled={busy} onClick={() => { void handleDemoSignIn(); }}>
              <Shield size={14} /> Try Live Demo Operator
            </button>
          </div>
        </section>

        <section className="card auth-card">
          <div className="auth-tabs" role="tablist" aria-label="Authentication mode">
            <button
              type="button"
              role="tab"
              aria-selected={mode === "login"}
              className={`chip${mode === "login" ? " is-active" : ""}`}
              onClick={() => { setMode("login"); setError(""); }}
            >
              <Lock size={14} /> Sign In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "signup"}
              className={`chip${mode === "signup" ? " is-active" : ""}`}
              onClick={() => { setMode("signup"); setError(""); }}
            >
              <UserPlus size={14} /> Create Account
            </button>
          </div>

          {error && <div className="banner danger" role="alert">{error}</div>}
          {info && <div className="banner ok" role="status"><CheckCircle2 size={15} /> {info}</div>}

          {mode === "login" ? (
            <form className="stack" onSubmit={handleLogin}>
              <label className="field">Email
                <input
                  className="input"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  placeholder="operator@domain.com"
                  onChange={(e) => setEmail(e.target.value)}
                />
              </label>
              <label className="field">Password
                <input
                  className="input"
                  type="password"
                  autoComplete="current-password"
                  minLength={10}
                  required
                  value={password}
                  placeholder="Minimum 10 characters"
                  onChange={(e) => setPassword(e.target.value)}
                />
              </label>
              <button type="submit" className="btn btn-primary" disabled={busy} style={{ minHeight: 44 }}>
                {busy ? "Verifying session..." : "Secure sign in"}
              </button>
              <button type="button" className="auth-link" onClick={() => { setMode("signup"); setError(""); }}>
                New here? Create an account
              </button>
            </form>
          ) : (
            <form className="stack" onSubmit={handleSignUp}>
              <label className="field">Name
                <input
                  className="input"
                  autoComplete="name"
                  required
                  value={name}
                  placeholder="Tushar Solanki"
                  onChange={(e) => setName(e.target.value)}
                />
              </label>
              <label className="field">Email
                <input
                  className="input"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  placeholder="operator@domain.com"
                  onChange={(e) => setEmail(e.target.value)}
                />
              </label>
              <label className="field">Password
                <input
                  className="input"
                  type="password"
                  autoComplete="new-password"
                  minLength={10}
                  required
                  value={password}
                  placeholder="Minimum 10 characters"
                  onChange={(e) => setPassword(e.target.value)}
                />
              </label>
              <label className="field">Confirm password
                <input
                  className="input"
                  type="password"
                  autoComplete="new-password"
                  minLength={10}
                  required
                  value={confirmPassword}
                  placeholder="Re-enter password"
                  onChange={(e) => setConfirmPassword(e.target.value)}
                />
              </label>
              <button type="submit" className="btn btn-primary" disabled={busy} style={{ minHeight: 44 }}>
                {busy ? "Creating secure account..." : "Create secure account"}
              </button>
              <button type="button" className="auth-link" onClick={() => { setMode("login"); setError(""); }}>
                Already have an account? Sign in
              </button>
            </form>
          )}
        </section>
      </main>
    </div>
  );
}
