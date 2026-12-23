import type { ClientRequest } from "node:http";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

const BACKEND = "http://127.0.0.1:8765";

const proxy = {
  target: BACKEND,
  changeOrigin: true,
  configure: (server: {
    on: (event: "proxyReq", cb: (req: ClientRequest) => void) => void;
  }) => {
    server.on("proxyReq", (req) => {
      req.setHeader("Origin", BACKEND);
    });
  },
};

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      "/api": proxy,
      "/media": proxy,
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.{ts,tsx}", "test/**/*.test.ts"],
    coverage: {
      provider: "v8",
      include: ["src/lib/**"],
      exclude: ["src/lib/api-types.ts", "src/**/*.test.ts"],
      thresholds: { statements: 90, branches: 90, functions: 90, lines: 90 },
    },
  },
});
