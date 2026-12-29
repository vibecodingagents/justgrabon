import { defineMiddleware } from "astro:middleware";
export const onRequest = defineMiddleware(async ({ url, request }, next) => {
  if (
    request.method === "POST" &&
    url.pathname !== "/api/webhook" &&
    url.pathname !== "/api/creem-live" &&
    request.headers.get("origin") !== url.origin
  )
    return new Response("Invalid origin", { status: 403 });
  const res = await next();
  res.headers.set("X-Content-Type-Options", "nosniff");
  res.headers.set("Referrer-Policy", "same-origin");
  res.headers.set(
    "Content-Security-Policy",
    "frame-ancestors 'none'; base-uri 'self'; object-src 'none'",
  );
  if (!url.pathname.startsWith("/covers/"))
    res.headers.set("Cache-Control", "private, no-store");
  return res;
});
