import { defineConfig, sessionDrivers } from "astro/config";
import cloudflare from "@astrojs/cloudflare";
export default defineConfig({
  site: "https://justgrabon.com",
  output: "server",
  // Store sessions are verified in D1. No Astro session data needs a KV binding.
  session: { driver: sessionDrivers.null() },
  adapter: cloudflare({ inspectorPort: false, imageService: "passthrough", persistState: { path: ".wrangler/state" } }),
  devToolbar: { enabled: false },
});
