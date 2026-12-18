export type NavTab = "dashboard" | "cameras" | "viewer" | "alerts" | "settings";

export type PlanTier = "Launch Guard" | "Night Pro" | "Campus Command";

export type SecurityProfile = {
  user_id: string;
  full_name: string;
  plan_tier: PlanTier;
  camera_limit: number;
  quiet_start: string;
  quiet_end: string;
  alert_sensitivity: "strict" | "balanced" | "low_noise";
  auto_arm_quiet_hours: boolean;
  edge_relay_url: string | null;
  updated_at: string;
};

export type CameraRecord = {
  id: string;
  owner_id: string;
  name: string;
  zone: string;
  camera_code: string;
  stream_mode: string;
  status: "armed" | "monitoring" | "offline";
  night_vision: boolean;
  ai_detection: boolean;
  resolution: string;
  last_heartbeat_at: string;
  created_at: string;
};

export type NightAlert = {
  id: string;
  owner_id: string;
  camera_id: string | null;
  camera_name: string;
  zone: string;
  severity: "critical" | "warning" | "info";
  event_type: string;
  confidence: number;
  summary: string;
  ai_assessment: string;
  acknowledged: boolean;
  acknowledged_at: string | null;
  detected_at: string;
};

export type ViewerSession = {
  id: string;
  owner_id: string;
  camera_id: string;
  token_prefix: string;
  expires_at: string;
  created_at: string;
};

export type VerifiedCameraAccess = {
  verified: boolean;
  error?: string;
  token?: string;
  expires_at?: string;
  rtsp_masked_hint?: string;
  camera?: CameraRecord;
};
