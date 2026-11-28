import { ChevronLeft, ChevronRight } from "lucide-react";

import { Button } from "@/components/ui/button";
import { formatNumber } from "@/lib/format";

type PaginationProps = {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  onPageChange: (page: number) => void;
};

export function Pagination({
  page,
  pageSize,
  total,
  totalPages,
  onPageChange,
}: PaginationProps) {
  if (total === 0) return null;
  const safeTotalPages = Math.max(totalPages, 1);
  const isOutOfRange = page > safeTotalPages;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);

  return (
    <nav
      aria-label="Pagination"
      className="flex flex-col items-center justify-between gap-3 px-4 py-3 text-sm sm:flex-row"
    >
      <p className="text-muted-foreground" aria-live="polite">
        {isOutOfRange ? (
          <>
            Showing <span className="font-medium text-foreground">0</span> of{" "}
            <span className="font-medium text-foreground">
              {formatNumber(total)}
            </span>
          </>
        ) : (
          <>
            Showing{" "}
            <span className="font-medium text-foreground">
              {formatNumber(from)}
            </span>
            –
            <span className="font-medium text-foreground">
              {formatNumber(to)}
            </span>{" "}
            of{" "}
            <span className="font-medium text-foreground">
              {formatNumber(total)}
            </span>
          </>
        )}
      </p>
      <div className="flex items-center gap-2">
        <Button
          variant="secondary"
          size="sm"
          disabled={page <= 1}
          onClick={() =>
            onPageChange(Math.max(1, Math.min(page - 1, safeTotalPages)))
          }
        >
          <ChevronLeft aria-hidden />
          Previous
        </Button>
        <span className="text-muted-foreground">
          Page {page} of {safeTotalPages}
        </span>
        <Button
          variant="secondary"
          size="sm"
          disabled={page >= safeTotalPages}
          onClick={() => onPageChange(page + 1)}
        >
          Next
          <ChevronRight aria-hidden />
        </Button>
      </div>
    </nav>
  );
}
