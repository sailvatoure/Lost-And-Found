export type ServiceErrorCode =
  | "NOT_FOUND"
  | "VALIDATION"
  | "CONFLICT"
  | "UNAVAILABLE"
  | "UNKNOWN";

/**
 * Transport-agnostic error used by the service layer.
 *
 * When a Supabase implementation is added, database and RPC errors should be
 * mapped into this shape so that UI error handling stays identical.
 */
export class ServiceError extends Error {
  readonly code: ServiceErrorCode;
  readonly details?: Record<string, string>;

  constructor(
    code: ServiceErrorCode,
    message: string,
    details?: Record<string, string>,
  ) {
    super(message);
    this.name = "ServiceError";
    this.code = code;
    this.details = details;
  }
}

export function isServiceError(error: unknown): error is ServiceError {
  return error instanceof ServiceError;
}
