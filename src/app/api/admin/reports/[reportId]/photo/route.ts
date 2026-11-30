import { NextResponse } from "next/server";

import { getAdminActorId } from "@/lib/auth/admin-session";
import { getAdminReportPhotoPath } from "@/services/supabase/admin-reports";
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
 * Admin-only report photo viewer.
 *
 * The route checks the Supabase session and profile role before reading the
 * report's private `photo_path`. It then redirects to a 60-second signed URL, so
 * neither the storage path nor the service key reaches the browser. Visitors and
 * non-admin staff receive 401; unknown reports and reports without a photo
 * receive 404.
 */
export async function GET(
  _request: Request,
  context: { params: Promise<{ reportId: string }> },
): Promise<NextResponse> {
  const actorId = await getAdminActorId();
  if (!actorId) {
    return textResponse(
      401,
      "Sesi admin diperlukan. Masuk dengan akun administrator untuk membuka foto laporan.",
    );
  }

  const { reportId } = await context.params;

  try {
    const photoPath = await getAdminReportPhotoPath(reportId);
    if (!photoPath) {
      return textResponse(404, "Foto laporan tidak ditemukan.");
    }

    const signed = await getStorageService().signVerifiedAdminReportPhoto({
      objectKey: photoPath,
      expiresIn: 60,
    });

    return redirectToSignedUrl(signed.url);
  } catch (error) {
    if (!isStorageError(error)) {
      console.error("[storage] report photo route failed", { reportId });
      return textResponse(500, "Foto laporan belum dapat dibuka.");
    }

    if (error.code === "UNAUTHORIZED") {
      return textResponse(403, "Anda tidak berwenang membuka foto laporan.");
    }
    if (error.code === "NOT_FOUND") {
      return textResponse(404, "Foto laporan tidak ditemukan.");
    }
    if (error.code === "CONFIG") {
      return textResponse(503, "Penyimpanan berkas belum dikonfigurasi.");
    }

    console.error("[storage] report photo route failed", {
      reportId,
      code: error.code,
    });
    return textResponse(500, "Foto laporan belum dapat dibuka.");
  }
}
