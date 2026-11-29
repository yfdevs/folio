import { defineConfig, lazyPlugins } from "vite-plus";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath } from "node:url";
export default defineConfig({
  resolve: {
    alias: {
      "@folio/client": fileURLToPath(
        new URL("../../packages/client/src/index.ts", import.meta.url),
      ),
    },
  },
  plugins: lazyPlugins(() => [
    react(),
    tailwindcss(),
    {
      name: "resource-favicon",
      transformIndexHtml: {
        order: "pre",
        handler(html, context) {
          if (!context.originalUrl) return html;
          const url = new URL(context.originalUrl, "http://localhost");
          const kind = url.pathname.startsWith("/docs/")
            ? "doc"
            : url.pathname.startsWith("/sheets/")
              ? "sheet"
              : url.searchParams.get("view") === "home"
                ? "home"
                : url.searchParams.get("tool") === "doc"
                  ? "doc"
                  : url.searchParams.has("room")
                    ? "sheet"
                    : "home";
          return html.replace(
            'href="/favicon.png"',
            `href="${kind === "home" ? "/favicon.png" : `/favicon-${kind}.png`}"`,
          );
        },
      },
    },
  ]),
  server: {
    port: 5173,
    strictPort: true,
    proxy: {
      "/sync": { target: "ws://127.0.0.1:3001", ws: true },
      "/api": { target: "http://127.0.0.1:3001", ws: true },
    },
  },
  run: {
    tasks: {
      build: {
        command: "vp build",
        dependsOn: ["typecheck", { task: "build", from: "dependencies" }],
      },
    },
  },
});
