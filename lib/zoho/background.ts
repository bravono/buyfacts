import { after } from "next/server";

/**
 * Schedules a background task using Next.js `after()` so serverless/worker
 * responses are not cut off before the Zoho API call finishes.
 * Falls back to fire-and-forget when invoked outside a Next.js request scope
 * (for example, direct route handler invocation in unit tests).
 */
export function runAfterResponse(
  task: () => Promise<unknown>,
  onError?: (err: unknown) => void
): void {
  const execute = async () => {
    try {
      await task();
    } catch (err) {
      if (onError) {
        onError(err);
      } else {
        console.error("[Zoho Background Task Error]:", err);
      }
    }
  };

  try {
    after(execute);
  } catch {
    void execute();
  }
}
