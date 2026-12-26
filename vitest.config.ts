import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  test: {
    exclude: ["node_modules/**", ".next/**", "tests/e2e/**", "tests/a11y/**"],
  },
});
