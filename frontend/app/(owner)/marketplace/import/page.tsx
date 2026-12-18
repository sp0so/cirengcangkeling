'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useIsolatedSandboxPreview } from '../../../lib/useIsolatedSandboxPreview';
import { ownerService } from '@backend/services/ownerService';
import type {
  ImportColumnMapping,
  ImportPreviewResult,
  ImportRowPreview,
  MarketplaceBatchDTO,
  OrderPlatform,
} from '../../../lib/contracts';
import { formatCurrency, formatDateTime, formatNumber } from '../../../lib/formatters';
import { useSessionAndToast } from '../../../lib/state/SessionContext';
import { Card, KpiCard } from '../../../components/ui/Card';
import { Tabs } from '../../../components/ui/Tabs';
import { Button } from '../../../components/ui/Button';
import { Select } from '../../../components/ui/Input';
import { Badge } from '../../../components/ui/Badge';
import { DataTable, type Column } from '../../../components/ui/Table';
import { EmptyState, ErrorState } from '../../../components/feedback/StateView';
import { IconCheckCircle, IconClose, IconMarketplace, IconUpload } from '../../../components/Icons';

type ImportTab = 'upload' | 'consolidated' | 'history';

const PLATFORM_OPTIONS: Array<{ value: OrderPlatform; label: string }> = [
  { value: 'ShopeeFood', label: 'ShopeeFood' },
  { value: 'Shopee', label: 'Shopee' },
  { value: 'GoFood', label: 'GoFood' },
  { value: 'GrabFood', label: 'GrabFood' },
];

export default function OwnerMarketplaceImportPage() {
  const isDevPreview = useIsolatedSandboxPreview();
  const { showToast } = useSessionAndToast();

  const [activeTab, setActiveTab] = useState<ImportTab>('upload');
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [platformOverrides, setPlatformOverrides] = useState<Record<string, OrderPlatform>>({});
  const [columnMapping, setColumnMapping] = useState<ImportColumnMapping>({});
  const [showMappingEditor, setShowMappingEditor] = useState(false);
  const [preview, setPreview] = useState<ImportPreviewResult | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [commitLoading, setCommitLoading] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [commitIdempotency, setCommitIdempotency] = useState('');

  const [batches, setBatches] = useState<MarketplaceBatchDTO[]>([]);
  const [loadingBatches, setLoadingBatches] = useState(true);
  const [batchesError, setBatchesError] = useState<string | null>(null);

  const loadBatches = useCallback(async () => {
    setLoadingBatches(true);
    setBatchesError(null);

    if (process.env.NODE_ENV === 'development' && isDevPreview) {
      const mod = await import('../../../lib/fixtures/devFixtures');
      setBatches(mod.getDevMarketplaceBatchesFixture());
      setLoadingBatches(false);
      return;
    }

    try {
      const data = await ownerService.listMarketplaceBatches();
      setBatches(data);
    } catch (err) {
      setBatchesError(
        err instanceof Error ? err.message : 'Gagal memuat riwayat impor marketplace.'
      );
    } finally {
      setLoadingBatches(false);
    }
  }, [isDevPreview]);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void loadBatches();
    }, 0);
    return () => window.clearTimeout(id);
  }, [loadBatches]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const incoming = Array.from(e.target.files || []);
    if (incoming.length === 0) return;
    setSelectedFiles((prev) => {
      const seen = new Set(prev.map((f) => `${f.name}-${f.size}`));
      const merged = [...prev];
      incoming.forEach((file) => {
        if (!seen.has(`${file.name}-${file.size}`)) {
          merged.push(file);
        }
      });
      return merged;
    });
    setPreview(null);
    setColumnMapping({});
    setShowMappingEditor(false);
    setImportError(null);
    e.currentTarget.value = '';
  };

  const handleRemoveFile = (index: number) => {
    const target = selectedFiles[index];
    setSelectedFiles((prev) => prev.filter((_, idx) => idx !== index));
    if (target) {
      setPlatformOverrides((prev) => {
        const next = { ...prev };
        delete next[target.name];
        return next;
      });
    }
    setPreview(null);
    setImportError(null);
  };

  const handleGeneratePreview = async (
    overridePlatforms?: Record<string, OrderPlatform>,
    overrideMapping?: ImportColumnMapping
  ) => {
    if (previewLoading) return;
    setImportError(null);
    setPreviewLoading(true);
    try {
      const activePlatforms = overridePlatforms ?? platformOverrides;
      const activeMapping = overrideMapping ?? columnMapping;

      const result = await ownerService.previewMarketplaceImport(selectedFiles, {
        platformOverrides: Object.keys(activePlatforms).length > 0 ? activePlatforms : undefined,
        defaultMapping: Object.keys(activeMapping).length > 0 ? activeMapping : undefined,
      });

      setPreview(result);
      if (result.mapping) {
        setColumnMapping(result.mapping);
      }

      const needsAttention = Boolean(
        result.fileDetections?.some((d) => d.needsConfirmation || d.needsColumnMapping)
      );
      if (needsAttention) {
        setShowMappingEditor(true);
      }

      setCommitIdempotency(`mkt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);
      showToast(
        needsAttention
          ? 'Beberapa file memerlukan konfirmasi platform atau pemetaan kolom.'
          : `Pratinjau ${result.rows.length} baris (${result.platform}) berhasil dibuat.`,
        needsAttention ? 'info' : 'success'
      );
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Gagal memproses pratinjau file.');
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleCommitBatch = async () => {
    if (!preview || commitLoading) return;
    setImportError(null);
    if (isDevPreview) {
      setImportError('Penyimpanan laporan dinonaktifkan pada mode pratinjau.');
      return;
    }

    setCommitLoading(true);
    try {
      await ownerService.commitMarketplaceImport(
        preview.previewId,
        commitIdempotency || `mkt-${Date.now()}`
      );
      showToast('Data laporan marketplace berhasil disimpan.', 'success');
      setPreview(null);
      setSelectedFiles([]);
      setPlatformOverrides({});
      setColumnMapping({});
      setShowMappingEditor(false);
      await loadBatches();
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Gagal menyimpan batch impor.');
    } finally {
      setCommitLoading(false);
    }
  };

  const detections = preview?.fileDetections ?? [];
  const hasUncertainFiles = detections.some((d) => d.needsConfirmation || d.needsColumnMapping);

  const previewColumns: Column<ImportRowPreview>[] = [
    { key: 'row', header: '#', render: (r) => <span className="tabular-nums">{r.rowNumber}</span> },
    {
      key: 'platform',
      header: 'Platform',
      render: (r) => (
        <div className="flex flex-col gap-0.5">
          {r.platform ? <Badge tone="secondary">{r.platform}</Badge> : <span>-</span>}
          {r.fileName && selectedFiles.length > 1 && (
            <span className="text-[10px] text-[#6B5A68] truncate max-w-[140px]" title={r.fileName}>
              {r.fileName}
            </span>
          )}
        </div>
      ),
    },
    {
      key: 'orderId',
      header: 'ID Pesanan',
      render: (r) => <span className="font-mono font-semibold">{r.platformOrderId || '-'}</span>,
    },
    {
      key: 'date',
      header: 'Tanggal & Waktu',
      render: (r) => (
        <span className="text-xs text-[#6B5A68]">
          {r.orderDate || '-'}
          {r.deliveredTime ? ` • ${r.deliveredTime}` : ''}
        </span>
      ),
    },
    {
      key: 'gross',
      header: 'Bruto',
      align: 'right',
      render: (r) => (
        <span className="tabular-nums">
          {r.grossAmount !== null ? formatCurrency(r.grossAmount) : '-'}
        </span>
      ),
    },
    {
      key: 'discount',
      header: 'Promo/Diskon',
      align: 'right',
      render: (r) => (
        <span className="tabular-nums text-[#6B5A68]">
          {r.discountAmount !== null && r.discountAmount > 0
            ? `-${formatCurrency(r.discountAmount)}`
            : r.discountAmount === 0
              ? 'Rp 0'
              : '-'}
        </span>
      ),
    },
    {
      key: 'fee',
      header: 'Komisi/Pajak',
      align: 'right',
      render: (r) => {
        if (r.platformFee === null) return <span>-</span>;
        const totalDed = (r.platformFee ?? 0) + (r.taxAmount ?? 0);
        return (
          <span className="tabular-nums text-[#6B5A68]">
            {totalDed > 0 ? `-${formatCurrency(totalDed)}` : 'Rp 0'}
          </span>
        );
      },
    },
    {
      key: 'net',
      header: 'Bersih',
      align: 'right',
      render: (r) => (
        <span className="font-bold tabular-nums">
          {r.netAmount !== null ? formatCurrency(r.netAmount) : '-'}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status Validasi',
      render: (r) => (
        <div>
          <Badge
            tone={
              r.status === 'valid'
                ? 'success'
                : r.status === 'duplicate'
                ? 'warning'
                : 'error'
            }
          >
            {r.status}
          </Badge>
          {r.reason && <p className="text-[11px] text-[#6B5A68] mt-0.5">{r.reason}</p>}
        </div>
      ),
    },
  ];

  const batchColumns: Column<MarketplaceBatchDTO>[] = [
    { key: 'platform', header: 'Platform', render: (r) => <Badge tone="secondary">{r.platform}</Badge> },
    {
      key: 'file',
      header: 'File & Periode',
      render: (r) => (
        <div>
          <p className="font-semibold text-[#231821]">{r.fileName}</p>
          <p className="text-xs text-[#6B5A68]">{r.periodLabel}</p>
        </div>
      ),
    },
    {
      key: 'orders',
      header: 'Order',
      align: 'right',
      render: (r) => <span className="tabular-nums">{formatNumber(r.totalOrders)}</span>,
    },
    {
      key: 'net',
      header: 'Pendapatan Bersih',
      align: 'right',
      render: (r) => (
        <span className="font-bold text-[#156C3B] tabular-nums">{formatCurrency(r.netAmount)}</span>
      ),
    },
    {
      key: 'importedAt',
      header: 'Diimpor',
      render: (r) => <span className="text-xs text-[#6B5A68]">{formatDateTime(r.importedAt)}</span>,
    },
  ];

  const chronologicalBatches = [...batches].sort(
    (a, b) => a.periodLabel.localeCompare(b.periodLabel) || a.importedAt.localeCompare(b.importedAt)
  );
  const consolidatedGross = batches.reduce((acc, b) => acc + b.grossAmount, 0);
  const consolidatedFee = batches.reduce((acc, b) => acc + b.platformFee + b.discountAmount, 0);
  const consolidatedNet = batches.reduce((acc, b) => acc + b.netAmount, 0);

  return (
    <div className="flex flex-col gap-6 min-w-0 max-w-full overflow-x-hidden">
      <div>
        <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight text-[#231821]">
          Impor Laporan Marketplace
        </h1>
        <p className="text-sm text-[#6B5A68] mt-1">
          Unggah satu atau beberapa file laporan (.pdf, .xlsx, .xls, .csv) dari ShopeeFood, Shopee, GoFood, atau GrabFood. Sistem mendeteksi platform, tanggal, nilai keuangan, dan duplikat lintas format secara otomatis.
        </p>
      </div>

      <Card variant="elevated" padding="sm">
        <Tabs
          ariaLabel="Tab impor laporan marketplace"
          activeId={activeTab}
          onChange={(id) => setActiveTab(id as ImportTab)}
          items={[
            { id: 'upload', label: 'Unggah & Pratinjau' },
            { id: 'consolidated', label: 'Laporan Terkonsolidasi', badge: batches.length },
            { id: 'history', label: 'Riwayat Impor', badge: batches.length },
          ]}
        />
      </Card>

      {activeTab === 'upload' ? (
        <div className="flex flex-col gap-5 min-w-0">
          <Card variant="elevated" padding="lg" className="flex flex-col gap-5">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
              <div className="md:col-span-9">
                <label className="block text-xs font-semibold text-[#231821] mb-1.5">
                  Pilih File Laporan (.pdf, .xlsx, .xls, .csv)
                </label>
                <input
                  type="file"
                  multiple
                  accept=".pdf,.xlsx,.xls,.csv"
                  onChange={handleFileChange}
                  className="block w-full text-xs text-[#6B5A68] file:mr-3 file:py-2.5 file:px-4 file:rounded-[12px] file:border file:border-[#DFC8DD] file:text-xs file:font-semibold file:bg-[#FAF5FA] file:text-[#572154] hover:file:bg-[#F6ECF5] cursor-pointer"
                />
              </div>
              <div className="md:col-span-3">
                <Button
                  variant="secondary"
                  size="md"
                  className="w-full"
                  disabled={selectedFiles.length === 0}
                  loading={previewLoading}
                  loadingText="Memeriksa..."
                  onClick={() => void handleGeneratePreview()}
                  leftIcon={<IconUpload size={16} aria-hidden="true" />}
                >
                  Pratinjau Data
                </Button>
              </div>
            </div>

            {selectedFiles.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {selectedFiles.map((file, idx) => (
                  <span
                    key={`${file.name}-${file.size}`}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#FAF5FA] border border-[#DFC8DD] px-3 py-1 text-xs font-medium text-[#231821]"
                  >
                    <span className="truncate max-w-[230px]">
                      {file.name} ({Math.max(1, Math.round(file.size / 1024))} KB)
                    </span>
                    <button
                      type="button"
                      aria-label={`Hapus file ${file.name}`}
                      onClick={() => handleRemoveFile(idx)}
                      className="cc-focus-ring min-h-[28px] min-w-[28px] inline-flex items-center justify-center rounded-full text-[#6B5A68] hover:text-[#BA1A1A] hover:bg-[#FCE8E6] cursor-pointer"
                    >
                      <IconClose size={13} />
                    </button>
                  </span>
                ))}
              </div>
            )}

            {detections.length > 0 && (
              <div className="rounded-[16px] bg-[#FAF5FA] border border-[#EAD7E8] p-4 flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-[#572154]">
                      Deteksi Otomatis File & Platform ({detections.length} berkas)
                    </p>
                    <p className="text-[11px] text-[#6B5A68]">
                      Platform dikenali dari isi dokumen, header kolom, dan struktur laporan.
                    </p>
                  </div>
                  {(hasUncertainFiles ||
                    (preview?.detectedHeaders && preview.detectedHeaders.length > 0)) && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setShowMappingEditor((prev) => !prev)}
                    >
                      {showMappingEditor
                        ? 'Tutup Konfirmasi Manual'
                        : 'Konfirmasi Platform / Pemetaan'}
                    </Button>
                  )}
                </div>

                <div className="flex flex-wrap gap-2 min-w-0">
                  {detections.map((item) => (
                    <div
                      key={`${item.fileName}-${item.fileHash}`}
                      className="inline-flex flex-wrap items-center gap-2 max-w-full rounded-[12px] bg-white border border-[#EAD7E8] px-3 py-1.5 text-xs"
                    >
                      <span className="font-semibold text-[#231821] max-w-[145px] truncate" title={item.fileName}>
                        {item.fileName}
                      </span>
                      <Badge
                        tone={
                          item.needsConfirmation
                            ? 'warning'
                            : item.platform
                            ? 'secondary'
                            : 'error'
                        }
                      >
                        {item.platform || 'Belum Terdeteksi'}
                      </Badge>
                      <span className="text-[11px] text-[#6B5A68] tabular-nums">
                        {item.rowCount} baris
                      </span>
                    </div>
                  ))}
                </div>

                {(showMappingEditor || hasUncertainFiles) && (
                  <div className="flex flex-col gap-3 pt-2 border-t border-[#EAD7E8]">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {detections.map((det) => (
                        <Select
                          key={`plat-${det.fileName}`}
                          label={`Konfirmasi Platform (${det.fileName})`}
                          value={platformOverrides[det.fileName] || det.platform || ''}
                          placeholder="Pilih platform..."
                          onChange={(e) => {
                            const val = e.target.value as OrderPlatform;
                            setPlatformOverrides((prev) => ({
                              ...prev,
                              [det.fileName]: val,
                            }));
                          }}
                          options={PLATFORM_OPTIONS}
                        />
                      ))}
                    </div>

                    {preview?.detectedHeaders && preview.detectedHeaders.length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                        {(
                          [
                            { key: 'orderId', label: 'ID Pesanan' },
                            { key: 'orderDate', label: 'Tanggal/Waktu' },
                            { key: 'grossAmount', label: 'Nilai Bruto' },
                            { key: 'discountAmount', label: 'Diskon/Promo' },
                            { key: 'platformFee', label: 'Komisi/Fee' },
                            { key: 'netAmount', label: 'Nilai Bersih' },
                          ] as const
                        ).map((field) => (
                          <Select
                            key={field.key}
                            label={field.label}
                            value={columnMapping[field.key] || ''}
                            placeholder="Deteksi otomatis"
                            onChange={(e) =>
                              setColumnMapping((prev) => ({
                                ...prev,
                                [field.key]: e.target.value || undefined,
                              }))
                            }
                            options={preview.detectedHeaders!.map((h) => ({ value: h, label: h }))}
                          />
                        ))}
                      </div>
                    )}

                    <div className="flex justify-end">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        loading={previewLoading}
                        onClick={() => void handleGeneratePreview(platformOverrides, columnMapping)}
                      >
                        Terapkan Konfirmasi & Pratinjau Ulang
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {importError && (
              <div
                role="alert"
                className="rounded-[14px] bg-[#FCE8E6] border border-[#BA1A1A]/30 px-4 py-3 text-xs font-medium text-[#93000A]"
              >
                {importError}
              </div>
            )}
          </Card>

          {preview ? (
            <div className="flex flex-col gap-4 min-w-0">
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
                <KpiCard label="Valid" value={formatNumber(preview.counts.valid)} />
                <KpiCard
                  label="Duplikat"
                  value={formatNumber(preview.counts.duplicate)}
                  variant={preview.counts.duplicate > 0 ? 'warning' : 'default'}
                />
                <KpiCard label="Konflik" value={formatNumber(preview.counts.conflict)} />
                <KpiCard label="Tidak Valid" value={formatNumber(preview.counts.invalid)} />
                <KpiCard
                  label="Net Diterima"
                  value={formatCurrency(preview.acceptedNetTotal)}
                  variant="brand"
                />
              </div>

              <div className="flex justify-end">
                <Button
                  variant="primary"
                  size="md"
                  disabled={preview.counts.valid === 0 || hasUncertainFiles}
                  loading={commitLoading}
                  loadingText="Menyimpan..."
                  onClick={handleCommitBatch}
                  leftIcon={<IconCheckCircle size={16} />}
                >
                  Konfirmasi & Simpan Laporan
                </Button>
              </div>

              <DataTable
                caption="Pratinjau baris impor marketplace"
                columns={previewColumns}
                data={preview.rows}
                rowKey={(r) => `${r.fileName || 'file'}-${r.rowNumber}-${r.platformOrderId || 'row'}`}
              />
            </div>
          ) : (
            <EmptyState
              title="Belum Ada Pratinjau File"
              description="Pilih satu atau beberapa file laporan (.pdf, .xlsx, .xls, atau .csv) lalu klik Pratinjau Data untuk mendeteksi platform, memvalidasi kolom, dan mencegah duplikat lintas format."
            />
          )}
        </div>
      ) : activeTab === 'consolidated' ? (
        <div className="flex flex-col gap-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <KpiCard
              label="Total Penjualan Bruto"
              value={formatCurrency(consolidatedGross)}
              icon={<IconMarketplace size={18} />}
            />
            <KpiCard label="Potongan & Komisi Platform" value={formatCurrency(consolidatedFee)} />
            <KpiCard
              variant="brand"
              label="Total Pendapatan Bersih"
              value={formatCurrency(consolidatedNet)}
            />
          </div>
          {batchesError ? (
            <ErrorState
              title="Gagal Memuat Konsolidasi"
              description={batchesError}
              onRetry={loadBatches}
            />
          ) : (
            <DataTable
              caption="Laporan terkonsolidasi marketplace"
              columns={batchColumns}
              data={chronologicalBatches}
              rowKey={(r) => r.id}
              loading={loadingBatches}
              emptyTitle="Belum Ada Laporan Terkonsolidasi"
              emptyDescription="Unggah laporan pertama pada tab Unggah & Pratinjau."
            />
          )}
        </div>
      ) : batchesError ? (
        <ErrorState
          title="Gagal Memuat Riwayat Impor"
          description={batchesError}
          onRetry={loadBatches}
        />
      ) : (
        <DataTable
          caption="Riwayat batch impor marketplace"
          columns={batchColumns}
          data={batches}
          rowKey={(r) => r.id}
          loading={loadingBatches}
          emptyTitle="Riwayat Impor Masih Kosong"
          emptyDescription="Laporan yang telah disimpan akan tercatat di sini."
        />
      )}
    </div>
  );
}
