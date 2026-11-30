import type { ReactNode } from "react";

import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";

export interface DataTableColumn {
  key: string;
  header: ReactNode;
  /** Applied to both the header and body cells, e.g. `hidden lg:table-cell`. */
  className?: string;
}

export interface DataTableRow {
  key: string;
  cells: Record<string, ReactNode>;
}

interface DataTableProps {
  caption: string;
  columns: DataTableColumn[];
  rows: DataTableRow[];
  empty?: ReactNode;
  className?: string;
}

/**
 * Small, presentation-only table used by every admin management page.
 *
 * It deliberately has no state: filtering, sorting, and pagination stay in the
 * URL and service layer, while action cells receive client components.
 */
export function DataTable({
  caption,
  columns,
  rows,
  empty,
  className,
}: DataTableProps) {
  if (rows.length === 0 && empty) {
    return <>{empty}</>;
  }

  return (
    <section
      className={cn(
        "overflow-hidden rounded-xl border border-border bg-card",
        className,
      )}
    >
      <Table>
        <TableCaption className="sr-only">{caption}</TableCaption>
        <TableHeader>
          <TableRow>
            {columns.map((column) => (
              <TableHead key={column.key} className={column.className}>
                {column.header}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={row.key}>
              {columns.map((column) => (
                <TableCell key={column.key} className={column.className}>
                  {row.cells[column.key]}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </section>
  );
}
