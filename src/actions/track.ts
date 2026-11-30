"use server";

import { headers } from "next/headers";

import { checkRateLimit } from "@/lib/rate-limit";
import { isTrackingCode } from "@/lib/tracking";
import {
  isValidContact,
  normalizeContact,
  normalizeTrackingCode,
} from "@/lib/validation";
import { isServiceError } from "@/services/errors";
import { lookupTrackedApplication } from "@/services/supabase/public-tracking";
import type { TrackFormState } from "@/types";

const MAX_CODE_LENGTH = 30;
const MAX_CONTACT_LENGTH = 120;
const MAX_ATTEMPTS_PER_MINUTE = 10;

async function rateLimitKey(): Promise<string> {
  try {
    const requestHeaders = await headers();
    const forwarded = requestHeaders.get("x-forwarded-for");
    const ip =
      forwarded?.split(",")[0]?.trim() ||
      requestHeaders.get("x-real-ip") ||
      "unknown";

    return `track:${ip}`;
  } catch {
    return "track:unknown";
  }
}

/**
 * Looks up a report or claim by tracking code plus the contact used at
 * submission.
 *
 * Both values are normalised the same way they were when the application was
 * stored: the code is trimmed and uppercased, and an email is trimmed and
 * lowercased. Phone comparisons ignore punctuation in the database helper.
 * The query itself runs through the anonymous-safe `track_submission` RPC, so
 * the browser never receives a table grant and a wrong pair reveals nothing.
 */
export async function trackApplicationAction(
  _previousState: TrackFormState,
  formData: FormData,
): Promise<TrackFormState> {
  const rawCode = String(formData.get("code") ?? "");
  const rawContact = String(formData.get("contact") ?? "");
  const code = normalizeTrackingCode(rawCode);
  const contact = normalizeContact(rawContact);

  const fieldErrors: Record<string, string> = {};

  if (!code) {
    fieldErrors.code = "Masukkan kode pelacakan.";
  } else if (code.length > MAX_CODE_LENGTH || !isTrackingCode(code)) {
    fieldErrors.code =
      "Format kode tidak dikenali. Gunakan format RPT-2026-0001 atau CLM-2026-0001.";
  }

  if (!contact) {
    fieldErrors.contact = "Masukkan email atau nomor telepon yang dipakai.";
  } else if (contact.length > MAX_CONTACT_LENGTH || !isValidContact(contact)) {
    fieldErrors.contact =
      "Masukkan email atau nomor telepon yang valid, tanpa tambahan teks.";
  }

  if (Object.keys(fieldErrors).length > 0) {
    return {
      status: "error",
      message: "Lengkapi kode pelacakan dan kontak Anda dengan benar.",
      fieldErrors,
    };
  }

  const limit = checkRateLimit(await rateLimitKey(), {
    limit: MAX_ATTEMPTS_PER_MINUTE,
    windowMs: 60_000,
  });

  if (!limit.allowed) {
    return {
      status: "error",
      message: `Terlalu banyak percobaan. Coba lagi dalam ${limit.retryAfterSeconds} detik.`,
    };
  }

  try {
    const result = await lookupTrackedApplication({ code, contact });

    if (!result) {
      return {
        status: "error",
        message:
          "Kode pelacakan dan kontak tidak cocok. Periksa kembali keduanya, lalu coba lagi.",
      };
    }

    return { status: "success", result };
  } catch (error) {
    if (isServiceError(error)) {
      return { status: "error", message: error.message };
    }

    return {
      status: "error",
      message:
        "Status belum dapat diambil karena kendala teknis. Silakan coba lagi.",
    };
  }
}
