'use client';

import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { motionTokens } from '../../lib/motion';
import { IconAlertTriangle, IconCheckCircle, IconClose, IconInfo } from '../Icons';

export type ToastTone = 'success' | 'error' | 'warning' | 'info';

export interface ToastMessage {
  id: string;
  tone: ToastTone;
  title?: string;
  message: string;
}

const TONE_STYLES: Record<ToastTone, { box: string; iconColor: string }> = {
  success: {
    box: 'bg-[#FEFEFE] border-[#15803D]/30 text-[#14532D]',
    iconColor: 'text-[#15803D] bg-[#DCFCE7]',
  },
  error: {
    box: 'bg-[#FEFEFE] border-[#BA1A1A]/35 text-[#410002]',
    iconColor: 'text-[#BA1A1A] bg-[#FFDAD6]',
  },
  warning: {
    box: 'bg-[#FEFEFE] border-[#B45309]/35 text-[#78350F]',
    iconColor: 'text-[#B45309] bg-[#FEF3C7]',
  },
  info: {
    box: 'bg-[#FEFEFE] border-[#DFC8DD] text-[#231821]',
    iconColor: 'text-[#7D3578] bg-[#F6ECF5]',
  },
};

function ToastIcon({ tone }: { tone: ToastTone }) {
  if (tone === 'success') return <IconCheckCircle size={18} aria-hidden="true" />;
  if (tone === 'error' || tone === 'warning') return <IconAlertTriangle size={18} aria-hidden="true" />;
  return <IconInfo size={18} aria-hidden="true" />;
}

export function ToastViewport({
  toasts,
  onDismiss,
}: {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}) {
  return (
    <div
      aria-live="polite"
      aria-relevant="additions removals"
      className="fixed bottom-4 right-4 z-[60] flex flex-col gap-2.5 max-w-sm w-[calc(100vw-2rem)] pointer-events-none"
    >
      <AnimatePresence initial={false}>
        {toasts.map((toast) => {
          const style = TONE_STYLES[toast.tone];
          return (
            <motion.div
              key={toast.id}
              role={toast.tone === 'error' ? 'alert' : 'status'}
              initial={{ opacity: 0, y: 12, scale: 0.97 }}
              animate={{
                opacity: 1,
                y: 0,
                scale: 1,
                transition: {
                  duration: motionTokens.duration.normal,
                  ease: motionTokens.ease.surfaceEnter,
                },
              }}
              exit={{
                opacity: 0,
                y: 8,
                scale: 0.97,
                transition: {
                  duration: motionTokens.duration.exit,
                  ease: motionTokens.ease.surfaceExit,
                },
              }}
              className={`pointer-events-auto rounded-[16px] border p-3.5 shadow-[0_12px_28px_rgba(87,33,84,0.16)] flex items-start gap-3 ${style.box}`}
            >
              <span
                className={`h-8 w-8 rounded-[10px] inline-flex items-center justify-center shrink-0 ${style.iconColor}`}
              >
                <ToastIcon tone={toast.tone} />
              </span>
              <div className="min-w-0 flex-1 text-xs leading-[18px]">
                {toast.title && <p className="font-semibold">{toast.title}</p>}
                <p className="text-[#50434D]">{toast.message}</p>
              </div>
              <button
                type="button"
                onClick={() => onDismiss(toast.id)}
                aria-label="Tutup notifikasi"
                className="cc-focus-ring rounded-[8px] p-1 text-[#82737E] hover:text-[#231821] hover:bg-[#F6ECF5] transition-colors cursor-pointer"
              >
                <IconClose size={14} aria-hidden="true" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
