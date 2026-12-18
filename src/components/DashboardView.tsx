import {
  Activity,
  AlertTriangle,
  Camera,
  CheckCircle2,
  Download,
  Eye,
  Moon,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import { exportAuditBundleJson } from "../lib/exportAudit";
import type { CameraRecord, NavTab, NightAlert, SecurityProfile, ViewerSession } from "../types";

export function DashboardView({
  profile,
  cameras,
  alerts,
  viewerSessions,
  busyAction,
  onNavigate,
  onOpenViewerForCamera,
  onAcknowledgeAlert,
  onSimulateNightScan,
  onSeedStarter,
}: {
  profile: SecurityProfile;
  cameras: CameraRecord[];
  alerts: NightAlert[];
  viewerSessions: ViewerSession[];
  busyAction: boolean;
  onNavigate: (tab: NavTab) => void;
  onOpenViewerForCamera: (cameraCode: string) => void;
  onAcknowledgeAlert: (alertId: string) => void;
  onSimulateNightScan: () => void;
  onSeedStarter: () => void;
}) {
  const armedCount = cameras.filter((c) => c.status === "armed").length;
  const openAlerts = alerts.filter((a) => !a.acknowledged);
  const criticalCount = openAlerts.filter((a) => a.severity === "critical").length;
  const avgConfidence = alerts.length
    ? (alerts.reduce((sum, a) => sum + Number(a.confidence), 0) / alerts.length).toFixed(1)
    : "—";

  const severityCounts = {
    critical: alerts.filter((a) => a.severity === "critical").length,
    warning: alerts.filter((a) => a.severity === "warning").length,
    info: alerts.filter((a) => a.severity === "info").length,
  };
  const maxSev = Math.max(1, severityCounts.critical, severityCounts.warning, severityCounts.info);

  const hourlyBuckets = Array.from({ length: 24 }, (_, hour) => {
    const items = alerts.filter((a) => {
      const parsed = new Date(a.detected_at);
      return !Number.isNaN(parsed.getTime()) && parsed.getHours() === hour;
    });
    const hasCritical = items.some((i) => i.severity === "critical");
    const hasWarning = items.some((i) => i.severity === "warning");
    return {
      hour,
      count: items.length,
      tone: hasCritical ? "#ff4d7e" : hasWarning ? "#fbbf24" : items.length > 0 ? "#22d3ee" : "rgba(148,163,184,0.22)",
    };
  });
  const maxHourly = Math.max(1, ...hourlyBuckets.map((b) => b.count));

  return (
    <section className="stack">
      <div className="hero-panel">
        <div>
          <p className="eyebrow mono">Quiet Hours Guard · {profile.quiet_start} – {profile.quiet_end}</p>
          <h1>Night Security Command</h1>
          <p className="muted" style={{ margin: "6px 0 0" }}>
            Operator: {profile.full_name} · Plan: {profile.plan_tier} ({cameras.length}/{profile.camera_limit} cameras) · Sensitivity: {profile.alert_sensitivity}
          </p>
        </div>
        <div className="chips">
          {cameras.length === 0 && (
            <button type="button" className="btn" disabled={busyAction} onClick={onSeedStarter}>
              Load Starter Cameras
            </button>
          )}
          <button type="button" className="btn" onClick={() => exportAuditBundleJson(cameras, alerts, viewerSessions)}>
            <Download size={15} /> Audit JSON
          </button>
          <button type="button" className="btn" onClick={() => onNavigate("viewer")}>
            <Eye size={15} /> Protected Camera View
          </button>
          <button type="button" className="btn btn-primary" disabled={busyAction || cameras.length === 0} onClick={onSimulateNightScan}>
            <Sparkles size={15} /> {busyAction ? "Analyzing..." : "Run AI Night Scan"}
          </button>
        </div>
      </div>

      <div className="grid-4">
        <article className="card kpi-card" onClick={() => onNavigate("cameras")} role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter") onNavigate("cameras"); }}>
          <div className="kpi-head">
            <span className="eyebrow mono">Armed Cameras</span>
            <Camera size={16} className="cyan-text" />
          </div>
          <strong className="kpi-num mono">{armedCount}/{cameras.length}</strong>
          <span className="muted">Capacity {cameras.length}/{profile.camera_limit} slots</span>
        </article>

        <article className="card kpi-card" onClick={() => onNavigate("alerts")} role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter") onNavigate("alerts"); }}>
          <div className="kpi-head">
            <span className="eyebrow mono">Open Alerts</span>
            <ShieldAlert size={16} className="magenta-text" />
          </div>
          <strong className="kpi-num mono">{openAlerts.length}</strong>
          <span className="muted">{criticalCount} critical awaiting review</span>
        </article>

        <article className="card kpi-card">
          <div className="kpi-head">
            <span className="eyebrow mono">AI Confidence</span>
            <Activity size={16} className="mint-text" />
          </div>
          <strong className="kpi-num mono">{avgConfidence}%</strong>
          <span className="muted">Across {alerts.length} night detections</span>
        </article>

        <article className="card kpi-card" onClick={() => onNavigate("settings")} role="button" tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter") onNavigate("settings"); }}>
          <div className="kpi-head">
            <span className="eyebrow mono">Night Window</span>
            <Moon size={16} className="amber-text" />
          </div>
          <strong className="kpi-num mono" style={{ fontSize: 21 }}>{profile.quiet_start}–{profile.quiet_end}</strong>
          <span className="muted">{profile.auto_arm_quiet_hours ? "Auto-arm active" : "Manual arming"}</span>
        </article>
      </div>

      <div className="grid-2">
        <article className="card stack">
          <div className="card-head" style={{ marginBottom: 0 }}>
            <div>
              <p className="eyebrow mono">Protected Nodes</p>
              <h2>Camera Fleet Status</h2>
            </div>
            <button type="button" className="btn" onClick={() => onNavigate("cameras")}>Manage all</button>
          </div>
          {cameras.length === 0 ? (
            <div className="empty-box">
              No cameras provisioned yet. Add a camera or load starter cameras to monitor your perimeter.
            </div>
          ) : (
            <div className="row-list">
              {cameras.slice(0, 4).map((cam) => (
                <div className="row-item" key={cam.id}>
                  <div className="row-meta">
                    <strong>{cam.name} <span className="muted mono">({cam.camera_code})</span></strong>
                    <span className="muted">{cam.zone} · {cam.resolution} · {cam.night_vision ? "IR Night On" : "Day Mode"}</span>
                  </div>
                  <div className="chips">
                    <span className={`pill mono ${cam.status === "armed" ? "ok" : cam.status === "monitoring" ? "cyan" : "danger"}`}>
                      {cam.status}
                    </span>
                    <button type="button" className="btn" onClick={() => onOpenViewerForCamera(cam.camera_code)}>
                      <Eye size={14} /> View
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </article>

        <article className="card stack">
          <div className="card-head" style={{ marginBottom: 0 }}>
            <div>
              <p className="eyebrow mono">Detection Telemetry</p>
              <h2>Night Threat Breakdown</h2>
            </div>
            <button type="button" className="btn" onClick={() => onNavigate("alerts")}>Full timeline</button>
          </div>

          <div className="stack" style={{ gap: 12 }}>
            {(
              [
                ["Critical Breaches", severityCounts.critical, "danger"],
                ["Warnings & Vehicles", severityCounts.warning, "warn"],
                ["Routine Patrol / Info", severityCounts.info, "ok"],
              ] as const
            ).map(([label, count, tone]) => (
              <div key={label} className="stack" style={{ gap: 6 }}>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13 }}>
                  <span>{label}</span>
                  <strong className="mono">{count}</strong>
                </div>
                <div className="bar-track">
                  <div
                    className={`bar-fill ${tone}`}
                    style={{ width: `${Math.max(count ? 12 : 0, (count / maxSev) * 100)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="stat-tile" style={{ gap: 8 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span className="eyebrow mono" style={{ margin: 0 }}>24-Hour Threat Timeline</span>
              <span className="muted mono" style={{ fontSize: 11 }}>{alerts.length} events</span>
            </div>
            <svg viewBox="0 0 240 44" width="100%" height="44" role="img" aria-label="24-hour alert frequency chart" style={{ display: "block", overflow: "visible" }}>
              {hourlyBuckets.map((bucket) => {
                const barHeight = bucket.count === 0 ? 4 : Math.max(8, Math.round((bucket.count / maxHourly) * 38));
                return (
                  <rect
                    key={bucket.hour}
                    x={bucket.hour * 10 + 1}
                    y={42 - barHeight}
                    width={7}
                    height={barHeight}
                    rx={2}
                    fill={bucket.tone}
                  >
                    <title>{`${String(bucket.hour).padStart(2, "0")}:00 — ${bucket.count} alert(s)`}</title>
                  </rect>
                );
              })}
            </svg>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 10 }} className="muted mono">
              <span>00h</span>
              <span>06h</span>
              <span>12h</span>
              <span>18h</span>
              <span>23h</span>
            </div>
          </div>

          <div className="stat-tile">
            <span className="eyebrow mono" style={{ margin: 0 }}>Latest Critical / Warning</span>
            {openAlerts[0] ? (
              <>
                <strong style={{ fontSize: 15 }}>{openAlerts[0].summary}</strong>
                <span className="muted">{openAlerts[0].ai_assessment}</span>
              </>
            ) : (
              <span className="muted">All detected incidents have been acknowledged.</span>
            )}
          </div>
        </article>
      </div>

      <article className="card stack">
        <div className="card-head" style={{ marginBottom: 0 }}>
          <div>
            <p className="eyebrow mono">AI Triage Feed</p>
            <h2>Recent Night Alerts</h2>
          </div>
          <button type="button" className="btn" onClick={() => onNavigate("alerts")}>View all ({alerts.length})</button>
        </div>

        {alerts.length === 0 ? (
          <div className="empty-box">No night alerts logged yet. Run an AI Night Scan above to test live triage.</div>
        ) : (
          <div className="row-list">
            {alerts.slice(0, 4).map((alert) => (
              <div className={`row-item${alert.acknowledged ? " is-muted" : ""}`} key={alert.id}>
                <div className="row-meta" style={{ flex: 1 }}>
                  <div className="chips" style={{ marginBottom: 4 }}>
                    <span className={`pill mono ${alert.severity === "critical" ? "danger" : alert.severity === "warning" ? "warn" : "ok"}`}>
                      {alert.severity === "critical" && <AlertTriangle size={12} />} {alert.severity}
                    </span>
                    <span className="muted mono">{alert.camera_name} · {Number(alert.confidence).toFixed(1)}%</span>
                    <span className="muted mono">{new Date(alert.detected_at).toLocaleString()}</span>
                  </div>
                  <strong>{alert.summary}</strong>
                  <span className="muted">{alert.ai_assessment}</span>
                </div>
                {alert.acknowledged ? (
                  <span className="pill ok mono"><CheckCircle2 size={13} /> Ack</span>
                ) : (
                  <button type="button" className="btn btn-primary" onClick={() => onAcknowledgeAlert(alert.id)}>
                    Acknowledge
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </article>
    </section>
  );
}
