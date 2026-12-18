import { useState } from "react";
import { Camera, Eye, KeyRound, Moon, Plus, ShieldCheck, Trash2 } from "lucide-react";
import { Modal } from "./Modal";
import type { CameraRecord, SecurityProfile } from "../types";

export function CamerasView({
  profile,
  cameras,
  busyAction,
  onProvisionCamera,
  onUpdateCamera,
  onRotatePassword,
  onDeleteCamera,
  onOpenViewerForCamera,
}: {
  profile: SecurityProfile;
  cameras: CameraRecord[];
  busyAction: boolean;
  onProvisionCamera: (payload: {
    name: string;
    zone: string;
    cameraCode: string;
    viewerPassword: string;
    nightVision: boolean;
    aiDetection: boolean;
    rtspHint: string;
  }) => Promise<string | null>;
  onUpdateCamera: (id: string, patch: Partial<CameraRecord>) => Promise<void>;
  onRotatePassword: (cameraId: string, newPassword: string) => Promise<string | null>;
  onDeleteCamera: (id: string) => Promise<void>;
  onOpenViewerForCamera: (cameraCode: string) => void;
}) {
  const [addOpen, setAddOpen] = useState(false);
  const [addErr, setAddErr] = useState("");
  const [draft, setDraft] = useState({
    name: "",
    zone: "",
    cameraCode: "",
    viewerPassword: "",
    nightVision: true,
    aiDetection: true,
    rtspHint: "rtsp://relay-protected.internal/stream",
  });

  const [rotateCam, setRotateCam] = useState<CameraRecord | null>(null);
  const [newViewerPw, setNewViewerPw] = useState("");
  const [rotateMsg, setRotateMsg] = useState("");

  async function handleProvision(e: React.FormEvent) {
    e.preventDefault();
    setAddErr("");
    const err = await onProvisionCamera(draft);
    if (err) {
      setAddErr(err);
      return;
    }
    setDraft({
      name: "",
      zone: "",
      cameraCode: "",
      viewerPassword: "",
      nightVision: true,
      aiDetection: true,
      rtspHint: "rtsp://relay-protected.internal/stream",
    });
    setAddOpen(false);
  }

  async function handleRotate(e: React.FormEvent) {
    e.preventDefault();
    if (!rotateCam) return;
    setRotateMsg("");
    const err = await onRotatePassword(rotateCam.id, newViewerPw);
    if (err) {
      setRotateMsg(err);
      return;
    }
    setNewViewerPw("");
    setRotateCam(null);
  }

  const atLimit = cameras.length >= profile.camera_limit;

  return (
    <section className="stack">
      <div className="page-head">
        <div>
          <p className="eyebrow mono">Package Limit: {cameras.length} / {profile.camera_limit} Cameras ({profile.plan_tier})</p>
          <h1>Camera Fleet &amp; Credentials</h1>
          <p className="muted" style={{ margin: "4px 0 0" }}>
            Provision protected cameras with server-hashed viewer passwords. RTSP endpoints stay off the browser.
          </p>
        </div>
        <button type="button" className="btn btn-primary" disabled={atLimit} onClick={() => { setAddErr(""); setAddOpen(true); }}>
          <Plus size={15} /> {atLimit ? "Plan Limit Reached" : "Add Camera"}
        </button>
      </div>

      {cameras.length === 0 ? (
        <div className="empty-box">No cameras provisioned yet. Click &ldquo;Add Camera&rdquo; to register your first node.</div>
      ) : (
        <div className="grid-2">
          {cameras.map((cam) => (
            <article className="card stack" key={cam.id}>
              <div className="card-head" style={{ marginBottom: 0 }}>
                <div>
                  <span className="pill cyan mono"><Camera size={12} /> {cam.camera_code}</span>
                  <h2 style={{ marginTop: 8 }}>{cam.name}</h2>
                  <span className="muted">{cam.zone} · {cam.resolution}</span>
                </div>
                <select
                  className="select mono"
                  style={{ width: 132 }}
                  aria-label={`Status for ${cam.name}`}
                  value={cam.status}
                  onChange={(e) => { void onUpdateCamera(cam.id, { status: e.target.value as CameraRecord["status"] }); }}
                >
                  <option value="armed">armed</option>
                  <option value="monitoring">monitoring</option>
                  <option value="offline">offline</option>
                </select>
              </div>

              <div className="chips">
                <button
                  type="button"
                  className={`chip${cam.night_vision ? " is-active" : ""}`}
                  onClick={() => { void onUpdateCamera(cam.id, { night_vision: !cam.night_vision }); }}
                >
                  <Moon size={13} /> IR Night Vision: {cam.night_vision ? "ON" : "OFF"}
                </button>
                <button
                  type="button"
                  className={`chip${cam.ai_detection ? " is-active" : ""}`}
                  onClick={() => { void onUpdateCamera(cam.id, { ai_detection: !cam.ai_detection }); }}
                >
                  <ShieldCheck size={13} /> AI Detection: {cam.ai_detection ? "ON" : "OFF"}
                </button>
              </div>

              <div className="chips" style={{ justifyContent: "space-between", paddingTop: 6, borderTop: "1px solid var(--line)" }}>
                <div className="chips">
                  <button type="button" className="btn btn-primary" onClick={() => onOpenViewerForCamera(cam.camera_code)}>
                    <Eye size={14} /> Protected View
                  </button>
                  <button type="button" className="btn" onClick={() => { setRotateMsg(""); setNewViewerPw(""); setRotateCam(cam); }}>
                    <KeyRound size={14} /> Rotate Password
                  </button>
                </div>
                <button
                  type="button"
                  className="btn btn-danger icon-btn"
                  aria-label={`Delete ${cam.name}`}
                  onClick={() => { void onDeleteCamera(cam.id); }}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      <Modal
        open={addOpen}
        title="Provision Protected Camera"
        subtitle="Viewer password is hashed server-side via Postgres bcrypt and never stored in plain text."
        onClose={() => setAddOpen(false)}
      >
        <form className="stack" onSubmit={(e) => { void handleProvision(e); }}>
          {addErr && <div className="banner danger">{addErr}</div>}
          <div className="form-grid">
            <label className="field">Camera name
              <input className="input" required value={draft.name} placeholder="e.g. Back Warehouse" onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
            </label>
            <label className="field">Camera ID / Code
              <input className="input mono" required minLength={3} value={draft.cameraCode} placeholder="CAM-WH-05" onChange={(e) => setDraft({ ...draft, cameraCode: e.target.value.toUpperCase() })} />
            </label>
          </div>
          <label className="field">Zone / Location
            <input className="input" required value={draft.zone} placeholder="e.g. Loading Dock East" onChange={(e) => setDraft({ ...draft, zone: e.target.value })} />
          </label>
          <label className="field">Viewer password (min 6 chars)
            <input className="input" type="password" required minLength={6} value={draft.viewerPassword} placeholder="Required for protected view" onChange={(e) => setDraft({ ...draft, viewerPassword: e.target.value })} />
          </label>
          <label className="field">Internal RTSP relay label (kept server-side)
            <input className="input mono" value={draft.rtspHint} onChange={(e) => setDraft({ ...draft, rtspHint: e.target.value })} />
          </label>
          <div className="modal-actions">
            <button type="button" className="btn" onClick={() => setAddOpen(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={busyAction}>Provision Camera</button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(rotateCam)}
        title={rotateCam ? `Rotate Password — ${rotateCam.camera_code}` : ""}
        subtitle="Re-hashes the protected camera viewer credential in Postgres."
        onClose={() => setRotateCam(null)}
      >
        <form className="stack" onSubmit={(e) => { void handleRotate(e); }}>
          {rotateMsg && <div className="banner danger">{rotateMsg}</div>}
          <label className="field">New viewer password (min 6 chars)
            <input className="input" type="password" required minLength={6} value={newViewerPw} onChange={(e) => setNewViewerPw(e.target.value)} />
          </label>
          <div className="modal-actions">
            <button type="button" className="btn" onClick={() => setRotateCam(null)}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={busyAction}>Update Password</button>
          </div>
        </form>
      </Modal>
    </section>
  );
}
