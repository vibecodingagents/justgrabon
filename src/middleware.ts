import { defineMiddleware } from "astro:middleware";

export const onRequest = defineMiddleware(async ({ url, request, locals }, next) => {
  // Unique unpredictable value per response. HTML is never cached.
  locals.cspNonce = crypto.randomUUID().replaceAll("-", "");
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
  res.headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=(), usb=()");
  if (url.protocol === "https:") res.headers.set("Strict-Transport-Security", "max-age=31536000");
  const trackingPage = url.pathname === "/" || url.pathname.startsWith("/products/") || url.pathname === "/cart" || url.pathname === "/thanks";
  // Explicit direct tracking origins only on public shop pages. No remote GTM dependency CDN.
  const analyticsScripts = trackingPage ? " https://www.googletagmanager.com/gtag/js https://connect.facebook.net/en_US/fbevents.js" : "";
  const analyticsConnect = trackingPage ? " https://*.google-analytics.com https://*.analytics.google.com https://www.googletagmanager.com https://www.facebook.com https://connect.facebook.net" : "";
  const analyticsImages = trackingPage ? " https://www.facebook.com https://*.google-analytics.com" : "";
  res.headers.set(
    "Content-Security-Policy",
    [
      "default-src 'self'",
      "script-src 'self' 'nonce-" + locals.cspNonce + "'" + analyticsScripts,
      "script-src-attr 'none'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data:" + analyticsImages,
      "font-src 'self' data:",
      "connect-src 'self'" + analyticsConnect,
      "form-action 'self' https://creem.io https://*.creem.io",
      "frame-ancestors 'none'",
      "frame-src 'none'",
      "base-uri 'self'",
      "object-src 'none'",
    ].join("; "),
  );
  if (!url.pathname.startsWith("/covers/"))
    res.headers.set("Cache-Control", "private, no-store");
  return res;
});
