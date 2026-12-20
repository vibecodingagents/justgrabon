import type { APIRoute } from "astro";
import { cfg } from "../../lib/store";
export const GET: APIRoute = async ({ params }) => {
  const key = params.key ?? "";
  if (!/^[a-f\d-]{36}\.(webp|jpg|png)$/.test(key))
    return new Response(null, { status: 404 });
  const file = await cfg.FILES.get("covers/" + key);
  if (!file) return new Response(null, { status: 404 });
  return new Response(file.body, {
    headers: {
      "Content-Type":
        file.httpMetadata?.contentType || "application/octet-stream",
      "Cache-Control": "public,max-age=31536000,immutable",
    },
  });
};
