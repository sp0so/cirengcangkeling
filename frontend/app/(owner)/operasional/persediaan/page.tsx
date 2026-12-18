'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useIsolatedSandboxPreview } from '../../../lib/useIsolatedSandboxPreview';
import { ownerService } from '@backend/services/ownerService';
import type {
  ProductDTO,
  RawMaterialDTO,
  StockMovementDTO,
} from '../../../lib/contracts';
import {
  createIdempotencyKey,
  formatCurrency,
  formatDateTime,
  formatMovementSourceLabel,
  formatMovementTypeLabel,
  formatNumber,
  getJakartaDateString,
} from '../../../lib/formatters';
import { useSessionAndToast } from '../../../lib/state/SessionContext';
import { Card } from '../../../components/ui/Card';
import { Tabs } from '../../../components/ui/Tabs';
import { Button } from '../../../components/ui/Button';
import { Input, Select } from '../../../components/ui/Input';
import { Badge, StatusBadge } from '../../../components/ui/Badge';
import { DataTable, type Column } from '../../../components/ui/Table';
import { Dialog } from '../../../components/ui/Dialog';
import { ErrorState } from '../../../components/feedback/StateView';
import { IconCooking, IconPlus, IconRefresh, IconShoppingBag } from '../../../components/Icons';

type InventoryTab = 'bahan' | 'produk' | 'riwayat';

export default function OwnerInventoryPage() {
  const searchParams = useSearchParams();
  const initialTab = searchParams.get('tab');
  const isDevPreview = useIsolatedSandboxPreview();
  const { showToast } = useSessionAndToast();

  const [activeTab, setActiveTab] = useState<InventoryTab>(
    initialTab === 'produk' ? 'produk' : initialTab === 'riwayat' ? 'riwayat' : 'bahan'
  );
  const [materials, setMaterials] = useState<RawMaterialDTO[]>([]);
  const [products, setProducts] = useState<ProductDTO[]>([]);
  const [movements, setMovements] = useState<StockMovementDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Modal states
  const [purchaseOpen, setPurchaseOpen] = useState(false);
  const [productionOpen, setProductionOpen] = useState(false);
  const [adjustOpen, setAdjustOpen] = useState(false);

  // Purchase form
  const [purItemType, setPurItemType] = useState<'raw_material' | 'finished_good'>('raw_material');
  const [purItemId, setPurItemId] = useState('');
  const [purQty, setPurQty] = useState('1');
  const [purUnitCost, setPurUnitCost] = useState('');
  const [purSupplier, setPurSupplier] = useState('');
  const [purPayStatus, setPurPayStatus] = useState<'paid' | 'unpaid'>('paid');
  const [purPayMethod, setPurPayMethod] = useState<'cash' | 'transfer'>('cash');
  const [purIdempotency, setPurIdempotency] = useState('');
  const [purLoading, setPurLoading] = useState(false);
  const [purError, setPurError] = useState<string | null>(null);

  // Production form (Hybrid: recipe optional + manual raw materials)
  const [prodProductId, setProdProductId] = useState('');
  const [prodActualOutput, setProdActualOutput] = useState('20');
  const [prodMaterials, setProdMaterials] = useState<
    Array<{ rowKey: string; rawMaterialId: string; actualQuantity: string }>
  >([]);
  const [prodNotes, setProdNotes] = useState('');
  const [prodIdempotency, setProdIdempotency] = useState('');
  const [prodLoading, setProdLoading] = useState(false);
  const [prodError, setProdError] = useState<string | null>(null);

  // Stock adjustment form
  const [adjItemType, setAdjItemType] = useState<'raw_material' | 'finished_good'>('raw_material');
  const [adjItemId, setAdjItemId] = useState('');
  const [adjDelta, setAdjDelta] = useState('0');
  const [adjReason, setAdjReason] = useState('Stock opname berkala');
  const [adjIdempotency, setAdjIdempotency] = useState('');
  const [adjLoading, setAdjLoading] = useState(false);
  const [adjError, setAdjError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);

    if (process.env.NODE_ENV === 'development' && isDevPreview) {
      const mod = await import('../../../lib/fixtures/devFixtures');
      setMaterials(mod.getDevRawMaterialsFixture());
      setProducts(mod.getDevProductsFixture());
      setMovements(mod.getDevStockMovementsFixture());
      setLoading(false);
      return;
    }

    try {
      const [mats, prods, mvs] = await Promise.all([
        ownerService.listRawMaterials(),
        ownerService.listProducts(),
        ownerService.listStockMovements({ page: 1, pageSize: 30 }),
      ]);
      setMaterials(mats);
      setProducts(prods);
      setMovements(mvs.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data persediaan.');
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

  const openPurchaseModal = () => {
    setPurItemType('raw_material');
    setPurItemId(materials[0]?.id || '');
    setPurQty('1');
    setPurUnitCost('');
    setPurSupplier('');
    setPurPayStatus('paid');
    setPurPayMethod('cash');
    setPurIdempotency(createIdempotencyKey('pur'));
    setPurError(null);
    setPurchaseOpen(true);
  };

  const loadRecipeForProduction = useCallback(
    async (productId: string, outputQty: number) => {
      const target = products.find((p) => p.id === productId);
      if (!target?.hasRecipe || isDevPreview) {
        setProdMaterials(
          materials[0]
            ? [{ rowKey: createIdempotencyKey('mat'), rawMaterialId: materials[0].id, actualQuantity: '2' }]
            : []
        );
        return;
      }

      try {
        const recipeItems = await ownerService.getProductRecipe(productId);
        if (recipeItems.length > 0) {
          const multiplier = Number.isFinite(outputQty) && outputQty > 0 ? outputQty : 1;
          setProdMaterials(
            recipeItems.map((item) => ({
              rowKey: createIdempotencyKey('mat'),
              rawMaterialId: item.rawMaterialId,
              actualQuantity: String(Number((item.quantity * multiplier).toFixed(3))),
            }))
          );
          return;
        }
      } catch {
        showToast('Resep produk gagal dimuat; silakan isi pemakaian bahan baku secara manual.', 'warning');
      }

      setProdMaterials(
        materials[0]
          ? [{ rowKey: createIdempotencyKey('mat'), rawMaterialId: materials[0].id, actualQuantity: '2' }]
          : []
      );
    },
    [products, materials, isDevPreview, showToast]
  );

  const openProductionModal = () => {
    const defaultProdId = products[0]?.id || '';
    setProdProductId(defaultProdId);
    setProdActualOutput('20');
    setProdNotes('');
    setProdIdempotency(createIdempotencyKey('prd'));
    setProdError(null);
    setProductionOpen(true);
    if (defaultProdId) {
      void loadRecipeForProduction(defaultProdId, 20);
    } else {
      setProdMaterials([]);
    }
  };

  const openAdjustModal = () => {
    const defaultType: 'raw_material' | 'finished_good' =
      materials.length === 0 && products.length > 0 ? 'finished_good' : 'raw_material';
    setAdjItemType(defaultType);
    setAdjItemId(defaultType === 'raw_material' ? materials[0]?.id || '' : products[0]?.id || '');
    setAdjDelta('0');
    setAdjReason('Stock opname berkala');
    setAdjIdempotency(createIdempotencyKey('adj'));
    setAdjError(null);
    setAdjustOpen(true);
  };

  const selectedAdjStock = useMemo(() => {
    if (adjItemType === 'raw_material') {
      return materials.find((m) => m.id === adjItemId)?.stock ?? 0;
    }
    return products.find((p) => p.id === adjItemId)?.stock ?? 0;
  }, [adjItemType, adjItemId, materials, products]);

  const projectedAdjStock = selectedAdjStock + (Number(adjDelta) || 0);

  const handleSubmitPurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (purLoading) return;
    setPurError(null);

    if (!purItemId) {
      setPurError('Pilih item yang akan dicatat terlebih dahulu.');
      return;
    }
    const parsedPurQty = Number(purQty);
    if (purQty.trim() === '' || !Number.isFinite(parsedPurQty) || parsedPurQty <= 0) {
      setPurError('Kuantitas masuk harus lebih besar dari 0.');
      return;
    }
    const parsedPurUnitCost = purUnitCost.trim() === '' ? null : Number(purUnitCost);
    if (parsedPurUnitCost !== null && (!Number.isFinite(parsedPurUnitCost) || parsedPurUnitCost < 0)) {
      setPurError('Harga satuan tidak boleh bernilai negatif.');
      return;
    }

    if (process.env.NODE_ENV === 'development' && isDevPreview) {
      setPurError('Mode pratinjau tidak melakukan mutasi stok. Masuk sebagai Owner untuk mencatat pembelian.');
      return;
    }

    setPurLoading(true);
    try {
      await ownerService.receivePurchase({
        itemType: purItemType,
        itemId: purItemId,
        quantity: parsedPurQty,
        unitCost: parsedPurUnitCost,
        supplierName: purSupplier || undefined,
        purchaseDate: getJakartaDateString(),
        paymentStatus: purPayStatus,
        paymentMethod: purPayStatus === 'paid' ? purPayMethod : undefined,
        idempotencyKey: purIdempotency,
      });
      showToast('Pembelian stok berhasil dicatat.', 'success');
      setPurchaseOpen(false);
      await loadData();
    } catch (err) {
      setPurError(err instanceof Error ? err.message : 'Gagal mencatat pembelian.');
    } finally {
      setPurLoading(false);
    }
  };

  const handleSubmitProduction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (prodLoading) return;
    setProdError(null);

    if (!prodProductId) {
      setProdError('Pilih produk jadi yang diproduksi terlebih dahulu.');
      return;
    }
    const parsedOutput = Number(prodActualOutput);
    if (prodActualOutput.trim() === '' || !Number.isFinite(parsedOutput) || parsedOutput <= 0) {
      setProdError('Jumlah hasil produksi aktual harus lebih besar dari 0.');
      return;
    }
    const seenMatIds = new Set<string>();
    for (const row of prodMaterials) {
      if (!row.rawMaterialId) {
        setProdError('Pilih bahan baku untuk setiap baris pemakaian.');
        return;
      }
      if (seenMatIds.has(row.rawMaterialId)) {
        setProdError('Bahan baku yang sama tidak boleh dipilih dua kali dalam satu batch.');
        return;
      }
      seenMatIds.add(row.rawMaterialId);
      const qty = Number(row.actualQuantity);
      if (row.actualQuantity.trim() === '' || !Number.isFinite(qty) || qty <= 0) {
        setProdError('Jumlah pemakaian setiap bahan baku harus lebih besar dari 0.');
        return;
      }
    }

    if (process.env.NODE_ENV === 'development' && isDevPreview) {
      setProdError('Mode pratinjau tidak melakukan mutasi stok produksi.');
      return;
    }

    setProdLoading(true);
    try {
      const res = await ownerService.executeProduction({
        productId: prodProductId,
        actualOutput: parsedOutput,
        materials: prodMaterials.map((m) => ({
          rawMaterialId: m.rawMaterialId,
          actualQuantity: Number(m.actualQuantity),
        })),
        notes: prodNotes,
        idempotencyKey: prodIdempotency,
      });
      showToast(`Batch produksi ${res.batchNumber} berhasil dicatat.`, 'success');
      setProductionOpen(false);
      await loadData();
    } catch (err) {
      setProdError(err instanceof Error ? err.message : 'Gagal mencatat produksi.');
    } finally {
      setProdLoading(false);
    }
  };

  const handleSubmitAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (adjLoading) return;
    setAdjError(null);

    if (!adjItemId) {
      setAdjError('Pilih item persediaan yang akan disesuaikan.');
      return;
    }
    if (!Number.isFinite(Number(adjDelta)) || Number(adjDelta) === 0) {
      setAdjError('Selisih perubahan stok tidak boleh bernilai 0.');
      return;
    }
    if (projectedAdjStock < 0) {
      setAdjError('Penyesuaian ditolak: stok akhir tidak boleh kurang dari 0.');
      return;
    }
    if (!adjReason.trim()) {
      setAdjError('Alasan penyesuaian wajib diisi.');
      return;
    }
    if (process.env.NODE_ENV === 'development' && isDevPreview) {
      setAdjError('Mode pratinjau tidak melakukan penyesuaian stok nyata.');
      return;
    }

    setAdjLoading(true);
    try {
      await ownerService.adjustStock({
        itemType: adjItemType,
        itemId: adjItemId,
        delta: Number(adjDelta),
        reason: adjReason,
        idempotencyKey: adjIdempotency,
      });
      showToast('Penyesuaian stok berhasil dicatat.', 'success');
      setAdjustOpen(false);
      await loadData();
    } catch (err) {
      setAdjError(err instanceof Error ? err.message : 'Gagal menyesuaikan stok.');
    } finally {
      setAdjLoading(false);
    }
  };

  const materialColumns: Column<RawMaterialDTO>[] = [
    {
      key: 'name',
      header: 'Bahan Baku',
      render: (row) => (
        <div>
          <p className="font-semibold text-[#231821]">{row.name}</p>
          <p className="text-xs font-mono text-[#6B5A68]">{row.code}</p>
        </div>
      ),
    },
    {
      key: 'stock',
      header: 'Stok Tersedia',
      align: 'right',
      render: (row) => (
        <span className="font-semibold text-[#231821] tabular-nums">
          {formatNumber(row.stock, 2)} {row.unit}
        </span>
      ),
    },
    {
      key: 'minStock',
      header: 'Batas Minimum',
      align: 'right',
      render: (row) => (
        <span className="text-[#6B5A68] tabular-nums">
          {formatNumber(row.minStock, 2)} {row.unit}
        </span>
      ),
    },
    {
      key: 'cost',
      header: 'Harga Beli Terakhir',
      align: 'right',
      render: (row) => (
        <span className="tabular-nums text-[#231821]">
          {row.lastPurchaseCost !== null ? formatCurrency(row.lastPurchaseCost) : '-'}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <StatusBadge
          status={row.stock <= 0 ? 'out' : row.stock <= row.minStock ? 'low' : 'available'}
        />
      ),
    },
  ];

  const productColumns: Column<ProductDTO>[] = [
    {
      key: 'name',
      header: 'Produk Jadi',
      render: (row) => (
        <div>
          <p className="font-semibold text-[#231821]">{row.name}</p>
          <p className="text-xs font-mono text-[#6B5A68]">{row.sku}</p>
        </div>
      ),
    },
    {
      key: 'category',
      header: 'Kategori',
      render: (row) => <Badge tone="neutral">{row.categoryName}</Badge>,
    },
    {
      key: 'stock',
      header: 'Stok Jadi',
      align: 'right',
      render: (row) => (
        <span className="font-semibold text-[#231821] tabular-nums">
          {formatNumber(row.stock)} {row.unit}
        </span>
      ),
    },
    {
      key: 'minStock',
      header: 'Minimum',
      align: 'right',
      render: (row) => (
        <span className="text-[#6B5A68] tabular-nums">
          {formatNumber(row.minStock)} {row.unit}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <StatusBadge
          status={row.stock <= 0 ? 'out' : row.stock <= row.minStock ? 'low' : 'available'}
        />
      ),
    },
  ];

  const movementColumns: Column<StockMovementDTO>[] = [
    {
      key: 'time',
      header: 'Waktu',
      render: (row) => (
        <span className="text-xs text-[#6B5A68] tabular-nums">
          {formatDateTime(row.occurredAt)}
        </span>
      ),
    },
    {
      key: 'item',
      header: 'Item',
      render: (row) => (
        <div>
          <p className="font-semibold text-[#231821]">{row.itemName}</p>
          <p className="text-xs text-[#6B5A68]">
            {row.itemType === 'raw_material' ? 'Bahan Baku' : 'Produk Jadi'} • {formatMovementTypeLabel(row.movementType)} ({formatMovementSourceLabel(row.source)})
          </p>
        </div>
      ),
    },
    {
      key: 'delta',
      header: 'Perubahan',
      align: 'right',
      render: (row) => (
        <span
          className={`font-bold tabular-nums ${
            row.delta >= 0 ? 'text-[#156C3B]' : 'text-[#BA1A1A]'
          }`}
        >
          {row.delta > 0 ? `+${formatNumber(row.delta, 2)}` : formatNumber(row.delta, 2)}
        </span>
      ),
    },
    {
      key: 'balance',
      header: 'Saldo Akhir',
      align: 'right',
      render: (row) => (
        <span className="text-xs font-medium text-[#231821] tabular-nums">
          {formatNumber(row.previousStock, 2)} → {formatNumber(row.currentStock, 2)}
        </span>
      ),
    },
    {
      key: 'actor',
      header: 'Pelaku',
      render: (row) => <span className="text-xs text-[#6B5A68]">{row.actorName}</span>,
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight text-[#231821]">
            Manajemen Persediaan
          </h1>
          <p className="text-sm text-[#6B5A68] mt-1">
            Pantau stok bahan baku, produk jadi, pembelian, produksi, dan audit mutasi stok.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Button
            variant="primary"
            size="md"
            onClick={openPurchaseModal}
            leftIcon={<IconShoppingBag size={16} aria-hidden="true" />}
          >
            Catat Pembelian
          </Button>
          <Button
            variant="secondary"
            size="md"
            onClick={openProductionModal}
            leftIcon={<IconCooking size={16} aria-hidden="true" />}
          >
            Catat Produksi
          </Button>
          <Button
            variant="outline"
            size="md"
            onClick={openAdjustModal}
            leftIcon={<IconRefresh size={16} aria-hidden="true" />}
          >
            Penyesuaian Stok
          </Button>
        </div>
      </div>

      <Card variant="elevated" padding="sm" className="flex flex-wrap items-center justify-between gap-3">
        <Tabs
          ariaLabel="Tab persediaan"
          activeId={activeTab}
          onChange={(id) => setActiveTab(id as InventoryTab)}
          items={[
            { id: 'bahan', label: 'Bahan Baku', badge: materials.length },
            { id: 'produk', label: 'Produk Jadi', badge: products.length },
            { id: 'riwayat', label: 'Riwayat Stok', badge: movements.length },
          ]}
        />
      </Card>

      {error && !loading ? (
        <ErrorState title="Gagal Memuat Persediaan" description={error} onRetry={loadData} />
      ) : activeTab === 'bahan' ? (
        <DataTable
          caption="Stok bahan baku"
          columns={materialColumns}
          data={materials}
          rowKey={(r) => r.id}
          loading={loading}
          emptyTitle="Belum Ada Bahan Baku"
          emptyDescription="Data bahan baku kosong. Tambahkan melalui master data atau pembelian."
        />
      ) : activeTab === 'produk' ? (
        <DataTable
          caption="Stok produk jadi"
          columns={productColumns}
          data={products}
          rowKey={(r) => r.id}
          loading={loading}
          emptyTitle="Belum Ada Produk Jadi"
          emptyDescription="Tambahkan produk terlebih dahulu di menu Produk."
        />
      ) : (
        <DataTable
          caption="Riwayat mutasi persediaan"
          columns={movementColumns}
          data={movements}
          rowKey={(r) => r.id}
          loading={loading}
          emptyTitle="Belum Ada Mutasi Stok"
          emptyDescription="Semua pergerakan stok dari pembelian, produksi, penjualan POS, dan penyesuaian akan tercatat di sini."
        />
      )}

      {/* Modal 1: Catat Pembelian */}
      <Dialog
        open={purchaseOpen}
        onClose={() => setPurchaseOpen(false)}
        title="Catat Pembelian / Penerimaan Stok"
        description="Catat bahan baku atau barang siap jual masuk beserta status pembayaran."
      >
        <form onSubmit={handleSubmitPurchase} className="flex flex-col gap-4">
          {purError && (
            <div role="alert" className="rounded-[14px] bg-[#FCE8E6] border border-[#BA1A1A]/30 px-4 py-3 text-xs font-medium text-[#93000A]">
              {purError}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select
              label="Jenis Item"
              value={purItemType}
              onChange={(e) => {
                const nextType = e.target.value as 'raw_material' | 'finished_good';
                setPurItemType(nextType);
                setPurItemId(nextType === 'raw_material' ? materials[0]?.id || '' : products[0]?.id || '');
              }}
              options={[
                { value: 'raw_material', label: 'Bahan Baku' },
                { value: 'finished_good', label: 'Produk Siap Jual (Retail)' },
              ]}
            />
            <Select
              label="Nama Item"
              value={purItemId}
              placeholder={
                purItemType === 'raw_material'
                  ? materials.length === 0
                    ? 'Belum ada bahan baku aktif'
                    : 'Pilih bahan baku...'
                  : products.length === 0
                  ? 'Belum ada produk jadi aktif'
                  : 'Pilih produk jadi...'
              }
              onChange={(e) => setPurItemId(e.target.value)}
              options={
                purItemType === 'raw_material'
                  ? materials.map((m) => ({ value: m.id, label: `${m.name} (${m.unit})` }))
                  : products.map((p) => ({ value: p.id, label: `${p.name} (${p.unit})` }))
              }
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Kuantitas Masuk"
              type="number"
              step="0.01"
              min={0.01}
              required
              value={purQty}
              onChange={(e) => setPurQty(e.target.value)}
            />
            <Input
              label="Harga Satuan (Rp, Opsional)"
              type="number"
              min={0}
              value={purUnitCost}
              onChange={(e) => setPurUnitCost(e.target.value)}
              placeholder="Kosongkan jika belum ada harga"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Input
              label="Supplier (Opsional)"
              value={purSupplier}
              onChange={(e) => setPurSupplier(e.target.value)}
              placeholder="Nama supplier"
            />
            <Select
              label="Status Bayar"
              value={purPayStatus}
              onChange={(e) => setPurPayStatus(e.target.value as 'paid' | 'unpaid')}
              options={[
                { value: 'paid', label: 'Lunas' },
                { value: 'unpaid', label: 'Belum Lunas (Hutang)' },
              ]}
            />
            <Select
              label="Metode Pembayaran"
              disabled={purPayStatus !== 'paid'}
              value={purPayMethod}
              onChange={(e) => setPurPayMethod(e.target.value as 'cash' | 'transfer')}
              options={[
                { value: 'cash', label: 'Kas Tunai' },
                { value: 'transfer', label: 'Transfer Bank' },
              ]}
            />
          </div>
          <div className="flex justify-end gap-2.5 pt-2 border-t border-[#EAD7E8]">
            <Button type="button" variant="outline" onClick={() => setPurchaseOpen(false)}>
              Batal
            </Button>
            <Button type="submit" variant="primary" loading={purLoading} loadingText="Menyimpan...">
              Simpan Pembelian
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Modal 2: Catat Produksi (Hybrid optional recipe + manual raw materials) */}
      <Dialog
        open={productionOpen}
        onClose={() => setProductionOpen(false)}
        title="Catat Batch Produksi"
        description="Tambahkan stok produk jadi dan catat pemakaian bahan baku aktual (mendukung input manual tanpa resep)."
        size="lg"
      >
        <form onSubmit={handleSubmitProduction} className="flex flex-col gap-4">
          {prodError && (
            <div role="alert" className="rounded-[14px] bg-[#FCE8E6] border border-[#BA1A1A]/30 px-4 py-3 text-xs font-medium text-[#93000A]">
              {prodError}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select
              label="Produk Jadi yang Diproduksi"
              value={prodProductId}
              placeholder={products.length === 0 ? 'Belum ada produk aktif' : 'Pilih produk...'}
              onChange={(e) => {
                const nextProdId = e.target.value;
                setProdProductId(nextProdId);
                void loadRecipeForProduction(nextProdId, Number(prodActualOutput) || 1);
              }}
              options={products.map((p) => ({
                value: p.id,
                label: `${p.name}${p.hasRecipe ? ' (Punya Resep)' : ' (Tanpa Resep)'}`,
              }))}
            />
            <Input
              label="Jumlah Hasil Produksi Aktual"
              type="number"
              min={1}
              required
              value={prodActualOutput}
              onChange={(e) => setProdActualOutput(e.target.value)}
            />
          </div>

          <div className="rounded-[18px] bg-[#FAF5FA] border border-[#EAD7E8] p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-semibold text-[#231821]">
                Pemakaian Bahan Baku Aktual
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  setProdMaterials([
                    ...prodMaterials,
                    { rowKey: createIdempotencyKey('mat'), rawMaterialId: materials[0]?.id || '', actualQuantity: '1' },
                  ])
                }
                disabled={materials.length === 0}
                leftIcon={<IconPlus size={14} />}
              >
                Tambah Bahan
              </Button>
            </div>
            {prodMaterials.map((row, idx) => (
              <div key={row.rowKey} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
                <div className="sm:col-span-7">
                  <Select
                    label="Bahan Baku"
                    value={row.rawMaterialId}
                    onChange={(e) => {
                      const next = [...prodMaterials];
                      next[idx] = { ...next[idx], rawMaterialId: e.target.value };
                      setProdMaterials(next);
                    }}
                    options={materials.map((m) => ({
                      value: m.id,
                      label: `${m.name} (Sisa ${formatNumber(m.stock, 2)} ${m.unit})`,
                    }))}
                  />
                </div>
                <div className="sm:col-span-3">
                  <Input
                    label="Qty Terpakai"
                    type="number"
                    step="0.01"
                    min={0.01}
                    value={row.actualQuantity}
                    onChange={(e) => {
                      const next = [...prodMaterials];
                      next[idx] = { ...next[idx], actualQuantity: e.target.value };
                      setProdMaterials(next);
                    }}
                  />
                </div>
                <div className="sm:col-span-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="md"
                    className="w-full"
                    onClick={() => setProdMaterials(prodMaterials.filter((_, i) => i !== idx))}
                  >
                    Hapus
                  </Button>
                </div>
              </div>
            ))}
          </div>

          <Input
            label="Catatan Batch (Opsional)"
            value={prodNotes}
            onChange={(e) => setProdNotes(e.target.value)}
            placeholder="Contoh: Batch pagi dapur utama"
          />

          <div className="flex justify-end gap-2.5 pt-2 border-t border-[#EAD7E8]">
            <Button type="button" variant="outline" onClick={() => setProductionOpen(false)}>
              Batal
            </Button>
            <Button type="submit" variant="primary" loading={prodLoading} loadingText="Memproses...">
              Simpan Batch Produksi
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Modal 3: Penyesuaian Stok */}
      <Dialog
        open={adjustOpen}
        onClose={() => setAdjustOpen(false)}
        title="Penyesuaian Stok (Stock Opname / Rusak)"
        description="Koreksi selisih stok fisik secara terkontrol. Sistem menolak penyesuaian yang menyebabkan stok negatif."
      >
        <form onSubmit={handleSubmitAdjust} className="flex flex-col gap-4">
          {adjError && (
            <div role="alert" className="rounded-[14px] bg-[#FCE8E6] border border-[#BA1A1A]/30 px-4 py-3 text-xs font-medium text-[#93000A]">
              {adjError}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select
              label="Jenis Item"
              value={adjItemType}
              onChange={(e) => {
                const nextType = e.target.value as 'raw_material' | 'finished_good';
                setAdjItemType(nextType);
                setAdjItemId(nextType === 'raw_material' ? materials[0]?.id || '' : products[0]?.id || '');
              }}
              options={[
                { value: 'raw_material', label: 'Bahan Baku' },
                { value: 'finished_good', label: 'Produk Jadi' },
              ]}
            />
            <Select
              label="Item"
              value={adjItemId}
              placeholder={
                adjItemType === 'raw_material'
                  ? materials.length === 0
                    ? 'Belum ada bahan baku aktif'
                    : 'Pilih bahan baku...'
                  : products.length === 0
                  ? 'Belum ada produk jadi aktif'
                  : 'Pilih produk jadi...'
              }
              onChange={(e) => setAdjItemId(e.target.value)}
              options={
                adjItemType === 'raw_material'
                  ? materials.map((m) => ({ value: m.id, label: `${m.name} (${formatNumber(m.stock, 2)})` }))
                  : products.map((p) => ({ value: p.id, label: `${p.name} (${formatNumber(p.stock)})` }))
              }
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
            <Input
              label="Selisih Perubahan (+ / -)"
              type="number"
              step="0.01"
              required
              value={adjDelta}
              onChange={(e) => setAdjDelta(e.target.value)}
            />
            <div className="rounded-[14px] bg-[#FAF5FA] border border-[#EAD7E8] px-4 py-2.5 text-sm">
              <span className="text-[#6B5A68]">Proyeksi Saldo Baru: </span>
              <span
                className={`font-bold tabular-nums ${
                  projectedAdjStock < 0 ? 'text-[#BA1A1A]' : 'text-[#572154]'
                }`}
              >
                {formatNumber(projectedAdjStock, 2)}
              </span>
            </div>
          </div>
          <Input
            label="Alasan Penyesuaian"
            required
            value={adjReason}
            onChange={(e) => setAdjReason(e.target.value)}
            placeholder="Stock opname / rusak / koreksi catat"
          />
          <div className="flex justify-end gap-2.5 pt-2 border-t border-[#EAD7E8]">
            <Button type="button" variant="outline" onClick={() => setAdjustOpen(false)}>
              Batal
            </Button>
            <Button type="submit" variant="primary" loading={adjLoading} loadingText="Menyimpan...">
              Simpan Penyesuaian
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
