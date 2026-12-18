'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useIsolatedSandboxPreview } from '../../../lib/useIsolatedSandboxPreview';
import { cashierService } from '@backend/services/cashierService';
import { calculateShiftDifference } from '../../../lib/calculations';
import type { ShiftDTO } from '../../../lib/contracts';
import { formatCurrency, formatDateTime } from '../../../lib/formatters';
import { useSessionAndToast } from '../../../lib/state/SessionContext';
import { Card, KpiCard } from '../../../components/ui/Card';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { Badge } from '../../../components/ui/Badge';
import { DataTable, type Column } from '../../../components/ui/Table';
import { Dialog } from '../../../components/ui/Dialog';
import { ErrorState } from '../../../components/feedback/StateView';

export default function CashierShiftPage() {
  const isDevPreview = useIsolatedSandboxPreview();
  const { session, showToast } = useSessionAndToast();

  const [activeShift, setActiveShift] = useState<ShiftDTO | null>(null);
  const [history, setHistory] = useState<ShiftDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Open Shift Dialog
  const [openModal, setOpenModal] = useState(false);
  const [openingCash, setOpeningCash] = useState('200000');
  const [openNotes, setOpenNotes] = useState('');
  const [openingLoading, setOpeningLoading] = useState(false);

  // Close Shift Dialog
  const [closeModal, setCloseModal] = useState(false);
  const [actualCash, setActualCash] = useState('');
  const [closeNotes, setCloseNotes] = useState('');
  const [closingLoading, setClosingLoading] = useState(false);

  const isOwner = session?.role === 'owner';

  const loadShiftData = useCallback(async () => {
    setLoading(true);
    setError(null);

    if (process.env.NODE_ENV === 'development' && isDevPreview) {
      const mod = await import('../../../lib/fixtures/devFixtures');
      setActiveShift(mod.getDevShiftFixture());
      setHistory(mod.getDevShiftHistoryFixture());
      setLoading(false);
      return;
    }

    try {
      const [active, hist] = await Promise.all([
        cashierService.getActiveShift(),
        cashierService.listShiftHistory({ ownOnly: !isOwner }),
      ]);
      setActiveShift(active);
      setHistory(hist.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data shift kasir.');
    } finally {
      setLoading(false);
    }
  }, [isDevPreview, isOwner]);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void loadShiftData();
    }, 0);
    return () => window.clearTimeout(id);
  }, [loadShiftData]);

  const handleOpenShift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (openingLoading) return;
    if (isDevPreview) {
      showToast('Mode pratinjau tidak membuka shift secara permanen.', 'warning');
      return;
    }
    const parsedOpeningCash = Number(openingCash);
    if (openingCash.trim() === '' || !Number.isFinite(parsedOpeningCash) || parsedOpeningCash < 0) {
      showToast('Modal kas awal wajib diisi dengan angka 0 atau lebih.', 'error');
      return;
    }
    setOpeningLoading(true);
    try {
      await cashierService.openShift(
        parsedOpeningCash,
        openNotes,
        session?.role === 'owner' ? 'owner_kasir' : 'kasir'
      );
      showToast('Shift kasir berhasil dibuka.', 'success');
      setOpenModal(false);
      await loadShiftData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal membuka shift.', 'error');
    } finally {
      setOpeningLoading(false);
    }
  };

  const handleCloseShift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeShift || closingLoading) return;
    if (isDevPreview) {
      showToast('Mode pratinjau tidak menutup shift secara permanen.', 'warning');
      return;
    }
    const parsedActualCash = Number(actualCash);
    if (actualCash.trim() === '' || !Number.isFinite(parsedActualCash) || parsedActualCash < 0) {
      showToast('Kas fisik aktual wajib diisi dengan angka 0 atau lebih.', 'error');
      return;
    }
    setClosingLoading(true);
    try {
      await cashierService.closeShift(activeShift.id, parsedActualCash, closeNotes);
      showToast('Shift berhasil ditutup dan direkonsiliasi.', 'success');
      setCloseModal(false);
      await loadShiftData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menutup shift.', 'error');
    } finally {
      setClosingLoading(false);
    }
  };

  const expectedSalesDelta = activeShift
    ? Math.max(0, activeShift.expectedCash - activeShift.openingCash)
    : 0;
  const liveDiff =
    activeShift && actualCash !== ''
      ? calculateShiftDifference(Number(actualCash) || 0, activeShift.expectedCash)
      : null;

  const columns: Column<ShiftDTO>[] = [
    {
      key: 'openedAt',
      header: 'Tanggal Shift',
      render: (r) => (
        <div>
          <p className="font-semibold text-[#231821]">{formatDateTime(r.openedAt)}</p>
          <p className="text-xs text-[#6B5A68]">
            {r.closedAt ? `Tutup: ${formatDateTime(r.closedAt)}` : 'Masih aktif'}
          </p>
        </div>
      ),
    },
    {
      key: 'opening',
      header: 'Kas Awal',
      align: 'right',
      render: (r) => <span className="tabular-nums">{formatCurrency(r.openingCash)}</span>,
    },
    {
      key: 'expected',
      header: 'Perkiraan Kas Akhir',
      align: 'right',
      render: (r) => <span className="tabular-nums font-semibold">{formatCurrency(r.expectedCash)}</span>,
    },
    {
      key: 'actual',
      header: 'Kas Aktual',
      align: 'right',
      render: (r) => (
        <span className="tabular-nums">
          {r.actualCash !== null ? formatCurrency(r.actualCash) : '-'}
        </span>
      ),
    },
    {
      key: 'diff',
      header: 'Selisih',
      align: 'right',
      render: (r) =>
        r.difference === null ? (
          <Badge tone="warning">Aktif</Badge>
        ) : (
          <span
            className={`font-bold tabular-nums ${
              r.difference === 0
                ? 'text-[#156C3B]'
                : r.difference < 0
                ? 'text-[#BA1A1A]'
                : 'text-[#8C5B00]'
            }`}
          >
            {formatCurrency(r.difference)}
          </span>
        ),
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight text-[#231821]">
            Shift Saya
          </h1>
          <p className="text-sm text-[#6B5A68] mt-1">
            Kelola pembukaan shift, modal kas awal, ringkasan transaksi, dan penutupan shift.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          {!activeShift ? (
            <Button
              variant="primary"
              size="md"
              onClick={() => {
                setOpeningCash('200000');
                setOpenNotes('');
                setOpenModal(true);
              }}
            >
              Buka Shift
            </Button>
          ) : (
            <Button
              variant="secondary"
              size="md"
              onClick={() => {
                setActualCash(String(activeShift.expectedCash));
                setCloseNotes('');
                setCloseModal(true);
              }}
            >
              Tutup Shift
            </Button>
          )}
        </div>
      </div>

      {/* 4 Shift KPI Cards (K03 — Node 249:6740) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Card variant="elevated" padding="md" className="flex flex-col justify-between gap-2">
          <span className="text-xs font-semibold text-[#6B5A68]">Status Shift</span>
          <div>
            {activeShift ? (
              <Badge tone="success" dot>
                Aktif • {new Date(activeShift.openedAt).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}
              </Badge>
            ) : (
              <Badge tone="neutral">Belum Dibuka</Badge>
            )}
          </div>
        </Card>
        <KpiCard
          loading={loading}
          label="Kas Awal"
          value={activeShift ? formatCurrency(activeShift.openingCash) : 'Rp 0'}
        />
        <KpiCard
          loading={loading}
          label="Penjualan Tunai Shift"
          value={activeShift ? formatCurrency(expectedSalesDelta) : 'Rp 0'}
        />
        <KpiCard
          variant="brand"
          loading={loading}
          label="Perkiraan Kas Akhir"
          value={activeShift ? formatCurrency(activeShift.expectedCash) : 'Rp 0'}
        />
      </div>

      {error && !loading ? (
        <ErrorState title="Gagal Memuat Shift" description={error} onRetry={loadShiftData} />
      ) : (
        <DataTable
          caption="Riwayat shift kasir"
          columns={columns}
          data={history}
          rowKey={(r) => r.id}
          loading={loading}
          emptyTitle="Belum Ada Riwayat Shift"
          emptyDescription="Klik Buka Shift untuk memulai pencatatan kas dan penjualan hari ini."
        />
      )}

      {/* Open Shift Modal */}
      <Dialog
        open={openModal}
        onClose={() => setOpenModal(false)}
        title="Buka Shift Kasir Baru"
        description="Masukkan modal uang kembalian awal di laci kasir."
      >
        <form onSubmit={handleOpenShift} className="flex flex-col gap-4">
          <Input
            label="Modal Kas Awal (Rp)"
            type="number"
            min={0}
            required
            value={openingCash}
            onChange={(e) => setOpeningCash(e.target.value)}
          />
          <Input
            label="Catatan Pembukaan (Opsional)"
            value={openNotes}
            onChange={(e) => setOpenNotes(e.target.value)}
            placeholder="Contoh: Shift pagi pecahan kecil lengkap"
          />
          <div className="flex justify-end gap-2.5 pt-2 border-t border-[#EAD7E8]">
            <Button type="button" variant="outline" onClick={() => setOpenModal(false)}>
              Batal
            </Button>
            <Button type="submit" variant="primary" loading={openingLoading} loadingText="Membuka...">
              Konfirmasi Buka Shift
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Close Shift Modal */}
      <Dialog
        open={closeModal}
        onClose={() => setCloseModal(false)}
        title="Tutup & Rekonsiliasi Shift"
        description="Hitung uang tunai fisik di laci kasir lalu bandingkan dengan perkiraan sistem."
      >
        {activeShift && (
          <form onSubmit={handleCloseShift} className="flex flex-col gap-4">
            <div className="rounded-[16px] bg-[#FAF5FA] border border-[#EAD7E8] p-4 flex justify-between text-sm">
              <span className="text-[#6B5A68]">Perkiraan Kas Akhir Sistem</span>
              <span className="font-bold text-[#572154] tabular-nums">
                {formatCurrency(activeShift.expectedCash)}
              </span>
            </div>
            <Input
              label="Kas Fisik Aktual (Rp)"
              type="number"
              min={0}
              required
              value={actualCash}
              onChange={(e) => setActualCash(e.target.value)}
            />
            {liveDiff !== null && (
              <div className="text-xs font-semibold tabular-nums">
                Selisih Kas:{' '}
                <span
                  className={
                    liveDiff === 0
                      ? 'text-[#156C3B]'
                      : liveDiff < 0
                      ? 'text-[#BA1A1A]'
                      : 'text-[#8C5B00]'
                  }
                >
                  {liveDiff === 0 ? 'Pas (Rp 0)' : formatCurrency(liveDiff)}
                </span>
              </div>
            )}
            <Input
              label="Catatan Penutupan (Opsional)"
              value={closeNotes}
              onChange={(e) => setCloseNotes(e.target.value)}
              placeholder="Contoh: Setoran tunai telah diserahkan ke Owner"
            />
            <div className="flex justify-end gap-2.5 pt-2 border-t border-[#EAD7E8]">
              <Button type="button" variant="outline" onClick={() => setCloseModal(false)}>
                Batal
              </Button>
              <Button type="submit" variant="primary" loading={closingLoading} loadingText="Menutup...">
                Konfirmasi Tutup Shift
              </Button>
            </div>
          </form>
        )}
      </Dialog>
    </div>
  );
}
