'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useIsolatedSandboxPreview } from '../../lib/useIsolatedSandboxPreview';
import { ownerAdapter } from '../../lib/adapters/ownerAdapter';
import { cashierAdapter } from '../../lib/adapters/cashierAdapter';
import type {
  ExpenseDTO,
  FinanceSummaryDTO,
  ReportFilter,
  StockMovementDTO,
  TransactionDTO,
} from '../../lib/contracts';
import {
  formatCurrency,
  formatDateTime,
  formatExpenseCategoryLabel,
  formatMovementTypeLabel,
  formatNumber,
} from '../../lib/formatters';
import { useSessionAndToast } from '../../lib/state/SessionContext';
import { Card } from '../../components/ui/Card';
import { Tabs } from '../../components/ui/Tabs';
import { Button } from '../../components/ui/Button';
import { Input, Select } from '../../components/ui/Input';
import { Badge } from '../../components/ui/Badge';
import { DataTable, type Column } from '../../components/ui/Table';
import { ErrorState, PartialDataBanner } from '../../components/feedback/StateView';
import { IconDownload, IconPrint } from '../../components/Icons';

type ReportTab = 'penjualan' | 'pengadaan' | 'persediaan' | 'produksi' | 'keuangan';

function createInitialFilter(): ReportFilter {
  const now = new Date();
  const start = new Date(now);
  start.setDate(1);
  return {
    preset: 'month',
    startDate: start.toISOString().slice(0, 10),
    endDate: now.toISOString().slice(0, 10),
  };
}

export default function OwnerReportsPage() {
  const isDevPreview = useIsolatedSandboxPreview();
  const { showToast } = useSessionAndToast();

  const [activeTab, setActiveTab] = useState<ReportTab>('penjualan');
  const [filter, setFilter] = useState<ReportFilter>(createInitialFilter);
  const [transactions, setTransactions] = useState<TransactionDTO[]>([]);
  const [movements, setMovements] = useState<StockMovementDTO[]>([]);
  const [financeSummary, setFinanceSummary] = useState<FinanceSummaryDTO | null>(null);
  const [expenses, setExpenses] = useState<ExpenseDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError(null);

    if (process.env.NODE_ENV === 'development' && isDevPreview) {
      const mod = await import('../../lib/fixtures/devFixtures');
      setTransactions(mod.getDevTransactionsFixture());
      setMovements(mod.getDevStockMovementsFixture());
      const fx = mod.getDevFinanceFixture();
      setFinanceSummary(fx.summary);
      setExpenses(fx.expenses);
      setLoading(false);
      return;
    }

    try {
      const [txRes, mvRes, finRes] = await Promise.all([
        cashierAdapter.listTransactions({ filter }),
        ownerAdapter.listStockMovements({
          page: 1,
          pageSize: 100,
          startDate: filter.startDate,
          endDate: filter.endDate,
        }),
        ownerAdapter.getFinanceSummary(filter),
      ]);
      setTransactions(txRes.items);
      setMovements(mvRes.items);
      setFinanceSummary(finRes.summary);
      setExpenses(finRes.expenses);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data laporan.');
    } finally {
      setLoading(false);
    }
  }, [isDevPreview, filter]);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void loadReports();
    }, 0);
    return () => window.clearTimeout(id);
  }, [loadReports]);

  const handlePrintPdf = () => {
    if (typeof window !== 'undefined') {
      window.print();
    }
  };

  const handleExcelExport = () => {
    showToast(
      'BACKEND REQUIRED: Ekspor Excel (.xlsx) terformat membutuhkan endpoint/library backend yang disetujui. Gunakan Export PDF (Cetak) sementara waktu.',
      'warning'
    );
  };

  const procurementRows = movements.filter((m) => m.movementType === 'purchase');
  const productionRows = movements.filter(
    (m) => m.movementType === 'production_in' || m.movementType === 'production_out'
  );

  const txColumns: Column<TransactionDTO>[] = [
    { key: 'inv', header: 'No. Invoice', render: (r) => <span className="font-mono font-semibold">{r.invoiceNumber}</span> },
    { key: 'time', header: 'Tanggal', render: (r) => <span className="text-xs text-[#6B5A68]">{formatDateTime(r.occurredAt)}</span> },
    { key: 'cashier', header: 'Kasir', render: (r) => r.cashierName },
    { key: 'method', header: 'Metode', render: (r) => <Badge tone="neutral">{r.paymentMethod.toUpperCase()}</Badge> },
    { key: 'total', header: 'Total', align: 'right', render: (r) => <span className="font-bold tabular-nums">{formatCurrency(r.totalAmount)}</span> },
  ];

  const movementColumns: Column<StockMovementDTO>[] = [
    { key: 'time', header: 'Waktu', render: (r) => <span className="text-xs text-[#6B5A68]">{formatDateTime(r.occurredAt)}</span> },
    { key: 'item', header: 'Item', render: (r) => <span className="font-semibold">{r.itemName}</span> },
    { key: 'type', header: 'Jenis', render: (r) => <Badge tone="neutral">{formatMovementTypeLabel(r.movementType)}</Badge> },
    {
      key: 'delta',
      header: 'Perubahan',
      align: 'right',
      render: (r) => (
        <span className={`font-bold tabular-nums ${r.delta >= 0 ? 'text-[#156C3B]' : 'text-[#BA1A1A]'}`}>
          {r.delta > 0 ? `+${formatNumber(r.delta, 2)}` : formatNumber(r.delta, 2)}
        </span>
      ),
    },
    { key: 'actor', header: 'Pelaku', render: (r) => r.actorName },
  ];

  const expenseColumns: Column<ExpenseDTO>[] = [
    { key: 'code', header: 'Kode', render: (r) => <span className="font-mono font-semibold">{r.code}</span> },
    { key: 'date', header: 'Tanggal', render: (r) => r.expenseDate },
    { key: 'cat', header: 'Kategori', render: (r) => <Badge tone="neutral">{formatExpenseCategoryLabel(r.category)}</Badge> },
    { key: 'desc', header: 'Keterangan', render: (r) => r.description },
    { key: 'amt', header: 'Nominal', align: 'right', render: (r) => <span className="font-bold text-[#BA1A1A] tabular-nums">-{formatCurrency(r.amount)}</span> },
  ];

  return (
    <div className="flex flex-col gap-6 report-print-shell">
      <div className="report-print-hide flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight text-[#231821]">
            Laporan Operasional & Keuangan
          </h1>
          <p className="text-sm text-[#6B5A68] mt-1">
            Analisis penjualan, pengadaan, pergerakan persediaan, produksi, dan laporan keuangan.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            variant="outline"
            size="md"
            onClick={handleExcelExport}
            leftIcon={<IconDownload size={16} aria-hidden="true" />}
          >
            Export Excel
          </Button>
          <Button
            variant="primary"
            size="md"
            onClick={handlePrintPdf}
            leftIcon={<IconPrint size={16} aria-hidden="true" />}
          >
            Export PDF
          </Button>
        </div>
      </div>

      {/* Period Filter & Tabs */}
      <Card variant="elevated" padding="sm" className="report-print-hide flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Tabs
            ariaLabel="Tab laporan"
            activeId={activeTab}
            onChange={(id) => setActiveTab(id as ReportTab)}
            items={[
              { id: 'penjualan', label: 'Penjualan' },
              { id: 'pengadaan', label: 'Pengadaan' },
              { id: 'persediaan', label: 'Persediaan' },
              { id: 'produksi', label: 'Produksi' },
              { id: 'keuangan', label: 'Keuangan' },
            ]}
          />
          <div className="flex flex-wrap items-center gap-2">
            <Select
              aria-label="Preset periode laporan"
              value={filter.preset}
              onChange={(e) => {
                const p = e.target.value as ReportFilter['preset'];
                const now = new Date();
                const end = now.toISOString().slice(0, 10);
                const start = new Date(now);
                if (p === '7d') start.setDate(now.getDate() - 6);
                else if (p === 'month') start.setDate(1);
                setFilter((prev) => ({
                  ...prev,
                  preset: p,
                  startDate: p === 'custom' ? prev.startDate : start.toISOString().slice(0, 10),
                  endDate: p === 'custom' ? prev.endDate : end,
                }));
              }}
              options={[
                { value: 'today', label: 'Hari Ini' },
                { value: '7d', label: '7 Hari Terakhir' },
                { value: 'month', label: 'Bulan Ini' },
                { value: 'custom', label: 'Rentang Kustom' },
              ]}
            />
            {filter.preset === 'custom' && (
              <>
                <Input
                  aria-label="Tanggal mulai"
                  type="date"
                  value={filter.startDate}
                  onChange={(e) => setFilter((p) => ({ ...p, startDate: e.target.value }))}
                />
                <Input
                  aria-label="Tanggal selesai"
                  type="date"
                  value={filter.endDate}
                  onChange={(e) => setFilter((p) => ({ ...p, endDate: e.target.value }))}
                />
              </>
            )}
          </div>
        </div>
      </Card>

      {/* Printable Report Area */}
      <div className="print-report-content flex flex-col gap-4">
        <div className="hidden print:block border-b border-[#EAD7E8] pb-3 mb-2">
          <h2 className="text-xl font-bold text-[#231821]">
            Laporan {activeTab.toUpperCase()} — Cireng Cangkeling
          </h2>
          <p className="text-xs text-[#6B5A68]">
            Periode: {filter.startDate} s.d. {filter.endDate}
          </p>
        </div>

        {financeSummary && !financeSummary.hasSufficientCoverage && activeTab === 'keuangan' && (
          <PartialDataBanner
            title="Cakupan Laporan Keuangan Parsial"
            description={financeSummary.coverageNote || 'Data HPP atau marketplace sebagian periode belum lengkap.'}
          />
        )}

        {error && !loading ? (
          <ErrorState title="Gagal Memuat Laporan" description={error} onRetry={loadReports} />
        ) : activeTab === 'penjualan' ? (
          <DataTable
            caption="Laporan Penjualan"
            columns={txColumns}
            data={transactions}
            rowKey={(r) => r.id}
            loading={loading}
            emptyTitle="Belum Ada Data Penjualan"
            emptyDescription="Belum ada transaksi penjualan pada rentang tanggal yang dipilih."
          />
        ) : activeTab === 'pengadaan' ? (
          <DataTable
            caption="Laporan Pengadaan"
            columns={movementColumns}
            data={procurementRows}
            rowKey={(r) => r.id}
            loading={loading}
            emptyTitle="Belum Ada Catatan Pengadaan"
            emptyDescription="Pembelian stok masuk akan tampil di laporan pengadaan ini."
          />
        ) : activeTab === 'persediaan' ? (
          <DataTable
            caption="Laporan Mutasi Persediaan"
            columns={movementColumns}
            data={movements}
            rowKey={(r) => r.id}
            loading={loading}
            emptyTitle="Belum Ada Mutasi Persediaan"
            emptyDescription="Pergerakan stok bahan baku dan produk jadi akan tampil di sini."
          />
        ) : activeTab === 'produksi' ? (
          <DataTable
            caption="Laporan Produksi"
            columns={movementColumns}
            data={productionRows}
            rowKey={(r) => r.id}
            loading={loading}
            emptyTitle="Belum Ada Catatan Produksi"
            emptyDescription="Batch produksi yang dicatat melalui modul Persediaan akan dirangkum di sini."
          />
        ) : (
          <DataTable
            caption="Laporan Pengeluaran Keuangan"
            columns={expenseColumns}
            data={expenses}
            rowKey={(r) => r.id}
            loading={loading}
            emptyTitle="Belum Ada Pengeluaran Keuangan"
            emptyDescription="Belum ada transaksi pengeluaran pada periode ini."
          />
        )}
      </div>
    </div>
  );
}
