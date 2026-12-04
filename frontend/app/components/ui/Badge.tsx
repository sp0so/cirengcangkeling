import React from 'react';

export type BadgeTone = 'primary' | 'secondary' | 'success' | 'warning' | 'error' | 'neutral';

export interface BadgeProps {
  tone?: BadgeTone;
  dot?: boolean;
  icon?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

const TONE_CLASSES: Record<BadgeTone, string> = {
  primary: 'bg-[#F6ECF5] text-[#572154] border-[#E9CFE7]',
  secondary: 'bg-[#FFF486] text-[#353100] border-[#FAEA10]/60',
  success: 'bg-[#DCFCE7] text-[#14532D] border-[#15803D]/20',
  warning: 'bg-[#FEF3C7] text-[#78350F] border-[#B45309]/25',
  error: 'bg-[#FFDAD6] text-[#410002] border-[#BA1A1A]/25',
  neutral: 'bg-[#FAF5FA] text-[#50434D] border-[#DFC8DD]',
};

const DOT_CLASSES: Record<BadgeTone, string> = {
  primary: 'bg-[#7D3578]',
  secondary: 'bg-[#353100]',
  success: 'bg-[#15803D]',
  warning: 'bg-[#B45309]',
  error: 'bg-[#BA1A1A]',
  neutral: 'bg-[#82737E]',
};

export function Badge({
  tone = 'primary',
  dot = false,
  icon,
  children,
  className = '',
}: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-semibold leading-4 tracking-[0.2px] whitespace-nowrap ${TONE_CLASSES[tone]} ${className}`}
    >
      {dot && (
        <span
          className={`w-1.5 h-1.5 rounded-full shrink-0 ${DOT_CLASSES[tone]}`}
          aria-hidden="true"
        />
      )}
      {icon && <span className="shrink-0 inline-flex items-center">{icon}</span>}
      <span>{children}</span>
    </span>
  );
}

export type StockLevelStatus = 'available' | 'low' | 'out';

const STOCK_STATUS_MAP: Record<StockLevelStatus, { label: string; tone: BadgeTone }> = {
  available: { label: 'Tersedia', tone: 'success' },
  low: { label: 'Stok Menipis', tone: 'warning' },
  out: { label: 'Habis', tone: 'error' },
};

export function StatusBadge({ status }: { status: StockLevelStatus }) {
  const cfg = STOCK_STATUS_MAP[status];
  return (
    <Badge tone={cfg.tone} dot>
      {cfg.label}
    </Badge>
  );
}
