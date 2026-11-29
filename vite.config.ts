/// <reference types="vitest/config" />
import { defineConfig } from "vite";

export default defineConfig(({ mode }) => ({
  base: mode === "production" ? "/2jolab-run/" : "/",
  server: {
    host: true,
    port: 5173,
    allowedHosts: ['.trycloudflare.com'],
  },
  test: {
    globals: true,
    environment: "node",
  },
}));
