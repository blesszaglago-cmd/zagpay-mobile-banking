import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";
export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./frontend", import.meta.url)) },
  },
  esbuild: { jsx: "automatic" },
  test: {
    environment: "jsdom",
    include: ["frontend/tests/**/*.test.tsx"],
    setupFiles: ["frontend/tests/setup.ts"],
    restoreMocks: true,
  },
});
