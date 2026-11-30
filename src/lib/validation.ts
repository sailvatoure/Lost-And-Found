import { todayInJakarta } from "@/lib/format";

export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

export const ACCEPTED_PHOTO_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export type AcceptedPhotoType = (typeof ACCEPTED_PHOTO_TYPES)[number];

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** Tracking codes are stored uppercase, e.g. `RPT-2026-0001`. */
export function normalizeTrackingCode(value: string): string {
  return value.trim().toUpperCase();
}

/**
 * Canonical digits for an Indonesian phone number.
 *
 * Spaces, dashes, parentheses, and a `+62` / `62` country code are removed so
 * `0812-3456-7890`, `+62 812 3456 7890`, and `81234567890` compare equal.
 * Emails never reach this function; `contactsMatch` handles them separately.
 */
export function normalizePhone(value: string): string {
  const digits = value.replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("62") && digits.length >= 10) {
    return `0${digits.slice(2)}`;
  }
  if (digits.startsWith("8") && digits.length >= 9) {
    return `0${digits}`;
  }
  return digits;
}

/**
 * Normalises a visitor contact before storage and comparison.
 *
 * Emails are lowercased and trimmed. Phone numbers keep their punctuation for
 * display; comparisons use `normalizePhone` so spaces and dashes never matter.
 */
export function normalizeContact(value: string): string {
  const trimmed = value.trim();
  return isEmail(trimmed) ? trimmed.toLowerCase() : trimmed;
}

export function isEmail(value: string): boolean {
  return EMAIL_PATTERN.test(value.trim());
}

/** Indonesian mobile/landline numbers with optional punctuation. */
export function isPhone(value: string): boolean {
  const trimmed = value.trim();
  if (!/^[+\d][\d\s().-]{6,}$/.test(trimmed)) return false;
  const digits = normalizePhone(trimmed);
  return digits.length >= 8 && digits.length <= 15;
}

/** The visitor may enter either an email address or a phone number. */
export function isValidContact(value: string): boolean {
  return isEmail(value) || isPhone(value);
}

/**
 * Compares a stored contact with user input without leaking which format was
 * stored. Emails are case-insensitive; phone comparisons ignore spaces, dashes,
 * parentheses, and the Indonesian `+62`/`62` country-code prefix.
 */
export function contactsMatch(stored: string, input: string): boolean {
  const storedTrimmed = stored.trim();
  const inputTrimmed = input.trim();
  if (!storedTrimmed || !inputTrimmed) return false;
  if (storedTrimmed.toLowerCase() === inputTrimmed.toLowerCase()) return true;
  // An email is never a phone number, even if it contains a long digit run.
  if (storedTrimmed.includes("@") || inputTrimmed.includes("@")) return false;

  const storedDigits = normalizePhone(storedTrimmed);
  const inputDigits = normalizePhone(inputTrimmed);
  return storedDigits.length >= 8 && storedDigits === inputDigits;
}

/** True for a real calendar date written as YYYY-MM-DD. */
export function isValidIsoDate(value: string): boolean {
  if (!DATE_PATTERN.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return (
    !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value
  );
}

export function isNotFutureDate(value: string): boolean {
  return isValidIsoDate(value) && value <= todayInJakarta();
}

export function isAcceptedPhotoType(type: string, name = ""): boolean {
  if ((ACCEPTED_PHOTO_TYPES as readonly string[]).includes(type)) return true;
  // Some mobile pickers omit the MIME type; fall back to the extension.
  return /\.(jpe?g|png|webp)$/i.test(name);
}

export function photoMimeType(type: string, name = ""): string {
  if ((ACCEPTED_PHOTO_TYPES as readonly string[]).includes(type)) return type;
  if (/\.png$/i.test(name)) return "image/png";
  if (/\.webp$/i.test(name)) return "image/webp";
  return "image/jpeg";
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
