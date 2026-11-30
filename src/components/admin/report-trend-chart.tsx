import { BarChart3 } from "lucide-react";

import { formatNumber } from "@/lib/format";
import { cn } from "@/lib/utils";

interface ReportTrendChartProps {
  points: Array<{ date: string; label: string; count: number }>;
}

const CHART_HEIGHT = 150;

/**
 * Small dependency-free bar chart for the dashboard.
 *
 * It is server-rendered and uses the dates/labels prepared by the data layer in
 * Asia/Jakarta, so the bars match the report timestamps shown in the tables.
 */
export function AdminReportTrendChart({ points }: ReportTrendChartProps) {
  const total = points.reduce((sum, point) => sum + point.count, 0);
  const max = Math.max(1, ...points.map((point) => point.count));

  return (
    <section className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="flex flex-col gap-2 border-b border-border px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h2 className="font-heading text-sm font-semibold">
            Grafik jumlah laporan
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Laporan masuk per hari, 14 hari terakhir (WIB).
          </p>
        </div>
        <span className="shrink-0 rounded-full border border-border bg-muted px-3 py-1 text-xs font-medium text-muted-foreground">
          {formatNumber(total)} laporan
        </span>
      </div>

      {total === 0 ? (
        <div className="px-4 py-10 text-center">
          <BarChart3
            className="mx-auto size-6 text-muted-foreground"
            aria-hidden
          />
          <p className="mt-3 text-sm font-medium">
            Belum ada laporan pada 14 hari terakhir
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Grafik akan terisi setelah pengunjung mengirim laporan barang temuan.
          </p>
        </div>
      ) : (
        <div className="px-3 py-4 sm:px-4">
          <div
            role="img"
            aria-label={`Grafik jumlah laporan 14 hari terakhir, total ${total} laporan`}
            className="flex items-end gap-1 sm:gap-1.5"
            style={{ height: CHART_HEIGHT + 46 }}
          >
            {points.map((point) => {
              const barHeight =
                point.count === 0
                  ? 2
                  : Math.max(8, Math.round((point.count / max) * CHART_HEIGHT));

              return (
                <div
                  key={point.date}
                  className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5"
                >
                  <span
                    className={cn(
                      "text-[10px] font-medium tabular-nums",
                      point.count === 0
                        ? "text-muted-foreground/50"
                        : "text-foreground",
                    )}
                  >
                    {point.count}
                  </span>
                  <div
                    className={cn(
                      "w-full rounded-t-md",
                      point.count === 0
                        ? "bg-muted-foreground/20"
                        : "bg-primary/80",
                    )}
                    style={{ height: barHeight }}
                    title={`${point.label}: ${point.count} laporan`}
                  />
                  <span className="w-full truncate text-center text-[9px] text-muted-foreground sm:text-[10px]">
                    {point.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
