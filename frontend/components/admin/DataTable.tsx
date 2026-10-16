"use client";

/**
 * Table for the administration console.
 *
 * Hand-written rather than generated from the shadcn data-table recipe, because
 * that recipe is a client-side table: it loads every row and filters, sorts and
 * paginates in the browser. This console's lists are server-paginated, so the
 * table's job is to render one page and to report sort and page changes back to
 * the URL — it must never fetch a collection to filter it locally.
 *
 * Behaviours chosen for an operator who lives in this screen:
 *
 * - The header stays put while rows scroll, so column meaning is never off-screen.
 * - Rows are keyboard-reachable and Enter opens them.
 * - Sortable headers are real buttons with `aria-sort`, so the sort state is
 *   announced rather than only shown.
 * - Pagination states the range in words, because "1–25 of 318" is what an
 *   operator needs in order to know whether they have seen everything.
 */

import type { ReactNode } from "react";
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, ChevronsUpDown } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

import { EmptyState, ErrorState, TableSkeleton } from "./primitives";

export interface Column<T> {
  /** Stable key, also used as the sort field when `sortable` is set. */
  key: string;
  header: ReactNode;
  render: (row: T) => ReactNode;
  /** Server-side sort field. Omit for a column the API cannot order by. */
  sortable?: boolean;
  /** Hides the column below `lg`, to keep narrow screens readable. */
  secondary?: boolean;
  className?: string;
  headerClassName?: string;
}

export interface DataTableProps<T> {
  columns: Column<T>[];
  rows: T[] | undefined;
  rowKey: (row: T) => string;
  loading?: boolean;
  refreshing?: boolean;
  error?: { message?: string; status?: number; code?: string } | null;
  onRetry?: () => void;
  /** Current server sort. */
  sort?: string;
  order?: "asc" | "desc";
  onSortChange?: (key: string, order: "asc" | "desc") => void;
  emptyTitle?: string;
  emptyDescription?: ReactNode;
  /** Rendered when the list is empty and no filter is applied. */
  emptyAction?: ReactNode;
  onRowClick?: (row: T) => void;
  /** Pagination. Omit to render a table without controls. */
  pagination?: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
    onPageChange: (page: number) => void;
  };
  /** Rendered above the rows, inside the table's border. */
  toolbar?: ReactNode;
  caption?: string;
}

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  loading = false,
  refreshing = false,
  error = null,
  onRetry,
  sort,
  order = "desc",
  onSortChange,
  emptyTitle = "Nothing to show",
  emptyDescription,
  emptyAction,
  onRowClick,
  pagination,
  toolbar,
  caption,
}: DataTableProps<T>) {
  const handleSort = (key: string) => {
    if (!onSortChange) return;
    // First click sorts descending for dates and ascending for text is a guess
    // either way; flipping on repeat is the behaviour people expect, so the
    // current column toggles and a new column starts descending.
    if (sort === key) {
      onSortChange(key, order === "asc" ? "desc" : "asc");
    } else {
      onSortChange(key, "desc");
    }
  };

  const renderBody = () => {
    if (loading && (!rows || rows.length === 0)) {
      return <TableSkeleton rows={8} columns={columns.length} />;
    }
    if (error) {
      return (
        <div className="border-t border-border">
          <ErrorState error={error} onRetry={onRetry} />
        </div>
      );
    }
    if (!rows || rows.length === 0) {
      return (
        <div className="border-t border-border">
          <EmptyState title={emptyTitle} description={emptyDescription} action={emptyAction} />
        </div>
      );
    }

    return (
      <Table>
        {caption && <caption className="sr-only">{caption}</caption>}
        <TableHeader className="sticky top-0 z-10 bg-card">
          <TableRow className="hover:bg-transparent">
            {columns.map((column) => {
              const isSorted = sort === column.key;
              const ariaSort = isSorted ? (order === "asc" ? "ascending" : "descending") : "none";
              return (
                <TableHead
                  key={column.key}
                  aria-sort={column.sortable ? ariaSort : undefined}
                  className={cn(
                    "h-9 whitespace-nowrap px-3 text-xs",
                    column.secondary && "hidden lg:table-cell",
                    column.headerClassName,
                  )}
                >
                  {column.sortable && onSortChange ? (
                    <button
                      type="button"
                      onClick={() => handleSort(column.key)}
                      className={cn(
                        "-mx-1 inline-flex items-center gap-1 rounded px-1 py-0.5 text-xs font-medium transition-colors",
                        "hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        isSorted ? "text-foreground" : "text-muted-foreground",
                      )}
                    >
                      {column.header}
                      {isSorted ? (
                        order === "asc" ? (
                          <ArrowUp className="h-3 w-3" aria-hidden />
                        ) : (
                          <ArrowDown className="h-3 w-3" aria-hidden />
                        )
                      ) : (
                        <ChevronsUpDown className="h-3 w-3 opacity-40" aria-hidden />
                      )}
                    </button>
                  ) : (
                    column.header
                  )}
                </TableHead>
              );
            })}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row) => {
            const key = rowKey(row);
            return (
              <TableRow
                key={key}
                tabIndex={onRowClick ? 0 : undefined}
                role={onRowClick ? "button" : undefined}
                onClick={onRowClick ? () => onRowClick(row) : undefined}
                onKeyDown={
                  onRowClick
                    ? (event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          onRowClick(row);
                        }
                      }
                    : undefined
                }
                className={cn(
                  "border-border",
                  onRowClick &&
                    "cursor-pointer focus-visible:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                )}
              >
                {columns.map((column) => (
                  <TableCell
                    key={column.key}
                    className={cn("px-3 py-2.5 align-middle", column.secondary && "hidden lg:table-cell", column.className)}
                  >
                    {column.render(row)}
                  </TableCell>
                ))}
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    );
  };

  const rangeStart = pagination ? (pagination.page - 1) * pagination.pageSize + 1 : 0;
  const rangeEnd = pagination ? Math.min(pagination.page * pagination.pageSize, pagination.total) : 0;

  return (
    <div className="rounded-xl border border-border bg-card">
      {toolbar}
      <div
        className={cn(
          "relative overflow-x-auto transition-opacity",
          refreshing && !loading && "opacity-60",
        )}
        aria-busy={loading || refreshing}
      >
        {renderBody()}
      </div>

      {pagination && pagination.total > 0 && (
        <div className="flex flex-col gap-2 border-t border-border px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-muted-foreground tabular-nums">
            {rangeStart.toLocaleString()}–{rangeEnd.toLocaleString()} of{" "}
            {pagination.total.toLocaleString()}
          </p>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="h-7 px-2"
              disabled={pagination.page <= 1}
              onClick={() => pagination.onPageChange(pagination.page - 1)}
              aria-label="Previous page"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="text-xs text-muted-foreground tabular-nums">
              Page {pagination.page} of {pagination.totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              className="h-7 px-2"
              disabled={pagination.page >= pagination.totalPages}
              onClick={() => pagination.onPageChange(pagination.page + 1)}
              aria-label="Next page"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
