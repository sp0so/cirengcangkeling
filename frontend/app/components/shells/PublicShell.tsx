'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import { Button, IconButton } from '../ui/Button';
import { IconClose, IconLock, IconShoppingBag } from '../Icons';
import { motionTokens } from '../../lib/motion';
import { PageTransitionSurface } from '../motion/GlobalNavigationProvider';
import { publicService } from '@backend/services/publicService';
import type { PublicBusinessProfile } from '../../lib/contracts';
import { INITIAL_FIGMA_BUSINESS_PROFILE } from '../../lib/contracts/initialFigmaProfile';

const NAV_LINKS = [
  { href: '/', label: 'Beranda' },
  { href: '/menu', label: 'Menu Produk' },
  { href: '/cara-pesan', label: 'Cara Pesan' },
];

export interface PublicShellProps {
  children: React.ReactNode;
  businessName?: string;
  slogan?: string;
  address?: string;
  hours?: string;
}

export function PublicShell({
  children,
  businessName = INITIAL_FIGMA_BUSINESS_PROFILE.name,
  slogan = INITIAL_FIGMA_BUSINESS_PROFILE.slogan,
  address = INITIAL_FIGMA_BUSINESS_PROFILE.address,
  hours = INITIAL_FIGMA_BUSINESS_PROFILE.hours,
}: PublicShellProps) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [liveProfile, setLiveProfile] = useState<PublicBusinessProfile | null>(null);

  useEffect(() => {
    let active = true;
    publicService
      .getPublicBusinessProfile()
      .then((res) => {
        if (active) setLiveProfile(res);
      })
      .catch(() => {
        // Fallback silently to initial defaults if profile view is unreachable
      });
    return () => {
      active = false;
    };
  }, []);

  const displayName = liveProfile?.name || businessName;
  const displaySlogan = liveProfile?.slogan || slogan;
  const displayAddress = liveProfile?.address || address;
  const displayHours = liveProfile?.hours || hours;

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF5FA] text-[#231821]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-[12px] focus:bg-[#572154] focus:px-4 focus:py-2.5 focus:text-xs focus:font-semibold focus:text-[#FEFEFE] focus:shadow-lg"
      >
        Lewati ke konten utama
      </a>
      <div className="w-full max-w-[1320px] mx-auto px-4 sm:px-6 py-4 sm:py-6 flex-1 flex flex-col gap-8">
        {/* Floating Glass Navbar */}
        <header className="sticky top-4 z-40 rounded-[24px] glass-strong px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
          <Link href="/" className="cc-focus-ring flex items-center gap-3 rounded-[14px]">
            <div className="relative h-11 w-11 shrink-0 rounded-[14px] bg-[#A04D9B] p-1 shadow-[0_2px_8px_rgba(87,33,84,0.18)]">
              <Image
                src="/images/logo-cireng-cangkeling.png"
                alt="Logo Cireng Cangkeling"
                fill
                sizes="44px"
                className="object-contain p-1"
                priority
              />
            </div>
            <div className="min-w-0">
              <span className="block text-base font-semibold leading-6 text-[#231821] truncate">
                {displayName}
              </span>
              <span className="block text-xs leading-[18px] text-[#50434D] truncate">
                {displaySlogan}
              </span>
            </div>
          </Link>

          <nav aria-label="Navigasi Publik" className="hidden lg:flex items-center gap-2">
            {NAV_LINKS.map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? 'page' : undefined}
                  className={`cc-focus-ring px-4 py-2 rounded-[14px] text-sm font-semibold transition-colors duration-150 ${
                    active
                      ? 'bg-[#F6ECF5] text-[#572154]'
                      : 'text-[#50434D] hover:bg-[#F6ECF5]/70 hover:text-[#231821]'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="hidden lg:flex items-center gap-2.5">
            <Link
              href="/login"
              className="cc-focus-ring inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-[14px] text-xs font-semibold text-[#572154] hover:bg-[#F6ECF5] transition-colors duration-150"
            >
              <IconLock size={15} aria-hidden="true" />
              <span>Login Staf</span>
            </Link>
            <Link href="/cara-pesan">
              <Button
                variant="primary"
                size="md"
                leftIcon={<IconShoppingBag size={17} aria-hidden="true" />}
              >
                Pesan Sekarang
              </Button>
            </Link>
          </div>

          <div className="flex lg:hidden items-center gap-2">
            <IconButton
              label={mobileOpen ? 'Tutup menu navigasi' : 'Buka menu navigasi'}
              variant="outline"
              onClick={() => setMobileOpen((prev) => !prev)}
            >
              {mobileOpen ? (
                <IconClose size={20} aria-hidden="true" />
              ) : (
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  aria-hidden="true"
                >
                  <line x1="4" y1="6" x2="20" y2="6" />
                  <line x1="4" y1="12" x2="20" y2="12" />
                  <line x1="4" y1="18" x2="20" y2="18" />
                </svg>
              )}
            </IconButton>
          </div>
        </header>

        {/* Mobile Drawer Menu */}
        <AnimatePresence>
          {mobileOpen && (
            <motion.nav
              aria-label="Navigasi Mobile"
              initial={{ opacity: 0, y: -8 }}
              animate={{
                opacity: 1,
                y: 0,
                transition: {
                  duration: motionTokens.duration.normal,
                  ease: motionTokens.ease.surfaceEnter,
                },
              }}
              exit={{
                opacity: 0,
                y: -8,
                transition: {
                  duration: motionTokens.duration.exit,
                  ease: motionTokens.ease.surfaceExit,
                },
              }}
              className="lg:hidden rounded-[20px] border border-[#DFC8DD] bg-[#FEFEFE] p-4 shadow-[0_12px_28px_rgba(87,33,84,0.14)] flex flex-col gap-2"
            >
              {NAV_LINKS.map((item) => {
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    className={`cc-focus-ring px-4 py-3 rounded-[14px] text-sm font-semibold ${
                      active
                        ? 'bg-[#F6ECF5] text-[#572154]'
                        : 'text-[#50434D] hover:bg-[#FAF5FA]'
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
              <div className="pt-2 mt-1 border-t border-[#F6ECF5] flex flex-col gap-2">
                <Link href="/cara-pesan" onClick={() => setMobileOpen(false)}>
                  <Button
                    variant="primary"
                    className="w-full"
                    leftIcon={<IconShoppingBag size={17} aria-hidden="true" />}
                  >
                    Pesan Sekarang
                  </Button>
                </Link>
                <Link href="/login" onClick={() => setMobileOpen(false)}>
                  <Button
                    variant="outline"
                    className="w-full"
                    leftIcon={<IconLock size={16} aria-hidden="true" />}
                  >
                    Login Staf (Owner / Kasir)
                  </Button>
                </Link>
              </div>
            </motion.nav>
          )}
        </AnimatePresence>

        {/* Page Content */}
        <main id="main-content" className="flex-1 flex flex-col gap-10">
          <PageTransitionSurface className="flex flex-col gap-10">
            {children}
          </PageTransitionSurface>
        </main>

        {/* Shared Rounded Dark Purple Footer */}
        <footer className="rounded-[24px] bg-brand-gradient text-[#FEFEFE] p-6 sm:p-8 shadow-[0_12px_28px_rgba(87,33,84,0.18)]">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-8 pb-6 border-b border-[#FEFEFE]/20">
            <div className="md:col-span-5 space-y-3">
              <div className="flex items-center gap-3">
                <div className="relative h-11 w-11 shrink-0 rounded-[14px] bg-[#A04D9B] border border-[#FEFEFE]/25 p-1">
                  <Image
                    src="/images/logo-cireng-cangkeling.png"
                    alt="Logo Cireng Cangkeling"
                    fill
                    sizes="44px"
                    className="object-contain p-1"
                  />
                </div>
                <div>
                  <p className="text-base font-semibold text-[#FEFEFE]">{displayName}</p>
                  <p className="text-xs text-[#E9CFE7]">{displaySlogan}</p>
                </div>
              </div>
              <p className="text-xs leading-relaxed text-[#F6ECF5] max-w-sm">
                Usaha kuliner Indonesia yang menghadirkan cireng siap makan hangat dan varian frozen higienis untuk camilan setiap saat.
              </p>
            </div>

            <div className="md:col-span-3 space-y-2.5">
              <p className="text-xs font-semibold text-[#FAEA10] tracking-[0.2px]">Navigasi</p>
              <ul className="space-y-2 text-xs text-[#F6ECF5]">
                {NAV_LINKS.map((item) => (
                  <li key={item.href}>
                    <Link href={item.href} className="hover:text-[#FAEA10] transition-colors">
                      {item.label}
                    </Link>
                  </li>
                ))}
                <li>
                  <Link href="/login" className="hover:text-[#FAEA10] transition-colors">
                    Portal Login Staf
                  </Link>
                </li>
              </ul>
            </div>

            <div className="md:col-span-4 space-y-2.5">
              <p className="text-xs font-semibold text-[#FAEA10] tracking-[0.2px]">
                Kanal & Outlet
              </p>
              <p className="text-xs font-medium text-[#FEFEFE]">
                ShopeeFood, Shopee, GoFood, GrabFood
              </p>
              <p className="text-xs text-[#E9CFE7]">Alamat: {displayAddress}</p>
              <p className="text-xs text-[#E9CFE7]">Jam Operasional: {displayHours}</p>
            </div>
          </div>

          <div className="pt-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-[#E9CFE7]">
            <p>© 2026 {displayName}. Seluruh hak cipta dilindungi.</p>
          </div>
        </footer>
      </div>
    </div>
  );
}
