import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider } from "@tanstack/react-router";

import { AppProviders } from "@/app/providers";
import { router } from "@/app/router";
import { MockStartupError } from "@/components/mock-startup-error";
import { mocksEnabled } from "@/config/env";

import "@fontsource-variable/inter";
import "./index.css";

async function startMocks() {
  if (!mocksEnabled) return;
  // Dynamic import: with mocks off, MSW and the seed data are never downloaded.
  const { startMockWorker } = await import("@/mocks/browser");
  await startMockWorker();
}

const rootElement = document.getElementById("root");
if (!rootElement) throw new Error("Root element #root not found");

const root = createRoot(rootElement);

async function bootstrap() {
  try {
    // The mock API must be listening before the first request goes out.
    await startMocks();
    root.render(
      <StrictMode>
        <AppProviders>
          <RouterProvider router={router} />
        </AppProviders>
      </StrictMode>,
    );
  } catch (error) {
    root.render(
      <StrictMode>
        <MockStartupError error={error} onRetry={() => void bootstrap()} />
      </StrictMode>,
    );
  }
}

void bootstrap();
