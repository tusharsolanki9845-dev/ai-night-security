import { z } from "zod";

export const provisionCameraSchema = z.object({
  name: z.string().trim().min(2, "Camera name must be at least 2 characters").max(80),
  zone: z.string().trim().min(2, "Zone is required").max(80),
  cameraCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9_-]{3,24}$/, "Camera ID must be 3–24 characters (A-Z, 0-9, -, _)"),
  viewerPassword: z.string().min(6, "Viewer password must be at least 6 characters").max(64),
  nightVision: z.boolean(),
  aiDetection: z.boolean(),
  rtspHint: z.string().trim().max(180),
});

export const cameraAccessSchema = z.object({
  cameraCode: z.string().trim().min(3, "Enter a valid Camera ID").max(24),
  viewerPassword: z.string().min(1, "Enter the camera viewer password").max(64),
});

export const rotatePasswordSchema = z.object({
  newPassword: z.string().min(6, "Viewer password must be at least 6 characters").max(64),
});

export const profileUpdateSchema = z.object({
  full_name: z.string().trim().min(2, "Name must be at least 2 characters").max(80),
  quiet_start: z.string().regex(/^\d{2}:\d{2}$/, "Use HH:MM format"),
  quiet_end: z.string().regex(/^\d{2}:\d{2}$/, "Use HH:MM format"),
  alert_sensitivity: z.enum(["strict", "balanced", "low_noise"]),
  auto_arm_quiet_hours: z.boolean(),
  edge_relay_url: z
    .string()
    .trim()
    .refine((v) => !v || /^https:\/\/.+/i.test(v), "Custom relay must use https://")
    .nullable(),
});
