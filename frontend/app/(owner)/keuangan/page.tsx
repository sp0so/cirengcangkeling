'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useIsolatedSandboxPreview } from '../../lib/useIsolatedSandboxPreview';
import { ownerService } from '@backend/services/ownerService';
import type { ExpenseDTO, FinanceSummaryDTO, ReportFilter } from '../../lib/contracts';
import { formatCurrency, formatExpenseCategoryLabel, formatNumber } from '../../lib/formatters';
import { useSessionAndToast } from '../../lib/state/SessionContext';
import { Card, KpiCard } from '../../components/ui/Card';
import { Tabs } from '../../components/ui/Tabs';
import { Button } from '../../components/ui/Button';
import { Input, Select } from '../../components/ui/Input';
import { Badge } from '../../components/ui/Badge';
import { DataTable, type Column } from '../../components/ui/Table';
import { Dialog } from '../../components/ui/Dialog';
import { ErrorState, PartialDataBanner } from '../../components/feedback/StateView';
import { IconArrowDown, IconArrowUp, IconFinance, IconPlus, IconReport } from '../../components/Icons';

type FinanceTab = 'ringkasan' | 'pendapatan' | 'pengeluaran';

function buildDateRange(preset: 'today' | '7d' | 'month'): ReportFilter {
  const now = new Date();
  const end = now.toISOString().slice(0, 10);
  const start = new Date(now);
  if (preset === '7d') {
    start.setDate(now.getDate() - 6);
  } else if (preset === 'month') {
    start.setDate(1);
  }
  return { preset, startDate: start.toISOString().slice(0, 10), endDate: end };
}

export default function OwnerFinancePage() {
  const isDevPreview = useIsolatedSandboxPreview();
  const { showToast } = useSessionAndToast();

  const [activeTab, setActiveTab] = useState<FinanceTab>('ringkasan');
  const [preset, setPreset] = useState<'today' | '7d' | 'month'>('month');
  const [summary, setSummary] = useState<FinanceSummaryDTO | null>(null);
  const [expenses, setExpenses] = useState<ExpenseDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Add Expense Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [category, setCategory] = useState<ExpenseDTO['category']>('operasional');
  const [paymentMethod, setPaymentMethod] = useState<'cash' | 'transfer'>('cash');
  const [amount, setAmount] = useState('');
  const [expenseDate, setExpenseDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [description, setDescription] = useState('');
  const [expIdempotency, setExpIdempotency] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const loadFinance = useCallback(async () => {
    setLoading(true);
    setError(null);

    if (process.env.NODE_ENV === 'development' && isDevPreview) {
      const mod = await import('../../lib/fixtures/devFixtures');
      const fx = mod.getDevFinanceFixture();
      setSummary(fx.summary);
      setExpenses(fx.expenses);
      setLoading(false);
      return;
    }

    try {
      const res = await ownerService.getFinanceSummary(buildDateRange(preset));
      setSummary(res.summary);
      setExpenses(res.expenses);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat ringkasan keuangan.');
    } finally {
      setLoading(false);
    }
  }, [isDevPreview, preset]);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void loadFinance();
    }, 0);
    return () => window.clearTimeout(id);
  }, [loadFinance]);

  const handleSaveExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setFormError(null);

    if (process.env.NODE_ENV === 'development' && isDevPreview) {
      setFormError('Mode pratinjau tidak menyimpan transaksi pengeluaran secara permanen.');
      return;
    }

    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setFormError('Nominal pengeluaran harus lebih besar dari Rp 0.');
      return;
    }
    if (!description.trim()) {
      setFormError('Keterangan pengeluaran wajib diisi.');
      return;
    }

    setSaving(true);
    try {
      await ownerService.createExpense({
        category,
        paymentMethod,
        amount: numericAmount,
        expenseDate,
        description,
        idempotencyKey: expIdempotency || `exp-${Date.now()}`,
      });
      showToast('Data pengeluaran berhasil dicatat.', 'success');
      setModalOpen(false);
      setAmount('');
      setDescription('');
      await loadFinance();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menyimpan pengeluaran.');
    } finally {
      setSaving(false);
    }
  };

  const expenseColumns: Column<ExpenseDTO>[] = [
    {
      key: 'code',
      header: 'Kode & Tanggal',
      render: (row) => (
        <div>
          <p className="font-mono font-semibold text-[#231821]">{row.code}</p>
          <p className="text-xs text-[#6B5A68]">{row.expenseDate}</p>
        </div>
      ),
    },
    {
      key: 'category',
      header: 'Kategori',
      render: (row) => (
        <Badge tone="neutral">{formatExpenseCategoryLabel(row.category)}</Badge>
      ),
    },
    {
      key: 'description',
      header: 'Keterangan',
      render: (row) => <span className="text-sm text-[#231821]">{row.description}</span>,
    },
    {
      key: 'method',
      header: 'Sumber Dana',
      render: (row) => (
        <Badge tone={row.paymentMethod === 'cash' ? 'warning' : 'secondary'}>
          {row.paymentMethod === 'cash' ? 'Kas Tunai' : 'Transfer'}
        </Badge>
      ),
    },
    {
      key: 'amount',
      header: 'Nominal',
      align: 'right',
      render: (row) => (
        <span className="font-bold text-[#BA1A1A] tabular-nums">
          -{formatCurrency(row.amount)}
        </span>
      ),
    },
  ];

  // NOTE: Expenditure proportion donut chart intentionally omitted per O05 v2.4 Figma specification.
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight text-[#231821]">
            Keuangan Usaha
          </h1>
          <p className="text-sm text-[#6B5A68] mt-1">
            Ringkasan arus kas, pendapatan terverifikasi, pengeluaran, dan estimasi laba usaha.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="w-40">
            <Select
              aria-label="Filter periode keuangan"
              value={preset}
              onChange={(e) => setPreset(e.target.value as 'today' | '7d' | 'month')}
              options={[
                { value: 'today', label: 'Hari Ini' },
                { value: '7d', label: '7 Hari Terakhir' },
                { value: 'month', label: 'Bulan Ini' },
              ]}
            />
          </div>
          <Button
            variant="primary"
            size="md"
            onClick={() => {
              setFormError(null);
              setAmount('');
              setDescription('');
              setExpenseDate(new Date().toISOString().slice(0, 10));
              setExpIdempotency(`exp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);
              setModalOpen(true);
            }}
            leftIcon={<IconPlus size={18} aria-hidden="true" />}
          >
            Tambah Data
          </Button>
        </div>
      </div>

      {summary && !summary.hasSufficientCoverage && summary.coverageNote && (
        <PartialDataBanner
          title="Cakupan Data Keuangan Parsial"
          description={summary.coverageNote}
        />
      )}

      {/* 4 Financial KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <KpiCard
          variant="brand"
          loading={loading}
          label="Pendapatan Bersih"
          value={summary?.netRevenue !== null && summary?.netRevenue !== undefined ? formatCurrency(summary.netRevenue) : 'N/A'}
          caption={`Bruto: ${summary?.grossRevenue !== null && summary?.grossRevenue !== undefined ? formatCurrency(summary.grossRevenue) : 'N/A'}`}
          icon={<IconArrowUp size={18} />}
        />
        <KpiCard
          loading={loading}
          label="Arus Kas Masuk"
          value={summary?.cashIn !== null && summary?.cashIn !== undefined ? formatCurrency(summary.cashIn) : 'N/A'}
          caption="POS Tunai, QRIS & Settlement"
          icon={<IconFinance size={18} />}
        />
        <KpiCard
          loading={loading}
          label="Total Pengeluaran"
          value={summary?.cashOut !== null && summary?.cashOut !== undefined ? formatCurrency(summary.cashOut) : 'N/A'}
          caption={`${formatNumber(expenses.length)} catatan biaya periode ini`}
          icon={<IconArrowDown size={18} />}
        />
        <KpiCard
          loading={loading}
          label="Estimasi Laba Usaha"
          value={
            summary?.estimatedProfit !== null && summary?.estimatedProfit !== undefined
              ? formatCurrency(summary.estimatedProfit)
              : 'Belum Lengkap'
          }
          caption={
            summary?.estimatedHpp !== null && summary?.estimatedHpp !== undefined
              ? `HPP estimasi: ${formatCurrency(summary.estimatedHpp)}`
              : 'Lengkapi biaya bahan/produksi untuk HPP penuh'
          }
          icon={<IconReport size={18} />}
        />
      </div>

      <Card variant="elevated" padding="sm">
        <Tabs
          ariaLabel="Tab keuangan"
          activeId={activeTab}
          onChange={(id) => setActiveTab(id as FinanceTab)}
          items={[
            { id: 'ringkasan', label: 'Ringkasan' },
            { id: 'pendapatan', label: 'Pendapatan' },
            { id: 'pengeluaran', label: 'Pengeluaran', badge: expenses.length },
          ]}
        />
      </Card>

      {error && !loading ? (
        <ErrorState title="Gagal Memuat Keuangan" description={error} onRetry={loadFinance} />
      ) : activeTab === 'ringkasan' ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <Card variant="elevated" padding="lg" className="flex flex-col gap-3">
            <h2 className="text-lg font-bold text-[#231821]">Ringkasan Arus Kas & Pendapatan</h2>
            <div className="flex flex-col gap-2.5 text-sm">
              <div className="flex justify-between py-2 border-b border-[#EAD7E8]">
                <span className="text-[#6B5A68]">Penjualan Bruto</span>
                <span className="font-semibold tabular-nums">
                  {summary?.grossRevenue !== null && summary?.grossRevenue !== undefined
                    ? formatCurrency(summary.grossRevenue)
                    : 'N/A'}
                </span>
              </div>
              <div className="flex justify-between py-2 border-b border-[#EAD7E8]">
                <span className="text-[#6B5A68]">Pendapatan Bersih</span>
                <span className="font-semibold text-[#156C3B] tabular-nums">
                  {summary?.netRevenue !== null && summary?.netRevenue !== undefined
                    ? formatCurrency(summary.netRevenue)
                    : 'N/A'}
                </span>
              </div>
              <div className="flex justify-between py-2 border-b border-[#EAD7E8]">
                <span className="text-[#6B5A68]">Total Pengeluaran Operasional</span>
                <span className="font-semibold text-[#BA1A1A] tabular-nums">
                  -{summary?.cashOut !== null && summary?.cashOut !== undefined ? formatCurrency(summary.cashOut) : 'Rp 0'}
                </span>
              </div>
              <div className="flex justify-between pt-1">
                <span className="font-bold text-[#231821]">Arus Kas Bersih (Kas Masuk − Keluar)</span>
                <span className="font-bold text-[#572154] tabular-nums">
                  {formatCurrency((summary?.cashIn ?? 0) - (summary?.cashOut ?? 0))}
                </span>
              </div>
            </div>
          </Card>

          <Card variant="elevated" padding="lg" className="flex flex-col gap-3">
            <h2 className="text-lg font-bold text-[#231821]">Catatan Pengeluaran Terbaru</h2>
            {expenses.length === 0 ? (
              <p className="text-sm text-[#6B5A68]">
                Belum ada pengeluaran tercatat pada periode yang dipilih.
              </p>
            ) : (
              <div className="flex flex-col gap-2">
                {expenses.slice(0, 5).map((exp) => (
                  <div
                    key={exp.id}
                    className="flex items-center justify-between rounded-[14px] bg-[#FAF5FA] border border-[#EAD7E8] px-3.5 py-2.5 text-sm"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-[#231821] truncate">{exp.description}</p>
                      <p className="text-xs text-[#6B5A68]">
                        {exp.expenseDate} • {formatExpenseCategoryLabel(exp.category)}
                      </p>
                    </div>
                    <span className="font-bold text-[#BA1A1A] tabular-nums shrink-0">
                      -{formatCurrency(exp.amount)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      ) : activeTab === 'pendapatan' ? (
        <Card variant="elevated" padding="lg" className="flex flex-col gap-3">
          <h2 className="text-lg font-bold text-[#231821]">Rincian Pendapatan Periode Ini</h2>
          <p className="text-sm text-[#6B5A68]">
            Menyatukan omzet POS kasir dan batch settlement marketplace yang sudah diimpor.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            <div className="rounded-[18px] bg-[#FAF5FA] border border-[#EAD7E8] p-4">
              <p className="text-xs font-semibold text-[#6B5A68] uppercase">Penjualan Bruto</p>
              <p className="text-2xl font-bold text-[#231821] tabular-nums mt-1">
                {summary?.grossRevenue !== null && summary?.grossRevenue !== undefined
                  ? formatCurrency(summary.grossRevenue)
                  : 'N/A'}
              </p>
            </div>
            <div className="rounded-[18px] bg-[#FAF5FA] border border-[#EAD7E8] p-4">
              <p className="text-xs font-semibold text-[#6B5A68] uppercase">Pendapatan Bersih</p>
              <p className="text-2xl font-bold text-[#572154] tabular-nums mt-1">
                {summary?.netRevenue !== null && summary?.netRevenue !== undefined
                  ? formatCurrency(summary.netRevenue)
                  : 'N/A'}
              </p>
            </div>
          </div>
        </Card>
      ) : (
        <DataTable
          caption="Daftar pengeluaran usaha"
          columns={expenseColumns}
          data={expenses}
          rowKey={(r) => r.id}
          loading={loading}
          emptyTitle="Belum Ada Catatan Pengeluaran"
          emptyDescription="Klik Tambah Data untuk mencatat biaya operasional atau pembelian bahan baku."
        />
      )}

      {/* Add Expense Modal */}
      <Dialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Tambah Catatan Pengeluaran"
        description="Pengeluaran tunai akan otomatis tercatat dalam arus kas usaha."
      >
        <form onSubmit={handleSaveExpense} className="flex flex-col gap-4">
          {formError && (
            <div role="alert" className="rounded-[14px] bg-[#FCE8E6] border border-[#BA1A1A]/30 px-4 py-3 text-xs font-medium text-[#93000A]">
              {formError}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select
              label="Kategori Biaya"
              value={category}
              onChange={(e) => setCategory(e.target.value as ExpenseDTO['category'])}
              options={[
                { value: 'bahan_baku', label: 'Bahan Baku' },
                { value: 'operasional', label: 'Operasional' },
                { value: 'utilitas', label: 'Utilitas (Listrik/Gas/Air)' },
                { value: 'gaji', label: 'Gaji Staf' },
                { value: 'lainnya', label: 'Lainnya' },
              ]}
            />
            <Select
              label="Sumber Pembayaran"
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value as 'cash' | 'transfer')}
              options={[
                { value: 'cash', label: 'Kas Tunai' },
                { value: 'transfer', label: 'Transfer Bank' },
              ]}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Tanggal"
              type="date"
              required
              value={expenseDate}
              onChange={(e) => setExpenseDate(e.target.value)}
            />
            <Input
              label="Nominal (Rp)"
              type="number"
              min={1}
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="Contoh: 150000"
            />
          </div>
          <Input
            label="Keterangan Pengeluaran"
            required
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Contoh: Gas LPG 12 kg + plastik kemasan"
          />
          <div className="flex justify-end gap-2.5 pt-2 border-t border-[#EAD7E8]">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Batal
            </Button>
            <Button type="submit" variant="primary" loading={saving} loadingText="Menyimpan...">
              Simpan Pengeluaran
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
