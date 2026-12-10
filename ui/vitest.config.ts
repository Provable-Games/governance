import { defineConfig } from "vitest/config";
import path from "path";

// Unit tests only: the app's Vite config adds mkcert and Node polyfills, which tests don't need.
export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  test: {
    include: ["src/**/*.test.ts"],
    environment: "node",
  },
});
