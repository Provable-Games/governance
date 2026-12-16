import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { nodePolyfills } from "vite-plugin-node-polyfills";
import mkcert from "vite-plugin-mkcert";
import path from "path";

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    nodePolyfills({
      exclude: ["fs"],
      globals: {
        Buffer: true,
        global: true,
        process: true,
      },
      protocolImports: true,
    }),
    mkcert(), // Add mkcert for HTTPS development
  ],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  optimizeDeps: {
    include: ["starknet"],
    esbuildOptions: {
      define: {
        global: "globalThis",
      },
    },
  },
  define: {
    global: "globalThis",
  },
  build: {
    rollupOptions: {
      output: {
        // Long-lived vendor chunks: an app-only deploy keeps these cached.
        // Each group takes its whole dependency subtree so chunks do not
        // import each other in a cycle.
        manualChunks(id) {
          // Top-level packages only. A copy nested under another package
          // (Controller's starknet 8, viem's @noble) stays with that package,
          // so the Game Account's lazy wallet code isn't pulled into these
          // first-load chunks.
          if (id.split("node_modules/").length !== 2) return undefined;
          if (/node_modules\/(react|react-dom|scheduler|react-router|react-router-dom)\//.test(id)) {
            return "react";
          }
          if (
            /node_modules\/(starknet|@starknet-io|@noble|@scure|pako|lossless-json|ts-mixer|abi-wan-kanabi|vite-plugin-node-polyfills|buffer|base64-js|ieee754|process)\//.test(
              id,
            )
          ) {
            return "starknet";
          }
          return undefined;
        },
      },
    },
  },
});
