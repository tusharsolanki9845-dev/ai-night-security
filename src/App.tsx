import { lazy, Suspense, useEffect, useState } from "react";
import { Bell, Camera, Eye, LayoutDashboard, LogOut, Radio, Settings, Shield } from "lucide-react";
import { AuthView } from "./components/AuthView";
import { SkeletonView } from "./components/SkeletonView";
import { useSecurityWorkspace } from "./hooks/useSecurityWorkspace";
import { supabase } from "./lib/supabase";
import type { NavTab } from "./types";

const DashboardView = lazy(() => import("./components/DashboardView").then((m) => ({ default: m.DashboardView })));
const CamerasView = lazy(() => import("./components/CamerasView").then((m) => ({ default: m.CamerasView })));
const ProtectedViewerView = lazy(() =>
  import("./components/ProtectedViewerView").then((m) => ({ default: m.ProtectedViewerView })),
);
const AlertsView = lazy(() => import("./components/AlertsView").then((m) => ({ default: m.AlertsView })));
const SettingsView = lazy(() => import("./components/SettingsView").then((m) => ({ default: m.SettingsView })));

const NAV_ITEMS: { id: NavTab; label: string; shortcut: string; icon: typeof LayoutDashboard }[] = [
  { id: "dashboard", label: "Command", shortcut: "1", icon: LayoutDashboard },
  { id: "cameras", label: "Cameras", shortcut: "2", icon: Camera },
  { id: "viewer", label: "Protected View", shortcut: "3", icon: Eye },
  { id: "alerts", label: "AI Alerts", shortcut: "4", icon: Bell },
  { id: "settings", label: "Settings", shortcut: "5", icon: Settings },
];

export default function App() {
  const ws = useSecurityWorkspace();
  const [tab, setTab] = useState<NavTab>("dashboard");
  const [viewerInitialCode, setViewerInitialCode] = useState<string | undefined>(undefined);

  // Keyboard shortcuts: 1-5 to switch tabs when focus isn't inside an input/select/textarea
  useEffect(() => {
    if (!ws.session) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      const match = NAV_ITEMS.find((item) => item.shortcut === e.key);
      if (match) setTab(match.id);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [ws.session]);

  if (!ws.authReady) {
    return (
      <div className="loading-screen">
        <span className="brand-shield"><Shield size={22} /></span>
        <span className="mono muted">Initializing AI Night Security...</span>
      </div>
    );
  }

  if (!ws.session) {
    return (
      <AuthView
        onAuthenticated={() => {
          void supabase.auth.getSession().then(({ data }) => {
            if (data.session) void ws.loadWorkspace(data.session);
          });
        }}
      />
    );
  }

  const openAlertsCount = ws.alerts.filter((a) => !a.acknowledged).length;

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
            {NAV_ITEMS.map(({ id, label, shortcut, icon: Icon }) => (
              <button
                key={id}
                type="button"
                className={`nav-item${tab === id ? " is-active" : ""}`}
                aria-current={tab === id ? "page" : undefined}
                onClick={() => setTab(id)}
              >
                <Icon size={17} aria-hidden="true" />
                <span style={{ flex: 1 }}>{label}</span>
                {id === "alerts" && openAlertsCount > 0 ? (
                  <span className="pill danger mono" style={{ padding: "2px 7px", fontSize: 11 }}>
                    {openAlertsCount}
                  </span>
                ) : (
                  <kbd className="kbd mono">{shortcut}</kbd>
                )}
              </button>
            ))}
          </nav>
        </div>

        <div className="sidebar-foot">
          <div className="pill ok mono" style={{ justifyContent: "center" }}>
            <Radio size={12} className={ws.realtimeLive ? "pulse-dot" : undefined} />
            {ws.realtimeLive ? "Realtime Alerts Live" : "Connecting Stream..."}
          </div>
          <div className="muted mono" style={{ fontSize: 11.5, overflow: "hidden", textOverflow: "ellipsis" }}>
            {ws.session.user.email}
          </div>
          <button
            type="button"
            className="btn btn-danger"
            onClick={() => {
              void ws.signOut();
              setTab("dashboard");
            }}
          >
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
            <button
              type="button"
              className="btn icon-btn"
              aria-label="Sign out"
              onClick={() => {
                void ws.signOut();
                setTab("dashboard");
              }}
            >
              <LogOut size={15} />
            </button>
          </div>
        </header>

        <main className="main">
          {ws.bannerError && (
            <div className="banner danger" role="alert" style={{ marginBottom: 16 }}>
              {ws.bannerError}
            </div>
          )}

          {ws.loadingData || !ws.profile ? (
            <SkeletonView />
          ) : (
            <Suspense fallback={<SkeletonView />}>
              {tab === "dashboard" && (
                <DashboardView
                  profile={ws.profile}
                  cameras={ws.cameras}
                  alerts={ws.alerts}
                  viewerSessions={ws.viewerSessions}
                  busyAction={ws.busyAction}
                  onNavigate={setTab}
                  onOpenViewerForCamera={(code) => {
                    setViewerInitialCode(code);
                    setTab("viewer");
                  }}
                  onAcknowledgeAlert={(id) => { void ws.acknowledgeAlert(id); }}
                  onSimulateNightScan={() => {
                    const cam = ws.cameras[0];
                    if (cam) {
                      void ws.runScan({
                        cameraId: cam.id,
                        eventType: "perimeter_breach",
                        confidence: 92,
                        notes: "Automated night perimeter sweep",
                      });
                    }
                  }}
                  onSeedStarter={() => { void ws.seedStarter(); }}
                />
              )}

              {tab === "cameras" && (
                <CamerasView
                  profile={ws.profile}
                  cameras={ws.cameras}
                  busyAction={ws.busyAction}
                  onProvisionCamera={ws.provisionCamera}
                  onUpdateCamera={ws.updateCamera}
                  onRotatePassword={ws.rotatePassword}
                  onDeleteCamera={ws.deleteCamera}
                  onOpenViewerForCamera={(code) => {
                    setViewerInitialCode(code);
                    setTab("viewer");
                  }}
                />
              )}

              {tab === "viewer" && (
                <ProtectedViewerView
                  cameras={ws.cameras}
                  sessions={ws.viewerSessions}
                  initialCameraCode={viewerInitialCode}
                  onVerifyCameraAccess={ws.verifyCameraAccess}
                  onTriggerCameraScan={async (cam) => {
                    await ws.runScan({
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
                  cameras={ws.cameras}
                  alerts={ws.alerts}
                  sessions={ws.viewerSessions}
                  busyAction={ws.busyAction}
                  onRunCustomScan={ws.runScan}
                  onAcknowledge={ws.acknowledgeAlert}
                  onAcknowledgeAll={ws.acknowledgeAllAlerts}
                  onDeleteAlert={ws.deleteAlert}
                />
              )}

              {tab === "settings" && (
                <SettingsView
                  email={ws.session.user.email ?? ""}
                  profile={ws.profile}
                  onSaveProfile={async (patch) => {
                    const err = await ws.saveProfile(patch);
                    if (err) throw new Error(err);
                  }}
                  onSignOut={async () => {
                    await ws.signOut();
                    setTab("dashboard");
                  }}
                />
              )}
            </Suspense>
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
