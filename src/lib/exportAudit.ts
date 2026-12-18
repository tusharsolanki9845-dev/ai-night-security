import type { CameraRecord, NightAlert, ViewerSession } from "../types";

function escapeCsvCell(value: unknown): string {
  const raw = String(value ?? "");
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replaceAll('"', '""')}"`;
}

function downloadFile(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export function exportAlertsCsv(alerts: NightAlert[]) {
  const header = ["ID", "Detected At", "Camera", "Zone", "Severity", "Event Type", "Confidence %", "Status", "Summary", "AI Assessment"];
  const rows = alerts.map((a) => [
    a.id,
    a.detected_at,
    a.camera_name,
    a.zone,
    a.severity,
    a.event_type,
    Number(a.confidence).toFixed(1),
    a.acknowledged ? "Acknowledged" : "Open",
    a.summary,
    a.ai_assessment,
  ]);
  const csv = [header, ...rows].map((row) => row.map(escapeCsvCell).join(",")).join("\n");
  downloadFile(`night-security-alerts-${new Date().toISOString().slice(0, 10)}.csv`, csv, "text/csv;charset=utf-8");
}

export function exportAuditBundleJson(cameras: CameraRecord[], alerts: NightAlert[], sessions: ViewerSession[]) {
  const bundle = {
    exportedAt: new Date().toISOString(),
    summary: {
      cameraCount: cameras.length,
      alertCount: alerts.length,
      viewerSessionCount: sessions.length,
    },
    cameras,
    alerts,
    viewerSessions: sessions,
  };
  downloadFile(
    `night-security-audit-${new Date().toISOString().slice(0, 10)}.json`,
    JSON.stringify(bundle, null, 2),
    "application/json",
  );
}
