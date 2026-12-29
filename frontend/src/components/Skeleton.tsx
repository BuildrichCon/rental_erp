import React from 'react';

export const Skeleton: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div
    className={`animate-pulse rounded-md bg-slate-200/75 ${className}`}
    aria-hidden="true"
  />
);

export const KpiRowSkeleton: React.FC<{ count?: number }> = ({ count = 4 }) => (
  <div className={`grid grid-cols-2 lg:grid-cols-${count} gap-3`}>
    {Array.from({ length: count }).map((_, i) => (
      <div key={i} className="crm-card p-3.5 space-y-2">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-7 w-20" />
        <Skeleton className="h-2.5 w-28" />
      </div>
    ))}
  </div>
);

export const TableSkeletonRows: React.FC<{ rows?: number; cols?: number }> = ({
  rows = 6,
  cols = 6,
}) => (
  <>
    {Array.from({ length: rows }).map((_, r) => (
      <tr key={r} className="border-b border-slate-100">
        {Array.from({ length: cols }).map((__, c) => (
          <td key={c} className="py-3 px-4">
            <Skeleton
              className={`h-3.5 ${
                c === 0
                  ? 'w-20'
                  : c === cols - 1
                  ? 'w-16 ml-auto'
                  : c % 2 === 0
                  ? 'w-28'
                  : 'w-20'
              }`}
            />
          </td>
        ))}
      </tr>
    ))}
  </>
);

export const PageSkeleton: React.FC = () => (
  <div className="space-y-5 max-w-7xl mx-auto pb-8" role="status" aria-label="Loading page">
    {/* Header skeleton */}
    <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-5">
      <div className="space-y-2">
        <div className="flex items-center gap-3">
          <Skeleton className="h-6 w-48" />
          <Skeleton className="h-5 w-20 rounded" />
        </div>
        <Skeleton className="h-3.5 w-72 max-w-full" />
      </div>
      <div className="flex items-center gap-2">
        <Skeleton className="h-8 w-24 rounded-lg" />
        <Skeleton className="h-8 w-28 rounded-lg" />
      </div>
    </div>

    {/* KPI row skeleton */}
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
      {Array.from({ length: 4 }).map((_, i) => (
        <div key={i} className="crm-card p-3.5 space-y-2">
          <Skeleton className="h-3 w-24" />
          <Skeleton className="h-7 w-16" />
          <Skeleton className="h-2.5 w-28" />
        </div>
      ))}
    </div>

    {/* Filter bar skeleton */}
    <div className="crm-card p-3.5 flex flex-wrap items-center justify-between gap-3">
      <Skeleton className="h-8 w-full max-w-sm rounded-lg" />
      <div className="flex items-center gap-2">
        <Skeleton className="h-8 w-24 rounded-lg" />
        <Skeleton className="h-8 w-20 rounded-lg" />
      </div>
    </div>

    {/* Table skeleton */}
    <div className="crm-card overflow-hidden">
      <table className="w-full text-left text-xs border-collapse">
        <thead className="bg-slate-50 border-b border-slate-200">
          <tr>
            {Array.from({ length: 6 }).map((_, i) => (
              <th key={i} className="py-3 px-4">
                <Skeleton className="h-3 w-20" />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <TableSkeletonRows rows={6} cols={6} />
        </tbody>
      </table>
    </div>
  </div>
);
