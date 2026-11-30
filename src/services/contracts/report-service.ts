import type {
  CreateReportInput,
  FoundItemReport,
  ID,
  PaginatedResult,
  ReportQuery,
  ReviewReportInput,
} from "@/types";

/**
 * Visitor submissions of found items and the administrator review workflow.
 */
export interface ReportService {
  list(query?: ReportQuery): Promise<PaginatedResult<FoundItemReport>>;
  getById(id: ID): Promise<FoundItemReport | null>;
  getByTrackingCode(code: string): Promise<FoundItemReport | null>;
  create(input: CreateReportInput): Promise<FoundItemReport>;
  review(id: ID, input: ReviewReportInput): Promise<FoundItemReport>;
}
