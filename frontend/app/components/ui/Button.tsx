'use client';

import React from 'react';
import { IconSpinner } from '../Icons';

export type ButtonVariant =
  | 'primary'
  | 'secondary'
  | 'outline'
  | 'outline-inverse'
  | 'ghost'
  | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  loadingText?: string;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-[#FAEA10] text-[#241022] hover:bg-[#EFE00A] active:scale-[0.98] shadow-[0_4px_12px_rgba(87,33,84,0.12)] border border-transparent',
  secondary:
    'bg-[#7D3578] text-[#FEFEFE] hover:bg-[#572154] active:scale-[0.98] shadow-[0_4px_12px_rgba(87,33,84,0.14)] border border-transparent',
  outline:
    'bg-[#FEFEFE] text-[#231821] border border-[#DFC8DD] hover:bg-[#FAF5FA] hover:border-[#A04D9B] active:scale-[0.98]',
  'outline-inverse':
    'bg-[#572154]/55 text-[#FEFEFE] border border-[#FEFEFE]/35 hover:bg-[#FEFEFE]/20 hover:border-[#FEFEFE]/60 active:scale-[0.98]',
  ghost:
    'bg-transparent text-[#572154] hover:bg-[#F6ECF5] active:scale-[0.98] border border-transparent',
  danger:
    'bg-[#BA1A1A] text-white hover:bg-[#93000A] active:scale-[0.98] shadow-[0_4px_12px_rgba(186,26,26,0.18)] border border-transparent',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'min-h-[40px] px-3.5 text-xs gap-1.5 rounded-[12px]',
  md: 'min-h-[44px] px-5 text-sm gap-2 rounded-[14px]',
  lg: 'min-h-[48px] px-6 text-sm gap-2.5 rounded-[14px]',
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = 'primary',
    size = 'md',
    loading = false,
    loadingText,
    leftIcon,
    rightIcon,
    disabled,
    className = '',
    children,
    type = 'button',
    ...props
  },
  ref
) {
  const isDisabled = disabled || loading;

  return (
    <button
      ref={ref}
      type={type}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      className={`cc-focus-ring inline-flex items-center justify-center font-semibold tracking-[0.1px] transition-[background-color,border-color,transform,box-shadow] duration-150 ease-out cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed disabled:transform-none select-none ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`}
      {...props}
    >
      {loading ? (
        <IconSpinner size={16} className="animate-spin shrink-0" aria-hidden="true" />
      ) : (
        leftIcon && <span className="shrink-0 inline-flex items-center">{leftIcon}</span>
      )}
      <span>{loading && loadingText ? loadingText : children}</span>
      {!loading && rightIcon && (
        <span className="shrink-0 inline-flex items-center">{rightIcon}</span>
      )}
    </button>
  );
});

export interface IconButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  variant?: ButtonVariant;
  size?: 'sm' | 'md';
  loading?: boolean;
}

export const IconButton = React.forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  {
    label,
    variant = 'outline',
    size = 'md',
    loading = false,
    disabled,
    className = '',
    children,
    type = 'button',
    ...props
  },
  ref
) {
  const sizeCls = size === 'sm' ? 'h-10 w-10 rounded-[12px]' : 'h-11 w-11 rounded-[12px]';
  return (
    <button
      ref={ref}
      type={type}
      aria-label={label}
      title={label}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={`cc-focus-ring inline-flex items-center justify-center transition-[background-color,border-color,transform] duration-150 ease-out cursor-pointer disabled:opacity-55 disabled:cursor-not-allowed ${VARIANT_CLASSES[variant]} ${sizeCls} ${className}`}
      {...props}
    >
      {loading ? <IconSpinner size={16} className="animate-spin" aria-hidden="true" /> : children}
    </button>
  );
});
