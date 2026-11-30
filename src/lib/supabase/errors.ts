/**
 * Safe error types and helpers for Supabase.
 *
 * Nothing in this module may include a project URL, API key, JWT, cookie value
 * or request header in a message that can reach a client. Raw Supabase errors
 * are mapped to a small, stable set of codes before they are returned.
 */

export class SupabaseConfigError extends Error {
  readonly code = "SUPABASE_CONFIG";

  constructor(
    message: string,
    readonly variable?: string,
  ) {
    super(message);
    this.name = "SupabaseConfigError";
  }
}

export interface SafeSupabaseError {
  code: string;
  message: string;
}

interface ErrorShape {
  code?: unknown;
  message?: unknown;
  hint?: unknown;
}

const FRIENDLY_MESSAGES: Record<string, string> = {
  "42501": "Akses ditolak oleh Row Level Security atau grant tabel.",
  "42P01": "Tabel tidak ditemukan. Pastikan migrasi database sudah diterapkan.",
  "42703": "Kolom tidak ditemukan. Skema database tidak cocok dengan aplikasi.",
  "23505": "Data duplikat ditolak oleh database.",
  PGRST301: "Sesi atau kunci API tidak valid.",
  PGRST116: "Data tidak ditemukan.",
};

function asErrorShape(error: unknown): ErrorShape | null {
  if (typeof error !== "object" || error === null) return null;
  return error as ErrorShape;
}

/**
 * Converts an unknown Supabase/PostgREST error into a message that is safe to
 * return from a route handler. The raw error is never echoed back.
 */
export function toSafeSupabaseError(error: unknown): SafeSupabaseError {
  if (error instanceof SupabaseConfigError) {
    return { code: "NOT_CONFIGURED", message: error.message };
  }

  const shape = asErrorShape(error);
  const code = typeof shape?.code === "string" ? shape.code : null;

  if (code) {
    return {
      code,
      message:
        FRIENDLY_MESSAGES[code] ??
        "Permintaan Supabase ditolak. Periksa log server.",
    };
  }

  return {
    code: "UNKNOWN",
    message: "Koneksi Supabase gagal. Periksa konfigurasi server.",
  };
}

/**
 * Server-side logging with structured fields only. Do not pass headers,
 * cookies, tokens or environment values to this function.
 */
export function logSupabaseError(context: string, error: unknown): void {
  const shape = asErrorShape(error);

  console.error(`[supabase] ${context}`, {
    code: typeof shape?.code === "string" ? shape.code : undefined,
    message:
      typeof shape?.message === "string"
        ? shape.message
        : error instanceof Error
          ? error.message
          : "unknown error",
    hint: typeof shape?.hint === "string" ? shape.hint : undefined,
  });
}
