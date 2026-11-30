import { normalizePagination, paginate } from "@/lib/pagination";
import {
  isNotFutureDate,
  isValidContact,
  isValidIsoDate,
} from "@/lib/validation";
import type { ItemService } from "@/services/contracts/item-service";
import type { ReportService } from "@/services/contracts/report-service";
import { ServiceError } from "@/services/errors";
import { simulateLatency } from "@/services/mock/delay";
import { MockItemService } from "@/services/mock/mock-item-service";
import {
  createCode,
  createId,
  mockDb,
  nowIso,
  recordActivity,
} from "@/services/mock/store";
import {
  FINDER_TYPES,
  ITEM_CATEGORIES,
  LIBRARY_LOCATIONS,
  type CreateReportInput,
  type FoundItemReport,
  type ID,
  type ReportQuery,
  type ReviewReportInput,
} from "@/types";

const DEFAULT_STORAGE_LOCATION = "Rak Barang — Meja Layanan Lantai 1";

function normalize(value: string): string {
  return value.trim().toLowerCase();
}

function validateCreateInput(input: CreateReportInput): void {
  const errors: Record<string, string> = {};

  if (input.itemName.trim().length < 3) {
    errors.itemName = "Nama barang minimal 3 karakter.";
  }
  if (input.description.trim().length < 10) {
    errors.description = "Deskripsi publik minimal 10 karakter.";
  }
  if (input.privateDescription.trim().length < 10) {
    errors.privateDescription =
      "Sebutkan ciri khusus minimal 10 karakter agar petugas dapat memverifikasi.";
  }
  if (!(ITEM_CATEGORIES as readonly string[]).includes(input.category)) {
    errors.category = "Pilih kategori barang.";
  }
  if (!(LIBRARY_LOCATIONS as readonly string[]).includes(input.locationFound)) {
    errors.locationFound = "Pilih lokasi penemuan.";
  }
  if (!isValidIsoDate(input.dateFound)) {
    errors.dateFound = "Masukkan tanggal penemuan yang valid.";
  } else if (!isNotFutureDate(input.dateFound)) {
    errors.dateFound = "Tanggal penemuan tidak boleh melewati hari ini.";
  }
  if (input.finderName.trim().length < 3) {
    errors.finderName = "Nama lengkap minimal 3 karakter.";
  }
  if (!isValidContact(input.finderContact)) {
    errors.finderContact =
      "Masukkan email valid atau nomor telepon 8–15 digit.";
  }
  if (!(FINDER_TYPES as readonly string[]).includes(input.finderType)) {
    errors.finderType = "Pilih peran Anda.";
  }

  if (Object.keys(errors).length > 0) {
    throw new ServiceError(
      "VALIDATION",
      "Periksa kembali data laporan yang Anda isi.",
      errors,
    );
  }
}

/**
 * Mock ReportService — visitor submissions plus the admin review workflow.
 */
export class MockReportService implements ReportService {
  constructor(private readonly itemService: ItemService = new MockItemService()) {}

  async list(query: ReportQuery = {}) {
    await simulateLatency();

    const { page, pageSize } = normalizePagination(
      query.page,
      query.pageSize,
    );

    let rows = [...mockDb.reports];

    if (query.status) {
      rows = rows.filter((report) => report.status === query.status);
    }
    if (query.category) {
      rows = rows.filter((report) => report.category === query.category);
    }
    if (query.search) {
      const search = normalize(query.search);
      rows = rows.filter((report) =>
        [
          report.itemName,
          report.trackingCode,
          report.finderName,
          report.locationFound,
        ]
          .join(" ")
          .toLowerCase()
          .includes(search),
      );
    }

    rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    return paginate(rows, page, pageSize);
  }

  async getById(id: ID): Promise<FoundItemReport | null> {
    await simulateLatency();
    return mockDb.reports.find((report) => report.id === id) ?? null;
  }

  async getByTrackingCode(code: string): Promise<FoundItemReport | null> {
    await simulateLatency();
    const target = normalize(code);
    return (
      mockDb.reports.find(
        (report) => normalize(report.trackingCode) === target,
      ) ?? null
    );
  }

  async create(input: CreateReportInput): Promise<FoundItemReport> {
    await simulateLatency();
    validateCreateInput(input);

    const timestamp = nowIso();
    const report: FoundItemReport = {
      id: createId("report"),
      trackingCode: createCode(
        "RPT",
        mockDb.reports.map((existing) => existing.trackingCode),
      ),
      itemName: input.itemName.trim(),
      description: input.description.trim(),
      privateDescription: input.privateDescription.trim(),
      category: input.category,
      locationFound: input.locationFound,
      dateFound: input.dateFound,
      finderName: input.finderName.trim(),
      finderContact: input.finderContact.trim(),
      finderType: input.finderType,
      photoUrl: input.photoUrl ?? null,
      status: "pending",
      reviewNote: null,
      reviewedBy: null,
      reviewedAt: null,
      itemId: null,
      createdAt: timestamp,
      updatedAt: timestamp,
    };

    mockDb.reports = [report, ...mockDb.reports];
    return report;
  }

  async review(id: ID, input: ReviewReportInput): Promise<FoundItemReport> {
    await simulateLatency();

    const report = mockDb.reports.find((existing) => existing.id === id);
    if (!report) {
      throw new ServiceError("NOT_FOUND", "Laporan tidak ditemukan.");
    }
    if (report.status !== "pending") {
      throw new ServiceError(
        "CONFLICT",
        "Laporan ini sudah ditinjau sebelumnya.",
      );
    }

    const timestamp = nowIso();
    const actor = input.reviewer?.trim() || "Admin Layanan";

    if (input.decision === "approved") {
      const duplicate =
        Boolean(report.itemId) ||
        mockDb.items.some((item) => item.sourceReportId === report.id);

      if (duplicate) {
        throw new ServiceError(
          "CONFLICT",
          "Barang untuk laporan ini sudah pernah dibuat.",
        );
      }

      const item = await this.itemService.create({
        name: report.itemName,
        description: report.description,
        category: report.category,
        locationFound: report.locationFound,
        dateFound: report.dateFound,
        storageLocation:
          input.storageLocation?.trim() || DEFAULT_STORAGE_LOCATION,
        foundBy: report.finderName,
        imageUrl: report.photoUrl,
        sourceReportId: report.id,
      });

      if (item.status !== "available") {
        throw new ServiceError(
          "CONFLICT",
          "Barang hasil verifikasi tidak berada pada status Tersedia.",
        );
      }

      report.itemId = item.id;
    }

    report.status = input.decision;
    report.reviewNote =
      input.reviewNote?.trim() ||
      (input.decision === "approved"
        ? "Laporan telah diverifikasi dan barang diterbitkan di katalog."
        : "Laporan belum dapat diverifikasi. Silakan periksa kembali detail laporan.");
    report.reviewedBy = actor;
    report.reviewedAt = timestamp;
    report.updatedAt = timestamp;

    recordActivity({
      kind: "report",
      action: input.decision,
      code: report.trackingCode,
      subject: report.itemName,
      actor,
      note: report.reviewNote,
      fromStatus: null,
      toStatus: null,
      createdAt: timestamp,
    });

    return { ...report };
  }
}
