import { useEffect, useRef, useState } from "react";
import { Clock, Eye, KeyRound, Lock, ShieldCheck, Sparkles, Unlock } from "lucide-react";
import type { CameraRecord, VerifiedCameraAccess, ViewerSession } from "../types";

function NightVisionCanvas({
  cameraCode,
  cameraName,
  zone,
  nightVision,
  aiDetection,
}: {
  cameraCode: string;
  cameraName: string;
  zone: string;
  nightVision: boolean;
  aiDetection: boolean;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    let tick = 0;

    const render = () => {
      tick += 0.025;
      const w = canvas.width;
      const h = canvas.height;

      // IR night backdrop
      ctx.fillStyle = nightVision ? "#050d10" : "#0b0d14";
      ctx.fillRect(0, 0, w, h);

      // Subtle scanlines / perimeter grid
      ctx.strokeStyle = nightVision ? "rgba(0, 230, 255, 0.08)" : "rgba(255, 255, 255, 0.05)";
      ctx.lineWidth = 1;
      for (let x = 0; x < w; x += 44) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      for (let y = 0; y < h; y += 36) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }

      // Horizon / perimeter zone polygon
      ctx.strokeStyle = "rgba(0, 230, 255, 0.35)";
      ctx.setLineDash([6, 6]);
      ctx.strokeRect(36, 48, w - 72, h - 84);
      ctx.setLineDash([]);

      // Animated IR target silhouette + AI bounding box
      const tx = w * 0.45 + Math.sin(tick) * 95;
      const ty = h * 0.56 + Math.cos(tick * 0.7) * 18;
      const grad = ctx.createRadialGradient(tx, ty, 6, tx, ty, 52);
      grad.addColorStop(0, "rgba(150, 245, 227, 0.75)");
      grad.addColorStop(0.45, "rgba(0, 230, 255, 0.22)");
      grad.addColorStop(1, "rgba(0, 230, 255, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(tx, ty, 52, 0, Math.PI * 2);
      ctx.fill();

      if (aiDetection) {
        ctx.strokeStyle = "#ff3eb5";
        ctx.lineWidth = 2;
        ctx.strokeRect(tx - 28, ty - 42, 56, 84);
        ctx.fillStyle = "#ff3eb5";
        ctx.font = "12px monospace";
        ctx.fillText("AI-OBJ · 93.4%", tx - 28, ty - 48);
      }

      // Sweeping IR scan beam
      const scanY = ((tick * 48) % (h - 20)) + 10;
      ctx.fillStyle = "rgba(0, 230, 255, 0.14)";
      ctx.fillRect(0, scanY, w, 3);

      // HUD overlay
      ctx.fillStyle = "rgba(7, 8, 12, 0.72)";
      ctx.fillRect(14, 12, 290, 26);
      ctx.fillStyle = "#00e6ff";
      ctx.font = "bold 12px monospace";
      ctx.fillText(`REC ● ${cameraCode} · ${zone.toUpperCase()}`, 22, 29);

      ctx.fillStyle = "#96f5e3";
      ctx.font = "11px monospace";
      ctx.fillText(`${cameraName} · ${new Date().toLocaleTimeString()}`, 18, h - 16);

      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(rafId);
  }, [cameraCode, cameraName, zone, nightVision, aiDetection]);

  return <canvas ref={canvasRef} width={680} height={340} className="ir-canvas" />;
}

export function ProtectedViewerView({
  cameras,
  sessions,
  initialCameraCode,
  onVerifyCameraAccess,
  onTriggerCameraScan,
}: {
  cameras: CameraRecord[];
  sessions: ViewerSession[];
  initialCameraCode?: string;
  onVerifyCameraAccess: (cameraCode: string, viewerPassword: string) => Promise<VerifiedCameraAccess>;
  onTriggerCameraScan: (camera: CameraRecord) => Promise<void>;
}) {
  const [cameraCode, setCameraCode] = useState(initialCameraCode || cameras[0]?.camera_code || "CAM-GATE-01");
  const [viewerPassword, setViewerPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [access, setAccess] = useState<VerifiedCameraAccess | null>(null);
  const [remainingSeconds, setRemainingSeconds] = useState<number | null>(null);

  useEffect(() => {
    if (!access?.verified || !access.expires_at) {
      setRemainingSeconds(null);
      return;
    }
    const expiresMs = new Date(access.expires_at).getTime();
    const updateCountdown = () => {
      const secs = Math.max(0, Math.floor((expiresMs - Date.now()) / 1000));
      setRemainingSeconds(secs);
      if (secs <= 0) setAccess(null);
    };
    updateCountdown();
    const timer = window.setInterval(updateCountdown, 1000);
    return () => window.clearInterval(timer);
  }, [access?.verified, access?.expires_at]);

  useEffect(() => {
    if (initialCameraCode) {
      setCameraCode(initialCameraCode);
      setAccess(null);
      setError("");
    }
  }, [initialCameraCode]);

  async function handleUnlock(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    const res = await onVerifyCameraAccess(cameraCode, viewerPassword);
    setBusy(false);
    if (!res.verified) {
      setAccess(null);
      setError(res.error ?? "Access denied.");
      return;
    }
    setAccess(res);
    setViewerPassword("");
  }

  return (
    <section className="stack">
      <div className="page-head">
        <div>
          <p className="eyebrow mono">Token-Gated Relay · Server-Side Bcrypt Check</p>
          <h1>Protected Camera Viewer</h1>
          <p className="muted" style={{ margin: "4px 0 0" }}>
            Verify a Camera ID and per-camera password in Postgres to mint a short-lived 15-minute viewing token.
          </p>
        </div>
        {access?.verified && (
          <button type="button" className="btn btn-danger" onClick={() => setAccess(null)}>
            <Lock size={14} /> Lock Feed
          </button>
        )}
      </div>

      <div className="grid-2">
        <article className="card stack">
          <div className="card-head" style={{ marginBottom: 0 }}>
            <div>
              <p className="eyebrow mono">Step 1 · Credential Gate</p>
              <h2>Authenticate Camera Node</h2>
            </div>
            <KeyRound size={18} className="cyan-text" />
          </div>

          {error && <div className="banner danger" role="alert">{error}</div>}

          <form className="stack" onSubmit={(e) => { void handleUnlock(e); }}>
            <label className="field">Select or enter Camera ID
              <input
                className="input mono"
                list="camera-code-options"
                required
                value={cameraCode}
                placeholder="CAM-GATE-01"
                onChange={(e) => setCameraCode(e.target.value.toUpperCase())}
              />
              <datalist id="camera-code-options">
                {cameras.map((c) => <option key={c.id} value={c.camera_code}>{c.name} ({c.zone})</option>)}
              </datalist>
            </label>

            <label className="field">Camera Viewer Password
              <input
                className="input"
                type="password"
                required
                value={viewerPassword}
                placeholder="Starter cameras use: nightwatch24"
                onChange={(e) => setViewerPassword(e.target.value)}
              />
            </label>

            <button type="submit" className="btn btn-primary" disabled={busy || cameras.length === 0}>
              <Unlock size={15} /> {busy ? "Verifying bcrypt hash..." : "Unlock Protected Feed"}
            </button>
          </form>

          <p className="muted mono" style={{ margin: 0, fontSize: 12 }}>
            Tip: Starter seeded cameras (<code>CAM-GATE-01</code>, <code>CAM-SHOP-02</code>, etc.) default to viewer password <code>nightwatch24</code> until rotated.
          </p>
        </article>

        <article className="card stack">
          <div className="card-head" style={{ marginBottom: 0 }}>
            <div>
              <p className="eyebrow mono">Viewer Session Audit</p>
              <h2>Recent Token Grants</h2>
            </div>
            <Clock size={17} className="muted" />
          </div>
          {sessions.length === 0 ? (
            <div className="empty-box">No protected viewer sessions minted yet.</div>
          ) : (
            <div className="row-list">
              {sessions.slice(0, 4).map((sess) => {
                const cam = cameras.find((c) => c.id === sess.camera_id);
                return (
                  <div className="row-item" key={sess.id}>
                    <div className="row-meta">
                      <strong className="mono">{cam?.camera_code ?? "CAMERA"} · {sess.token_prefix}</strong>
                      <span className="muted mono">Expires {new Date(sess.expires_at).toLocaleTimeString()}</span>
                    </div>
                    <span className="pill ok mono"><ShieldCheck size={12} /> Verified</span>
                  </div>
                );
              })}
            </div>
          )}
        </article>
      </div>

      {access?.verified && access.camera && (
        <article className="card stack">
          <div className="card-head" style={{ marginBottom: 0 }}>
            <div>
              <p className="eyebrow mono">Live Protected Relay Unlocked</p>
              <h2>{access.camera.name} ({access.camera.camera_code})</h2>
            </div>
            <div className="chips">
              <span className="pill ok mono"><Eye size={12} /> Token: {access.token?.slice(0, 16)}…</span>
              <button type="button" className="btn btn-primary" onClick={() => { void onTriggerCameraScan(access.camera!); }}>
                <Sparkles size={14} /> Capture &amp; AI Triage
              </button>
            </div>
          </div>

          <NightVisionCanvas
            cameraCode={access.camera.camera_code}
            cameraName={access.camera.name}
            zone={access.camera.zone}
            nightVision={access.camera.night_vision}
            aiDetection={access.camera.ai_detection}
          />

          <div className="grid-3">
            <div className="stat-tile">
              <span className="muted">Relay Origin (Server-Masked)</span>
              <strong className="mono" style={{ fontSize: 13 }}>{access.rtsp_masked_hint}</strong>
            </div>
            <div className="stat-tile">
              <span className="muted">Token Countdown</span>
              <strong className="mono" style={{ fontSize: 13 }}>
                {remainingSeconds !== null
                  ? `${String(Math.floor(remainingSeconds / 60)).padStart(2, "0")}:${String(remainingSeconds % 60).padStart(2, "0")} remaining`
                  : "15:00"}
              </strong>
            </div>
            <div className="stat-tile">
              <span className="muted">Stream Mode</span>
              <strong className="mono" style={{ fontSize: 13 }}>{access.camera.night_vision ? "IR Night Vision + AI" : "Standard"}</strong>
            </div>
          </div>
        </article>
      )}
    </section>
  );
}
