import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export const DEFAULT_PAGE_SIZE_OPTIONS = [10, 20, 25, 50, 100];

interface PaginationBarProps {
  page: number;
  limit: number;
  total: number;
  totalPages?: number;
  onPageChange: (page: number) => void;
  onLimitChange?: (limit: number) => void;
  pageSizeOptions?: number[];
}

function getPageItems(currentPage: number, totalPages: number): Array<number | 'ellipsis-left' | 'ellipsis-right'> {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }

  const items: Array<number | 'ellipsis-left' | 'ellipsis-right'> = [1];
  const windowStart = Math.max(2, currentPage - 1);
  const windowEnd = Math.min(totalPages - 1, currentPage + 1);

  if (windowStart > 2) {
    items.push('ellipsis-left');
  }

  for (let p = windowStart; p <= windowEnd; p++) {
    items.push(p);
  }

  if (windowEnd < totalPages - 1) {
    items.push('ellipsis-right');
  }

  items.push(totalPages);
  return items;
}

export const PaginationBar: React.FC<PaginationBarProps> = ({
  page,
  limit,
  total,
  totalPages,
  onPageChange,
  onLimitChange,
  pageSizeOptions = DEFAULT_PAGE_SIZE_OPTIONS,
}) => {
  if (total === 0) return null;

  const computedTotalPages = Math.max(1, totalPages ?? Math.ceil(total / limit));
  const safePage = Math.min(Math.max(1, page), computedTotalPages);
  const start = (safePage - 1) * limit + 1;
  const end = Math.min(total, safePage * limit);
  const pageItems = getPageItems(safePage, computedTotalPages);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 border-t border-slate-200 bg-slate-50/70 text-xs text-slate-600 no-print">
      <div className="flex flex-wrap items-center gap-3">
        <span className="tabular-nums">
          Showing <strong className="text-slate-900">{start}–{end}</strong> of{' '}
          <strong className="text-slate-900">{total}</strong>
        </span>
        {onLimitChange && (
          <label className="inline-flex items-center gap-1.5 text-slate-600">
            <span className="text-slate-400">|</span>
            <span>Show</span>
            <select
              value={limit}
              onChange={(e) => {
                const nextLimit = Number(e.target.value);
                onLimitChange(nextLimit);
              }}
              aria-label="Records per page"
              className="px-2 py-1 rounded border border-slate-300 bg-white text-slate-800 text-xs font-medium focus:outline-none focus:ring-1 focus:ring-slate-400 cursor-pointer"
            >
              {pageSizeOptions.map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
            <span>per page</span>
          </label>
        )}
      </div>

      <div className="flex items-center gap-1 flex-wrap">
        <button
          type="button"
          disabled={safePage <= 1}
          onClick={() => onPageChange(safePage - 1)}
          className="inline-flex items-center space-x-0.5 px-2.5 py-1 rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          <span>Prev</span>
        </button>

        {pageItems.map((item) => {
          if (item === 'ellipsis-left' || item === 'ellipsis-right') {
            return (
              <span key={item} className="px-1.5 py-1 text-slate-400 select-none">
                ...
              </span>
            );
          }
          const isActive = item === safePage;
          return (
            <button
              key={item}
              type="button"
              aria-current={isActive ? 'page' : undefined}
              onClick={() => {
                if (!isActive) onPageChange(item);
              }}
              className={`min-w-[28px] px-2 py-1 rounded border text-xs font-medium tabular-nums transition-colors cursor-pointer ${
                isActive
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
              }`}
            >
              {item}
            </button>
          );
        })}

        <button
          type="button"
          disabled={safePage >= computedTotalPages}
          onClick={() => onPageChange(safePage + 1)}
          className="inline-flex items-center space-x-0.5 px-2.5 py-1 rounded border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
        >
          <span>Next</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
