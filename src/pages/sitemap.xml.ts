import type { APIRoute } from "astro";
import { cfg, list } from "../lib/store";
export const GET: APIRoute = async () =>
  new Response(
    '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
      [
        "/",
        ...(await list())
          .filter((p) => !p.is_sample)
          .map((p) => "/products/" + p.slug),
      ]
        .map((s) => "<url><loc>" + cfg.SITE_URL + s + "</loc></url>")
        .join("") +
      "</urlset>",
    { headers: { "Content-Type": "application/xml" } },
  );
