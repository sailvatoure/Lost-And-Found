import { normalizePagination, paginate } from "@/lib/pagination";
import { isPublicItemStatus, parseIsoDate } from "@/lib/items";
import { ServiceError } from "@/services/errors";
import type { ItemService } from "@/services/contracts/item-service";
import { simulateLatency } from "@/services/mock/delay";
import { applyItemStatusChange } from "@/services/mock/item-status";
import { createCode, createId, mockDb, nowIso } from "@/services/mock/store";
import type {
  CreateItemInput,
  FoundItem,
  ID,
  ItemQuery,
  ItemStats,
  ItemStatus,
  UpdateItemStatusOptions,
} from "@/types";

const DEFAULT_STORAGE_LOCATION = "Rak Barang — Meja Layanan Lantai 1";

function normalize(value: string): string {
  return value.trim().toLowerCase();
}

function matchesSearch(item: FoundItem, search: string): boolean {
  const haystack = [
    item.name,
    item.description,
    item.code,
    item.locationFound,
    item.category,
  ]
    .join(" ")
    .toLowerCase();

  return haystack.includes(search);
}

/**
 * Mock ItemService — implements the same contract a Supabase adapter will use.
 */
export class MockItemService implements ItemService {
  async list(query: ItemQuery = {}) {
    await simulateLatency();

    const { page, pageSize } = normalizePagination(
      query.page,
      query.pageSize,
    );

    let rows = [...mockDb.items];

    if (query.status) {
      const statuses = Array.isArray(query.status)
        ? query.status
        : [query.status];
      rows = rows.filter((item) => statuses.includes(item.status));
    } else {
      // Picked-up and archived records stay out of the public catalogue.
      rows = rows.filter((item) => isPublicItemStatus(item.status));
    }

    if (query.category) {
      rows = rows.filter((item) => item.category === query.category);
    }

    const dateFrom = parseIsoDate(query.dateFrom);
    if (dateFrom) {
      rows = rows.filter((item) => item.dateFound >= dateFrom);
    }

    const dateTo = parseIsoDate(query.dateTo);
    if (dateTo) {
      rows = rows.filter((item) => item.dateFound <= dateTo);
    }

    const search = query.search ? normalize(query.search) : "";
    if (search) {
      rows = rows.filter((item) => matchesSearch(item, search));
    }

    rows.sort((a, b) => {
      const direction = query.sort === "oldest" ? 1 : -1;
      return direction * a.dateFound.localeCompare(b.dateFound);
    });

    return paginate(rows, page, pageSize);
  }

  async getById(id: ID): Promise<FoundItem | null> {
    await simulateLatency();
    return mockDb.items.find((item) => item.id === id) ?? null;
  }

  async getByCode(code: string): Promise<FoundItem | null> {
    await simulateLatency();
    const target = normalize(code);
    return (
      mockDb.items.find((item) => normalize(item.code) === target) ?? null
    );
  }

  async getFeatured(limit = 3): Promise<FoundItem[]> {
    await simulateLatency();
    return mockDb.items
      .filter((item) => item.status === "available")
      .sort((a, b) => b.dateFound.localeCompare(a.dateFound))
      .slice(0, Math.max(0, limit));
  }

  async getStats(): Promise<ItemStats> {
    await simulateLatency();
    const items = mockDb.items;

    return {
      total: items.length,
      available: items.filter((item) => item.status === "available").length,
      readyForPickup: items.filter((item) => item.status === "ready_for_pickup")
        .length,
      pickedUp: items.filter((item) => item.status === "picked_up").length,
      archived: items.filter((item) => item.status === "archived").length,
    };
  }

  async create(input: CreateItemInput): Promise<FoundItem> {
    await simulateLatency();

    if (!input.name.trim()) {
      throw new ServiceError("VALIDATION", "Nama barang wajib diisi.");
    }

    // A report may only ever produce one catalogue item. Checking here as well
    // as in the report service closes the small window between an approval
    // starting and the item being inserted.
    if (input.sourceReportId) {
      const duplicate = mockDb.items.find(
        (item) => item.sourceReportId === input.sourceReportId,
      );

      if (duplicate) {
        throw new ServiceError(
          "CONFLICT",
          "Barang untuk laporan ini sudah pernah dibuat.",
        );
      }
    }

    const timestamp = nowIso();
    const item: FoundItem = {
      id: createId("item"),
      code: createCode(
        "LF",
        mockDb.items.map((existing) => existing.code),
      ),
      name: input.name.trim(),
      description: input.description.trim(),
      category: input.category,
      status: "available",
      locationFound: input.locationFound,
      dateFound: input.dateFound,
      storageLocation:
        input.storageLocation.trim() || DEFAULT_STORAGE_LOCATION,
      foundBy: input.foundBy.trim() || "Petugas Layanan",
      imageUrl: input.imageUrl ?? null,
      sourceReportId: input.sourceReportId ?? null,
      createdAt: timestamp,
      updatedAt: timestamp,
    };

    mockDb.items = [item, ...mockDb.items];
    return item;
  }

  async updateStatus(
    id: ID,
    status: ItemStatus,
    options: UpdateItemStatusOptions = {},
  ): Promise<FoundItem> {
    await simulateLatency();

    const item = mockDb.items.find((existing) => existing.id === id);
    if (!item) {
      throw new ServiceError("NOT_FOUND", "Barang tidak ditemukan.");
    }

    return applyItemStatusChange(item, status, options);
  }
}
