'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useIsolatedSandboxPreview } from '../../lib/useIsolatedSandboxPreview';
import { ownerService } from '@backend/services/ownerService';
import { cashierService } from '@backend/services/cashierService';
import type { ShiftDTO, TransactionDTO } from '../../lib/contracts';
import { formatCurrency, formatDateTime, formatNumber } from '../../lib/formatters';
import { useSessionAndToast } from '../../lib/state/SessionContext';
import { Card, KpiCard } from '../../components/ui/Card';
import { Tabs } from '../../components/ui/Tabs';
import { Button } from '../../components/ui/Button';
import { Input, Select } from '../../components/ui/Input';
import { Badge } from '../../components/ui/Badge';
import { DataTable, type Column } from '../../components/ui/Table';
import { Dialog } from '../../components/ui/Dialog';
import { ErrorState } from '../../components/feedback/StateView';
import { IconAlertTriangle, IconEye, IconPOS, IconReport, IconShift } from '../../components/Icons';

type SalesTab = 'all' | 'shifts';

export default function OwnerSalesPage() {
  const isDevPreview = useIsolatedSandboxPreview();
  const { showToast } = useSessionAndToast();

  const [activeTab, setActiveTab] = useState<SalesTab>('all');
  const [transactions, setTransactions] = useState<TransactionDTO[]>([]);
  const [shifts, setShifts] = useState<ShiftDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchInvoice, setSearchInvoice] = useState('');
  const [channelFilter, setChannelFilter] = useState('all');
  const [selectedTx, setSelectedTx] = useState<TransactionDTO | null>(null);

  // Force close shift dialog
  const [forceShift, setForceShift] = useState<ShiftDTO | null>(null);
  const [forceActualCash, setForceActualCash] = useState('0');
  const [forceReason, setForceReason] = useState('');
  const [forceLoading, setForceLoading] = useState(false);
  const [forceError, setForceError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);

    if (process.env.NODE_ENV === 'development' && isDevPreview) {
      const mod = await import('../../lib/fixtures/devFixtures');
      setTransactions(mod.getDevTransactionsFixture());
      setShifts(mod.getDevShiftHistoryFixture());
      setLoading(false);
      return;
    }

    try {
      const [consolidatedSales, shRes] = await Promise.all([
        ownerService.listConsolidatedSales(),
        cashierService.listShiftHistory(),
      ]);
      setTransactions(consolidatedSales);
      setShifts(shRes.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data penjualan.');
    } finally {
      setLoading(false);
    }
  }, [isDevPreview]);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void loadData();
    }, 0);
    return () => window.clearTimeout(id);
  }, [loadData]);

  const filteredTx = useMemo(() => {
    const q = searchInvoice.trim().toLowerCase();
    return transactions.filter((t) => {
      const matchSearch =
        !q ||
        t.invoiceNumber.toLowerCase().includes(q) ||
        t.cashierName.toLowerCase().includes(q);
      const matchChannel = channelFilter === 'all' || t.channel === channelFilter;
      return matchSearch && matchChannel;
    });
  }, [transactions, searchInvoice, channelFilter]);

  const grossTotal = filteredTx.reduce((sum, t) => sum + t.subtotal, 0);
  const netTotal = filteredTx.reduce((sum, t) => sum + t.totalAmount, 0);
  const activeShift = shifts.find((s) => s.status === 'open') || null;

  const handleForceClose = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!forceShift) return;
    setForceError(null);

    if (process.env.NODE_ENV === 'development' && isDevPreview) {
      setForceError('Mode pratinjau tidak mengeksekusi penutupan shift secara permanen.');
      return;
    }
    if (!forceReason.trim()) {
      setForceError('Alasan force close wajib diisi.');
      return;
    }
    const parsedForceCash = Number(forceActualCash);
    if (forceActualCash.trim() === '' || !Number.isFinite(parsedForceCash) || parsedForceCash < 0) {
      setForceError('Kas fisik aktual wajib diisi dengan angka 0 atau lebih.');
      return;
    }

    setForceLoading(true);
    try {
      await cashierService.closeShift(
        forceShift.id,
        parsedForceCash,
        undefined,
        true,
        forceReason
      );
      showToast('Shift kasir berhasil ditutup paksa oleh Owner.', 'success');
      setForceShift(null);
      await loadData();
    } catch (err) {
      setForceError(err instanceof Error ? err.message : 'Gagal menutup shift kasir.');
    } finally {
      setForceLoading(false);
    }
  };

  const txColumns: Column<TransactionDTO>[] = [
    {
      key: 'invoice',
      header: 'No. Struk / Order',
      render: (row) => (
        <div>
          <p className="font-mono font-semibold text-[#231821]">{row.invoiceNumber}</p>
          <p className="text-xs text-[#6B5A68]">{formatDateTime(row.occurredAt)}</p>
        </div>
      ),
    },
    {
      key: 'channel',
      header: 'Sumber',
      render: (row) => <Badge tone={row.channel === 'POS' ? 'primary' : 'secondary'}>{row.channel}</Badge>,
    },
    {
      key: 'cashier',
      header: 'Kasir / Pelaku',
      render: (row) => <span className="text-sm text-[#231821]">{row.cashierName}</span>,
    },
    {
      key: 'method',
      header: 'Pembayaran',
      render: (row) => <span className="uppercase text-xs font-semibold text-[#572154]">{row.paymentMethod}</span>,
    },
    {
      key: 'total',
      header: 'Total Bersih',
      align: 'right',
      render: (row) => (
        <span className="font-bold text-[#231821] tabular-nums">
          {formatCurrency(row.totalAmount)}
        </span>
      ),
    },
    {
      key: 'detail',
      header: 'Rincian',
      align: 'right',
      render: (row) => (
        <Button
          variant="outline"
          size="sm"
          onClick={() => setSelectedTx(row)}
          leftIcon={<IconEye size={14} />}
        >
          Detail
        </Button>
      ),
    },
  ];

  const shiftColumns: Column<ShiftDTO>[] = [
    {
      key: 'cashier',
      header: 'Kasir & Waktu Buka',
      render: (row) => (
        <div>
          <p className="font-semibold text-[#231821]">{row.cashierName}</p>
          <p className="text-xs text-[#6B5A68]">{formatDateTime(row.openedAt)}</p>
        </div>
      ),
    },
    {
      key: 'opening',
      header: 'Modal Awal',
      align: 'right',
      render: (row) => <span className="tabular-nums">{formatCurrency(row.openingCash)}</span>,
    },
    {
      key: 'expected',
      header: 'Kas Diharapkan',
      align: 'right',
      render: (row) => <span className="font-semibold tabular-nums">{formatCurrency(row.expectedCash)}</span>,
    },
    {
      key: 'diff',
      header: 'Selisih',
      align: 'right',
      render: (row) =>
        row.difference === null ? (
          <span className="text-xs text-[#6B5A68]">Menunggu tutup</span>
        ) : (
          <span
            className={`font-semibold tabular-nums ${
              row.difference === 0
                ? 'text-[#156C3B]'
                : row.difference < 0
                ? 'text-[#BA1A1A]'
                : 'text-[#8C5B00]'
            }`}
          >
            {formatCurrency(row.difference)}
          </span>
        ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <Badge
          tone={
            row.status === 'open'
              ? 'warning'
              : row.status === 'force_closed'
              ? 'error'
              : 'success'
          }
        >
          {row.status === 'open'
            ? 'Aktif'
            : row.status === 'force_closed'
            ? 'Ditutup Paksa'
            : 'Selesai'}
        </Badge>
      ),
    },
    {
      key: 'action',
      header: 'Aksi',
      align: 'right',
      render: (row) =>
        row.status === 'open' ? (
          <Button
            variant="danger"
            size="sm"
            onClick={() => {
              setForceShift(row);
              setForceActualCash(String(row.expectedCash));
              setForceReason('');
              setForceError(null);
            }}
          >
            Force Close
          </Button>
        ) : (
          <span className="text-xs text-[#6B5A68]">
            {row.closedAt ? formatDateTime(row.closedAt) : '-'}
          </span>
        ),
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight text-[#231821]">
            Penjualan & Shift Kasir
          </h1>
          <p className="text-sm text-[#6B5A68] mt-1">
            Tinjau seluruh transaksi POS & kanal penjualan serta pantau rekonsiliasi shift kasir.
          </p>
        </div>
        <Link
          href={
            isDevPreview
              ? '/dev/sandbox?devPreview=owner&screen=pos'
              : '/kasir/pos'
          }
        >
          <Button variant="primary" size="md" leftIcon={<IconPOS size={16} aria-hidden="true" />}>
            Akses POS Internal
          </Button>
        </Link>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <KpiCard
          variant="brand"
          label="Omzet Bersih (Filter)"
          value={formatCurrency(netTotal)}
          caption={`${formatNumber(filteredTx.length)} transaksi tampil`}
          icon={<IconReport size={18} />}
        />
        <KpiCard
          label="Penjualan Bruto"
          value={formatCurrency(grossTotal)}
          caption="Sebelum diskon & potongan"
          icon={<IconPOS size={18} />}
        />
        <KpiCard
          variant={activeShift ? 'warning' : 'default'}
          label="Status Shift Saat Ini"
          value={activeShift ? '1 Shift Aktif' : 'Tidak Ada Shift Aktif'}
          caption={activeShift ? `Kasir: ${activeShift.cashierName}` : 'Siap buka shift baru di POS'}
          icon={<IconShift size={18} />}
        />
      </div>

      <Card variant="elevated" padding="sm" className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <Tabs
          ariaLabel="Tab penjualan"
          activeId={activeTab}
          onChange={(id) => setActiveTab(id as SalesTab)}
          items={[
            { id: 'all', label: 'Semua Penjualan', badge: transactions.length },
            { id: 'shifts', label: 'Kasir & Shift', badge: shifts.length },
          ]}
        />
        {activeTab === 'all' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full md:w-auto">
            <Input
              aria-label="Cari nomor invoice"
              placeholder="Cari No. Struk / Kasir..."
              value={searchInvoice}
              onChange={(e) => setSearchInvoice(e.target.value)}
            />
            <Select
              aria-label="Filter kanal penjualan"
              value={channelFilter}
              onChange={(e) => setChannelFilter(e.target.value)}
              options={[
                { value: 'all', label: 'Semua Kanal' },
                { value: 'POS', label: 'POS Langsung' },
                { value: 'ShopeeFood', label: 'ShopeeFood' },
                { value: 'GoFood', label: 'GoFood' },
                { value: 'GrabFood', label: 'GrabFood' },
              ]}
            />
          </div>
        )}
      </Card>

      {error && !loading ? (
        <ErrorState title="Gagal Memuat Data Penjualan" description={error} onRetry={loadData} />
      ) : activeTab === 'all' ? (
        <DataTable
          caption="Daftar transaksi penjualan"
          columns={txColumns}
          data={filteredTx}
          rowKey={(r) => r.id}
          loading={loading}
          emptyTitle="Belum Ada Transaksi Penjualan"
          emptyDescription="Transaksi POS dan data penjualan terkonsolidasi akan muncul di sini."
        />
      ) : (
        <DataTable
          caption="Daftar riwayat shift kasir"
          columns={shiftColumns}
          data={shifts}
          rowKey={(r) => r.id}
          loading={loading}
          emptyTitle="Belum Ada Riwayat Shift"
          emptyDescription="Buka shift dari POS kasir atau POS internal Owner untuk memulai."
        />
      )}

      {/* Transaction Detail Modal */}
      <Dialog
        open={Boolean(selectedTx)}
        onClose={() => setSelectedTx(null)}
        title={selectedTx ? `Detail Transaksi ${selectedTx.invoiceNumber}` : 'Detail Transaksi'}
      >
        {selectedTx && (
          <div className="flex flex-col gap-4 text-sm">
            <div className="grid grid-cols-2 gap-3 rounded-[16px] bg-[#FAF5FA] p-4 border border-[#EAD7E8]">
              <div>
                <p className="text-xs text-[#6B5A68]">Kasir</p>
                <p className="font-semibold text-[#231821]">{selectedTx.cashierName}</p>
              </div>
              <div>
                <p className="text-xs text-[#6B5A68]">Waktu</p>
                <p className="font-semibold text-[#231821]">{formatDateTime(selectedTx.occurredAt)}</p>
              </div>
              <div>
                <p className="text-xs text-[#6B5A68]">Metode Bayar</p>
                <p className="font-semibold uppercase text-[#572154]">{selectedTx.paymentMethod}</p>
              </div>
              <div>
                <p className="text-xs text-[#6B5A68]">Status</p>
                <Badge tone="success">{selectedTx.status}</Badge>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              {selectedTx.items.map((item) => (
                <div key={item.productId} className="flex items-center justify-between border-b border-[#EAD7E8] pb-2">
                  <div>
                    <p className="font-semibold text-[#231821]">{item.productName}</p>
                    <p className="text-xs text-[#6B5A68] tabular-nums">
                      {item.quantity} x {formatCurrency(item.unitPrice)}
                    </p>
                  </div>
                  <p className="font-semibold tabular-nums">{formatCurrency(item.subtotal)}</p>
                </div>
              ))}
            </div>

            <div className="flex flex-col gap-1.5 pt-2 border-t border-[#EAD7E8] tabular-nums">
              <div className="flex justify-between text-[#6B5A68]">
                <span>Subtotal</span>
                <span>{formatCurrency(selectedTx.subtotal)}</span>
              </div>
              <div className="flex justify-between text-[#6B5A68]">
                <span>Diskon</span>
                <span>-{formatCurrency(selectedTx.discount)}</span>
              </div>
              <div className="flex justify-between text-base font-bold text-[#231821]">
                <span>Total Bayar</span>
                <span>{formatCurrency(selectedTx.totalAmount)}</span>
              </div>
              <div className="flex justify-between text-xs text-[#6B5A68]">
                <span>Diterima / Kembalian</span>
                <span>
                  {formatCurrency(selectedTx.amountPaid)} / {formatCurrency(selectedTx.changeAmount)}
                </span>
              </div>
            </div>
          </div>
        )}
      </Dialog>

      {/* Force Close Shift Modal */}
      <Dialog
        open={Boolean(forceShift)}
        onClose={() => setForceShift(null)}
        title="Force Close Shift Kasir"
        description="Tindakan Owner untuk menutup paksa shift yang masih menggantung."
      >
        {forceShift && (
          <form onSubmit={handleForceClose} className="flex flex-col gap-4">
            <div className="flex items-start gap-2.5 rounded-[14px] bg-[#FEF4D6] border border-[#C68A00]/30 p-3 text-xs text-[#8C5B00]">
              <IconAlertTriangle size={18} className="shrink-0 mt-0.5" />
              <p>
                Anda akan menutup paksa shift milik <strong>{forceShift.cashierName}</strong>. Kas
                yang diharapkan: <strong className="tabular-nums">{formatCurrency(forceShift.expectedCash)}</strong>.
              </p>
            </div>
            {forceError && (
              <div role="alert" className="rounded-[14px] bg-[#FCE8E6] border border-[#BA1A1A]/30 px-4 py-3 text-xs font-medium text-[#93000A]">
                {forceError}
              </div>
            )}
            <Input
              label="Nominal Kas Fisik Aktual (Rp)"
              type="number"
              min={0}
              required
              value={forceActualCash}
              onChange={(e) => setForceActualCash(e.target.value)}
            />
            <Input
              label="Alasan Force Close (Wajib)"
              required
              value={forceReason}
              onChange={(e) => setForceReason(e.target.value)}
              placeholder="Contoh: Kasir lupa menutup shift sebelum pulang"
            />
            <div className="flex justify-end gap-2.5 pt-2 border-t border-[#EAD7E8]">
              <Button type="button" variant="outline" onClick={() => setForceShift(null)}>
                Batal
              </Button>
              <Button type="submit" variant="danger" loading={forceLoading} loadingText="Menutup...">
                Konfirmasi Force Close
              </Button>
            </div>
          </form>
        )}
      </Dialog>
    </div>
  );
}
