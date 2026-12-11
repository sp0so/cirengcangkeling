'use client';

import React, { useEffect, useRef } from 'react';
import Image from 'next/image';
import gsap from 'gsap';
import { prefersReducedMotion } from '../../lib/motion';

export interface BrandLoaderProps {
  variant?: 'overlay' | 'page' | 'inline' | 'compact';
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
  const ringRef = useRef<HTMLDivElement>(null);
  const pulseRef = useRef<HTMLDivElement>(null);
  const emblemRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if ((variant !== 'page' && variant !== 'overlay') || prefersReducedMotion()) {
      return;
    }

    const ctx = gsap.context(() => {
      if (ringRef.current) {
        gsap.to(ringRef.current, {
          rotation: 360,
          duration: 1.8,
          repeat: -1,
          ease: 'none',
        });
      }
      if (pulseRef.current) {
        gsap.fromTo(
          pulseRef.current,
          { scale: 0.94, opacity: 0.5 },
          {
            scale: 1.08,
            opacity: 0.9,
            duration: 1.15,
            repeat: -1,
            yoyo: true,
            ease: 'sine.inOut',
          }
        );
      }
      if (emblemRef.current) {
        gsap.fromTo(
          emblemRef.current,
          { scale: 0.97 },
          {
            scale: 1.03,
            duration: 1.15,
            repeat: -1,
            yoyo: true,
            ease: 'sine.inOut',
          }
        );
      }
    });

    return () => {
      ctx.revert();
    };
  }, [variant]);

  if (variant === 'compact') {
    return (
      <span
        role="status"
        aria-live="polite"
        className={`inline-flex items-center gap-2 text-xs font-semibold text-[#572154] ${className}`}
      >
        <span
          className="h-4 w-4 rounded-full border-2 border-[#E9CFE7] border-t-[#7D3578] animate-spin motion-reduce:animate-none"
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
          className="h-5 w-5 shrink-0 rounded-full border-2 border-[#E9CFE7] border-t-[#7D3578] animate-spin motion-reduce:animate-none"
          aria-hidden="true"
        />
      </div>
    );
  }

  const emblemMarkup = (
    <div className="relative flex items-center justify-center mb-4">
      <div
        ref={pulseRef}
        className="absolute h-24 w-24 rounded-[28px] bg-gradient-to-tr from-[#A04D9B]/20 via-[#E9CFE7]/45 to-[#FAEA10]/30 blur-[1px]"
        aria-hidden="true"
      />
      <div
        ref={ringRef}
        className="absolute h-22 w-22 rounded-[26px] border-[2.5px] border-[#E9CFE7] border-t-[#FAEA10] border-r-[#A04D9B]"
        aria-hidden="true"
      />
      <div
        ref={emblemRef}
        className="relative h-16 w-16 rounded-[18px] bg-brand-gradient p-2 shadow-[0_12px_28px_rgba(87,33,84,0.24)] border border-[#FEFEFE]/25"
      >
        <Image
          src="/images/logo-cireng-cangkeling.png"
          alt="Logo Cireng Cangkeling"
          fill
          sizes="64px"
          className="object-contain p-1.5"
          priority
        />
      </div>
    </div>
  );

  if (variant === 'overlay') {
    return (
      <div
        role="status"
        aria-live="polite"
        aria-busy="true"
        className={`rounded-[24px] border border-[#DFC8DD] bg-[#FEFEFE]/95 backdrop-blur-md px-7 py-6 shadow-[0_20px_48px_rgba(87,33,84,0.22)] flex flex-col items-center text-center max-w-xs w-full ${className}`}
      >
        {emblemMarkup}
        <p className="text-sm font-bold text-[#231821]">{label}</p>
        {sublabel && <p className="mt-1 text-xs text-[#6B5A68]">{sublabel}</p>}
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className={`min-h-[55vh] w-full flex flex-col items-center justify-center px-4 py-12 text-center ${className}`}
    >
      {emblemMarkup}
      <p className="text-sm font-semibold text-[#231821]">{label}</p>
      {sublabel && <p className="mt-1 text-xs text-[#50434D] max-w-xs">{sublabel}</p>}
    </div>
  );
}
