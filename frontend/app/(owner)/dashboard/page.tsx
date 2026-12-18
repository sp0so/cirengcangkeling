'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { getSandboxScreen, getSandboxScreenForPath } from '../../lib/devSandbox';
import { useIsolatedSandboxPreview } from '../../lib/useIsolatedSandboxPreview';
import { ownerService } from '@backend/services/ownerService';
import { cashierService } from '@backend/services/cashierService';
import type { OwnerDashboardDTO, ShiftDTO } from '../../lib/contracts';
import { useSessionAndToast } from '../../lib/state/SessionContext';
import { formatCurrency, formatNumber } from '../../lib/formatters';
import { Card, KpiCard } from '../../components/ui/Card';
import { Button } from '../../components/ui/Button';
import { StatusBadge } from '../../components/ui/Badge';
import { KpiSkeleton, ChartSkeleton } from '../../components/feedback/Skeleton';
import { EmptyState, ErrorState, PartialDataBanner } from '../../components/feedback/StateView';
import {
  IconAlertTriangle,
  IconArrowUp,
  IconFinance,
  IconPackage,
  IconPOS,
  IconRefresh,
  IconReport,
} from '../../components/Icons';

export default function OwnerDashboardPage() {
  const isDevPreview = useIsolatedSandboxPreview();
  const searchParams = useSearchParams();
  const { session, showToast } = useSessionAndToast();

  const [data, setData] = useState<OwnerDashboardDTO | null>(null);
  const [activeCashierShift, setActiveCashierShift] = useState<ShiftDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  useEffect(() => {
    if (searchParams.get('blocked') === 'kasir_shift_active') {
      showToast('Mode kasir tidak dapat dibuka karena ada akun kasir yang sedang aktif melakukan shift.', 'warning');
    }
  }, [searchParams, showToast]);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);

    if (process.env.NODE_ENV === 'development' && isDevPreview) {
      const mod = await import('../../lib/fixtures/devFixtures');
      setData(mod.getDevOwnerDashboardFixture());
      setLoading(false);
      return;
    }

    try {
      const [overview, shift] = await Promise.all([
        ownerService.getDashboardOverview(),
        cashierService.getActiveShift().catch(() => null),
      ]);
      setData(overview);
      setActiveCashierShift(shift);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Gagal memuat ringkasan dashboard usaha.'
      );
    } finally {
      setLoading(false);
    }
  }, [isDevPreview]);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void loadDashboard();
    }, 0);
    return () => window.clearTimeout(id);
  }, [loadDashboard]);

  const withPreview = (href: string) => {
    if (!isDevPreview) return href;
    const screen = getSandboxScreenForPath('owner', href) ?? getSandboxScreen('owner', null);
    return `/dev/sandbox?devPreview=owner&screen=${screen.id}`;
  };

  const lowStockCount =
    (data?.lowStockProducts.length ?? 0) + (data?.lowStockMaterials.length ?? 0);

  const isCashierShiftLockActive = Boolean(
    !isDevPreview &&
      activeCashierShift &&
      session?.id &&
      activeCashierShift.cashierId !== session.id
  );

  const maxTrendValue = Math.max(
    ...(data?.salesTrend7d.map((pt) => pt.totalSales) ?? [0]),
    1
  );
  const hasAnyTrendSales = Boolean(data?.salesTrend7d.some((pt) => pt.totalSales > 0));

  return (
    <div className="flex flex-col gap-6">
      {/* Header Strip (O01 — Node 249:5413) */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight text-[#231821]">
            Dashboard Owner
          </h1>
          <p className="text-sm text-[#6B5A68] mt-1">
            Ringkasan penjualan harian, estimasi margin, dan peringatan persediaan.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            variant="outline"
            size="md"
            onClick={loadDashboard}
            leftIcon={<IconRefresh size={16} aria-hidden="true" />}
          >
            Muat Ulang
          </Button>
          {isCashierShiftLockActive ? (
            <Button
              variant="primary"
              size="md"
              disabled
              title={`Shift kasir (${activeCashierShift?.cashierName || 'Kasir'}) sedang aktif`}
              leftIcon={<IconPOS size={16} aria-hidden="true" />}
            >
              POS Sedang Dipakai Kasir
            </Button>
          ) : (
            <Link href={withPreview('/kasir/pos')}>
              <Button
                variant="primary"
                size="md"
                leftIcon={<IconPOS size={16} aria-hidden="true" />}
              >
                Akses POS Internal
              </Button>
            </Link>
          )}
        </div>
      </div>

      {/* Coverage Banner */}
      {data && (!data.hasMarketplaceCoverage || !data.hasHppCoverage) && (
        <PartialDataBanner
          title="Cakupan Data Estimasi Sebagian"
          description={
            !data.hasMarketplaceCoverage && !data.hasHppCoverage
              ? 'Penjualan marketplace belum diimpor untuk periode berjalan dan data HPP produk belum lengkap.'
              : !data.hasMarketplaceCoverage
              ? 'Angka penjualan saat ini hanya mencakup transaksi POS internal. Impor laporan marketplace untuk tampilan terkonsolidasi.'
              : 'Data HPP sebagian produk belum lengkap sehingga estimasi laba kotor bersifat parsial.'
          }
        />
      )}

      {error && !loading && (
        <ErrorState
          title="Dashboard Tidak Dapat Dimuat"
          description={error}
          onRetry={loadDashboard}
        />
      )}

      {/* 4 KPI Summary Cards */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <KpiSkeleton />
          <KpiSkeleton />
          <KpiSkeleton />
          <KpiSkeleton />
        </div>
      ) : data ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <KpiCard
            variant="brand"
            label="Penjualan Hari Ini"
            value={data.todaySales !== null ? formatCurrency(data.todaySales) : 'N/A'}
            caption={`${formatNumber(data.todayOrders)} transaksi selesai`}
            icon={<IconPOS size={20} aria-hidden="true" />}
          />
          <KpiCard
            label="Total Order Hari Ini"
            value={formatNumber(data.todayOrders)}
            caption="Transaksi POS internal terverifikasi"
            icon={<IconReport size={20} aria-hidden="true" />}
          />
          <KpiCard
            label="Estimasi Laba Kotor"
            value={
              data.estimatedProfit !== null
                ? formatCurrency(data.estimatedProfit)
                : 'Belum Lengkap'
            }
            caption={data.grossMarginLabel}
            icon={<IconFinance size={20} aria-hidden="true" />}
          />
          <Link href={withPreview('/operasional/persediaan')} className="block">
            <KpiCard
              variant={lowStockCount > 0 ? 'warning' : 'default'}
              label="Stok Menipis & Habis"
              value={formatNumber(lowStockCount)}
              caption="Klik untuk tinjau & catat pembelian"
              icon={<IconAlertTriangle size={20} aria-hidden="true" />}
            />
          </Link>
        </div>
      ) : null}

      {/* Main Analytics & Low Stock Alert Grid */}
      {!loading && data && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* 7-Day Sales Trend Bar Chart */}
          <Card variant="elevated" padding="lg" className="lg:col-span-7 flex flex-col gap-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-[#231821]">
                  Tren Penjualan 7 Hari Terakhir
                </h2>
                <p className="text-xs text-[#6B5A68]">
                  Omzet harian POS berdasarkan data transaksi aktual.
                </p>
              </div>
              <Link
                href={withPreview('/laporan')}
                className="text-xs font-semibold text-[#572154] hover:underline inline-flex items-center gap-1"
              >
                Lihat Laporan Lengkap
                <IconArrowUp size={14} className="rotate-45" aria-hidden="true" />
              </Link>
            </div>

            {!hasAnyTrendSales ? (
              <EmptyState
                title="Belum Ada Transaksi 7 Hari Terakhir"
                description="Grafik tren akan terisi otomatis setelah transaksi POS atau impor marketplace tercatat."
              />
            ) : (
              <div className="flex flex-col gap-3">
                <div
                  className="h-56 flex items-end justify-between gap-2 sm:gap-3 pt-8 pb-2 border-b border-[#EAD7E8]"
                  role="img"
                  aria-label="Grafik batang penjualan 7 hari terakhir"
                >
                  {data.salesTrend7d.map((pt, idx) => {
                    const heightPct = Math.max(6, Math.round((pt.totalSales / maxTrendValue) * 100));
                    const active = hoveredIdx === idx;
                    return (
                      <button
                        key={pt.isoDate}
                        type="button"
                        onMouseEnter={() => setHoveredIdx(idx)}
                        onMouseLeave={() => setHoveredIdx(null)}
                        onFocus={() => setHoveredIdx(idx)}
                        onBlur={() => setHoveredIdx(null)}
                        aria-label={`${pt.dateLabel}: ${formatCurrency(pt.totalSales)} (${pt.orderCount} order)`}
                        className="relative flex-1 h-full flex flex-col justify-end items-center group cursor-pointer focus:outline-none"
                      >
                        {active && (
                          <div className="absolute -top-2 z-10 px-2.5 py-1 rounded-[10px] bg-[#241022] text-[#FEFEFE] text-[11px] font-semibold whitespace-nowrap shadow-lg tabular-nums">
                            {formatCurrency(pt.totalSales)} ({pt.orderCount} order)
                          </div>
                        )}
                        <div
                          className={`w-full max-w-[44px] rounded-t-[12px] transition-all duration-200 ${
                            active
                              ? 'bg-[#FAEA10] shadow-[0_6px_16px_rgba(250,234,16,0.35)]'
                              : idx === data.salesTrend7d.length - 1
                              ? 'bg-brand-gradient'
                              : 'bg-[#A04D9B]/75 group-hover:bg-[#7D3578]'
                          }`}
                          style={{ height: `${heightPct}%` }}
                        />
                      </button>
                    );
                  })}
                </div>
                <div className="flex items-center justify-between gap-2 sm:gap-3 text-[11px] text-[#6B5A68] font-medium">
                  {data.salesTrend7d.map((pt) => (
                    <span key={pt.isoDate} className="flex-1 text-center truncate">
                      {pt.dateLabel}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </Card>

          {/* Low Stock Alerts Panel */}
          <Card variant="elevated" padding="lg" className="lg:col-span-5 flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-[#231821]">Peringatan Persediaan</h2>
                <p className="text-xs text-[#6B5A68]">
                  Item dengan stok sama dengan atau di bawah batas minimum.
                </p>
              </div>
              <IconPackage size={20} className="text-[#7D3578]" aria-hidden="true" />
            </div>

            {lowStockCount === 0 ? (
              <EmptyState
                title="Semua Stok Aman"
                description="Belum ada bahan baku atau produk jadi yang menyentuh batas stok minimum."
              />
            ) : (
              <div className="flex flex-col gap-2.5 max-h-[260px] overflow-y-auto pr-1">
                {data.lowStockMaterials.map((mat) => (
                  <div
                    key={mat.id}
                    className="flex items-center justify-between gap-3 rounded-[16px] bg-[#FAF5FA] border border-[#EAD7E8] px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#231821] truncate">{mat.name}</p>
                      <p className="text-xs text-[#6B5A68] tabular-nums">
                        Bahan Baku • Sisa {formatNumber(mat.stock)} {mat.unit} (Min{' '}
                        {formatNumber(mat.minStock)})
                      </p>
                    </div>
                    <StatusBadge status={mat.stock <= 0 ? 'out' : 'low'} />
                  </div>
                ))}
                {data.lowStockProducts.map((prod) => (
                  <div
                    key={prod.id}
                    className="flex items-center justify-between gap-3 rounded-[16px] bg-[#FAF5FA] border border-[#EAD7E8] px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#231821] truncate">{prod.name}</p>
                      <p className="text-xs text-[#6B5A68] tabular-nums">
                        Produk Jadi • Sisa {formatNumber(prod.stock)} {prod.unit} (Min{' '}
                        {formatNumber(prod.minStock)})
                      </p>
                    </div>
                    <StatusBadge status={prod.stock <= 0 ? 'out' : 'low'} />
                  </div>
                ))}
              </div>
            )}

            <div className="pt-2 mt-auto">
              <Link href={withPreview('/operasional/persediaan')}>
                <Button variant="secondary" size="md" className="w-full">
                  Kelola Persediaan & Pembelian
                </Button>
              </Link>
            </div>
          </Card>
        </div>
      )}

      {loading && <ChartSkeleton />}
    </div>
  );
}
