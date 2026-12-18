import { useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Download, Sparkles, Trash2 } from "lucide-react";
import { exportAlertsCsv, exportAuditBundleJson } from "../lib/exportAudit";
import { Modal } from "./Modal";
import type { CameraRecord, NightAlert, ViewerSession } from "../types";

export function AlertsView({
  cameras,
  alerts,
  sessions,
  busyAction,
  onRunCustomScan,
  onAcknowledge,
  onAcknowledgeAll,
  onDeleteAlert,
}: {
  cameras: CameraRecord[];
  alerts: NightAlert[];
  sessions: ViewerSession[];
  busyAction: boolean;
  onRunCustomScan: (payload: {
    cameraId: string;
    eventType: string;
    confidence: number;
    notes: string;
  }) => Promise<void>;
  onAcknowledge: (id: string) => Promise<void>;
  onAcknowledgeAll: () => Promise<void>;
  onDeleteAlert: (id: string) => Promise<void>;
}) {
  const [sevFilter, setSevFilter] = useState<"all" | "critical" | "warning" | "info">("all");
  const [statusFilter, setStatusFilter] = useState<"all" | "open" | "ack">("all");
  const [scanOpen, setScanOpen] = useState(false);
  const [scanDraft, setScanDraft] = useState({
    cameraId: cameras[0]?.id ?? "",
    eventType: "perimeter_breach",
    confidence: 92,
    notes: "",
  });

  const filtered = useMemo(() => {
    return alerts.filter((a) => {
      if (sevFilter !== "all" && a.severity !== sevFilter) return false;
      if (statusFilter === "open" && a.acknowledged) return false;
      if (statusFilter === "ack" && !a.acknowledged) return false;
      return true;
    });
  }, [alerts, sevFilter, statusFilter]);

  const openCount = alerts.filter((a) => !a.acknowledged).length;

  async function submitScan(e: React.FormEvent) {
    e.preventDefault();
    const camId = scanDraft.cameraId || cameras[0]?.id;
    if (!camId) return;
    await onRunCustomScan({ ...scanDraft, cameraId: camId });
    setScanDraft((prev) => ({ ...prev, notes: "" }));
    setScanOpen(false);
  }

  return (
    <section className="stack">
      <div className="page-head">
        <div>
          <p className="eyebrow mono">AI Night Detection Logs · {openCount} Unacknowledged</p>
          <h1>Alerts &amp; Incident Triage</h1>
          <p className="muted" style={{ margin: "4px 0 0" }}>
            Review AI-scored perimeter events, acknowledge cleared alerts, or run a live triage scan.
          </p>
        </div>
        <div className="chips">
          <button type="button" className="btn" disabled={alerts.length === 0} onClick={() => exportAlertsCsv(alerts)}>
            <Download size={14} /> CSV
          </button>
          <button type="button" className="btn" onClick={() => exportAuditBundleJson(cameras, alerts, sessions)}>
            <Download size={14} /> Audit JSON
          </button>
          {openCount > 0 && (
            <button type="button" className="btn" onClick={() => { void onAcknowledgeAll(); }}>
              <CheckCircle2 size={15} /> Acknowledge All
            </button>
          )}
          <button type="button" className="btn btn-primary" disabled={!cameras.length} onClick={() => setScanOpen(true)}>
            <Sparkles size={15} /> Run AI Triage Scan
          </button>
        </div>
      </div>

      <div className="toolbar-row">
        <div className="chips scrollable-chips" role="group" aria-label="Filter by severity">
          {(["all", "critical", "warning", "info"] as const).map((sev) => (
            <button key={sev} type="button" className={`chip${sevFilter === sev ? " is-active" : ""}`} onClick={() => setSevFilter(sev)}>
              {sev === "all" ? "All Severities" : sev}
            </button>
          ))}
        </div>
        <div className="chips" role="group" aria-label="Filter by acknowledgment">
          {(
            [
              ["all", "All"],
              ["open", "Open"],
              ["ack", "Acknowledged"],
            ] as const
          ).map(([id, label]) => (
            <button key={id} type="button" className={`chip${statusFilter === id ? " is-active" : ""}`} onClick={() => setStatusFilter(id)}>
              {label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="empty-box">No night alerts match the active filters.</div>
      ) : (
        <div className="row-list">
          {filtered.map((alert) => (
            <article className={`card row-item${alert.acknowledged ? " is-muted" : ""}`} key={alert.id}>
              <div className="row-meta" style={{ flex: 1 }}>
                <div className="chips" style={{ marginBottom: 4 }}>
                  <span className={`pill mono ${alert.severity === "critical" ? "danger" : alert.severity === "warning" ? "warn" : "ok"}`}>
                    {alert.severity === "critical" && <AlertTriangle size={12} />} {alert.severity}
                  </span>
                  <span className="pill cyan mono">{alert.event_type}</span>
                  <span className="muted mono">{alert.camera_name} · {alert.zone} · {Number(alert.confidence).toFixed(1)}%</span>
                </div>
                <strong style={{ fontSize: 16 }}>{alert.summary}</strong>
                <span className="muted">{alert.ai_assessment}</span>
                <span className="muted mono" style={{ fontSize: 12 }}>
                  Detected: {new Date(alert.detected_at).toLocaleString()}
                </span>
              </div>
              <div className="chips">
                {alert.acknowledged ? (
                  <span className="pill ok mono"><CheckCircle2 size={13} /> Acknowledged</span>
                ) : (
                  <button type="button" className="btn btn-primary" onClick={() => { void onAcknowledge(alert.id); }}>
                    Acknowledge
                  </button>
                )}
                <button type="button" className="btn btn-danger icon-btn" aria-label="Delete alert" onClick={() => { void onDeleteAlert(alert.id); }}>
                  <Trash2 size={14} />
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      <Modal
        open={scanOpen}
        title="Run AI Night Incident Triage"
        subtitle="Evaluates a live night event and logs the severity assessment to Supabase Postgres."
        onClose={() => setScanOpen(false)}
      >
        <form className="stack" onSubmit={(e) => { void submitScan(e); }}>
          <label className="field">Camera node
            <select className="select" value={scanDraft.cameraId || cameras[0]?.id || ""} onChange={(e) => setScanDraft({ ...scanDraft, cameraId: e.target.value })}>
              {cameras.map((c) => <option key={c.id} value={c.id}>{c.camera_code} — {c.name}</option>)}
            </select>
          </label>
          <div className="form-grid">
            <label className="field">Event type
              <select className="select" value={scanDraft.eventType} onChange={(e) => setScanDraft({ ...scanDraft, eventType: e.target.value })}>
                <option value="perimeter_breach">Perimeter Breach</option>
                <option value="person_detected">Person Detected</option>
                <option value="vehicle_entry">Vehicle Entry</option>
                <option value="loitering">Loitering</option>
                <option value="tamper_check">Routine Patrol / Check</option>
              </select>
            </label>
            <label className="field">IR Confidence ({scanDraft.confidence}%)
              <input type="range" min={60} max={99} value={scanDraft.confidence} onChange={(e) => setScanDraft({ ...scanDraft, confidence: Number(e.target.value) })} />
            </label>
          </div>
          <label className="field">Observation notes (optional)
            <input className="input" value={scanDraft.notes} placeholder="e.g. Movement near west gate shutter" onChange={(e) => setScanDraft({ ...scanDraft, notes: e.target.value })} />
          </label>
          <div className="modal-actions">
            <button type="button" className="btn" onClick={() => setScanOpen(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={busyAction}>
              {busyAction ? "Triaging..." : "Analyze & Log Alert"}
            </button>
          </div>
        </form>
      </Modal>
    </section>
  );
}
