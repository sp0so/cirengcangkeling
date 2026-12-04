'use client';

import React from 'react';
import Image from 'next/image';

export interface BrandLoaderProps {
  variant?: 'page' | 'inline' | 'compact';
  label?: string;
  sublabel?: string;
  className?: string;
}

export function BrandLoader({
  variant = 'page',
  label = 'Memuat data Cireng Cangkeling...',
  sublabel,
  className = '',
}: BrandLoaderProps) {
  if (variant === 'compact') {
    return (
      <span
        role="status"
        aria-live="polite"
        className={`inline-flex items-center gap-2 text-xs font-semibold text-[#572154] ${className}`}
      >
        <span
          className="h-4 w-4 rounded-full border-2 border-[#E9CFE7] border-t-[#7D3578] animate-spin"
          aria-hidden="true"
        />
        <span>{label}</span>
      </span>
    );
  }

  if (variant === 'inline') {
    return (
      <div
        role="status"
        aria-live="polite"
        className={`flex items-center gap-3 rounded-[16px] border border-[#DFC8DD] bg-[#FEFEFE] px-4 py-3 shadow-[0_4px_12px_rgba(87,33,84,0.08)] ${className}`}
      >
        <div className="relative h-9 w-9 shrink-0 rounded-[12px] bg-[#A04D9B] p-1 shadow-xs">
          <Image
            src="/images/logo-cireng-cangkeling.png"
            alt="Logo Cireng Cangkeling"
            fill
            sizes="36px"
            className="object-contain p-1"
          />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-[#231821] truncate">{label}</p>
          {sublabel && <p className="text-xs text-[#50434D] truncate">{sublabel}</p>}
        </div>
        <span
          className="h-5 w-5 shrink-0 rounded-full border-2 border-[#E9CFE7] border-t-[#7D3578] animate-spin"
          aria-hidden="true"
        />
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className={`min-h-[55vh] w-full flex flex-col items-center justify-center px-4 py-12 text-center ${className}`}
    >
      <div className="relative flex items-center justify-center mb-5">
        <div
          className="absolute h-24 w-24 rounded-[28px] border-2 border-[#FAEA10]/80 border-t-[#7D3578] animate-spin"
          aria-hidden="true"
        />
        <div className="relative h-18 w-18 rounded-[20px] bg-brand-gradient p-2.5 shadow-[0_12px_28px_rgba(87,33,84,0.22)]">
          <Image
            src="/images/logo-cireng-cangkeling.png"
            alt="Logo Cireng Cangkeling"
            fill
            sizes="72px"
            className="object-contain p-2"
            priority
          />
        </div>
      </div>
      <p className="text-sm font-semibold text-[#231821]">{label}</p>
      {sublabel && <p className="mt-1 text-xs text-[#50434D] max-w-xs">{sublabel}</p>}
    </div>
  );
}
