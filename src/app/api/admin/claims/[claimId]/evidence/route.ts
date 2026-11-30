import { NextResponse } from "next/server";

import { getAdminActorId } from "@/lib/auth/admin-session";
import { getStorageService } from "@/services/storage/server";
import { isStorageError } from "@/services/storage/storage-error";

function textResponse(
  status: number,
  message: string,
  cacheControl = "no-store",
): NextResponse {
  const response = new NextResponse(message, {
    status,
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
  response.headers.set("Cache-Control", cacheControl);
  response.headers.set("Referrer-Policy", "no-referrer");
  response.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
  return response;
}

function redirectToSignedUrl(url: string): NextResponse {
  const response = NextResponse.redirect(url, 302);
  response.headers.set("Cache-Control", "private, no-store, max-age=0");
  response.headers.set("Pragma", "no-cache");
  response.headers.set("Referrer-Policy", "no-referrer");
  response.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
  return response;
}

/**
 * Admin-only claim evidence viewer. The route never returns the object path or
 * the service key; it redirects to a 60-second signed URL after checking that
 * the current Supabase user has profiles.role = 'admin'.
 *
 * Unauthenticated and non-admin callers receive 401. Authorization is verified
 * server-side by `getAdminActorId()`; no client-supplied role is trusted.
 */
export async function GET(
  _request: Request,
  context: { params: Promise<{ claimId: string }> },
): Promise<NextResponse> {
  const actorId = await getAdminActorId();
  if (!actorId) {
    return textResponse(
      401,
      "Sesi admin diperlukan. Masuk dengan akun administrator untuk membuka bukti klaim.",
    );
  }

  const { claimId } = await context.params;

  try {
    const signed = await getStorageService().createClaimEvidenceUrl({
      claimId,
      actorId,
      expiresIn: 60,
    });

    return redirectToSignedUrl(signed.url);
  } catch (error) {
    if (!isStorageError(error)) {
      console.error("[storage] claim evidence route failed", { claimId });
      return textResponse(500, "Bukti klaim belum dapat dibuka.");
    }

    if (error.code === "UNAUTHORIZED") {
      return textResponse(403, "Anda tidak berwenang membuka bukti klaim.");
    }
    if (error.code === "NOT_FOUND") {
      return textResponse(404, "Bukti klaim tidak ditemukan.");
    }
    if (error.code === "CONFIG") {
      return textResponse(503, "Penyimpanan berkas belum dikonfigurasi.");
    }

    console.error("[storage] claim evidence route failed", {
      claimId,
      code: error.code,
    });
    return textResponse(500, "Bukti klaim belum dapat dibuka.");
  }
}
