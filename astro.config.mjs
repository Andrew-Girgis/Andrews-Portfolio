import { defineConfig } from "astro/config";
import react from "@astrojs/react";
import tailwind from "@astrojs/tailwind";
import netlify from "@astrojs/netlify";

const dev = process.argv.includes("dev");

export default defineConfig({
  devToolbar: { enabled: false },
  output: "static",
  site: "https://girg.is",
  integrations: [
    react(),
    tailwind({
      applyBaseStyles: false,
    }),
  ],
  // Local Astro uses the Sierra Worker directly, without Netlify edge emulation.
  adapter: dev ? undefined : netlify(),
  vite: {
    // Keep builds and type checks from replacing dependencies served to an open preview.
    cacheDir: dev ? "node_modules/.vite-dev" : "node_modules/.vite",
    server: { proxy: { "/api/": "http://localhost:8788" } },
    resolve: {
      alias: {
        "@": new URL("./src", import.meta.url).pathname,
      },
    },
    build: {
      rollupOptions: {
        external: [/ASCII Scene/],
      },
    },
  },
});
