import type { Config, Context } from "@netlify/functions";

export default async (_req: Request, context: Context) => {
  return Response.json({
    ok: true,
    service: "ai-night-security",
    backend: "Supabase Postgres + Auth + RLS + Netlify Functions",
    region: context.server?.region ?? "netlify-edge",
    timestamp: new Date().toISOString(),
  });
};

export const config: Config = {
  path: "/api/health",
  method: "GET",
};
