import type { Config, Context } from "@netlify/functions";

const SECURITY_HEADERS = {
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
};

export default async (_req: Request, context: Context) => {
  return Response.json(
    {
      ok: true,
      service: "ai-night-security",
      backend: "Supabase Postgres + Auth + RLS",
      region: context.server?.region ?? "edge",
      timestamp: new Date().toISOString(),
    },
    { headers: SECURITY_HEADERS },
  );
};

export const config: Config = {
  path: "/api/health",
  method: "GET",
};
