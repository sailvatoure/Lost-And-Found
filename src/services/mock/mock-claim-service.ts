import { normalizePagination, paginate } from "@/lib/pagination";
import { contactsMatch, isPhone } from "@/lib/validation";
import type { ClaimService } from "@/services/contracts/claim-service";
import type { ItemService } from "@/services/contracts/item-service";
import { ServiceError } from "@/services/errors";
import { simulateLatency } from "@/services/mock/delay";
import { applyItemStatusChange } from "@/services/mock/item-status";
import { MockItemService } from "@/services/mock/mock-item-service";
import {
  createCode,
  createId,
  mockDb,
  nowIso,
  recordActivity,
} from "@/services/mock/store";
import type {
  ClaimQuery,
  CreateClaimInput,
  ID,
  OwnershipClaim,
  ReviewClaimInput,
} from "@/types";

function normalize(value: string): string {
  return value.trim().toLowerCase();
}

function validateCreateInput(input: CreateClaimInput): void {
  const errors: Record<string, string> = {};

  if (input.claimantName.trim().length < 3) {
    errors.claimantName = "Nama lengkap minimal 3 karakter.";
  }
  if (!input.faculty.trim()) {
    errors.faculty = "Isi fakultas atau unit asal.";
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim())) {
    errors.email = "Format email belum valid.";
  }
  if (!isPhone(input.phone)) {
    errors.phone = "Masukkan nomor telepon yang valid (8–15 digit).";
  }
  if (input.proofDescription.trim().length < 20) {
    errors.proofDescription =
      "Jelaskan ciri khusus barang minimal 20 karakter agar dapat diverifikasi.";
  }

  if (Object.keys(errors).length > 0) {
    throw new ServiceError(
      "VALIDATION",
      "Periksa kembali data klaim yang Anda isi.",
      errors,
    );
  }
}

/**
 * Mock ClaimService — ownership claims and the admin review workflow.
 */
export class MockClaimService implements ClaimService {
  constructor(private readonly itemService: ItemService = new MockItemService()) {}

  async list(query: ClaimQuery = {}) {
    await simulateLatency();

    const { page, pageSize } = normalizePagination(
      query.page,
      query.pageSize,
    );

    let rows = [...mockDb.claims];

    if (query.status) {
      rows = rows.filter((claim) => claim.status === query.status);
    }
    if (query.itemId) {
      rows = rows.filter((claim) => claim.itemId === query.itemId);
    }
    if (query.search) {
      const search = normalize(query.search);
      rows = rows.filter((claim) =>
        [
          claim.trackingCode,
          claim.itemName,
          claim.itemCode,
          claim.claimantName,
          claim.email,
        ]
          .join(" ")
          .toLowerCase()
          .includes(search),
      );
    }

    rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    return paginate(rows, page, pageSize);
  }

  async getById(id: ID): Promise<OwnershipClaim | null> {
    await simulateLatency();
    return mockDb.claims.find((claim) => claim.id === id) ?? null;
  }

  async getByTrackingCode(code: string): Promise<OwnershipClaim | null> {
    await simulateLatency();
    const target = normalize(code);
    return (
      mockDb.claims.find(
        (claim) => normalize(claim.trackingCode) === target,
      ) ?? null
    );
  }

  async listByItem(itemId: ID): Promise<OwnershipClaim[]> {
    await simulateLatency();
    return mockDb.claims
      .filter((claim) => claim.itemId === itemId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async create(input: CreateClaimInput): Promise<OwnershipClaim> {
    await simulateLatency();
    validateCreateInput(input);

    const item = await this.itemService.getById(input.itemId);
    if (!item) {
      throw new ServiceError("NOT_FOUND", "Barang tidak ditemukan.");
    }
    if (item.status !== "available") {
      throw new ServiceError(
        "CONFLICT",
        "Barang ini sedang tidak menerima klaim baru.",
      );
    }

    // One pending claim per visitor and item. Different visitors may still
    // submit competing claims; staff verifies the evidence.
    const alreadyClaimed = mockDb.claims.some(
      (claim) =>
        claim.itemId === item.id &&
        claim.status === "pending" &&
        (contactsMatch(claim.email, input.email) ||
          contactsMatch(claim.phone, input.phone)),
    );
    if (alreadyClaimed) {
      throw new ServiceError(
        "CONFLICT",
        "Anda sudah memiliki klaim yang sedang ditinjau untuk barang ini.",
      );
    }

    const timestamp = nowIso();
    const claim: OwnershipClaim = {
      id: createId("claim"),
      trackingCode: createCode(
        "CLM",
        mockDb.claims.map((existing) => existing.trackingCode),
      ),
      itemId: item.id,
      itemCode: item.code,
      itemName: item.name,
      claimantName: input.claimantName.trim(),
      studentId: input.studentId?.trim() || null,
      faculty: input.faculty.trim(),
      email: input.email.trim(),
      phone: input.phone.trim(),
      proofDescription: input.proofDescription.trim(),
      supportingInfo: input.supportingInfo?.trim() || null,
      status: "pending",
      reviewNote: null,
      reviewedBy: null,
      reviewedAt: null,
      createdAt: timestamp,
      updatedAt: timestamp,
    };

    mockDb.claims = [claim, ...mockDb.claims];
    return claim;
  }

  async review(id: ID, input: ReviewClaimInput): Promise<OwnershipClaim> {
    await simulateLatency();

    const claim = mockDb.claims.find((existing) => existing.id === id);
    if (!claim) {
      throw new ServiceError("NOT_FOUND", "Klaim tidak ditemukan.");
    }
    if (claim.status !== "pending") {
      throw new ServiceError(
        "CONFLICT",
        "Klaim ini sudah ditinjau sebelumnya.",
      );
    }

    const timestamp = nowIso();
    const actor = input.reviewer?.trim() || "Admin Layanan";
    const reviewNote =
      input.reviewNote?.trim() ||
      (input.decision === "approved"
        ? "Kepemilikan terverifikasi. Barang dapat diambil di meja layanan dengan membawa identitas asli."
        : "Bukti kepemilikan belum memadai. Silakan hubungi meja layanan untuk informasi lebih lanjut.");

    if (input.decision === "approved") {
      const item = mockDb.items.find(
        (existing) => existing.id === claim.itemId,
      );

      if (!item) {
        throw new ServiceError(
          "NOT_FOUND",
          "Barang yang diklaim tidak ditemukan.",
        );
      }

      const otherApprovedClaim = mockDb.claims.some(
        (existing) =>
          existing.id !== claim.id &&
          existing.itemId === claim.itemId &&
          existing.status === "approved",
      );

      if (otherApprovedClaim) {
        throw new ServiceError(
          "CONFLICT",
          "Klaim lain untuk barang ini sudah disetujui. Hanya satu klaim yang dapat disetujui per barang.",
        );
      }

      if (item.status !== "available") {
        throw new ServiceError(
          "CONFLICT",
          "Barang ini tidak lagi berstatus Tersedia, sehingga klaim tidak dapat disetujui.",
        );
      }

      // Both writes happen synchronously after the checks above, so a second
      // approval cannot slip in between them.
      applyItemStatusChange(item, "ready_for_pickup", {
        actor,
        note: `Klaim ${claim.trackingCode} disetujui; barang siap diambil.`,
      });

      claim.status = "approved";
      claim.reviewNote = reviewNote;
      claim.reviewedBy = actor;
      claim.reviewedAt = timestamp;
      claim.updatedAt = timestamp;

      recordActivity({
        kind: "claim",
        action: "approved",
        code: claim.trackingCode,
        subject: claim.itemName,
        actor,
        note: reviewNote,
        fromStatus: null,
        toStatus: null,
        createdAt: timestamp,
      });

      return { ...claim };
    }

    // Rejection never changes the item. If another claim was approved the item
    // is already ready for pickup; otherwise it stays available for others.
    claim.status = "rejected";
    claim.reviewNote = reviewNote;
    claim.reviewedBy = actor;
    claim.reviewedAt = timestamp;
    claim.updatedAt = timestamp;

    recordActivity({
      kind: "claim",
      action: "rejected",
      code: claim.trackingCode,
      subject: claim.itemName,
      actor,
      note: reviewNote,
      fromStatus: null,
      toStatus: null,
      createdAt: timestamp,
    });

    return { ...claim };
  }
}
