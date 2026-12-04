'use client';

import React, { useId } from 'react';
import { motion } from 'motion/react';
import { motionTokens } from '../../lib/motion';

export interface TabItem {
  id: string;
  label: string;
  badge?: string | number;
  disabled?: boolean;
}

export interface TabsProps {
  items: TabItem[];
  activeId: string;
  onChange: (id: string) => void;
  ariaLabel: string;
  className?: string;
}

export function Tabs({ items, activeId, onChange, ariaLabel, className = '' }: TabsProps) {
  const layoutGroupId = useId();

  const handleKeyDown = (e: React.KeyboardEvent, index: number) => {
    const enabled = items.filter((item) => !item.disabled);
    if (enabled.length === 0) return;

    let nextIndex = -1;
    if (e.key === 'ArrowRight') {
      nextIndex = (index + 1) % items.length;
    } else if (e.key === 'ArrowLeft') {
      nextIndex = (index - 1 + items.length) % items.length;
    } else if (e.key === 'Home') {
      nextIndex = 0;
    } else if (e.key === 'End') {
      nextIndex = items.length - 1;
    }

    if (nextIndex >= 0 && !items[nextIndex]?.disabled) {
      e.preventDefault();
      onChange(items[nextIndex].id);
    }
  };

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`inline-flex flex-wrap items-center gap-1 p-1.5 rounded-[16px] bg-[#F6ECF5] border border-[#DFC8DD] ${className}`}
    >
      {items.map((item, idx) => {
        const isActive = item.id === activeId;
        return (
          <button
            key={item.id}
            role="tab"
            type="button"
            aria-selected={isActive}
            disabled={item.disabled}
            tabIndex={isActive ? 0 : -1}
            onClick={() => onChange(item.id)}
            onKeyDown={(e) => handleKeyDown(e, idx)}
            className={`cc-focus-ring relative min-h-[38px] px-4 py-1.5 rounded-[12px] text-xs font-semibold tracking-[0.15px] transition-colors duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
              isActive ? 'text-[#FEFEFE]' : 'text-[#50434D] hover:text-[#231821]'
            }`}
          >
            {isActive && (
              <motion.span
                layoutId={`tab-pill-${layoutGroupId}`}
                transition={{
                  duration: motionTokens.duration.normal,
                  ease: motionTokens.ease.surfaceEnter,
                }}
                className="absolute inset-0 rounded-[12px] bg-[#7D3578] shadow-[0_2px_8px_rgba(87,33,84,0.2)]"
                aria-hidden="true"
              />
            )}
            <span className="relative z-10 inline-flex items-center gap-1.5">
              <span>{item.label}</span>
              {item.badge !== undefined && (
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[11px] tabular-nums ${
                    isActive
                      ? 'bg-[#FAEA10] text-[#241022]'
                      : 'bg-[#E9CFE7] text-[#572154]'
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}
