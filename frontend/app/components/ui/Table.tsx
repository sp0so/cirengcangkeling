'use client';

import React from 'react';
import { TableSkeleton } from '../feedback/Skeleton';
import { EmptyState, ErrorState } from '../feedback/StateView';

export interface TableColumn<T> {
  key: string;
  header: string;
  align?: 'left' | 'right' | 'center';
  className?: string;
  render: (row: T) => React.ReactNode;
}

export type Column<T> = TableColumn<T>;

export interface DataTableProps<T> {
  columns: TableColumn<T>[];
  data: T[];
  rowKey: (row: T) => string;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  emptyTitle?: string;
  emptyDescription?: string;
  caption?: string;
}

export function DataTable<T>({
  columns,
  data,
  rowKey,
  loading = false,
  error = null,
  onRetry,
  emptyTitle = 'Belum ada data',
  emptyDescription = 'Data akan tampil di sini setelah pencatatan tersedia.',
  caption,
}: DataTableProps<T>) {
  if (loading) {
    return <TableSkeleton rows={5} cols={Math.max(columns.length, 3)} />;
  }

  if (error) {
    return <ErrorState title="Gagal memuat tabel" description={error} onRetry={onRetry} />;
  }

  if (data.length === 0) {
    return <EmptyState title={emptyTitle} description={emptyDescription} />;
  }

  return (
    <div className="rounded-[20px] border border-[#DFC8DD] bg-[#FEFEFE] shadow-[0_4px_12px_rgba(87,33,84,0.08)] overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-sm">
          {caption && <caption className="sr-only">{caption}</caption>}
          <thead>
            <tr className="bg-[#FAF5FA] border-b border-[#DFC8DD]">
              {columns.map((col) => (
                <th
                  key={col.key}
                  scope="col"
                  className={`px-4 py-3 text-xs font-semibold tracking-[0.2px] text-[#50434D] whitespace-nowrap ${
                    col.align === 'right'
                      ? 'text-right'
                      : col.align === 'center'
                      ? 'text-center'
                      : 'text-left'
                  } ${col.className || ''}`}
                >
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F6ECF5]">
            {data.map((row) => (
              <tr
                key={rowKey(row)}
                className="transition-colors duration-150 ease-out hover:bg-[#FAF5FA]"
              >
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={`px-4 py-3.5 text-sm text-[#231821] align-middle ${
                      col.align === 'right'
                        ? 'text-right tabular-nums'
                        : col.align === 'center'
                        ? 'text-center'
                        : 'text-left'
                    } ${col.className || ''}`}
                  >
                    {col.render(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
