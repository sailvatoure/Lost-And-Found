import { SupabaseConfigError } from "@/lib/supabase/errors";

/** Public Supabase environment variable names used by this project. */
export const SUPABASE_PUBLIC_ENV = {
  url: "NEXT_PUBLIC_SUPABASE_URL",
  publishableKey: "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
} as const;

export interface SupabasePublicConfig {
  url: string;
  publishableKey: string;
}

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1"]);

/**
 * Next.js only inlines direct `process.env.NEXT_PUBLIC_*` member access into the
 * browser bundle. Keep these reads literal; do not replace them with
 * `process.env[name]`, which works on the server but is undefined in the browser.
 */
function readUrl(): string | null {
  const value = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  return value ? value : null;
}

function readPublishableKey(): string | null {
  const value = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
  return value ? value : null;
}

function validateUrl(raw: string): string {
  let parsed: URL;

  try {
    parsed = new URL(raw);
  } catch {
    throw new SupabaseConfigError(
      "NEXT_PUBLIC_SUPABASE_URL bukan URL yang valid.",
      SUPABASE_PUBLIC_ENV.url,
    );
  }

  const isLocalHttp =
    parsed.protocol === "http:" && LOCAL_HOSTS.has(parsed.hostname);

  if (parsed.protocol !== "https:" && !isLocalHttp) {
    throw new SupabaseConfigError(
      "NEXT_PUBLIC_SUPABASE_URL harus memakai HTTPS (HTTP hanya untuk localhost).",
      SUPABASE_PUBLIC_ENV.url,
    );
  }

  if (parsed.username || parsed.password) {
    throw new SupabaseConfigError(
      "NEXT_PUBLIC_SUPABASE_URL tidak boleh memuat kredensial.",
      SUPABASE_PUBLIC_ENV.url,
    );
  }

  if (parsed.search || parsed.hash || (parsed.pathname !== "/" && parsed.pathname !== "")) {
    throw new SupabaseConfigError(
      "NEXT_PUBLIC_SUPABASE_URL harus berupa origin proyek tanpa path, query, atau hash.",
      SUPABASE_PUBLIC_ENV.url,
    );
  }

  return raw.replace(/\/+$/, "");
}

function validateKey(raw: string): string {
  if (raw.startsWith("sb_secret_")) {
    throw new SupabaseConfigError(
      "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY berisi secret key. Gunakan publishable key; secret key hanya untuk server.",
      SUPABASE_PUBLIC_ENV.publishableKey,
    );
  }

  if (/\s/.test(raw)) {
    throw new SupabaseConfigError(
      "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY mengandung spasi atau baris baru.",
      SUPABASE_PUBLIC_ENV.publishableKey,
    );
  }

  if (raw.length < 20) {
    throw new SupabaseConfigError(
      "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY terlalu pendek.",
      SUPABASE_PUBLIC_ENV.publishableKey,
    );
  }

  return raw;
}

/**
 * Reads and validates the browser-safe Supabase configuration.
 *
 * These values are public by design: Next.js inlines `NEXT_PUBLIC_*` variables
 * into the client bundle. The service-role key is never read here.
 */
export function getSupabasePublicConfig(): SupabasePublicConfig {
  const url = readUrl();
  const publishableKey = readPublishableKey();

  if (!url) {
    throw new SupabaseConfigError(
      "NEXT_PUBLIC_SUPABASE_URL belum diisi.",
      SUPABASE_PUBLIC_ENV.url,
    );
  }

  if (!publishableKey) {
    throw new SupabaseConfigError(
      "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY belum diisi.",
      SUPABASE_PUBLIC_ENV.publishableKey,
    );
  }

  return {
    url: validateUrl(url),
    publishableKey: validateKey(publishableKey),
  };
}

/** Non-throwing check for optional features and health reporting. */
export function isSupabaseConfigured(): boolean {
  try {
    getSupabasePublicConfig();
    return true;
  } catch {
    return false;
  }
}

/**
 * Project host, safe to show in a health response. Returns null when the URL is
 * missing or invalid. Credentials and query strings are never included.
 */
export function getSupabaseProjectHost(): string | null {
  const url = readUrl();
  if (!url) return null;

  try {
    return new URL(url).hostname;
  } catch {
    return null;
  }
}
