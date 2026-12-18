'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import type { AppRole } from '../../lib/contracts';
import {
  getSandboxScreen,
  getSandboxScreenForPath,
} from '../../lib/devSandbox';
import { useIsolatedSandboxPreview } from '../../lib/useIsolatedSandboxPreview';
import { useSessionAndToast } from '../../lib/state/SessionContext';
import { cashierService } from '@backend/services/cashierService';
import { BrandLoader } from '../feedback/BrandLoader';
import { PageTransitionSurface, useGlobalNavigation } from '../motion/GlobalNavigationProvider';
import { ErrorState } from '../feedback/StateView';
import { Button } from '../ui/Button';
import { Dropdown } from '../ui/Dropdown';
import {
  IconChevronDown,
  IconClose,
  IconDashboard,
  IconFinance,
  IconLogout,
  IconMenu,
  IconPOS,
  IconProduct,
  IconRawMaterial,
  IconReport,
  IconSettings,
  IconShift,
  IconUpload,
} from '../Icons';

interface StaffMenuItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
}

const OWNER_MENUS: StaffMenuItem[] = [
  { href: '/dashboard', label: 'Dashboard', icon: IconDashboard },
  { href: '/data-master/produk', label: 'Produk', icon: IconProduct },
  { href: '/operasional/persediaan', label: 'Persediaan', icon: IconRawMaterial },
  { href: '/penjualan', label: 'Penjualan', icon: IconPOS },
  { href: '/keuangan', label: 'Keuangan', icon: IconFinance },
  { href: '/laporan', label: 'Laporan', icon: IconReport },
  { href: '/marketplace/import', label: 'Impor Laporan', icon: IconUpload },
  { href: '/pengaturan', label: 'Pengaturan', icon: IconSettings },
];

const CASHIER_MENUS: StaffMenuItem[] = [
  { href: '/kasir/pos', label: 'Kasir / POS', icon: IconPOS },
  { href: '/kasir/riwayat', label: 'Riwayat Transaksi', icon: IconReport },
  { href: '/kasir/shift', label: 'Shift Saya', icon: IconShift },
];

export interface StaffShellProps {
  portalRole: AppRole;
  children: React.ReactNode;
  sandbox?: boolean;
}

export function StaffShell({ portalRole, children, sandbox = false }: StaffShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { session, isSessionLoading, logout, showToast } = useSessionAndToast();
  const { isNavigating, beginNavigation, endNavigation } = useGlobalNavigation();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [ownerKasirBlocked, setOwnerKasirBlocked] = useState(false);

  const devPreviewParam = searchParams.get('devPreview');
  const isSandboxPreview = useIsolatedSandboxPreview();
  const isDevPreview = sandbox && isSandboxPreview;

  const menus = useMemo(() => (portalRole === 'owner' ? OWNER_MENUS : CASHIER_MENUS), [portalRole]);

  const withPreviewQuery = (href: string) => {
    if (!isDevPreview) return href;
    const screen =
      getSandboxScreenForPath(portalRole, href) ?? getSandboxScreen(portalRole, null);
    return `/dev/sandbox?devPreview=${portalRole}&screen=${screen.id}`;
  };

  // Strict client-side authorization guard when not in isolated dev preview
  useEffect(() => {
    if (isDevPreview || isSessionLoading) return;

    if (!session) {
      beginNavigation('Mengarahkan ke halaman login...');
      router.replace(`/login?next=${encodeURIComponent(pathname)}`);
      return;
    }

    if (portalRole === 'owner' && session.role !== 'owner') {
      beginNavigation('Mengalihkan ke Portal Kasir...');
      router.replace('/kasir/pos');
      return;
    }

    if (portalRole === 'kasir' && session.role === 'owner') {
      let active = true;
      cashierService
        .getActiveShift()
        .then((shift) => {
          if (!active) return;
          if (shift && shift.cashierId !== session.id) {
            setOwnerKasirBlocked(true);
            showToast(
              `Mode kasir dikunci karena shift ${shift.cashierName} sedang aktif.`,
              'warning'
            );
            router.replace('/dashboard');
          } else {
            setOwnerKasirBlocked(false);
          }
        })
        .catch(() => {
          // Allow middleware/RPC guards to handle fallback if offline
        });
      return () => {
        active = false;
      };
    }
  }, [isDevPreview, isSessionLoading, session, portalRole, pathname, router, beginNavigation, showToast]);

  const handleLogout = async () => {
    if (isDevPreview) {
      beginNavigation('Kembali ke halaman login...');
      router.push('/login');
      return;
    }
    beginNavigation('Keluar dari sistem...');
    try {
      await logout();
      showToast('Anda telah keluar dari sistem.', 'info');
      router.replace('/login');
    } catch {
      endNavigation();
      showToast('Gagal keluar dari sesi.', 'error');
    }
  };

  if (!isDevPreview) {
    if (isSessionLoading || !session) {
      return isNavigating ? null : <BrandLoader variant="page" label="Memverifikasi Sesi Staf..." />;
    }
    if (!session.isActive) {
      return (
        <div className="min-h-screen bg-[#FAF5FA] flex items-center justify-center p-6">
          <ErrorState
            title="Akun Staf Tidak Aktif"
            description="Akun Anda sedang dinonaktifkan oleh Pemilik Usaha. Hubungi Owner untuk mengaktifkan kembali."
            onRetry={() => handleLogout()}
          />
        </div>
      );
    }
    if (portalRole === 'owner' && session.role !== 'owner') {
      return isNavigating ? null : <BrandLoader variant="page" label="Mengalihkan ke Portal Kasir..." />;
    }
    if (portalRole === 'kasir' && session.role === 'owner' && ownerKasirBlocked) {
      return isNavigating ? null : <BrandLoader variant="page" label="Shift kasir aktif — kembali ke Dashboard..." />;
    }
  }

  const displayName = isDevPreview
    ? portalRole === 'owner'
      ? 'Astriana'
      : 'Yuni'
    : session?.fullName || 'Staf';
  const roleLabel = isDevPreview
    ? portalRole === 'owner'
      ? 'Owner'
      : 'Kasir'
    : portalRole === 'owner' || session?.role === 'owner'
      ? 'Owner'
      : 'Kasir';
  const accountAvatar = (
    <span className="w-10 h-10 rounded-full bg-[#FAEA10] text-[#241022] font-bold text-sm flex items-center justify-center shrink-0">
      {displayName.charAt(0).toUpperCase()}
    </span>
  );
  const accountLabel = (
    <span className="min-w-0 flex-1 text-sm font-semibold text-[#FEFEFE] truncate">
      {displayName} · {roleLabel}
    </span>
  );

  const activeTitle = isDevPreview
    ? getSandboxScreen(portalRole, searchParams.get('screen')).label
    : menus.find((m) => pathname === m.href || pathname.startsWith(`${m.href}/`))?.label ||
      (portalRole === 'owner' ? 'Dashboard Owner' : 'Portal Kasir');

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full justify-between p-5 text-[#FEFEFE]">
      <div>
        <div className="flex items-center justify-between gap-3 pb-6 mb-4 border-b border-[#FEFEFE]/15">
          <Link
            href={withPreviewQuery(portalRole === 'owner' ? '/dashboard' : '/kasir/pos')}
            className="flex items-center gap-3 cc-focus-ring rounded-[14px]"
          >
            <div className="w-11 h-11 rounded-[14px] overflow-hidden bg-[#FEFEFE]/15 border border-[#FEFEFE]/25 shrink-0 flex items-center justify-center">
              <Image
                src="/images/logo-cireng-cangkeling.png"
                alt="Logo Cireng Cangkeling"
                width={44}
                height={44}
                className="w-full h-full object-cover"
              />
            </div>
            <div className="min-w-0">
              <p className="text-[15px] font-bold leading-tight truncate text-[#FEFEFE]">
                Cireng Cangkeling
              </p>
              <p className="text-[11px] font-medium text-[#EAD7E8] truncate">
                {portalRole === 'owner' ? 'Portal Pemilik' : 'Portal Kasir POS'}
              </p>
            </div>
          </Link>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Tutup navigasi"
            className="lg:hidden min-h-[40px] min-w-[40px] rounded-[12px] flex items-center justify-center text-[#FEFEFE] hover:bg-[#FEFEFE]/15 cc-focus-ring"
          >
            <IconClose size={20} />
          </button>
        </div>

        <nav aria-label={portalRole === 'owner' ? 'Navigasi Owner' : 'Navigasi Kasir'} className="flex flex-col gap-1.5">
          {menus.map((item) => {
            const Icon = item.icon;
            const active = isDevPreview
              ? getSandboxScreenForPath(portalRole, item.href)?.id === searchParams.get('screen')
              : pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={withPreviewQuery(item.href)}
                onClick={() => setMobileMenuOpen(false)}
                aria-current={active ? 'page' : undefined}
                className={`cc-focus-ring flex items-center gap-3 px-4 py-3 rounded-[16px] text-sm font-semibold transition-all duration-150 ${
                  active
                    ? 'bg-[#FEFEFE] text-[#572154] shadow-[0_8px_18px_rgba(36,16,34,0.18)]'
                    : 'text-[#F6ECF5]/90 hover:bg-[#FEFEFE]/12 hover:text-[#FEFEFE]'
                }`}
              >
                <Icon
                  size={18}
                  className={active ? 'text-[#572154]' : 'text-[#EAD7E8]'}
                  aria-hidden="true"
                />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {portalRole === 'kasir' && (session?.role === 'owner' || devPreviewParam === 'owner') && (
          <div className="mt-4 pt-4 border-t border-[#FEFEFE]/15">
            <Link
              href={withPreviewQuery('/dashboard')}
              className="cc-focus-ring flex items-center justify-center gap-2 px-4 py-2.5 rounded-[14px] text-xs font-semibold bg-[#FAEA10] text-[#241022] hover:bg-[#EFE00A]"
            >
              <IconDashboard size={15} aria-hidden="true" />
              Kembali ke Panel Owner
            </Link>
          </div>
        )}
      </div>

      <div className="pt-4 mt-6 border-t border-[#FEFEFE]/15 flex flex-col gap-3">
        {isDevPreview ? (
          <Dropdown
            ariaLabel="Menu akun"
            items={[
              {
                id: 'local-mode',
                label: 'Mode lokal',
                icon: <span className="w-2 h-2 rounded-full bg-[#C68A00]" aria-hidden="true" />,
                disabled: true,
                onSelect: () => undefined,
              },
            ]}
            trigger={
              <button
                type="button"
                aria-label="Buka menu akun"
                className="cc-focus-ring flex w-full min-w-[220px] items-center gap-3 rounded-[14px] px-2 text-left"
              >
                {accountAvatar}
                {accountLabel}
                <IconChevronDown size={16} className="shrink-0 text-[#EAD7E8]" aria-hidden="true" />
              </button>
            }
          />
        ) : (
          <div className="flex items-center gap-3 px-2">
            {accountAvatar}
            {accountLabel}
          </div>
        )}
        <button
          type="button"
          onClick={handleLogout}
          className="cc-focus-ring min-h-[44px] w-full flex items-center justify-center gap-2 px-4 rounded-[14px] bg-[#FEFEFE]/12 hover:bg-[#FEFEFE]/20 text-sm font-semibold text-[#FEFEFE] transition-colors cursor-pointer"
        >
          <IconLogout size={16} aria-hidden="true" />
          Keluar
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#FAF5FA] text-[#231821]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-[12px] focus:bg-[#572154] focus:px-4 focus:py-2.5 focus:text-xs focus:font-semibold focus:text-[#FEFEFE] focus:shadow-lg"
      >
        Lewati ke konten utama
      </a>
      {/* Mobile / Tablet Sticky Header (< 1024px) */}
      <header className="report-print-hide lg:hidden sticky top-0 z-30 bg-[#FEFEFE]/90 backdrop-blur-md border-b border-[#EAD7E8] px-4 py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Buka menu navigasi"
            className="cc-focus-ring min-h-[44px] min-w-[44px] rounded-[14px] bg-[#FAF5FA] border border-[#DFC8DD] flex items-center justify-center text-[#572154]"
          >
            <IconMenu size={20} />
          </button>
          <div className="min-w-0">
            <p className="text-sm font-bold text-[#231821] truncate">{activeTitle}</p>
            <p className="text-[11px] text-[#6B5A68] truncate">{roleLabel}</p>
          </div>
        </div>
        <Button variant="outline" size="sm" onClick={handleLogout}>
          Keluar
        </Button>
      </header>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="report-print-hide lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-[#241022]/55 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-[288px] max-w-[85vw] h-full bg-brand-sidebar-gradient shadow-2xl overflow-y-auto z-10">
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      <div className="max-w-[1480px] mx-auto flex gap-6 p-4 sm:p-6">
        {/* Desktop Detached Floating Sidebar (O01 Reference: 288px) */}
        <aside className="report-print-hide hidden lg:block w-[288px] shrink-0">
          <div className="sticky top-6 h-[calc(100vh-3rem)] rounded-[28px] bg-brand-sidebar-gradient shadow-[0_20px_40px_rgba(87,33,84,0.22)] overflow-y-auto">
            {renderSidebarContent()}
          </div>
        </aside>

        {/* Main Application Content */}
        <main id="main-content" className="min-w-0 flex-1 flex flex-col gap-5">
          <PageTransitionSurface className="flex flex-col gap-5">
            {children}
          </PageTransitionSurface>
        </main>
      </div>
    </div>
  );
}
