"use server";

import { revalidatePath } from "next/cache";

import { getAdminProfile } from "@/lib/auth/admin-session";
import { itemStatusLabels } from "@/lib/labels";
import { isServiceError } from "@/services/errors";
import { reviewAdminClaim } from "@/services/supabase/admin-claims";
import { updateAdminItemStatus } from "@/services/supabase/admin-items";
import { reviewAdminReport } from "@/services/supabase/admin-reports";
import type { AdminActionResult, ItemStatus } from "@/types";

/**
 * Every admin mutation revalidates the management pages, dashboard, activity
 * feed, and public catalogue. All management flows now write to Supabase, so
 * these paths keep the server-rendered admin views in sync after a decision.
 */
function revalidateAdminData(): void {
  revalidatePath("/");
  revalidatePath("/catalog");
  revalidatePath("/catalog/[id]", "page");
  revalidatePath("/admin/dashboard");
  revalidatePath("/admin/reports");
  revalidatePath("/admin/claims");
  revalidatePath("/admin/items");
  revalidatePath("/admin/activity");
}

function toResult(error: unknown, fallback: string): AdminActionResult {
  if (isServiceError(error)) {
    return {
      ok: false,
      message: error.message,
      fieldErrors: error.details,
    };
  }

  return { ok: false, message: fallback };
}

const UNAUTHORIZED = "Sesi admin tidak valid. Silakan masuk kembali.";

/**
 * Every admin mutation authorizes itself. The layout guard protects the UI,
 * but a Server Action is a public endpoint: it must re-check the session and
 * the role next to the data it changes.
 */
async function requireAdmin(): Promise<{
  id: string;
  fullName: string;
} | null> {
  const admin = await getAdminProfile();
  return admin ? { id: admin.id, fullName: admin.fullName } : null;
}

export async function reviewReportAction(input: {
  id: string;
  decision: "approved" | "rejected";
  reviewNote?: string;
  storageLocation?: string;
}): Promise<AdminActionResult> {
  if (!input.id) {
    return { ok: false, message: "Laporan tidak dikenali." };
  }
  if (input.decision !== "approved" && input.decision !== "rejected") {
    return { ok: false, message: "Keputusan peninjauan tidak valid." };
  }

  const admin = await requireAdmin();
  if (!admin) return { ok: false, message: UNAUTHORIZED };

  try {
    const outcome = await reviewAdminReport({
      reportId: input.id,
      adminId: admin.id,
      decision: input.decision,
      reviewNote: input.reviewNote,
      storageLocation: input.storageLocation,
    });

    revalidateAdminData();

    const code = outcome.trackingCode ? ` ${outcome.trackingCode}` : "";

    if (outcome.status === "approved") {
      const item = outcome.itemCode ? ` ${outcome.itemCode}` : "";
      return {
        ok: true,
        message: `Laporan${code} disetujui dan barang${item} ditambahkan ke katalog dengan status Tersedia.`,
      };
    }

    return {
      ok: true,
      message: `Laporan${code} ditolak. Tidak ada barang yang ditambahkan ke katalog.`,
    };
  } catch (error) {
    return toResult(
      error,
      "Laporan belum dapat diproses karena kendala teknis. Silakan coba lagi.",
    );
  }
}

export async function reviewClaimAction(input: {
  id: string;
  decision: "approved" | "rejected";
  reviewNote?: string;
}): Promise<AdminActionResult> {
  if (!input.id) {
    return { ok: false, message: "Klaim tidak dikenali." };
  }
  if (input.decision !== "approved" && input.decision !== "rejected") {
    return { ok: false, message: "Keputusan peninjauan tidak valid." };
  }

  const admin = await requireAdmin();
  if (!admin) return { ok: false, message: UNAUTHORIZED };

  try {
    const claim = await reviewAdminClaim({
      claimId: input.id,
      adminId: admin.id,
      decision: input.decision,
      reviewNote: input.reviewNote,
    });

    revalidateAdminData();

    const code = claim.trackingCode ? ` ${claim.trackingCode}` : "";
    const item = claim.itemCode ? ` ${claim.itemCode}` : "";

    return {
      ok: true,
      message:
        claim.status === "approved"
          ? `Klaim${code} disetujui. Barang${item} ditandai Siap Diambil.`
          : `Klaim${code} ditolak. Barang tetap tersedia untuk klaim lain bila belum ada klaim yang disetujui.`,
    };
  } catch (error) {
    return toResult(
      error,
      "Klaim belum dapat diproses karena kendala teknis. Silakan coba lagi.",
    );
  }
}

export async function updateItemStatusAction(input: {
  id: string;
  status: ItemStatus;
  note?: string;
}): Promise<AdminActionResult> {
  if (!input.id) {
    return { ok: false, message: "Barang tidak dikenali." };
  }

  const admin = await requireAdmin();
  if (!admin) return { ok: false, message: UNAUTHORIZED };

  try {
    const item = await updateAdminItemStatus({
      itemId: input.id,
      adminId: admin.id,
      status: input.status,
      note: input.note,
    });

    revalidateAdminData();

    return {
      ok: true,
      message: `Status ${item.code ?? "barang"} diubah menjadi ${itemStatusLabels[item.status]}.`,
    };
  } catch (error) {
    return toResult(
      error,
      "Status barang belum dapat diubah karena kendala teknis. Silakan coba lagi.",
    );
  }
}
