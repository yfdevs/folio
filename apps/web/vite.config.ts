import { defineConfig, lazyPlugins } from "vite-plus";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
export default defineConfig({
  plugins: lazyPlugins(() => [
    react(),
    tailwindcss(),
    {
      name: "resource-favicon",
      transformIndexHtml: {
        order: "pre",
        handler(html, context) {
          if (!context.originalUrl) return html;
          const params = new URL(context.originalUrl, "http://localhost").searchParams;
          const kind =
            params.get("view") === "home" ? "home" : params.get("tool") === "doc" ? "doc" : "sheet";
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
