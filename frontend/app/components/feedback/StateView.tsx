'use client';

import React from 'react';
import { Button } from '../ui/Button';
import { IconAlertTriangle, IconInfo, IconRefresh } from '../Icons';

export interface EmptyStateProps {
  title: string;
  description: string;
  icon?: React.ReactNode;
  actionLabel?: string;
  onAction?: () => void;
  className?: string;
}

export function EmptyState({
  title,
  description,
  icon,
  actionLabel,
  onAction,
  className = '',
}: EmptyStateProps) {
  return (
    <div
      className={`rounded-[20px] border border-dashed border-[#DFC8DD] bg-[#FAF5FA] p-8 text-center flex flex-col items-center justify-center gap-3 ${className}`}
    >
      <div className="h-12 w-12 rounded-[14px] bg-[#F6ECF5] text-[#7D3578] inline-flex items-center justify-center">
        {icon || <IconInfo size={22} aria-hidden="true" />}
      </div>
      <div className="space-y-1 max-w-md">
        <h3 className="text-base font-semibold text-[#231821]">{title}</h3>
        <p className="text-sm text-[#50434D]">{description}</p>
      </div>
      {actionLabel && onAction && (
        <Button variant="secondary" size="sm" onClick={onAction} className="mt-1">
          {actionLabel}
        </Button>
      )}
    </div>
  );
}

export interface ErrorStateProps {
  title?: string;
  description?: string;
  onRetry?: () => void;
  retryLabel?: string;
  className?: string;
}

export function ErrorState({
  title = 'Gagal memuat data',
  description = 'Terjadi kendala saat menghubungkan ke layanan. Silakan coba beberapa saat lagi.',
  onRetry,
  retryLabel = 'Coba Lagi',
  className = '',
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className={`rounded-[20px] border border-[#BA1A1A]/25 bg-[#FFDAD6]/40 p-6 text-center flex flex-col items-center justify-center gap-3 ${className}`}
    >
      <div className="h-12 w-12 rounded-[14px] bg-[#FFDAD6] text-[#BA1A1A] inline-flex items-center justify-center">
        <IconAlertTriangle size={22} aria-hidden="true" />
      </div>
      <div className="space-y-1 max-w-md">
        <h3 className="text-base font-semibold text-[#410002]">{title}</h3>
        <p className="text-sm text-[#50434D]">{description}</p>
      </div>
      {onRetry && (
        <Button
          variant="outline"
          size="sm"
          onClick={onRetry}
          leftIcon={<IconRefresh size={15} aria-hidden="true" />}
        >
          {retryLabel}
        </Button>
      )}
    </div>
  );
}

export function PartialDataBanner({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div
      role="status"
      className="rounded-[16px] border border-[#B45309]/25 bg-[#FEF3C7] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
    >
      <div className="flex items-start gap-2.5">
        <span className="text-[#B45309] mt-0.5 shrink-0">
          <IconInfo size={18} aria-hidden="true" />
        </span>
        <div className="text-xs leading-[18px] text-[#78350F]">
          <p className="font-semibold">{title}</p>
          <p>{description}</p>
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
