import cloudflare from "@astrojs/cloudflare";
import tailwind from "@astrojs/tailwind";
import { defineConfig } from "astro/config";

export default defineConfig({
  output: "server",
  site: "https://console.credit.aggregated.besbpo.co.za",
  adapter: cloudflare({ platformProxy: { enabled: true } }),
  integrations: [tailwind({ applyBaseStyles: false })],
  image: { service: { entrypoint: "astro/assets/services/noop" } },
  devToolbar: { enabled: false },
});
