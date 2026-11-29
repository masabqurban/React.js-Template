import { rm } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath, URL } from "node:url";

import babel from "@rolldown/plugin-babel";
import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import react, { reactCompilerPreset } from "@vitejs/plugin-react";
import { defineConfig, loadEnv, type Plugin } from "vite";

function resolveApiOrigin(rawUrl: string | undefined): string {
  if (!rawUrl) return "";
  try {
    return new URL(rawUrl).origin;
  } catch {
    return "";
  }
}

/**
 * Production security headers. Mirrored in nginx.conf.template and vercel.json,
 * and applied to `vite preview` so the e2e suite runs under the real policy.
 * `script-src 'self'` works because index.html has no inline scripts.
 * 'unsafe-inline' styles are needed for Radix positioning and dynamic widths.
 * When VITE_API_URL targets another origin, that origin is added to connect-src.
 */
function createSecurityHeaders(apiOrigin: string) {
  const connectSrc = apiOrigin
    ? `connect-src 'self' ${apiOrigin}`
    : "connect-src 'self'";
  return {
    "Content-Security-Policy": [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob:",
      "font-src 'self'",
      connectSrc,
      "worker-src 'self'",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
    ].join("; "),
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy":
      "camera=(), microphone=(), geolocation=(), browsing-topics=()",
  };
}

/**
 * `public/mockServiceWorker.js` is needed when mocks run in the browser, but
 * should not ship in `dist/` when a production build disables mocks.
 */
function stripMockWorkerPlugin(mocksEnabled: boolean): Plugin | null {
  if (mocksEnabled) return null;
  let outDir = "dist";
  return {
    name: "strip-mock-service-worker",
    apply: "build",
    configResolved(config) {
      outDir = config.build.outDir;
    },
    async closeBundle() {
      await rm(resolve(outDir, "mockServiceWorker.js"), { force: true });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const apiOrigin = resolveApiOrigin(env.VITE_API_URL);
  const mocksEnabled =
    env.VITE_ENABLE_MOCKS !== "false" &&
    (!env.VITE_API_URL || env.VITE_ENABLE_MOCKS === "true");

  return {
    plugins: [
      // Must run before the React plugin: it generates src/routeTree.gen.ts from
      // src/routes/ and splits every route into its own lazily loaded chunk.
      tanstackRouter({ target: "react", autoCodeSplitting: true }),
      react(),
      // React Compiler: automatic memoization, so no hand-written useMemo/useCallback.
      babel({ presets: [reactCompilerPreset()] }),
      tailwindcss(),
      stripMockWorkerPlugin(mocksEnabled),
    ],
    resolve: {
      alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
    },
    server: { port: 5173 },
    preview: { port: 4173, headers: createSecurityHeaders(apiOrigin) },
    build: {
      // Emit source maps for error trackers without embedding sourceMappingURL
      // comments in production bundles, keeping original source private.
      sourcemap: "hidden",
    },
  };
});
