import type { Config, Context } from "@netlify/functions";

export default async (_req: Request, context: Context) => {
  return Response.json({
    ok: true,
    service: "ai-night-security",
    backend: "Supabase Postgres + Auth + RLS",
    region: context.server?.region ?? "edge",
    timestamp: new Date().toISOString(),
  });
};

export const config: Config = {
  path: "/api/health",
  method: "GET",
};
