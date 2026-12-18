import { useCallback, useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { profileUpdateSchema, provisionCameraSchema, rotatePasswordSchema } from "../lib/schemas";
import { supabase } from "../lib/supabase";
import { runAiTriage } from "../lib/triage";
import type {
  CameraRecord,
  NightAlert,
  SecurityProfile,
  VerifiedCameraAccess,
  ViewerSession,
} from "../types";

export function useSecurityWorkspace() {
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<SecurityProfile | null>(null);
  const [cameras, setCameras] = useState<CameraRecord[]>([]);
  const [alerts, setAlerts] = useState<NightAlert[]>([]);
  const [viewerSessions, setViewerSessions] = useState<ViewerSession[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [bannerError, setBannerError] = useState("");
  const [realtimeLive, setRealtimeLive] = useState(false);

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
      supabase.from("night_alerts").select("*").order("detected_at", { ascending: false }).limit(80),
      supabase.from("viewer_sessions").select("*").order("created_at", { ascending: false }).limit(20),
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
      if (data.session) void loadWorkspace(data.session);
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

  // Live Supabase Postgres Realtime subscription for incoming night_alerts
  useEffect(() => {
    if (!session) {
      setRealtimeLive(false);
      return;
    }
    const uid = session.user.id;
    const channel = supabase
      .channel(`night-alerts-${uid}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "night_alerts", filter: `owner_id=eq.${uid}` },
        (payload) => {
          if (payload.eventType === "INSERT") {
            const incoming = payload.new as NightAlert;
            setAlerts((prev) => (prev.some((a) => a.id === incoming.id) ? prev : [incoming, ...prev]));
          } else if (payload.eventType === "UPDATE") {
            const updated = payload.new as NightAlert;
            setAlerts((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
          } else if (payload.eventType === "DELETE") {
            const oldRow = payload.old as { id?: string };
            if (oldRow.id) setAlerts((prev) => prev.filter((a) => a.id !== oldRow.id));
          }
        },
      )
      .subscribe((status) => {
        setRealtimeLive(status === "SUBSCRIBED");
      });

    return () => {
      void supabase.removeChannel(channel);
      setRealtimeLive(false);
    };
  }, [session]);

  async function provisionCamera(payload: {
    name: string;
    zone: string;
    cameraCode: string;
    viewerPassword: string;
    nightVision: boolean;
    aiDetection: boolean;
    rtspHint: string;
  }): Promise<string | null> {
    const parsed = provisionCameraSchema.safeParse(payload);
    if (!parsed.success) return parsed.error.issues[0]?.message ?? "Invalid camera input.";

    setBusyAction(true);
    const { data, error } = await supabase.rpc("provision_camera", {
      p_name: parsed.data.name,
      p_zone: parsed.data.zone,
      p_camera_code: parsed.data.cameraCode,
      p_viewer_password: parsed.data.viewerPassword,
      p_night_vision: parsed.data.nightVision,
      p_ai_detection: parsed.data.aiDetection,
      p_rtsp_hint: parsed.data.rtspHint,
    });
    setBusyAction(false);
    if (error) return error.message;
    if (data) setCameras((prev) => [data as CameraRecord, ...prev]);
    return null;
  }

  async function updateCamera(id: string, patch: Partial<CameraRecord>) {
    const { data, error } = await supabase.from("cameras").update(patch).eq("id", id).select("*").single();
    if (error) {
      setBannerError(error.message);
      return;
    }
    if (data) setCameras((prev) => prev.map((c) => (c.id === id ? (data as CameraRecord) : c)));
  }

  async function rotatePassword(cameraId: string, newPassword: string): Promise<string | null> {
    const parsed = rotatePasswordSchema.safeParse({ newPassword });
    if (!parsed.success) return parsed.error.issues[0]?.message ?? "Invalid password.";

    setBusyAction(true);
    const { error } = await supabase.rpc("rotate_camera_password", {
      p_camera_id: cameraId,
      p_new_password: parsed.data.newPassword,
    });
    setBusyAction(false);
    return error ? error.message : null;
  }

  async function deleteCamera(id: string) {
    const { error } = await supabase.from("cameras").delete().eq("id", id);
    if (error) {
      setBannerError(error.message);
      return;
    }
    setCameras((prev) => prev.filter((c) => c.id !== id));
    setAlerts((prev) => prev.filter((a) => a.camera_id !== id));
  }

  async function verifyCameraAccess(cameraCode: string, viewerPassword: string): Promise<VerifiedCameraAccess> {
    const { data, error } = await supabase.rpc("verify_camera_access", {
      p_camera_code: cameraCode,
      p_viewer_password: viewerPassword,
    });
    if (error) return { verified: false, error: error.message };
    const result = data as VerifiedCameraAccess;
    if (result.verified && session) {
      const { data: sessData } = await supabase
        .from("viewer_sessions")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(20);
      setViewerSessions((sessData as ViewerSession[]) ?? []);
    }
    return result;
  }

  async function runScan(input: { cameraId: string; eventType: string; confidence: number; notes: string }) {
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
      const inserted = data as NightAlert;
      setAlerts((prev) => (prev.some((a) => a.id === inserted.id) ? prev : [inserted, ...prev]));
    }
  }

  async function acknowledgeAlert(id: string) {
    const nowIso = new Date().toISOString();
    const { data, error } = await supabase
      .from("night_alerts")
      .update({ acknowledged: true, acknowledged_at: nowIso })
      .eq("id", id)
      .select("*")
      .single();
    if (!error && data) setAlerts((prev) => prev.map((a) => (a.id === id ? (data as NightAlert) : a)));
  }

  async function acknowledgeAllAlerts() {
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

  async function deleteAlert(id: string) {
    const { error } = await supabase.from("night_alerts").delete().eq("id", id);
    if (!error) setAlerts((prev) => prev.filter((a) => a.id !== id));
  }

  async function saveProfile(patch: Partial<SecurityProfile>): Promise<string | null> {
    if (!session || !profile) return "Not signed in.";
    const merged = { ...profile, ...patch };
    const validated = profileUpdateSchema.safeParse({
      full_name: merged.full_name,
      quiet_start: merged.quiet_start,
      quiet_end: merged.quiet_end,
      alert_sensitivity: merged.alert_sensitivity,
      auto_arm_quiet_hours: merged.auto_arm_quiet_hours,
      edge_relay_url: merged.edge_relay_url,
    });
    if (!validated.success) return validated.error.issues[0]?.message ?? "Invalid settings.";

    const { data, error } = await supabase
      .from("security_profiles")
      .update({ ...patch, updated_at: new Date().toISOString() })
      .eq("user_id", session.user.id)
      .select("*")
      .single();
    if (error) {
      setBannerError(error.message);
      return error.message;
    }
    if (data) setProfile(data as SecurityProfile);
    return null;
  }

  async function seedStarter() {
    if (!session) return;
    setBusyAction(true);
    await supabase.rpc("seed_operator_workspace");
    await loadWorkspace(session, false);
    setBusyAction(false);
  }

  async function signOut() {
    await supabase.auth.signOut();
  }

  return {
    session,
    authReady,
    profile,
    cameras,
    alerts,
    viewerSessions,
    loadingData,
    busyAction,
    bannerError,
    realtimeLive,
    loadWorkspace,
    provisionCamera,
    updateCamera,
    rotatePassword,
    deleteCamera,
    verifyCameraAccess,
    runScan,
    acknowledgeAlert,
    acknowledgeAllAlerts,
    deleteAlert,
    saveProfile,
    seedStarter,
    signOut,
  };
}
