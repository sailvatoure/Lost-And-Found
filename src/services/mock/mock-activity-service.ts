import { normalizePagination, paginate } from "@/lib/pagination";
import type { ActivityService } from "@/services/contracts/activity-service";
import { simulateLatency } from "@/services/mock/delay";
import { mockDb } from "@/services/mock/store";
import type { ActivityQuery, AdminActivity } from "@/types";

function normalize(value: string): string {
  return value.trim().toLowerCase();
}

function matchesSearch(activity: AdminActivity, search: string): boolean {
  return [
    activity.code,
    activity.subject,
    activity.actor ?? "",
    activity.note ?? "",
  ]
    .join(" ")
    .toLowerCase()
    .includes(search);
}

/**
 * Mock ActivityService — reads the activity records written by the other mock
 * services into the shared in-memory database.
 */
export class MockActivityService implements ActivityService {
  async list(query: ActivityQuery = {}) {
    await simulateLatency();

    const { page, pageSize } = normalizePagination(
      query.page,
      query.pageSize,
    );

    let rows = [...mockDb.activities];

    if (query.kind) {
      rows = rows.filter((activity) => activity.kind === query.kind);
    }

    const search = query.search ? normalize(query.search) : "";
    if (search) {
      rows = rows.filter((activity) => matchesSearch(activity, search));
    }

    rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    return paginate(rows, page, pageSize);
  }
}
