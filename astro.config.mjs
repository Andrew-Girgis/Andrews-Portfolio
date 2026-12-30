import { defineConfig } from "astro/config";
import react from "@astrojs/react";
import { fileURLToPath } from "node:url";

const dev = process.argv.includes("dev");

export default defineConfig({
  devToolbar: { enabled: false },
  output: "static",
  site: "https://girg.is",
  server: { allowedHosts: [".ts.net"] },
  integrations: [
    react(),
    // client:afterload: hydrate after the load event (src/lib/client-afterload.ts).
    {
      name: "client-afterload",
      hooks: {
        "astro:config:setup": ({ addClientDirective }) => {
          addClientDirective({
            name: "afterload",
            entrypoint: fileURLToPath(new URL("./src/lib/client-afterload.ts", import.meta.url)),
          });
        },
      },
    },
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
