import { defineConfig } from "astro/config";
import react from "@astrojs/react";

const dev = process.argv.includes("dev");

export default defineConfig({
  devToolbar: { enabled: false },
  output: "static",
  site: "https://girg.is",
  integrations: [
    react(),
  ],
  vite: {
    // Keep builds and type checks from replacing dependencies served to an open preview.
    cacheDir: dev ? "node_modules/.vite-dev" : "node_modules/.vite",
    server: { proxy: { "/api/": "http://localhost:8788" } },
    resolve: {
      alias: {
        "@": new URL("./src", import.meta.url).pathname,
      },
    },
  },
});
