import type { Config } from "@netlify/functions";
import { GoogleGenAI } from "@google/genai";

type TriageRequest = {
  cameraName?: string;
  zone?: string;
  eventType?: string;
  confidence?: number;
  quietWindow?: string;
  notes?: string;
};

type TriageResponse = {
  severity: "critical" | "warning" | "info";
  summary: string;
  aiAssessment: string;
  aiPowered: boolean;
};

function fallbackTriage(input: TriageRequest): TriageResponse {
  const conf = Math.min(99, Math.max(55, Number(input.confidence ?? 88)));
  const event = input.eventType ?? "person_detected";
  const cam = input.cameraName ?? "Perimeter Camera";
  const zone = input.zone ?? "Main Zone";

  if (event === "perimeter_breach" || (event === "person_detected" && conf >= 90)) {
    return {
      severity: "critical",
      summary: `High-confidence ${event.replace("_", " ")} detected at ${cam} (${zone}).`,
      aiAssessment: `IR signature (${conf}% confidence) crossed ${zone} boundary during ${input.quietWindow ?? "quiet hours"}. Verify protected camera feed immediately and trigger perimeter deterrent if unauthorized.`,
      aiPowered: false,
    };
  }
  if (event === "vehicle_entry" || event === "loitering" || conf >= 78) {
    return {
      severity: "warning",
      summary: `${event.replace("_", " ")} activity logged at ${cam} (${zone}).`,
      aiAssessment: `AI Night Vision flagged sustained motion (${conf}% confidence) at ${zone}. Cross-check authorized entry schedule or open protected live view.`,
      aiPowered: false,
    };
  }
  return {
    severity: "info",
    summary: `Routine night telemetry check at ${cam} (${zone}).`,
    aiAssessment: `Low-risk signature (${conf}% confidence) inside ${zone}. Logged to Postgres audit timeline with no escalation required.`,
    aiPowered: false,
  };
}

export default async (req: Request) => {
  const body = (await req.json().catch(() => ({}))) as TriageRequest;
  const fallback = fallbackTriage(body);

  try {
    if (!Netlify.env.get("GEMINI_API_KEY")) {
      return Response.json(fallback);
    }

    const genAI = new GoogleGenAI({});
    const prompt = [
      "You are the AI Night Security incident triage engine.",
      `Camera: ${body.cameraName ?? "Camera"}`,
      `Zone: ${body.zone ?? "Perimeter"}`,
      `Event: ${body.eventType ?? "person_detected"}`,
      `Confidence: ${body.confidence ?? 88}%`,
      `Quiet Hours: ${body.quietWindow ?? "22:00 - 06:00"}`,
      `Context: ${body.notes ?? "Night IR motion trigger"}`,
      'Respond with strict JSON only: {"severity":"critical"|"warning"|"info","summary":"1 concise sentence","aiAssessment":"2 concise sentences with concrete action"}',
    ].join("\n");

    const result = await genAI.models.generateContent({
      model: "gemini-2.5-flash",
      contents: prompt,
    });

    const text = result.text?.trim() ?? "";
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return Response.json(fallback);
    const parsed = JSON.parse(jsonMatch[0]) as Partial<TriageResponse>;
    if (!parsed.summary || !parsed.aiAssessment) return Response.json(fallback);

    const severity =
      parsed.severity === "critical" || parsed.severity === "warning" || parsed.severity === "info"
        ? parsed.severity
        : fallback.severity;

    return Response.json({
      severity,
      summary: parsed.summary,
      aiAssessment: parsed.aiAssessment,
      aiPowered: true,
    });
  } catch {
    return Response.json(fallback);
  }
};

export const config: Config = {
  path: "/api/ai-triage",
  method: "POST",
};
