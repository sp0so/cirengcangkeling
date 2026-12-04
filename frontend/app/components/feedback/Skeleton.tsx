import React from 'react';

export interface SkeletonProps {
  className?: string;
}

export function Skeleton({ className = 'h-4 w-full' }: SkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={`skeleton-shimmer rounded-[12px] ${className}`}
    />
  );
}

export function KpiSkeleton() {
  return (
    <div className="rounded-[20px] border border-[#DFC8DD] bg-[#FEFEFE] p-5 space-y-3 shadow-[0_4px_12px_rgba(87,33,84,0.06)]">
      <div className="flex items-center justify-between">
        <Skeleton className="h-3.5 w-24" />
        <Skeleton className="h-9 w-9 rounded-[12px]" />
      </div>
      <Skeleton className="h-7 w-32" />
      <Skeleton className="h-3 w-40" />
    </div>
  );
}

export function ProductCardSkeleton() {
  return (
    <div className="rounded-[24px] border border-[#DFC8DD] bg-[#FEFEFE] p-4 space-y-3 shadow-[0_4px_12px_rgba(87,33,84,0.06)]">
      <Skeleton className="h-44 w-full rounded-[16px]" />
      <Skeleton className="h-4 w-20 rounded-full" />
      <Skeleton className="h-5 w-3/4" />
      <div className="flex items-center justify-between pt-2">
        <Skeleton className="h-5 w-24" />
        <Skeleton className="h-10 w-24 rounded-[14px]" />
      </div>
    </div>
  );
}

export function TableSkeleton({ rows = 5, cols = 5 }: { rows?: number; cols?: number }) {
  return (
    <div className="rounded-[20px] border border-[#DFC8DD] bg-[#FEFEFE] p-4 space-y-3">
      <div className="grid gap-3" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
        {Array.from({ length: cols }).map((_, idx) => (
          <Skeleton key={`hdr-${idx}`} className="h-4 w-3/4" />
        ))}
      </div>
      <div className="space-y-2.5 pt-2 border-t border-[#F6ECF5]">
        {Array.from({ length: rows }).map((_, rIdx) => (
          <div
            key={`row-${rIdx}`}
            className="grid gap-3 py-1.5"
            style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
          >
            {Array.from({ length: cols }).map((__, cIdx) => (
              <Skeleton key={`cell-${rIdx}-${cIdx}`} className="h-4 w-full" />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function ChartSkeleton() {
  return (
    <div className="rounded-[20px] border border-[#DFC8DD] bg-[#FEFEFE] p-5 space-y-4">
      <div className="flex items-center justify-between">
        <Skeleton className="h-5 w-44" />
        <Skeleton className="h-6 w-16 rounded-full" />
      </div>
      <div className="h-48 flex items-end gap-3 pt-4">
        {[48, 65, 52, 78, 86, 94, 90].map((pct, idx) => (
          <div key={idx} className="flex-1 h-full flex items-end">
            <div
              aria-hidden="true"
              className="skeleton-shimmer w-full rounded-t-[10px]"
              style={{ height: `${pct}%` }}
            />
          </div>
        ))}
      </div>
    </div>
  );
}
