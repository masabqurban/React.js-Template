import { Button } from "@/components/ui/button";

/** Shown when MSW fails to register in development or mock-enabled builds. */
export function MockStartupError({
  error,
  onRetry,
}: {
  error: unknown;
  onRetry: () => void;
}) {
  const detail =
    error instanceof Error
      ? error.message
      : "Failed to register the mock service worker.";

  return (
    <main
      role="alert"
      className="flex min-h-svh flex-col items-center justify-center gap-4 p-6 text-center"
    >
      <h1 className="text-xl font-semibold">Unable to start application</h1>
      <p className="max-w-md text-sm text-muted-foreground">
        The mock API service worker could not be registered. Service workers
        require a secure context (HTTPS or localhost) and cannot run when
        blocked by browser privacy settings.
      </p>
      <p className="max-w-md font-mono text-xs text-muted-foreground">
        {detail}
      </p>
      <Button type="button" onClick={onRetry}>
        Try again
      </Button>
    </main>
  );
}
