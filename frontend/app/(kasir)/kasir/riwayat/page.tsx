'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useIsolatedSandboxPreview } from '../../../lib/useIsolatedSandboxPreview';
import { cashierService } from '@backend/services/cashierService';
import type { TransactionDTO } from '../../../lib/contracts';
import { formatCurrency, formatDateTime } from '../../../lib/formatters';
import { printThermalReceipt } from '../../../lib/thermalReceipt';
import { useSessionAndToast } from '../../../lib/state/SessionContext';
import { Card } from '../../../components/ui/Card';
import { Button } from '../../../components/ui/Button';
import { Input, Select } from '../../../components/ui/Input';
import { Badge } from '../../../components/ui/Badge';
import { DataTable, type Column } from '../../../components/ui/Table';
import { Dialog } from '../../../components/ui/Dialog';
import { ErrorState } from '../../../components/feedback/StateView';
import { IconPrint, IconSearch } from '../../../components/Icons';

export default function CashierHistoryPage() {
  const isDevPreview = useIsolatedSandboxPreview();
  const { session } = useSessionAndToast();

  const [transactions, setTransactions] = useState<TransactionDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedReceipt, setSelectedReceipt] = useState<TransactionDTO | null>(null);

  const isOwner = session?.role === 'owner';

  const loadHistory = useCallback(async () => {
    setLoading(true);
    setError(null);

    if (process.env.NODE_ENV === 'development' && isDevPreview) {
      const mod = await import('../../../lib/fixtures/devFixtures');
      setTransactions(mod.getDevTransactionsFixture());
      setLoading(false);
      return;
    }

    try {
      const res = await cashierService.listTransactions({
        ownOnly: !isOwner,
      });
      setTransactions(res.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat riwayat transaksi.');
    } finally {
      setLoading(false);
    }
  }, [isDevPreview, isOwner]);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void loadHistory();
    }, 0);
    return () => window.clearTimeout(id);
  }, [loadHistory]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions.filter((t) => {
      const matchSearch = !q || t.invoiceNumber.toLowerCase().includes(q);
      const matchStatus = statusFilter === 'all' || t.status === statusFilter;
      return matchSearch && matchStatus;
    });
  }, [transactions, search, statusFilter]);

  const columns: Column<TransactionDTO>[] = [
    {
      key: 'invoice',
      header: 'No. Transaksi',
      render: (r) => <span className="font-mono font-semibold text-[#231821]">{r.invoiceNumber}</span>,
    },
    {
      key: 'time',
      header: 'Waktu',
      render: (r) => <span className="text-xs text-[#6B5A68]">{formatDateTime(r.occurredAt)}</span>,
    },
    {
      key: 'method',
      header: 'Metode',
      render: (r) => <span className="uppercase text-xs font-semibold text-[#572154]">{r.paymentMethod}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => (
        <Badge tone={r.status === 'completed' ? 'success' : 'error'}>
          {r.status === 'completed' ? 'Selesai' : 'Dibatalkan'}
        </Badge>
      ),
    },
    {
      key: 'total',
      header: 'Total',
      align: 'right',
      render: (r) => <span className="font-bold text-[#231821] tabular-nums">{formatCurrency(r.totalAmount)}</span>,
    },
    {
      key: 'action',
      header: 'Aksi',
      align: 'right',
      render: (r) => (
        <Button variant="outline" size="sm" onClick={() => setSelectedReceipt(r)}>
          Lihat Struk
        </Button>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight text-[#231821]">
          Riwayat Transaksi
        </h1>
        <p className="text-sm text-[#6B5A68] mt-1">
          Daftar transaksi kasir sesuai izin akses akun Anda.
        </p>
      </div>

      <Card variant="elevated" padding="sm">
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-8">
            <Input
              aria-label="Cari nomor transaksi"
              placeholder="Cari nomor transaksi..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              leftIcon={<IconSearch size={17} />}
            />
          </div>
          <div className="sm:col-span-4">
            <Select
              aria-label="Filter status transaksi"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              options={[
                { value: 'all', label: 'Semua Status' },
                { value: 'completed', label: 'Selesai' },
                { value: 'cancelled', label: 'Dibatalkan' },
              ]}
            />
          </div>
        </div>
      </Card>

      {error && !loading ? (
        <ErrorState title="Gagal Memuat Riwayat" description={error} onRetry={loadHistory} />
      ) : (
        <DataTable
          caption="Riwayat transaksi kasir"
          columns={columns}
          data={filtered}
          rowKey={(r) => r.id}
          loading={loading}
          emptyTitle="Belum Ada Riwayat Transaksi"
          emptyDescription="Transaksi yang diproses melalui POS akan langsung tercatat di halaman ini."
        />
      )}

      <Dialog
        open={Boolean(selectedReceipt)}
        onClose={() => setSelectedReceipt(null)}
        title={selectedReceipt ? `Struk ${selectedReceipt.invoiceNumber}` : 'Struk Transaksi'}
        size="sm"
      >
        {selectedReceipt && (
          <div className="flex flex-col gap-4 print-report-content">
            <div className="rounded-[16px] bg-[#FAF5FA] border border-[#EAD7E8] p-4 text-xs flex flex-col gap-2 font-mono">
              <div className="text-center border-b border-dashed border-[#DFC8DD] pb-2">
                <p className="font-bold text-sm text-[#231821]">CIRENG CANGKELING</p>
                <p className="text-[#6B5A68]">{selectedReceipt.invoiceNumber}</p>
                <p className="text-[#6B5A68]">{formatDateTime(selectedReceipt.occurredAt)}</p>
              </div>
              {selectedReceipt.items.map((item) => (
                <div key={item.productId} className="flex justify-between">
                  <span>
                    {item.productName} ({item.quantity}x)
                  </span>
                  <span>{formatCurrency(item.subtotal)}</span>
                </div>
              ))}
              <div className="border-t border-dashed border-[#DFC8DD] pt-2 flex justify-between font-bold text-[#231821]">
                <span>TOTAL ({selectedReceipt.paymentMethod.toUpperCase()})</span>
                <span>{formatCurrency(selectedReceipt.totalAmount)}</span>
              </div>
            </div>
            <div className="report-print-hide flex justify-end gap-2">
              <Button variant="outline" onClick={() => printThermalReceipt(selectedReceipt)} leftIcon={<IconPrint size={15} />}>
                Cetak Struk Termal
              </Button>
              <Button variant="primary" onClick={() => setSelectedReceipt(null)}>
                Tutup
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
}
