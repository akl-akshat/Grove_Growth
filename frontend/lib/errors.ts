/**
 * lib/errors.ts
 *
 * Global error normalizer.
 * Converts any error shape into a consistent AppError.
 */

import type { AppError } from "@/types/api";

export function normalizeError(err: unknown): AppError {
  // Supabase PostgrestError
  if (
    err &&
    typeof err === "object" &&
    "message" in err &&
    "code" in err
  ) {
    const e = err as { message: string; code: string; details?: string };
    return {
      message: e.details || e.message || "Unknown database error",
      code: e.code,
    };
  }

  // Standard Error
  if (err instanceof Error) {
    return { message: err.message };
  }

  // String
  if (typeof err === "string") {
    return { message: err };
  }

  return { message: "An unexpected error occurred" };
}

/**
 * Throw-safe wrapper for async calls.
 * Returns [data, null] on success, [null, AppError] on failure.
 */
export async function trySafe<T>(
  fn: () => Promise<T>
): Promise<[T, null] | [null, AppError]> {
  try {
    const data = await fn();
    return [data, null];
  } catch (err) {
    return [null, normalizeError(err)];
  }
}
