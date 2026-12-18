import { useCallback, useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { Bell, Camera, Eye, LayoutDashboard, LogOut, Settings, Shield } from "lucide-react";
import { AlertsView } from "./components/AlertsView";
import { AuthView } from "./components/AuthView";
import { CamerasView } from "./components/CamerasView";
import { DashboardView } from "./components/DashboardView";
import { ProtectedViewerView } from "./components/ProtectedViewerView";
import { SettingsView } from "./components/SettingsView";
import { supabase } from "./lib/supabase";
import { runAiTriage } from "./lib/triage";
import type {
  CameraRecord,
  NavTab,
  NightAlert,
  SecurityProfile,
  VerifiedCameraAccess,
  ViewerSession,
} from "./types";

const NAV_ITEMS: { id: NavTab; label: string; icon: typeof LayoutDashboard }[] = [
  { id: "dashboard", label: "Command", icon: LayoutDashboard },
  { id: "cameras", label: "Cameras", icon: Camera },
  { id: "viewer", label: "Protected View", icon: Eye },
  { id: "alerts", label: "AI Alerts", icon: Bell },
  { id: "settings", label: "Settings", icon: Settings },
];

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [tab, setTab] = useState<NavTab>("dashboard");
  const [viewerInitialCode, setViewerInitialCode] = useState<string | undefined>(undefined);

  const [profile, setProfile] = useState<SecurityProfile | null>(null);
  const [cameras, setCameras] = useState<CameraRecord[]>([]);
  const [alerts, setAlerts] = useState<NightAlert[]>([]);
  const [viewerSessions, setViewerSessions] = useState<ViewerSession[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [bannerError, setBannerError] = useState("");

  const loadWorkspace = useCallback(async (activeSession: Session, autoSeedIfEmpty = true) => {
    setLoadingData(true);
    setBannerError("");
    const uid = activeSession.user.id;

    let { data: profData, error: profErr } = await supabase
      .from("security_profiles")
      .select("*")
      .eq("user_id", uid)
      .maybeSingle();

    if (profErr) {
      setBannerError(profErr.message);
      setLoadingData(false);
      return;
    }

    if (!profData) {
      const { data: createdProf } = await supabase
        .from("security_profiles")
        .upsert({
          user_id: uid,
          full_name:
            (activeSession.user.user_metadata?.full_name as string | undefined) ??
            activeSession.user.email?.split("@")[0] ??
            "Operator",
        })
        .select("*")
        .single();
      profData = createdProf;
    }

    let { data: camData } = await supabase
      .from("cameras")
      .select("*")
      .order("created_at", { ascending: false });

    if (autoSeedIfEmpty && (!camData || camData.length === 0)) {
      const seedFlagKey = `ans.seeded.${uid}`;
      if (!localStorage.getItem(seedFlagKey)) {
        await supabase.rpc("seed_operator_workspace");
        localStorage.setItem(seedFlagKey, "1");
        const refreshed = await supabase.from("cameras").select("*").order("created_at", { ascending: false });
        camData = refreshed.data ?? [];
      }
    }

    const [{ data: alertData }, { data: sessData }] = await Promise.all([
      supabase.from("night_alerts").select("*").order("detected_at", { ascending: false }).limit(60),
      supabase.from("viewer_sessions").select("*").order("created_at", { ascending: false }).limit(15),
    ]);

    setProfile((profData as SecurityProfile) ?? null);
    setCameras((camData as CameraRecord[]) ?? []);
    setAlerts((alertData as NightAlert[]) ?? []);
    setViewerSessions((sessData as ViewerSession[]) ?? []);
    setLoadingData(false);
  }, []);

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setAuthReady(true);
      if (data.session) {
        void loadWorkspace(data.session);
      }
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setAuthReady(true);
      if (nextSession) {
        void loadWorkspace(nextSession);
      } else {
        setProfile(null);
        setCameras([]);
        setAlerts([]);
        setViewerSessions([]);
      }
    });

    return () => {
      listener.subscription.unsubscribe();
    };
  }, [loadWorkspace]);

  async function handleProvisionCamera(payload: {
    name: string;
    zone: string;
    cameraCode: string;
    viewerPassword: string;
    nightVision: boolean;
    aiDetection: boolean;
    rtspHint: string;
  }): Promise<string | null> {
    setBusyAction(true);
    const { data, error } = await supabase.rpc("provision_camera", {
      p_name: payload.name,
      p_zone: payload.zone,
      p_camera_code: payload.cameraCode,
      p_viewer_password: payload.viewerPassword,
      p_night_vision: payload.nightVision,
      p_ai_detection: payload.aiDetection,
      p_rtsp_hint: payload.rtspHint,
    });
    setBusyAction(false);
    if (error) return error.message;
    if (data) setCameras((prev) => [data as CameraRecord, ...prev]);
    return null;
  }

  async function handleUpdateCamera(id: string, patch: Partial<CameraRecord>) {
    const { data, error } = await supabase
      .from("cameras")
      .update(patch)
      .eq("id", id)
      .select("*")
      .single();
    if (error) {
      setBannerError(error.message);
      return;
    }
    if (data) {
      setCameras((prev) => prev.map((c) => (c.id === id ? (data as CameraRecord) : c)));
    }
  }

  async function handleRotatePassword(cameraId: string, newPassword: string): Promise<string | null> {
    setBusyAction(true);
    const { error } = await supabase.rpc("rotate_camera_password", {
      p_camera_id: cameraId,
      p_new_password: newPassword,
    });
    setBusyAction(false);
    return error ? error.message : null;
  }

  async function handleDeleteCamera(id: string) {
    const { error } = await supabase.from("cameras").delete().eq("id", id);
    if (error) {
      setBannerError(error.message);
      return;
    }
    setCameras((prev) => prev.filter((c) => c.id !== id));
    setAlerts((prev) => prev.filter((a) => a.camera_id !== id));
  }

  async function handleVerifyCameraAccess(cameraCode: string, viewerPassword: string): Promise<VerifiedCameraAccess> {
    const { data, error } = await supabase.rpc("verify_camera_access", {
      p_camera_code: cameraCode,
      p_viewer_password: viewerPassword,
    });
    if (error) {
      return { verified: false, error: error.message };
    }
    const result = data as VerifiedCameraAccess;
    if (result.verified && session) {
      const { data: sessData } = await supabase
        .from("viewer_sessions")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(15);
      setViewerSessions((sessData as ViewerSession[]) ?? []);
    }
    return result;
  }

  async function handleRunScan(input: { cameraId: string; eventType: string; confidence: number; notes: string }) {
    if (!session || !profile) return;
    const cam = cameras.find((c) => c.id === input.cameraId) ?? cameras[0];
    if (!cam) return;

    setBusyAction(true);
    const triage = await runAiTriage({
      cameraName: cam.name,
      zone: cam.zone,
      eventType: input.eventType,
      confidence: input.confidence,
      quietWindow: `${profile.quiet_start} - ${profile.quiet_end}`,
      notes: input.notes,
    });

    const { data, error } = await supabase
      .from("night_alerts")
      .insert({
        owner_id: session.user.id,
        camera_id: cam.id,
        camera_name: cam.name,
        zone: cam.zone,
        severity: triage.severity,
        event_type: input.eventType,
        confidence: input.confidence,
        summary: triage.summary,
        ai_assessment: triage.aiAssessment,
        acknowledged: false,
      })
      .select("*")
      .single();

    setBusyAction(false);
    if (error) {
      setBannerError(error.message);
      return;
    }
    if (data) {
      setAlerts((prev) => [data as NightAlert, ...prev]);
    }
  }

  async function handleAcknowledge(id: string) {
    const nowIso = new Date().toISOString();
    const { data, error } = await supabase
      .from("night_alerts")
      .update({ acknowledged: true, acknowledged_at: nowIso })
      .eq("id", id)
      .select("*")
      .single();
    if (!error && data) {
      setAlerts((prev) => prev.map((a) => (a.id === id ? (data as NightAlert) : a)));
    }
  }

  async function handleAcknowledgeAll() {
    if (!session) return;
    const nowIso = new Date().toISOString();
    const { error } = await supabase
      .from("night_alerts")
      .update({ acknowledged: true, acknowledged_at: nowIso })
      .eq("owner_id", session.user.id)
      .eq("acknowledged", false);
    if (!error) {
      setAlerts((prev) => prev.map((a) => ({ ...a, acknowledged: true, acknowledged_at: a.acknowledged_at ?? nowIso })));
    }
  }

  async function handleDeleteAlert(id: string) {
    const { error } = await supabase.from("night_alerts").delete().eq("id", id);
    if (!error) {
      setAlerts((prev) => prev.filter((a) => a.id !== id));
    }
  }

  async function handleSaveProfile(patch: Partial<SecurityProfile>) {
    if (!session) return;
    const { data, error } = await supabase
      .from("security_profiles")
      .update({ ...patch, updated_at: new Date().toISOString() })
      .eq("user_id", session.user.id)
      .select("*")
      .single();
    if (error) {
      setBannerError(error.message);
      return;
    }
    if (data) setProfile(data as SecurityProfile);
  }

  async function handleSignOut() {
    await supabase.auth.signOut();
    setTab("dashboard");
  }

  if (!authReady) {
    return (
      <div className="loading-screen">
        <span className="brand-shield"><Shield size={22} /></span>
        <span className="mono muted">Initializing AI Night Security...</span>
      </div>
    );
  }

  if (!session) {
    return (
      <AuthView
        onAuthenticated={() => {
          void supabase.auth.getSession().then(({ data }) => {
            if (data.session) void loadWorkspace(data.session);
          });
        }}
      />
    );
  }

  const openAlertsCount = alerts.filter((a) => !a.acknowledged).length;

  return (
    <div className="shell">
      <aside className="sidebar" aria-label="Primary navigation">
        <div>
          <div className="brand" style={{ padding: "4px 6px 20px" }}>
            <span className="brand-shield"><Shield size={19} /></span>
            <div>
              <span className="brand-wordmark mono">AI Night Security</span>
              <span className="muted" style={{ fontSize: 11, display: "block" }}>Quiet Hours Command</span>
            </div>
          </div>

          <nav className="nav-list">
            {NAV_ITEMS.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                className={`nav-item${tab === id ? " is-active" : ""}`}
                aria-current={tab === id ? "page" : undefined}
                onClick={() => setTab(id)}
              >
                <Icon size={17} aria-hidden="true" />
                <span style={{ flex: 1 }}>{label}</span>
                {id === "alerts" && openAlertsCount > 0 && (
                  <span className="pill danger mono" style={{ padding: "2px 7px", fontSize: 11 }}>
                    {openAlertsCount}
                  </span>
                )}
              </button>
            ))}
          </nav>
        </div>

        <div className="sidebar-foot">
          <div className="muted mono" style={{ fontSize: 11.5, overflow: "hidden", textOverflow: "ellipsis" }}>
            {session.user.email}
          </div>
          <button type="button" className="btn btn-danger" onClick={() => { void handleSignOut(); }}>
            <LogOut size={15} /> Sign Out
          </button>
        </div>
      </aside>

      <div className="content-col">
        <header className="mobile-bar">
          <div className="brand">
            <span className="brand-shield"><Shield size={17} /></span>
            <span className="brand-wordmark mono">AI Night Security</span>
          </div>
          <div className="chips" style={{ gap: 8 }}>
            {openAlertsCount > 0 && <span className="pill danger mono">{openAlertsCount} open</span>}
            <button type="button" className="btn icon-btn" aria-label="Settings" onClick={() => setTab("settings")}>
              <Settings size={15} />
            </button>
            <button type="button" className="btn icon-btn" aria-label="Sign out" onClick={() => { void handleSignOut(); }}>
              <LogOut size={15} />
            </button>
          </div>
        </header>

        <main className="main">
          {bannerError && (
            <div className="banner danger" role="alert" style={{ marginBottom: 16 }}>
              {bannerError}
            </div>
          )}

          {loadingData || !profile ? (
            <div className="empty-box mono">Syncing encrypted Postgres workspace...</div>
          ) : (
            <>
              {tab === "dashboard" && (
                <DashboardView
                  profile={profile}
                  cameras={cameras}
                  alerts={alerts}
                  busyAction={busyAction}
                  onNavigate={setTab}
                  onOpenViewerForCamera={(code) => {
                    setViewerInitialCode(code);
                    setTab("viewer");
                  }}
                  onAcknowledgeAlert={(id) => { void handleAcknowledge(id); }}
                  onSimulateNightScan={() => {
                    const cam = cameras[0];
                    if (cam) {
                      void handleRunScan({
                        cameraId: cam.id,
                        eventType: "perimeter_breach",
                        confidence: 92,
                        notes: "Automated night perimeter sweep",
                      });
                    }
                  }}
                  onSeedStarter={() => {
                    void (async () => {
                      setBusyAction(true);
                      await supabase.rpc("seed_operator_workspace");
                      await loadWorkspace(session, false);
                      setBusyAction(false);
                    })();
                  }}
                />
              )}

              {tab === "cameras" && (
                <CamerasView
                  profile={profile}
                  cameras={cameras}
                  busyAction={busyAction}
                  onProvisionCamera={handleProvisionCamera}
                  onUpdateCamera={handleUpdateCamera}
                  onRotatePassword={handleRotatePassword}
                  onDeleteCamera={handleDeleteCamera}
                  onOpenViewerForCamera={(code) => {
                    setViewerInitialCode(code);
                    setTab("viewer");
                  }}
                />
              )}

              {tab === "viewer" && (
                <ProtectedViewerView
                  cameras={cameras}
                  sessions={viewerSessions}
                  initialCameraCode={viewerInitialCode}
                  onVerifyCameraAccess={handleVerifyCameraAccess}
                  onTriggerCameraScan={async (cam) => {
                    await handleRunScan({
                      cameraId: cam.id,
                      eventType: "person_detected",
                      confidence: 93,
                      notes: "Manual scan from Protected Camera Viewer",
                    });
                    setTab("alerts");
                  }}
                />
              )}

              {tab === "alerts" && (
                <AlertsView
                  cameras={cameras}
                  alerts={alerts}
                  busyAction={busyAction}
                  onRunCustomScan={handleRunScan}
                  onAcknowledge={handleAcknowledge}
                  onAcknowledgeAll={handleAcknowledgeAll}
                  onDeleteAlert={handleDeleteAlert}
                />
              )}

              {tab === "settings" && (
                <SettingsView
                  email={session.user.email ?? ""}
                  profile={profile}
                  onSaveProfile={handleSaveProfile}
                  onSignOut={handleSignOut}
                />
              )}
            </>
          )}
        </main>
      </div>

      <nav className="bottom-nav" aria-label="Mobile navigation">
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            className={tab === id ? "is-active" : undefined}
            aria-current={tab === id ? "page" : undefined}
            onClick={() => setTab(id)}
          >
            <span className="bottom-nav-icon"><Icon size={18} aria-hidden="true" /></span>
            <span>{label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}
