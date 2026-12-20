import type { Config, Context } from "@netlify/functions";
import { GoogleGenAI } from "@google/genai";
import { z } from "zod";

const triageInputSchema = z.object({
  cameraName: z.string().trim().min(1).max(100).default("Perimeter Camera"),
  zone: z.string().trim().min(1).max(100).default("Main Zone"),
  eventType: z
    .enum(["perimeter_breach", "person_detected", "vehicle_entry", "loitering", "tamper_check"])
    .default("person_detected"),
  confidence: z.coerce.number().min(0).max(100).default(88),
  quietWindow: z.string().trim().max(40).default("22:00 - 06:00"),
  notes: z.string().trim().max(500).optional(),
});

type TriageResponse = {
  severity: "critical" | "warning" | "info";
  summary: string;
  aiAssessment: string;
  aiPowered: boolean;
};

const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 20;
const rateBuckets = new Map<string, number[]>();

function isRateLimited(clientKey: string): boolean {
  const now = Date.now();
  const recent = (rateBuckets.get(clientKey) ?? []).filter((ts) => now - ts < RATE_WINDOW_MS);
  if (recent.length >= RATE_MAX_REQUESTS) {
    rateBuckets.set(clientKey, recent);
    return true;
  }
  recent.push(now);
  rateBuckets.set(clientKey, recent);
  return false;
}

const SECURITY_HEADERS = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
};

function fallbackTriage(input: z.infer<typeof triageInputSchema>): TriageResponse {
  const conf = Math.min(99, Math.max(55, input.confidence));
  const event = input.eventType;
  const cam = input.cameraName;
  const zone = input.zone;
  const noteSuffix = input.notes ? ` Operator note: "${input.notes}".` : "";

  if (event === "perimeter_breach" || (event === "person_detected" && conf >= 90)) {
    return {
      severity: "critical",
      summary: `High-confidence ${event.replace("_", " ")} detected at ${cam} (${zone}).`,
      aiAssessment: `IR signature (${conf}% confidence) crossed ${zone} boundary during ${input.quietWindow}.${noteSuffix} Verify protected camera feed immediately and trigger perimeter deterrent if unauthorized.`,
      aiPowered: false,
    };
  }
  if (event === "vehicle_entry" || event === "loitering" || conf >= 78) {
    return {
      severity: "warning",
      summary: `${event.replace("_", " ")} activity logged at ${cam} (${zone}).`,
      aiAssessment: `AI Night Vision flagged sustained motion (${conf}% confidence) at ${zone}.${noteSuffix} Cross-check authorized entry schedule or open protected live view.`,
      aiPowered: false,
    };
  }
  return {
    severity: "info",
    summary: `Routine night telemetry check at ${cam} (${zone}).`,
    aiAssessment: `Low-risk signature (${conf}% confidence) inside ${zone}.${noteSuffix} Logged to Postgres audit timeline with no escalation required.`,
    aiPowered: false,
  };
}

export default async (req: Request, context: Context) => {
  const clientIp = context.ip ?? req.headers.get("x-forwarded-for") ?? "unknown";
  if (isRateLimited(clientIp)) {
    return Response.json(
      { error: "Rate limit exceeded. Wait a minute before running another triage scan." },
      { status: 429, headers: SECURITY_HEADERS },
    );
  }

  const rawBody = await req.json().catch(() => null);
  const parsedInput = triageInputSchema.safeParse(rawBody ?? {});
  if (!parsedInput.success) {
    return Response.json(
      { error: parsedInput.error.issues[0]?.message ?? "Invalid triage payload." },
      { status: 400, headers: SECURITY_HEADERS },
    );
  }

  const input = parsedInput.data;
  const fallback = fallbackTriage(input);

  try {
    if (!Netlify.env.get("GEMINI_API_KEY")) {
      return Response.json(fallback, { headers: SECURITY_HEADERS });
    }

    const genAI = new GoogleGenAI({});
    const prompt = [
      "You are the AI Night Security incident triage engine.",
      `Camera: ${input.cameraName}`,
      `Zone: ${input.zone}`,
      `Event: ${input.eventType}`,
      `Confidence: ${input.confidence}%`,
      `Quiet Hours: ${input.quietWindow}`,
      `Context: ${input.notes ?? "Night IR motion trigger"}`,
      'Respond with strict JSON only: {"severity":"critical"|"warning"|"info","summary":"1 concise sentence","aiAssessment":"2 concise sentences with concrete action"}',
    ].join("\n");

    const result = await genAI.models.generateContent({
      model: "gemini-2.5-flash",
      contents: prompt,
    });

    const text = result.text?.trim() ?? "";
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return Response.json(fallback, { headers: SECURITY_HEADERS });
    const parsed = JSON.parse(jsonMatch[0]) as Partial<TriageResponse>;
    if (!parsed.summary || !parsed.aiAssessment) return Response.json(fallback, { headers: SECURITY_HEADERS });

    const severity =
      parsed.severity === "critical" || parsed.severity === "warning" || parsed.severity === "info"
        ? parsed.severity
        : fallback.severity;

    return Response.json(
      {
        severity,
        summary: parsed.summary,
        aiAssessment: parsed.aiAssessment,
        aiPowered: true,
      },
      { headers: SECURITY_HEADERS },
    );
  } catch {
    return Response.json(fallback, { headers: SECURITY_HEADERS });
  }
};

export const config: Config = {
  path: "/api/ai-triage",
  method: "POST",
};
