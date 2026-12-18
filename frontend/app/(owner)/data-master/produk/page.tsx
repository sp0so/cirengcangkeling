'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import { createClient } from '@backend/supabase/client';
import { ownerService } from '@backend/services/ownerService';
import type { ProductDTO, RawMaterialDTO } from '../../../lib/contracts';
import { upsertSandboxProduct } from '../../../lib/devSandbox';
import { useIsolatedSandboxPreview } from '../../../lib/useIsolatedSandboxPreview';
import { formatCurrency, formatNumber } from '../../../lib/formatters';
import {
  calculateMaterialUnitCost,
  calculatePercentageFromQuantity,
  calculateProductRecipeHpp,
  convertMaterialUnit,
  getCompatibleRecipeUnits,
  isPercentageCompatibleUnit,
  validateRecipeComposition,
} from '@backend/script';
import { useSessionAndToast } from '../../../lib/state/SessionContext';
import { Card } from '../../../components/ui/Card';
import { Button, IconButton } from '../../../components/ui/Button';
import { Input, Select } from '../../../components/ui/Input';
import { Badge, StatusBadge } from '../../../components/ui/Badge';
import { DataTable, type Column } from '../../../components/ui/Table';
import { Dialog, ConfirmDialog } from '../../../components/ui/Dialog';
import { EmptyState, ErrorState } from '../../../components/feedback/StateView';
import {
  IconCheck,
  IconEdit,
  IconPlus,
  IconSearch,
  IconTrash,
} from '../../../components/Icons';

const IMAGE_PRESETS = [
  { value: '/images/cireng-rujak-original.jpg', label: 'Cireng Rujak Original' },
  { value: '/images/cireng-isi-keju-lumer.jpg', label: 'Cireng Isi Keju Lumer' },
  { value: '/images/cireng-isi-ayam-suwir-pedas.jpg', label: 'Cireng Isi Ayam Suwir Pedas' },
  { value: '/images/cireng-rujak-frozen.jpg', label: 'Cireng Rujak Frozen (15 pcs)' },
  { value: '/images/cireng-paket-frozen.jpg', label: 'Cireng Ayam Suwir Frozen (10 pcs)' },
  { value: '/images/cireng-keju-lumer-frozen.jpg', label: 'Cireng Keju Lumer Frozen (10 pcs)' },
];

export default function OwnerProductsPage() {
  const isDevPreview = useIsolatedSandboxPreview();
  const { showToast } = useSessionAndToast();

  const [products, setProducts] = useState<ProductDTO[]>([]);
  const [categories, setCategories] = useState<Array<{ id: string; name: string }>>([]);
  const [materials, setMaterials] = useState<RawMaterialDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  // Add / Edit Product Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ProductDTO | null>(null);
  const [sku, setSku] = useState('');
  const [name, setName] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [sellingPrice, setSellingPrice] = useState('15000');
  const [unit, setUnit] = useState('porsi');
  const [stock, setStock] = useState('0');
  const [minStock, setMinStock] = useState('10');
  const [imageUrl, setImageUrl] = useState('/images/cireng-rujak-original.jpg');
  const [isActive, setIsActive] = useState(true);
  const [isFeatured, setIsFeatured] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [showRecipeSection, setShowRecipeSection] = useState(false);
  const [standardWeightPerPack, setStandardWeightPerPack] = useState('250');
  const [recipeRows, setRecipeRows] = useState<
    Array<{ rawMaterialId: string; quantity: string; unit: string; percentage: string }>
  >([]);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [recipeLoading, setRecipeLoading] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ProductDTO | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const imageObjectUrls = useRef<string[]>([]);

  useEffect(
    () => () => {
      imageObjectUrls.current.forEach((url) => URL.revokeObjectURL(url));
    },
    []
  );

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);

    if (process.env.NODE_ENV === 'development' && isDevPreview) {
      const mod = await import('../../../lib/fixtures/devFixtures');
      setProducts(mod.getDevProductsFixture());
      setCategories([
        { id: 'cat-siap-makan', name: 'Siap Makan' },
        { id: 'cat-frozen', name: 'Frozen' },
      ]);
      setMaterials(mod.getDevRawMaterialsFixture());
      setLoading(false);
      return;
    }

    try {
      const [prods, cats, mats] = await Promise.all([
        ownerService.listProducts(),
        ownerService.listCategories(),
        ownerService.listRawMaterials(),
      ]);
      setProducts(prods);
      setCategories(cats);
      setMaterials(mats);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat daftar produk.');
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

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      const matchesSearch =
        !q || p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q);
      const matchesCat =
        categoryFilter === 'all' ||
        p.categoryName.toLowerCase() === categoryFilter.toLowerCase();
      const matchesStatus =
        statusFilter === 'all' ||
        (statusFilter === 'active' ? p.isActive : !p.isActive);
      return matchesSearch && matchesCat && matchesStatus;
    });
  }, [products, search, categoryFilter, statusFilter]);

  const openCreateModal = () => {
    setEditing(null);
    setSku('');
    setName('');
    setCategoryId(categories[0]?.id || '');
    setSellingPrice('15000');
    setUnit('porsi');
    setStock('0');
    setMinStock('10');
    setImageUrl('/images/cireng-rujak-original.jpg');
    setIsActive(true);
    setIsFeatured(false);
    setShowRecipeSection(false);
    setStandardWeightPerPack('250');
    setRecipeRows([]);
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (product: ProductDTO) => {
    setEditing(product);
    setSku(product.sku);
    setName(product.name);
    setCategoryId(product.categoryId);
    setSellingPrice(String(product.sellingPrice));
    setUnit(product.unit);
    setStock(String(product.stock));
    setMinStock(String(product.minStock));
    setImageUrl(product.imageUrl);
    setIsActive(product.isActive);
    setIsFeatured(Boolean(product.isFeatured));
    setShowRecipeSection(Boolean(product.hasRecipe));
    setStandardWeightPerPack('250');
    setRecipeRows([]);
    setFormError(null);
    setModalOpen(true);

    if (!isDevPreview && product.hasRecipe) {
      setRecipeLoading(true);
      ownerService
        .getProductRecipe(product.id)
        .then((recipe) => {
          setStandardWeightPerPack(
            recipe.standardWeightPerPack > 0 ? String(recipe.standardWeightPerPack) : ''
          );
          setRecipeRows(
            recipe.items.map((item) => ({
              rawMaterialId: item.rawMaterialId,
              quantity: String(item.quantity),
              unit: item.unit,
              percentage: item.percentage !== null ? String(item.percentage) : '',
            }))
          );
        })
        .catch(() => {
          setRecipeRows([]);
        })
        .finally(() => {
          setRecipeLoading(false);
        });
    }
  };

  const handleUploadImageFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setFormError('Pilih file gambar (JPG, PNG, atau WebP).');
      event.currentTarget.value = '';
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      setFormError('Ukuran foto maksimal 3 MB.');
      event.currentTarget.value = '';
      return;
    }

    if (isDevPreview) {
      const previewUrl = URL.createObjectURL(file);
      imageObjectUrls.current.push(previewUrl);
      setImageUrl(previewUrl);
      setFormError(null);
      return;
    }

    setUploadingImage(true);
    setFormError(null);
    try {
      const supabase = createClient();
      const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg';
      const safeSku = (sku || 'product').toLowerCase().replace(/[^a-z0-9_-]/g, '');
      const objectPath = `products/${safeSku}-${Date.now()}.${ext}`;
      const { error: uploadError } = await supabase.storage
        .from('public-assets')
        .upload(objectPath, file, { upsert: true, contentType: file.type });

      if (uploadError) {
        throw new Error(uploadError.message);
      }

      const { data: urlData } = supabase.storage.from('public-assets').getPublicUrl(objectPath);
      if (urlData?.publicUrl) {
        setImageUrl(urlData.publicUrl);
        showToast('Foto produk berhasil diunggah.', 'success');
      }
    } catch (err) {
      setFormError(
        err instanceof Error
          ? `Gagal mengunggah foto: ${err.message}`
          : 'Gagal mengunggah foto produk ke penyimpanan.'
      );
    } finally {
      setUploadingImage(false);
      event.currentTarget.value = '';
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || uploadingImage) return;
    setFormError(null);

    const parsedStandardWeight =
      standardWeightPerPack.trim() === '' ? 0 : Number(standardWeightPerPack);
    const computedRecipeRows = recipeRows.map((r) => {
      const mat = materials.find((m) => m.id === r.rawMaterialId);
      const baseUnit = mat?.unit || r.unit || 'kg';
      const compatibleUnits = getCompatibleRecipeUnits(baseUnit);
      const currentUnit = compatibleUnits.includes(r.unit) ? r.unit : compatibleUnits[0];
      const qty = Number(r.quantity);
      const autoPct =
        isPercentageCompatibleUnit(baseUnit) &&
        Number.isFinite(parsedStandardWeight) &&
        parsedStandardWeight > 0 &&
        Number.isFinite(qty) &&
        qty > 0
          ? calculatePercentageFromQuantity(parsedStandardWeight, qty, currentUnit, baseUnit)
          : null;
      return {
        rawMaterialId: r.rawMaterialId,
        quantity: qty,
        unit: currentUnit,
        percentage: autoPct,
      };
    });

    if (showRecipeSection && recipeRows.length > 0) {
      const recipeCheck = validateRecipeComposition(computedRecipeRows, parsedStandardWeight);
      if (recipeCheck.valid === false) {
        setFormError(recipeCheck.error);
        return;
      }
    }

    const selectedCategory = categories.find((category) => category.id === categoryId);
    const normalizedSku = sku.trim().toUpperCase();
    const trimmedUnit = unit.trim();
    const numericPrice = Number(sellingPrice);
    const numericStock = Number(stock);
    const numericMinStock = Number(minStock);

    if (!name.trim() || !normalizedSku || !trimmedUnit) {
      setFormError('Lengkapi nama produk, kode SKU, dan satuan.');
      return;
    }
    if (
      sellingPrice.trim() === '' ||
      !Number.isFinite(numericPrice) ||
      numericPrice < 0 ||
      minStock.trim() === '' ||
      !Number.isFinite(numericMinStock) ||
      numericMinStock < 0 ||
      (isDevPreview && (stock.trim() === '' || !Number.isFinite(numericStock) || numericStock < 0))
    ) {
      setFormError('Harga jual dan batas stok minimum harus berupa angka 0 atau lebih.');
      return;
    }

    if (isDevPreview) {
      if (!selectedCategory) {
        setFormError('Pilih kategori produk terlebih dahulu.');
        return;
      }
      if (
        products.some(
          (product) =>
            product.sku.toUpperCase() === normalizedSku && product.id !== editing?.id
        )
      ) {
        setFormError('Kode SKU sudah digunakan oleh produk lain.');
        return;
      }

      const sandboxProduct: ProductDTO = {
        id: editing?.id ?? `sandbox-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        sku: normalizedSku,
        name: name.trim(),
        categoryId,
        categoryName: selectedCategory.name,
        sellingPrice: numericPrice,
        unit: unit.trim(),
        stock: numericStock,
        minStock: numericMinStock,
        imageUrl,
        isActive,
        isFeatured,
        hasRecipe: showRecipeSection ? recipeRows.length > 0 : (editing?.hasRecipe ?? false),
      };

      setProducts((current) => upsertSandboxProduct(current, sandboxProduct));
      setModalOpen(false);
      showToast('Perubahan simulasi tersimpan di halaman ini saja; belum tersimpan ke database.', 'info');
      return;
    }

    setSaving(true);
    try {
      const saved = await ownerService.saveProduct({
        id: editing?.id,
        sku,
        name,
        categoryId,
        sellingPrice: Number(sellingPrice),
        unit,
        minStock: Number(minStock),
        imageUrl,
        isActive,
        isFeatured,
      });
      if (showRecipeSection || editing?.hasRecipe) {
        await ownerService.saveProductRecipe(
          saved.id,
          showRecipeSection ? computedRecipeRows : [],
          showRecipeSection ? parsedStandardWeight : 0
        );
      }
      showToast(
        editing ? 'Produk berhasil diperbarui.' : 'Produk baru berhasil ditambahkan.',
        'success'
      );
      setModalOpen(false);
      await loadData();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Gagal menyimpan produk.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deleteLoading) return;
    if (isDevPreview) {
      setProducts((current) => current.filter((item) => item.id !== deleteTarget.id));
      showToast(`${deleteTarget.name} dihapus pada simulasi lokal.`, 'info');
      setDeleteTarget(null);
      return;
    }

    setDeleteLoading(true);
    try {
      const res = await ownerService.deleteOrArchiveProduct(deleteTarget.id);
      showToast(
        res.action === 'deleted'
          ? `${deleteTarget.name} berhasil dihapus.`
          : `${deleteTarget.name} memiliki riwayat transaksi sehingga diarsipkan.`,
        'success'
      );
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal menghapus produk.', 'error');
    } finally {
      setDeleteLoading(false);
    }
  };

  const handleToggleActive = async (product: ProductDTO) => {
    if (isDevPreview) {
      setProducts((current) =>
        current.map((item) =>
          item.id === product.id ? { ...item, isActive: !item.isActive } : item
        )
      );
      showToast('Status produk diubah hanya untuk simulasi lokal.', 'info');
      return;
    }
    try {
      await ownerService.archiveProduct(product.id, !product.isActive);
      showToast(
        product.isActive ? `${product.name} diarsipkan.` : `${product.name} diaktifkan kembali.`,
        'success'
      );
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal mengubah status produk.', 'error');
    }
  };

  // NOTE: Per Design.md & o02_produk.png, table omits a dedicated Recipe column; recipes remain optional inside product modal.
  const columns: Column<ProductDTO>[] = [
    {
      key: 'name',
      header: 'Produk',
      render: (row) => (
        <div className="flex items-center gap-3 min-w-[210px]">
          <div className="relative w-11 h-11 rounded-[12px] overflow-hidden bg-[#F6ECF5] border border-[#EAD7E8] shrink-0">
            <Image
              src={row.imageUrl || '/images/cireng-rujak-original.jpg'}
              alt={row.name}
              fill
              sizes="44px"
              className="object-cover"
            />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[#231821] truncate">{row.name}</p>
            <p className="text-xs font-mono text-[#6B5A68]">{row.sku}</p>
          </div>
        </div>
      ),
    },
    {
      key: 'category',
      header: 'Kategori',
      render: (row) => (
        <Badge tone={row.categoryName.toLowerCase().includes('frozen') ? 'secondary' : 'neutral'}>
          {row.categoryName}
        </Badge>
      ),
    },
    {
      key: 'price',
      header: 'Harga Jual & HPP',
      align: 'right',
      render: (row) => {
        const hpp = row.estimatedHpp ?? null;
        const margin = hpp !== null && hpp > 0 ? row.sellingPrice - hpp : null;
        return (
          <div>
            <p className="font-semibold text-[#231821] tabular-nums">
              {formatCurrency(row.sellingPrice)}
            </p>
            {hpp !== null && hpp > 0 && (
              <p className="text-[11px] text-[#6B5A68] tabular-nums">
                HPP {formatCurrency(hpp)} • Laba{' '}
                <span className={margin !== null && margin >= 0 ? 'text-[#156C3B] font-semibold' : 'text-[#BA1A1A] font-semibold'}>
                  {formatCurrency(margin ?? 0)}
                </span>
              </p>
            )}
          </div>
        );
      },
    },
    {
      key: 'stock',
      header: 'Stok',
      render: (row) => (
        <div>
          <p className="text-sm font-semibold text-[#231821] tabular-nums">
            {formatNumber(row.stock)} {row.unit}
          </p>
          <p className="text-[11px] text-[#6B5A68] tabular-nums">
            Min. {formatNumber(row.minStock)} {row.unit}
          </p>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge tone={row.isActive ? 'success' : 'neutral'}>
            {row.isActive ? 'Aktif' : 'Arsip'}
          </Badge>
          <StatusBadge
            status={row.stock <= 0 ? 'out' : row.stock <= row.minStock ? 'low' : 'available'}
          />
        </div>
      ),
    },
    {
      key: 'actions',
      header: 'Aksi',
      align: 'right',
      render: (row) => (
        <div className="inline-flex items-center justify-end gap-1.5">
          <IconButton
            variant="outline"
            size="sm"
            label={`Edit ${row.name}`}
            title={`Edit ${row.name}`}
            onClick={() => openEditModal(row)}
          >
            <IconEdit size={15} />
          </IconButton>
          {row.isActive ? (
            <IconButton
              variant="outline"
              size="sm"
              label={`Hapus atau arsipkan ${row.name}`}
              title="Hapus / Arsipkan produk"
              onClick={() => setDeleteTarget(row)}
            >
              <IconTrash size={15} />
            </IconButton>
          ) : (
            <IconButton
              variant="outline"
              size="sm"
              label={`Aktifkan ${row.name}`}
              title="Aktifkan kembali produk"
              onClick={() => handleToggleActive(row)}
            >
              <IconCheck size={15} />
            </IconButton>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight text-[#231821]">
            Manajemen Produk
          </h1>
          <p className="text-sm text-[#6B5A68] mt-1">
            Kelola katalog varian siap makan & frozen, harga jual, dan batas stok minimum.
          </p>
        </div>
        <Button
          variant="primary"
          size="md"
          onClick={openCreateModal}
          leftIcon={<IconPlus size={18} aria-hidden="true" />}
        >
          Tambah Produk
        </Button>
      </div>

      {/* Filter Bar */}
      <Card variant="elevated" padding="sm">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-6">
            <Input
              aria-label="Cari produk berdasarkan nama atau kode SKU"
              placeholder="Cari nama produk atau SKU..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              leftIcon={<IconSearch size={17} />}
            />
          </div>
          <div className="md:col-span-3">
            <Select
              aria-label="Filter kategori produk"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              options={[
                { value: 'all', label: 'Semua Kategori' },
                { value: 'Siap Makan', label: 'Siap Makan' },
                { value: 'Frozen', label: 'Frozen' },
              ]}
            />
          </div>
          <div className="md:col-span-3">
            <Select
              aria-label="Filter status produk"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              options={[
                { value: 'all', label: 'Semua Status' },
                { value: 'active', label: 'Aktif' },
                { value: 'archived', label: 'Arsip' },
              ]}
            />
          </div>
        </div>
      </Card>

      {error && !loading ? (
        <ErrorState
          title="Gagal Memuat Produk"
          description={error}
          onRetry={loadData}
        />
      ) : (
        <DataTable
          caption="Daftar produk Cireng Cangkeling"
          columns={columns}
          data={filteredProducts}
          rowKey={(row) => row.id}
          loading={loading}
          emptyTitle="Produk Tidak Ditemukan"
          emptyDescription={
            search || categoryFilter !== 'all' || statusFilter !== 'all'
              ? 'Tidak ada produk yang cocok dengan filter pencarian Anda.'
              : 'Belum ada produk terdaftar. Tambahkan produk pertama untuk mulai berjualan.'
          }
        />
      )}

      {/* Create / Edit Modal */}
      <Dialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit Produk: ${editing.name}` : 'Tambah Produk Baru'}
        description="Atur informasi katalog dan harga jual. Resep bahan baku bersifat opsional."
        size="lg"
      >
        <form onSubmit={handleSaveProduct} className="flex flex-col gap-4">
          {formError && (
            <div
              role="alert"
              className="rounded-[14px] bg-[#FCE8E6] border border-[#BA1A1A]/30 px-4 py-3 text-xs font-medium text-[#93000A]"
            >
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Nama Produk"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Contoh: Cireng Isi Keju Lumer"
            />
            <Input
              label="Kode / SKU"
              required
              value={sku}
              onChange={(e) => setSku(e.target.value.toUpperCase())}
              placeholder="Contoh: CRG-004"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Select
              label="Kategori"
              value={categoryId}
              placeholder={categories.length === 0 ? 'Belum ada kategori (opsional)' : 'Pilih kategori'}
              onChange={(e) => setCategoryId(e.target.value)}
              options={categories.map((c) => ({ value: c.id, label: c.name }))}
            />
            <Input
              label="Harga Jual (Rp)"
              type="number"
              min={0}
              required
              value={sellingPrice}
              onChange={(e) => setSellingPrice(e.target.value)}
            />
            <Input
              label="Satuan"
              required
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              placeholder="porsi / pack"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Batas Stok Minimum"
              type="number"
              min={0}
              required
              value={minStock}
              onChange={(e) => setMinStock(e.target.value)}
            />
            {isDevPreview && (
              <Input
                label="Stok (simulasi lokal)"
                type="number"
                min={0}
                required
                value={stock}
                onChange={(e) => setStock(e.target.value)}
              />
            )}
            <Select
              label="Gambar Produk (Aset Lokal)"
              value={IMAGE_PRESETS.some((p) => p.value === imageUrl) ? imageUrl : ''}
              placeholder="Foto unggahan kustom"
              onChange={(e) => {
                if (e.target.value) setImageUrl(e.target.value);
              }}
              options={IMAGE_PRESETS}
            />
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-4 rounded-[16px] border border-dashed border-[#DFC8DD] p-3.5">
            <div className="relative h-20 w-24 shrink-0 overflow-hidden rounded-[12px] bg-[#F6ECF5] border border-[#EAD7E8]">
              <Image
                src={imageUrl || '/images/cireng-rujak-original.jpg'}
                alt={`Pratinjau foto ${name || 'produk'}`}
                fill
                sizes="96px"
                unoptimized
                className="object-cover"
              />
            </div>
            <label className="flex-1 flex flex-col gap-1 text-xs font-semibold text-[#231821]">
              <span>{isDevPreview ? 'Unggah foto untuk pratinjau lokal' : 'Atau Unggah Foto Baru (Maks. 3 MB)'}</span>
              <input
                type="file"
                accept="image/*"
                disabled={uploadingImage}
                onChange={handleUploadImageFile}
                className="cc-focus-ring block w-full text-xs text-[#6B5A68] file:mr-3 file:py-2 file:px-3.5 file:rounded-[10px] file:border file:border-[#DFC8DD] file:text-xs file:font-semibold file:bg-[#FAF5FA] file:text-[#572154] hover:file:bg-[#F6ECF5] cursor-pointer"
              />
              {uploadingImage && (
                <span className="text-[11px] font-medium text-[#7D3578]">Mengunggah foto produk...</span>
              )}
            </label>
          </div>

          <div className="flex flex-wrap gap-5">
            <label className="inline-flex items-center gap-2.5 text-sm font-medium text-[#231821] cursor-pointer">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="w-4 h-4 accent-[#572154]"
              />
              Produk aktif dan tampil pada POS & katalog
            </label>
            <label className="inline-flex items-center gap-2.5 text-sm font-medium text-[#231821] cursor-pointer">
              <input
                type="checkbox"
                checked={isFeatured}
                onChange={(e) => setIsFeatured(e.target.checked)}
                className="w-4 h-4 accent-[#572154]"
              />
              Tampilkan di Produk Pilihan Beranda
            </label>
          </div>

          {/* Optional Collapsible Recipe Editor */}
          <div className="rounded-[18px] bg-[#FAF5FA] border border-[#EAD7E8] p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-sm font-semibold text-[#231821]">
                  Resep Standar (Opsional)
                </p>
                <p className="text-xs text-[#6B5A68]">
                  Isi jika produk diproduksi dengan komposisi bahan baku tetap.
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowRecipeSection((prev) => !prev)}
              >
                {showRecipeSection ? 'Sembunyikan' : 'Atur Resep'}
              </Button>
            </div>

            {showRecipeSection && (
              <div className="flex flex-col gap-3 pt-2 border-t border-[#EAD7E8]">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end bg-white rounded-[14px] border border-[#EAD7E8] p-3">
                  <Input
                    label="Berat Standar Adonan per 1 Pack (gram)"
                    type="number"
                    step="1"
                    min={0}
                    value={standardWeightPerPack}
                    onChange={(e) => setStandardWeightPerPack(e.target.value)}
                    placeholder="Contoh: 250"
                  />
                  <p className="text-xs text-[#6B5A68] leading-relaxed">
                    Persentase tiap bahan akan{' '}
                    <span className="font-semibold text-[#572154]">dihitung otomatis</span> dari berat
                    bahan dibagi berat adonan per pack, dan dipakai berulang kali saat restock.
                  </p>
                </div>

                {recipeLoading ? (
                  <p className="text-xs text-[#6B5A68] py-2">Memuat komposisi resep tersimpan...</p>
                ) : recipeRows.length === 0 ? (
                  <EmptyState
                    title="Belum Ada Baris Resep"
                    description="Klik Tambah Bahan untuk menyusun takaran bahan baku per 1 pack."
                  />
                ) : null}

                {recipeRows.map((row, idx) => {
                  const mat = materials.find((m) => m.id === row.rawMaterialId);
                  const baseUnit = mat?.unit || 'kg';
                  const compatibleUnits = getCompatibleRecipeUnits(baseUnit);
                  const currentUnit = compatibleUnits.includes(row.unit)
                    ? row.unit
                    : compatibleUnits[0];
                  const canUsePercentage = isPercentageCompatibleUnit(baseUnit);
                  const parsedWeight = Number(standardWeightPerPack);
                  const parsedQty = Number(row.quantity);
                  const baseEquivalent =
                    Number.isFinite(parsedQty) && parsedQty > 0
                      ? convertMaterialUnit(parsedQty, currentUnit, baseUnit)
                      : 0;
                  const autoPct =
                    canUsePercentage &&
                    Number.isFinite(parsedWeight) &&
                    parsedWeight > 0 &&
                    Number.isFinite(parsedQty) &&
                    parsedQty > 0
                      ? calculatePercentageFromQuantity(parsedWeight, parsedQty, currentUnit, baseUnit)
                      : null;
                  const itemCost =
                    Number.isFinite(parsedQty) && parsedQty > 0
                      ? calculateMaterialUnitCost(
                          parsedQty,
                          currentUnit,
                          baseUnit,
                          mat?.lastPurchaseCost ?? 0
                        )
                      : 0;

                  return (
                    <div
                      key={idx}
                      className="rounded-[14px] bg-white border border-[#EAD7E8] p-3 flex flex-col gap-2"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
                        <div className="sm:col-span-5">
                          <Select
                            label="Bahan Baku"
                            value={row.rawMaterialId}
                            onChange={(e) => {
                              const nextMat = materials.find((m) => m.id === e.target.value);
                              const nextUnits = getCompatibleRecipeUnits(nextMat?.unit || 'kg');
                              const next = [...recipeRows];
                              next[idx] = {
                                ...next[idx],
                                rawMaterialId: e.target.value,
                                unit: nextUnits[0],
                              };
                              setRecipeRows(next);
                            }}
                            options={materials.map((m) => ({
                              value: m.id,
                              label: `${m.name} (Stok: ${m.unit})`,
                            }))}
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <Select
                            label="Satuan"
                            value={currentUnit}
                            onChange={(e) => {
                              const nextUnit = e.target.value;
                              const next = [...recipeRows];
                              const prevQty = Number(next[idx].quantity);
                              const convertedQty =
                                Number.isFinite(prevQty) && prevQty > 0
                                  ? convertMaterialUnit(prevQty, currentUnit, nextUnit)
                                  : prevQty;
                              next[idx] = {
                                ...next[idx],
                                unit: nextUnit,
                                quantity:
                                  Number.isFinite(convertedQty) && convertedQty > 0
                                    ? String(convertedQty)
                                    : next[idx].quantity,
                              };
                              setRecipeRows(next);
                            }}
                            options={compatibleUnits.map((u) => ({ value: u, label: u }))}
                          />
                        </div>
                        <div className="sm:col-span-3">
                          <Input
                            label="Takaran / Pack"
                            type="number"
                            step="0.001"
                            min={0.001}
                            value={row.quantity}
                            onChange={(e) => {
                              const next = [...recipeRows];
                              next[idx] = { ...next[idx], quantity: e.target.value };
                              setRecipeRows(next);
                            }}
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="md"
                            className="w-full"
                            onClick={() => setRecipeRows(recipeRows.filter((_, i) => i !== idx))}
                          >
                            Hapus
                          </Button>
                        </div>
                      </div>
                      {(autoPct !== null || (currentUnit !== baseUnit && baseEquivalent > 0) || itemCost > 0) && (
                        <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#6B5A68]">
                          {autoPct !== null && (
                            <span className="inline-flex items-center rounded-full bg-[#F6ECF5] px-2 py-0.5 font-semibold text-[#572154]">
                              Pola otomatis: {formatNumber(autoPct, 2)}%
                            </span>
                          )}
                          {currentUnit !== baseUnit && baseEquivalent > 0 && (
                            <span>
                              Setara potong gudang:{' '}
                              <strong className="text-[#231821]">
                                {formatNumber(baseEquivalent, 4)} {baseUnit}
                              </strong>{' '}
                              per 1 pack
                            </span>
                          )}
                          {mat?.lastPurchaseCost !== null && mat?.lastPurchaseCost !== undefined && mat.lastPurchaseCost > 0 && (
                            <span>
                              Biaya bahan:{' '}
                              <strong className="text-[#572154]">
                                {formatCurrency(Math.round(itemCost))}
                              </strong>
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}

                {recipeRows.length > 0 && (() => {
                  const parsedWeight = Number(standardWeightPerPack);
                  const totalWeight =
                    Number.isFinite(parsedWeight) && parsedWeight > 0
                      ? recipeRows.reduce((sum, r) => {
                          const mat = materials.find((m) => m.id === r.rawMaterialId);
                          const baseUnit = mat?.unit || 'kg';
                          if (!isPercentageCompatibleUnit(baseUnit)) return sum;
                          const smallUnit = baseUnit.toLowerCase() === 'liter' ? 'ml' : 'gram';
                          const qty = Number(r.quantity);
                          if (!Number.isFinite(qty) || qty <= 0) return sum;
                          return sum + convertMaterialUnit(qty, r.unit, smallUnit);
                        }, 0)
                      : 0;
                  const totalPct =
                    Number.isFinite(parsedWeight) && parsedWeight > 0
                      ? (totalWeight / parsedWeight) * 100
                      : 0;
                  const hppSummary = calculateProductRecipeHpp(
                    recipeRows.map((r) => {
                      const mat = materials.find((m) => m.id === r.rawMaterialId);
                      const baseUnit = mat?.unit || 'kg';
                      return {
                        quantity: Number(r.quantity) || 0,
                        recipeUnit: r.unit,
                        materialBaseUnit: baseUnit,
                        costPerBaseUnit: mat?.lastPurchaseCost ?? 0,
                      };
                    }),
                    Number(sellingPrice) || 0
                  );
                  return (
                    <div className="flex flex-col gap-2">
                      {Number.isFinite(parsedWeight) && parsedWeight > 0 && (
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] bg-white border border-[#EAD7E8] px-3 py-2 text-xs text-[#6B5A68]">
                          <span>Total Berat Bahan Adonan Terinput:</span>
                          <span className="font-bold text-[#572154] tabular-nums">
                            {formatNumber(totalWeight, 2)} g / {formatNumber(parsedWeight, 2)} g ({formatNumber(totalPct, 2)}%)
                          </span>
                        </div>
                      )}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 rounded-[12px] bg-white border border-[#DFC8DD] p-3 text-xs">
                        <div>
                          <p className="text-[#6B5A68]">Estimasi HPP / 1 {unit || 'pack'}</p>
                          <p className="text-sm font-bold text-[#231821] tabular-nums mt-0.5">
                            {formatCurrency(hppSummary.hppPerUnit)}
                          </p>
                        </div>
                        <div>
                          <p className="text-[#6B5A68]">Harga Jual / 1 {unit || 'pack'}</p>
                          <p className="text-sm font-bold text-[#231821] tabular-nums mt-0.5">
                            {formatCurrency(Number(sellingPrice) || 0)}
                          </p>
                        </div>
                        <div>
                          <p className="text-[#6B5A68]">Estimasi Laba Kotor / {unit || 'pack'}</p>
                          <p
                            className={`text-sm font-bold tabular-nums mt-0.5 ${
                              hppSummary.grossProfitPerUnit >= 0 ? 'text-[#156C3B]' : 'text-[#BA1A1A]'
                            }`}
                          >
                            {formatCurrency(hppSummary.grossProfitPerUnit)} ({hppSummary.grossMarginPercent}%)
                          </p>
                        </div>
                      </div>
                    </div>
                  );
                })()}

                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    const defaultMat =
                      materials.find((m) => !recipeRows.some((r) => r.rawMaterialId === m.id)) ||
                      materials[0];
                    const defaultUnits = getCompatibleRecipeUnits(defaultMat?.unit || 'kg');
                    setRecipeRows([
                      ...recipeRows,
                      {
                        rawMaterialId: defaultMat?.id || '',
                        quantity: defaultUnits[0] === 'gram' || defaultUnits[0] === 'ml' ? '50' : '1',
                        unit: defaultUnits[0],
                        percentage: '',
                      },
                    ]);
                  }}
                  disabled={materials.length === 0}
                  leftIcon={<IconPlus size={14} />}
                >
                  Tambah Bahan Resep
                </Button>
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2.5 pt-2 border-t border-[#EAD7E8]">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Batal
            </Button>
            <Button type="submit" variant="primary" loading={saving} loadingText="Menyimpan...">
              {editing ? 'Simpan Perubahan' : 'Simpan Produk'}
            </Button>
          </div>
        </form>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        loading={deleteLoading}
        tone="danger"
        title={deleteTarget ? `Hapus / Arsipkan ${deleteTarget.name}?` : 'Hapus Produk'}
        message="Produk yang belum memiliki riwayat transaksi akan dihapus permanen. Produk yang sudah pernah terjual atau diproduksi akan diarsipkan secara otomatis agar riwayat tetap terjaga."
        confirmLabel="Ya, Lanjutkan"
      />
    </div>
  );
}
