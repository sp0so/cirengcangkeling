'use client';

import React, { useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import type { AppRole } from '../../lib/contracts';
import {
  getLocalLoginCredential,
  type LocalLoginCredential,
} from '../../lib/fixtures/localLoginCredentials';
import { motionTokens } from '../../lib/motion';
import { useSessionAndToast } from '../../lib/state/SessionContext';
import { IconCheck, IconCopy, IconInfo, IconSparkles } from '../../components/Icons';

export interface LoginInfoPanelProps {
  selectedRole: AppRole | null;
  disabled?: boolean;
  onUseAccount: (email: string, password: string) => void;
}

export function LoginInfoPanel({
  selectedRole,
  disabled = false,
  onUseAccount,
}: LoginInfoPanelProps) {
  const shouldReduceMotion = useReducedMotion();
  const { showToast } = useSessionAndToast();

  const [copiedState, setCopiedState] = useState<{
    role: AppRole;
    field: 'email' | 'password';
  } | null>(null);
  const [liveState, setLiveState] = useState<{ role: AppRole; text: string } | null>(null);

  if (process.env.NODE_ENV === 'production') {
    return null;
  }

  const credential: LocalLoginCredential | null = selectedRole
    ? getLocalLoginCredential(selectedRole)
    : null;

  const copiedField = copiedState?.role === selectedRole ? copiedState.field : null;
  const liveStatus = liveState?.role === selectedRole ? liveState.text : '';
  const heading =
    selectedRole === 'owner'
      ? 'Informasi Login Owner'
      : selectedRole === 'kasir'
      ? 'Informasi Login Kasir'
      : 'Informasi Login';

  const handleCopy = async (field: 'email' | 'password', value: string) => {
    if (!credential) return;
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error('Clipboard API tidak tersedia di browser ini.');
      }
      await navigator.clipboard.writeText(value);
      setCopiedState({ role: credential.role, field });
      const label = field === 'email' ? 'Email' : 'Kata sandi';
      setLiveState({
        role: credential.role,
        text: `${label} berhasil disalin.`,
      });
      showToast(`${label} disalin.`, 'success');
      window.setTimeout(() => {
        setCopiedState((prev) =>
          prev?.role === credential.role && prev?.field === field ? null : prev
        );
      }, 2000);
    } catch {
      showToast('Gagal menyalin ke papan klip.', 'error');
    }
  };

  const handleAutofill = () => {
    if (!credential) return;
    onUseAccount(credential.email, credential.password);
    setLiveState({
      role: credential.role,
      text: `${credential.title} atas nama ${credential.fullName} diisikan ke formulir.`,
    });
    showToast(`${credential.title} diisikan ke form.`, 'info');
  };

  const transition = shouldReduceMotion
    ? { duration: 0.01 }
    : { duration: motionTokens.duration.normal, ease: motionTokens.ease.surfaceEnter };

  const exitTransition = shouldReduceMotion
    ? { duration: 0.01 }
    : { duration: motionTokens.duration.exit, ease: motionTokens.ease.surfaceExit };

  return (
    <AnimatePresence initial={false}>
      {selectedRole && (
        <motion.div
          key="login-info-container"
          layout={!shouldReduceMotion}
          initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto', transition }}
          exit={
            shouldReduceMotion
              ? { opacity: 0 }
              : { opacity: 0, height: 0, transition: exitTransition }
          }
          className="overflow-hidden"
        >
          <div
            aria-label={heading}
            className="rounded-[16px] bg-[#F6ECF5] border border-[#E9CFE7] p-3.5 sm:p-4 flex flex-col gap-2.5"
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={selectedRole}
                initial={shouldReduceMotion ? { opacity: 1 } : { opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0, transition }}
                exit={
                  shouldReduceMotion
                    ? { opacity: 0 }
                    : { opacity: 0, y: -4, transition: exitTransition }
                }
                className="flex flex-col gap-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs sm:text-sm font-bold text-[#572154]">
                    {heading}
                  </h3>
                  {credential && (
                    <motion.button
                      type="button"
                      disabled={disabled}
                      onClick={handleAutofill}
                      whileHover={shouldReduceMotion ? undefined : { scale: 1.02 }}
                      whileTap={shouldReduceMotion ? undefined : { scale: 0.97 }}
                      className="cc-focus-ring inline-flex items-center gap-1.5 min-h-[34px] px-3 rounded-[10px] bg-[#7D3578] text-[#FEFEFE] hover:bg-[#572154] text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <IconSparkles size={13} aria-hidden="true" />
                      <span>Gunakan Akun Ini</span>
                    </motion.button>
                  )}
                </div>

                {credential ? (
                  <div className="grid grid-cols-1 gap-2">
                    <div className="grid grid-cols-2 gap-2">
                      <div className="rounded-[12px] bg-[#FEFEFE]/90 border border-[#E9CFE7] px-3 py-1.5 min-w-0">
                        <span className="block text-[10px] font-semibold uppercase tracking-wide text-[#6B5A68]">
                          Nama
                        </span>
                        <span className="block text-xs font-semibold text-[#231821] truncate">
                          {credential.fullName}
                        </span>
                      </div>
                      <div className="rounded-[12px] bg-[#FEFEFE]/90 border border-[#E9CFE7] px-3 py-1.5 min-w-0">
                        <span className="block text-[10px] font-semibold uppercase tracking-wide text-[#6B5A68]">
                          Peran
                        </span>
                        <span className="block text-xs font-semibold text-[#572154] truncate">
                          {credential.displayRole}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 rounded-[12px] bg-[#FEFEFE]/90 border border-[#E9CFE7] px-3 py-2">
                      <div className="min-w-0">
                        <span className="block text-[10px] font-semibold uppercase tracking-wide text-[#6B5A68]">
                          Email
                        </span>
                        <span className="block text-xs font-mono font-semibold text-[#231821] truncate">
                          {credential.email}
                        </span>
                      </div>
                      <motion.button
                        type="button"
                        disabled={disabled}
                        onClick={() => handleCopy('email', credential.email)}
                        aria-label={`Salin email ${heading}`}
                        whileHover={shouldReduceMotion ? undefined : { scale: 1.04 }}
                        whileTap={shouldReduceMotion ? undefined : { scale: 0.95 }}
                        className="cc-focus-ring shrink-0 min-h-[34px] px-2.5 rounded-[10px] border border-[#DFC8DD] bg-[#FAF5FA] hover:bg-[#E9CFE7]/55 text-[11px] font-semibold text-[#572154] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        {copiedField === 'email' ? (
                          <>
                            <IconCheck size={13} className="text-[#156C3B]" aria-hidden="true" />
                            <span className="text-[#156C3B]">Tersalin</span>
                          </>
                        ) : (
                          <>
                            <IconCopy size={13} aria-hidden="true" />
                            <span>Salin</span>
                          </>
                        )}
                      </motion.button>
                    </div>

                    <div className="flex items-center justify-between gap-2 rounded-[12px] bg-[#FEFEFE]/90 border border-[#E9CFE7] px-3 py-2">
                      <div className="min-w-0">
                        <span className="block text-[10px] font-semibold uppercase tracking-wide text-[#6B5A68]">
                          Kata Sandi
                        </span>
                        <span className="block text-xs font-mono font-semibold text-[#231821] truncate">
                          {credential.password}
                        </span>
                      </div>
                      <motion.button
                        type="button"
                        disabled={disabled}
                        onClick={() => handleCopy('password', credential.password)}
                        aria-label={`Salin kata sandi ${heading}`}
                        whileHover={shouldReduceMotion ? undefined : { scale: 1.04 }}
                        whileTap={shouldReduceMotion ? undefined : { scale: 0.95 }}
                        className="cc-focus-ring shrink-0 min-h-[34px] px-2.5 rounded-[10px] border border-[#DFC8DD] bg-[#FAF5FA] hover:bg-[#E9CFE7]/55 text-[11px] font-semibold text-[#572154] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        {copiedField === 'password' ? (
                          <>
                            <IconCheck size={13} className="text-[#156C3B]" aria-hidden="true" />
                            <span className="text-[#156C3B]">Tersalin</span>
                          </>
                        ) : (
                          <>
                            <IconCopy size={13} aria-hidden="true" />
                            <span>Salin</span>
                          </>
                        )}
                      </motion.button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-start gap-2 rounded-[12px] bg-[#FEFEFE]/80 border border-[#E9CFE7] px-3 py-2.5 text-xs text-[#50434D]">
                    <IconInfo size={15} className="text-[#7D3578] shrink-0 mt-0.5" aria-hidden="true" />
                    <p>
                      Informasi akun cepat belum tersedia saat ini. Silakan masuk menggunakan akun terdaftar Anda.
                    </p>
                  </div>
                )}

                <span role="status" aria-live="polite" className="sr-only">
                  {liveStatus}
                </span>
              </motion.div>
            </AnimatePresence>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
