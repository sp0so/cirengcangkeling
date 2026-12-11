'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import dynamic from 'next/dynamic';
import { useRouter, useSearchParams } from 'next/navigation';
import { motion } from 'motion/react';
import { authAdapter } from '../../lib/adapters/authAdapter';
import { useSessionAndToast } from '../../lib/state/SessionContext';
import type { AppRole } from '../../lib/contracts';
import { getSandboxUrl } from '../../lib/devSandbox';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { BrandLoader } from '../../components/feedback/BrandLoader';
import { useGlobalNavigation } from '../../components/motion/GlobalNavigationProvider';
import { motionTokens } from '../../lib/motion';
import {
  IconCrown,
  IconEye,
  IconEyeOff,
  IconLock,
  IconPOS,
  IconUser,
} from '../../components/Icons';

const DevLoginInfoPanel =
  process.env.NODE_ENV === 'development'
    ? dynamic(
        () => import('../../features/auth/LoginInfoPanel').then((mod) => mod.LoginInfoPanel),
        { ssr: false }
      )
    : null;

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get('next');
  const { refreshSession, showToast } = useSessionAndToast();
  const { beginNavigation, endNavigation } = useGlobalNavigation();

  const [selectedRole, setSelectedRole] = useState<AppRole | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleRoleSelect = (role: AppRole) => {
    setSelectedRole(role);
    setErrorMessage(null);
  };

  const handleApplyAccount = (accountEmail: string, accountPassword: string) => {
    setEmail(accountEmail);
    setPassword(accountPassword);
    setErrorMessage(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!selectedRole) {
      setErrorMessage('Pilih peran (Kasir atau Owner) terlebih dahulu.');
      return;
    }

    if (!email.trim() || !password) {
      setErrorMessage('Email/username dan kata sandi wajib diisi.');
      return;
    }

    setSubmitting(true);
    beginNavigation(
      selectedRole === 'owner'
        ? 'Memverifikasi akun & membuka Portal Pemilik...'
        : 'Memverifikasi akun & membuka Portal Kasir...'
    );
    try {
      const verified = await authAdapter.loginWithRole(selectedRole, email, password);
      await refreshSession();
      showToast(
        `Berhasil masuk sebagai ${verified.role === 'owner' ? 'Owner' : 'Kasir'}.`,
        'success'
      );

      if (verified.role === 'owner') {
        const safeNext =
          nextPath && nextPath.startsWith('/') && !nextPath.startsWith('/kasir')
            ? nextPath
            : '/dashboard';
        router.replace(safeNext);
      } else {
        const safeNext =
          nextPath && nextPath.startsWith('/kasir') ? nextPath : '/kasir/pos';
        router.replace(safeNext);
      }
    } catch (err) {
      endNavigation();
      const msg =
        err instanceof Error
          ? err.message
          : 'Autentikasi gagal. Periksa kembali kredensial dan peran akun Anda.';
      setErrorMessage(msg);
      setSubmitting(false);
    }
  };

  return (
    <main className="min-h-screen bg-gradient-to-br from-[#F6ECF5] via-[#FEFEFE] to-[#E9CFE7] flex items-center justify-center p-4 sm:p-8">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{
          opacity: 1,
          y: 0,
          transition: {
            duration: motionTokens.duration.normal,
            ease: motionTokens.ease.surfaceEnter,
          },
        }}
        className="w-full max-w-5xl rounded-[28px] bg-[#FEFEFE]/90 border border-[#DFC8DD] shadow-[0_20px_48px_rgba(87,33,84,0.16)] overflow-hidden grid grid-cols-1 lg:grid-cols-12"
      >
        {/* Left Branded Purple Gradient Panel (S01 — Node 249:6827) */}
        <section className="lg:col-span-5 bg-brand-gradient text-[#FEFEFE] p-7 sm:p-10 flex flex-col justify-between gap-8">
          <div className="flex items-center gap-3">
            <div className="relative h-12 w-12 shrink-0 rounded-[14px] bg-[#A04D9B] border border-[#FEFEFE]/25 p-1 shadow-md">
              <Image
                src="/images/logo-cireng-cangkeling.png"
                alt="Logo Cireng Cangkeling"
                fill
                sizes="48px"
                className="object-contain p-1"
                priority
              />
            </div>
            <div>
              <span className="block text-lg font-semibold text-[#FEFEFE]">
                Cireng Cangkeling
              </span>
              <span className="block text-xs text-[#F6ECF5]">
                Yang Kamu Ingin, Kita Adain!
              </span>
            </div>
          </div>

          <div className="space-y-3">
            <h1 className="text-2xl sm:text-[32px] font-bold leading-tight tracking-[-0.25px] text-balance">
              Kelola Usaha & Kasir Cireng dalam Satu Sistem.
            </h1>
            <p className="text-sm text-[#F6ECF5] leading-relaxed">
              Pantau produk, stok bahan baku, transaksi kasir harian, serta laporan penjualan dari satu platform terpadu.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-[16px] bg-[#572154]/45 border border-[#FEFEFE]/20 p-3.5 space-y-1">
              <div className="flex items-center gap-1.5 text-[#FAEA10]">
                <IconCrown size={16} aria-hidden="true" />
                <span className="text-xs font-semibold">Owner</span>
              </div>
              <p className="text-xs text-[#F6ECF5]">Produk, stok & laporan usaha.</p>
            </div>
            <div className="rounded-[16px] bg-[#572154]/45 border border-[#FEFEFE]/20 p-3.5 space-y-1">
              <div className="flex items-center gap-1.5 text-[#FAEA10]">
                <IconPOS size={16} aria-hidden="true" />
                <span className="text-xs font-semibold">Kasir</span>
              </div>
              <p className="text-xs text-[#F6ECF5]">Transaksi POS & shift harian.</p>
            </div>
          </div>
        </section>

        {/* Right Clean Rounded Login Form */}
        <section className="lg:col-span-7 p-7 sm:p-10 lg:p-12 flex flex-col justify-center gap-6 bg-[#FEFEFE]">
          <div className="space-y-1">
            <h2 className="text-2xl font-bold text-[#231821] tracking-[-0.15px]">
              Selamat Datang Kembali
            </h2>
            <p className="text-sm text-[#50434D]">
              Pilih peran terlebih dahulu untuk masuk ke akun Anda.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5" noValidate>
            {/* Step 1: Role Selection */}
            <div className="space-y-2">
              <span className="block text-xs font-semibold tracking-[0.2px] text-[#231821]">
                Masuk Sebagai
              </span>
              <div className="grid grid-cols-2 gap-3" role="group" aria-label="Pilih Peran">
                <button
                  type="button"
                  aria-pressed={selectedRole === 'kasir'}
                  onClick={() => handleRoleSelect('kasir')}
                  className={`cc-focus-ring min-h-[46px] px-4 py-2.5 rounded-[14px] flex items-center justify-center gap-2 text-sm font-semibold transition-colors duration-150 cursor-pointer ${
                    selectedRole === 'kasir'
                      ? 'border-2 border-[#A04D9B] bg-[#F6ECF5] text-[#572154]'
                      : 'border border-[#DFC8DD] bg-[#FEFEFE] text-[#50434D] hover:border-[#A04D9B] hover:text-[#7D3578]'
                  }`}
                >
                  <IconPOS size={18} aria-hidden="true" />
                  <span>Kasir</span>
                </button>
                <button
                  type="button"
                  aria-pressed={selectedRole === 'owner'}
                  onClick={() => handleRoleSelect('owner')}
                  className={`cc-focus-ring min-h-[46px] px-4 py-2.5 rounded-[14px] flex items-center justify-center gap-2 text-sm font-semibold transition-colors duration-150 cursor-pointer ${
                    selectedRole === 'owner'
                      ? 'border-2 border-[#A04D9B] bg-[#F6ECF5] text-[#572154]'
                      : 'border border-[#DFC8DD] bg-[#FEFEFE] text-[#50434D] hover:border-[#A04D9B] hover:text-[#7D3578]'
                  }`}
                >
                  <IconCrown size={18} aria-hidden="true" />
                  <span>Owner</span>
                </button>
              </div>
            </div>

            {/* Development-only Login Information Panel */}
            {DevLoginInfoPanel && (
              <DevLoginInfoPanel
                selectedRole={selectedRole}
                disabled={submitting}
                onUseAccount={handleApplyAccount}
              />
            )}

            {DevLoginInfoPanel && (
              <div
                aria-label="Pratinjau frontend pengembangan"
                className="rounded-[16px] border border-[#E9CFE7] bg-[#FAF5FA] px-3.5 py-3"
              >
                <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#572154]">
                      Pratinjau frontend (development)
                    </p>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-[#6B5A68]">
                      Buka UI simulasi terisolasi. Bukan login dan tidak membuat sesi.
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-2" role="group" aria-label="Pilih persona sandbox">
                    <Link
                      href={getSandboxUrl('owner')}
                      aria-pressed={selectedRole === 'owner'}
                      className={`cc-focus-ring inline-flex min-h-[38px] items-center justify-center rounded-[10px] border px-3 text-xs font-semibold ${
                        selectedRole === 'owner'
                          ? 'border-[#572154] bg-[#572154] text-white'
                          : 'border-[#DFC8DD] bg-white text-[#572154]'
                      }`}
                    >
                      Astriana · Owner
                    </Link>
                    <Link
                      href={getSandboxUrl('kasir')}
                      aria-pressed={selectedRole === 'kasir'}
                      className={`cc-focus-ring inline-flex min-h-[38px] items-center justify-center rounded-[10px] border px-3 text-xs font-semibold ${
                        selectedRole === 'kasir'
                          ? 'border-[#572154] bg-[#572154] text-white'
                          : 'border-[#DFC8DD] bg-white text-[#572154]'
                      }`}
                    >
                      Yuni · Kasir
                    </Link>
                  </div>
                </div>
              </div>
            )}

            {/* Step 2: Credentials (enabled after role selection) */}
            <Input
              label="Email / Username"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={!selectedRole || submitting}
              required
              autoComplete="username"
              placeholder={
                selectedRole === 'owner'
                  ? 'Masukkan email Owner'
                  : selectedRole === 'kasir'
                  ? 'Masukkan email Kasir'
                  : 'Pilih peran terlebih dahulu'
              }
              leftIcon={<IconUser size={17} aria-hidden="true" />}
            />

            <Input
              label="Kata Sandi"
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={!selectedRole || submitting}
              required
              autoComplete="current-password"
              placeholder="Masukkan kata sandi"
              leftIcon={<IconLock size={17} aria-hidden="true" />}
              rightAdornment={
                <button
                  type="button"
                  disabled={!selectedRole || submitting}
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
                  className="cc-focus-ring h-9 w-9 rounded-[10px] inline-flex items-center justify-center text-[#82737E] hover:text-[#7D3578] hover:bg-[#F6ECF5] transition-colors disabled:opacity-40 cursor-pointer"
                >
                  {showPassword ? (
                    <IconEyeOff size={17} aria-hidden="true" />
                  ) : (
                    <IconEye size={17} aria-hidden="true" />
                  )}
                </button>
              }
            />

            {errorMessage && (
              <div
                role="alert"
                className="rounded-[14px] border border-[#BA1A1A]/25 bg-[#FFDAD6] px-4 py-3 text-xs font-semibold text-[#410002]"
              >
                {errorMessage}
              </div>
            )}

            <Button
              type="submit"
              variant="primary"
              size="lg"
              loading={submitting}
              loadingText="Memverifikasi akun..."
              className="w-full"
            >
              Login
            </Button>
          </form>

          <div className="pt-4 border-t border-[#F6ECF5] flex flex-wrap items-center justify-between gap-2 text-xs text-[#50434D]">
            <span>Akses diverifikasi sesuai peran akun terdaftar di server.</span>
            <Link href="/" className="font-semibold text-[#7D3578] hover:underline">
              Kembali ke Beranda
            </Link>
          </div>
        </section>
      </motion.div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<BrandLoader variant="page" label="Menyiapkan halaman login..." />}>
      <LoginFormContent />
    </Suspense>
  );
}
