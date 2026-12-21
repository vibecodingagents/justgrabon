import type { APIRoute } from "astro";
import { env } from "cloudflare:workers";
import { query } from "../../lib/store";

// Exercise the storefront schema without returning customer or order data.
export const GET: APIRoute = async () => {
  const ready = await query(
    "SELECT id FROM copy WHERE id=1 AND EXISTS (SELECT 1 FROM sqlite_master WHERE type='view' AND name='purchased_items')",
  ).first();
  if (!ready) return new Response(null, { status: 503 });
  return Response.json(
    {
      revision: (env as { RELEASE_SHA?: string }).RELEASE_SHA ?? "local",
    },
    { headers: { "Cache-Control": "no-store" } },
  );
};
