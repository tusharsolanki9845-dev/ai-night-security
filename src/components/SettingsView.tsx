import { useState } from "react";
import { CheckCircle2, Database, LogOut, Save, Server, Shield } from "lucide-react";
import { SUPABASE_HOST } from "../lib/supabase";
import { checkBackendHealth } from "../lib/triage";
import type { PlanTier, SecurityProfile } from "../types";

const PLANS: { tier: PlanTier; limit: number; price: string; detail: string }[] = [
  { tier: "Launch Guard", limit: 6, price: "₹0 / launch", detail: "6 protected cameras · bcrypt viewer auth · AI triage" },
  { tier: "Night Pro", limit: 20, price: "₹999 / mo", detail: "20 protected cameras · multi-zone quiet hours · audit log" },
  { tier: "Campus Command", limit: 50, price: "₹2,499 / mo", detail: "50 cameras · edge relay hook · campus-wide monitoring" },
];

export function SettingsView({
  email,
  profile,
  onSaveProfile,
  onSignOut,
}: {
  email: string;
  profile: SecurityProfile;
  onSaveProfile: (patch: Partial<SecurityProfile>) => Promise<void>;
  onSignOut: () => Promise<void>;
}) {
  const [draft, setDraft] = useState({
    full_name: profile.full_name,
    quiet_start: profile.quiet_start,
    quiet_end: profile.quiet_end,
    alert_sensitivity: profile.alert_sensitivity,
    auto_arm_quiet_hours: profile.auto_arm_quiet_hours,
    edge_relay_url: profile.edge_relay_url ?? "",
  });
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState("");
  const [healthText, setHealthText] = useState("");

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setStatus("");
    try {
      await onSaveProfile({
        full_name: draft.full_name.trim() || "Security Operator",
        quiet_start: draft.quiet_start,
        quiet_end: draft.quiet_end,
        alert_sensitivity: draft.alert_sensitivity,
        auto_arm_quiet_hours: draft.auto_arm_quiet_hours,
        edge_relay_url: draft.edge_relay_url.trim() || null,
      });
      setStatus("Security preferences saved to Supabase Postgres.");
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "Failed to save security preferences.");
    } finally {
      setSaving(false);
    }
  }

  async function handleHealthCheck() {
    setHealthText("Checking live backend...");
    const res = await checkBackendHealth();
    setHealthText(`${res.ok ? "ONLINE" : "DOWN"} · ${res.backend}${res.region ? ` (${res.region})` : ""}`);
  }

  return (
    <section className="stack">
      <div className="page-head">
        <div>
          <p className="eyebrow mono">Operator Settings &amp; Packages</p>
          <h1>Account, Plans &amp; Relay</h1>
          <p className="muted" style={{ margin: "4px 0 0" }}>
            Signed in as {email}. Configure quiet hours, camera package capacity, and optional edge relay URL.
          </p>
        </div>
        <button type="button" className="btn btn-danger" onClick={() => { void onSignOut(); }}>
          <LogOut size={15} /> Sign Out
        </button>
      </div>

      <div className="grid-3">
        {PLANS.map((plan) => {
          const active = profile.plan_tier === plan.tier;
          return (
            <article className={`card stack${active ? " plan-active" : ""}`} key={plan.tier}>
              <div className="card-head" style={{ marginBottom: 0 }}>
                <span className={`pill mono ${active ? "cyan" : ""}`}>
                  <Shield size={12} /> {plan.tier}
                </span>
                <strong className="mono">{plan.price}</strong>
              </div>
              <p className="muted" style={{ margin: 0, lineHeight: 1.5 }}>{plan.detail}</p>
              <button
                type="button"
                className={`btn${active ? " btn-primary" : ""}`}
                disabled={active}
                onClick={() => { void onSaveProfile({ plan_tier: plan.tier, camera_limit: plan.limit }); }}
              >
                {active ? "Active Package" : `Switch to ${plan.tier}`}
              </button>
            </article>
          );
        })}
      </div>

      <div className="grid-2">
        <article className="card stack">
          <div className="card-head" style={{ marginBottom: 0 }}>
            <div>
              <p className="eyebrow mono">Schedule &amp; Sensitivity</p>
              <h2>Quiet Hours Configuration</h2>
            </div>
          </div>

          <form className="stack" onSubmit={(e) => { void handleSave(e); }}>
            <label className="field">Operator Name
              <input className="input" value={draft.full_name} onChange={(e) => setDraft({ ...draft, full_name: e.target.value })} />
            </label>
            <div className="form-grid">
              <label className="field">Quiet hours start
                <input className="input mono" type="time" value={draft.quiet_start} onChange={(e) => setDraft({ ...draft, quiet_start: e.target.value })} />
              </label>
              <label className="field">Quiet hours end
                <input className="input mono" type="time" value={draft.quiet_end} onChange={(e) => setDraft({ ...draft, quiet_end: e.target.value })} />
              </label>
            </div>
            <label className="field">AI Motion Sensitivity
              <select
                className="select"
                value={draft.alert_sensitivity}
                onChange={(e) => setDraft({ ...draft, alert_sensitivity: e.target.value as SecurityProfile["alert_sensitivity"] })}
              >
                <option value="strict">Strict (Flag all IR motion)</option>
                <option value="balanced">Balanced (Recommended)</option>
                <option value="low_noise">Low Noise (High-confidence threats only)</option>
              </select>
            </label>
            <div className="row-item">
              <span>Auto-arm all cameras during quiet hours</span>
              <button
                type="button"
                className={`btn${draft.auto_arm_quiet_hours ? " btn-primary" : ""}`}
                onClick={() => setDraft({ ...draft, auto_arm_quiet_hours: !draft.auto_arm_quiet_hours })}
              >
                {draft.auto_arm_quiet_hours ? "Enabled" : "Disabled"}
              </button>
            </div>
            <label className="field">Optional custom HTTPS HLS relay URL
              <input
                className="input mono"
                type="url"
                value={draft.edge_relay_url}
                placeholder="https://relay.yourdomain.com (optional)"
                onChange={(e) => setDraft({ ...draft, edge_relay_url: e.target.value })}
              />
            </label>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              <Save size={15} /> {saving ? "Saving..." : "Save Configuration"}
            </button>
            {status && <p className="pill ok" role="status"><CheckCircle2 size={14} /> {status}</p>}
          </form>
        </article>

        <article className="card stack">
          <div className="card-head" style={{ marginBottom: 0 }}>
            <div>
              <p className="eyebrow mono">Connected Infrastructure</p>
              <h2>Live Backend Status</h2>
            </div>
            <Database size={18} className="cyan-text" />
          </div>
          <div className="stat-tile">
            <span className="muted">Database &amp; Auth Host</span>
            <strong className="mono" style={{ fontSize: 13 }}>{SUPABASE_HOST}</strong>
          </div>
          <div className="stat-tile">
            <span className="muted">Incident Triage API</span>
            <strong className="mono" style={{ fontSize: 13 }}>/api/ai-triage (Serverless Edge API)</strong>
          </div>
          <button type="button" className="btn" onClick={() => { void handleHealthCheck(); }}>
            <Server size={15} /> Ping Live Backend Health
          </button>
          {healthText && <div className="pill ok mono">{healthText}</div>}
        </article>
      </div>
    </section>
  );
}
