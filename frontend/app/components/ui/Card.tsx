import React from 'react';
import { Skeleton } from '../feedback/Skeleton';

export type CardVariant = 'elevated' | 'glass' | 'highlight' | 'interactive';

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: CardVariant;
  padding?: 'none' | 'sm' | 'md' | 'lg';
}

const VARIANT_CLASSES: Record<CardVariant, string> = {
  elevated:
    'bg-[#FEFEFE] border border-[#DFC8DD] shadow-[0_4px_12px_rgba(87,33,84,0.08)]',
  glass: 'glass-surface',
  highlight:
    'bg-brand-gradient text-[#FEFEFE] border border-[#FEFEFE]/20 shadow-[0_12px_28px_rgba(87,33,84,0.18)]',
  interactive:
    'bg-[#FEFEFE] border border-[#DFC8DD] shadow-[0_4px_12px_rgba(87,33,84,0.08)] transition-[transform,box-shadow,border-color] duration-150 ease-out hover:-translate-y-0.5 hover:border-[#C98DC5] hover:shadow-[0_10px_24px_rgba(87,33,84,0.12)]',
};

const PADDING_CLASSES = {
  none: '',
  sm: 'p-4',
  md: 'p-5',
  lg: 'p-6',
};

export function Card({
  variant = 'elevated',
  padding = 'md',
  className = '',
  children,
  ...props
}: CardProps) {
  return (
    <div
      className={`rounded-[20px] ${VARIANT_CLASSES[variant]} ${PADDING_CLASSES[padding]} ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardHeader({
  className = '',
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return <div className={`flex items-start justify-between gap-3 mb-4 ${className}`}>{children}</div>;
}

export function CardTitle({
  className = '',
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return <h3 className={`text-base font-semibold leading-6 text-[#231821] ${className}`}>{children}</h3>;
}

export function CardDescription({
  className = '',
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return <p className={`text-xs leading-[18px] text-[#50434D] ${className}`}>{children}</p>;
}

export interface KpiCardProps {
  label: string;
  value: string | number | null;
  caption?: string;
  icon?: React.ReactNode;
  variant?: 'default' | 'brand' | 'warning';
  loading?: boolean;
  error?: string | null;
  onClick?: () => void;
}

export function KpiCard({
  label,
  value,
  caption,
  icon,
  variant = 'default',
  loading = false,
  error = null,
  onClick,
}: KpiCardProps) {
  const isBrand = variant === 'brand';
  const surfaceClass = isBrand
    ? 'bg-brand-gradient text-[#FEFEFE] border border-[#FEFEFE]/20 shadow-[0_12px_28px_rgba(87,33,84,0.18)]'
    : 'bg-[#FEFEFE] text-[#231821] border border-[#DFC8DD] shadow-[0_4px_12px_rgba(87,33,84,0.08)]';

  const content = (
    <div className="flex flex-col justify-between gap-3 h-full text-left">
      <div className="flex items-start justify-between gap-2">
        <span
          className={`text-xs font-semibold leading-4 tracking-[0.2px] ${
            isBrand ? 'text-[#F6ECF5]' : 'text-[#50434D]'
          }`}
        >
          {label}
        </span>
        {icon && (
          <span
            className={`w-9 h-9 rounded-[12px] inline-flex items-center justify-center shrink-0 ${
              isBrand
                ? 'bg-[#FEFEFE]/15 text-[#FEFEFE]'
                : variant === 'warning'
                ? 'bg-[#FEF3C7] text-[#B45309]'
                : 'bg-[#F6ECF5] text-[#7D3578]'
            }`}
          >
            {icon}
          </span>
        )}
      </div>

      {loading ? (
        <div className="space-y-2">
          <Skeleton className="h-7 w-28" />
          <Skeleton className="h-3.5 w-36" />
        </div>
      ) : error ? (
        <p className={`text-xs font-medium ${isBrand ? 'text-[#FFDAD6]' : 'text-[#BA1A1A]'}`}>
          {error}
        </p>
      ) : (
        <div>
          <p
            className={`text-2xl font-bold leading-8 tracking-[-0.15px] tabular-nums ${
              isBrand
                ? 'text-[#FEFEFE]'
                : variant === 'warning'
                ? 'text-[#B45309]'
                : 'text-[#231821]'
            }`}
          >
            {value === null ? 'Belum tersedia' : value}
          </p>
          {caption && (
            <p
              className={`mt-1 text-xs leading-[18px] ${
                isBrand ? 'text-[#E9CFE7]' : 'text-[#50434D]'
              }`}
            >
              {caption}
            </p>
          )}
        </div>
      )}
    </div>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`cc-focus-ring w-full rounded-[20px] p-5 cursor-pointer transition-[transform,box-shadow] duration-150 ease-out hover:-translate-y-0.5 ${surfaceClass}`}
      >
        {content}
      </button>
    );
  }

  return <div className={`rounded-[20px] p-5 ${surfaceClass}`}>{content}</div>;
}
