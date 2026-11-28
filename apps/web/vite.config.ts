import { defineConfig, lazyPlugins } from "vite-plus";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
export default defineConfig({
  plugins: lazyPlugins(() => [react(), tailwindcss()]),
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
