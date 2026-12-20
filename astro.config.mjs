import { defineConfig } from "astro/config";
import cloudflare from "@astrojs/cloudflare";
export default defineConfig({
  site: "https://justgrabon.com",
  output: "server",
  adapter: cloudflare({ inspectorPort: false, imageService: "passthrough" }),
  devToolbar: { enabled: false },
});
