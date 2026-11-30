export const STORAGE_ERROR_CODES = [
  "CONFIG",
  "INVALID_FILE",
  "UPLOAD_FAILED",
  "METADATA_FAILED",
  "SIGN_FAILED",
  "DELETE_FAILED",
  "NOT_FOUND",
  "NOT_PUBLIC",
  "UNAUTHORIZED",
  "RECONCILE_FAILED",
] as const;

export type StorageErrorCode = (typeof STORAGE_ERROR_CODES)[number];

/**
 * Server-side storage failure. Messages are safe to log; they never include the
 * Supabase secret key or a complete signed URL.
 */
export class StorageError extends Error {
  readonly code: StorageErrorCode;
  readonly cause?: unknown;
  readonly details?: Record<string, string | number | boolean | null>;

  constructor(
    code: StorageErrorCode,
    message: string,
    options: {
      cause?: unknown;
      details?: Record<string, string | number | boolean | null>;
    } = {},
  ) {
    super(message);
    this.name = "StorageError";
    this.code = code;
    this.cause = options.cause;
    this.details = options.details;
  }
}

export function isStorageError(error: unknown): error is StorageError {
  return error instanceof StorageError;
}
