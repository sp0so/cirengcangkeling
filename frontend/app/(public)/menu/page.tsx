'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import { useSearchParams } from 'next/navigation';
import { publicService } from '@backend/services/publicService';
import type { PublicBusinessProfile, PublicProduct } from '../../lib/contracts';
import { Input } from '../../components/ui/Input';
import { Tabs } from '../../components/ui/Tabs';
import { Badge, StatusBadge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Dialog } from '../../components/ui/Dialog';
import { BrandLoader } from '../../components/feedback/BrandLoader';
import { ProductCardSkeleton } from '../../components/feedback/Skeleton';
import { EmptyState, ErrorState } from '../../components/feedback/StateView';
import { ScrollReveal } from '../../components/motion/ScrollReveal';
import { PublicProductCard } from '../../features/public/ProductCard';
import { OrderChannelDialog } from '../../features/public/OrderChannelDialog';
import { formatIDR } from '../../lib/formatters';
import { IconSearch } from '../../components/Icons';

type FilterTab = 'semua' | 'siap-makan' | 'frozen';

function normalizeTab(param: string | null): FilterTab {
  if (param === 'siap-makan' || param === 'frozen') return param;
  return 'semua';
}

function MenuProdukContent() {
  const searchParams = useSearchParams();
  const initialTab = normalizeTab(searchParams.get('kategori'));

  const [products, setProducts] = useState<PublicProduct[]>([]);
  const [profile, setProfile] = useState<PublicBusinessProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [activeTab, setActiveTab] = useState<FilterTab>(initialTab);
  const [orderProduct, setOrderProduct] = useState<PublicProduct | null>(null);
  const [detailProduct, setDetailProduct] = useState<PublicProduct | null>(null);

  const loadCatalog = async () => {
    setLoading(true);
    setError(null);
    await Promise.resolve();

    try {
      const [catalogResult, profileResult] = await Promise.allSettled([
        publicService.getPublicProducts(),
        publicService.getPublicBusinessProfile(),
      ]);

      if (profileResult.status === 'fulfilled') {
        setProfile(profileResult.value);
      }

      if (catalogResult.status === 'rejected') {
        throw catalogResult.reason;
      }

      setProducts(catalogResult.value);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Daftar menu belum dapat dimuat saat ini. Silakan coba lagi.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const id = window.setTimeout(() => {
      void loadCatalog();
    }, 0);
    return () => window.clearTimeout(id);
  }, []);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((item) => {
      const cat = item.category.toLowerCase();
      const matchTab =
        activeTab === 'semua' ||
        (activeTab === 'frozen' ? cat.includes('frozen') : !cat.includes('frozen'));
      const matchQuery = !q || item.name.toLowerCase().includes(q) || cat.includes(q);
      return matchTab && matchQuery;
    });
  }, [products, activeTab, search]);

  return (
    <div className="flex flex-col gap-6">
      {/* Header Banner (P02 — Node 249:5127) */}
      <section className="rounded-[28px] bg-brand-gradient text-[#FEFEFE] p-6 sm:p-8 shadow-[0_12px_28px_rgba(87,33,84,0.18)] flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-[32px] font-bold leading-10 tracking-[-0.25px]">
            Menu Produk Cireng Cangkeling
          </h1>
          <p className="text-sm text-[#F6ECF5]">
            Pilih varian siap makan hangat atau kemasan frozen higienis.
          </p>
        </div>
        <span className="self-start md:self-center px-4 py-1.5 rounded-full bg-[#572154]/50 border border-[#FEFEFE]/25 text-xs font-semibold tabular-nums">
          {filteredProducts.length} Produk Tersedia
        </span>
      </section>

      {/* Search & Category Tabs Bar */}
      <section className="rounded-[20px] glass-surface p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="w-full lg:max-w-md">
          <Input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari varian cireng..."
            aria-label="Cari produk cireng"
            leftIcon={<IconSearch size={17} aria-hidden="true" />}
          />
        </div>

        <Tabs
          ariaLabel="Kategori Menu Produk"
          activeId={activeTab}
          onChange={(id) => setActiveTab(id as FilterTab)}
          items={[
            { id: 'semua', label: 'Semua' },
            { id: 'siap-makan', label: 'Siap Makan' },
            { id: 'frozen', label: 'Frozen' },
          ]}
        />
      </section>

      {/* Product Grid */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {Array.from({ length: 6 }).map((_, idx) => (
            <ProductCardSkeleton key={idx} />
          ))}
        </div>
      ) : error ? (
        <div className="space-y-3">
          <ErrorState
            title="Gagal memuat katalog produk"
            description={error}
            onRetry={loadCatalog}
          />
        </div>
      ) : products.length === 0 ? (
        <EmptyState
          title="Belum ada produk di katalog"
          description="Katalog akan tampil otomatis setelah Owner mengaktifkan daftar produk."
        />
      ) : filteredProducts.length === 0 ? (
        <EmptyState
          title="Produk tidak ditemukan"
          description="Tidak ada varian yang cocok dengan kata kunci atau filter kategori saat ini."
          actionLabel="Reset Filter"
          onAction={() => {
            setSearch('');
            setActiveTab('semua');
          }}
        />
      ) : (
        <ScrollReveal
          staggerSelector=".public-product-card"
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
        >
          {filteredProducts.map((product, idx) => (
            <PublicProductCard
              key={product.id}
              product={product}
              priority={idx < 3}
              onOrder={(p) => setOrderProduct(p)}
              onInspect={(p) => setDetailProduct(p)}
            />
          ))}
        </ScrollReveal>
      )}

      {/* Contextual Product Detail Dialog */}
      <Dialog
        open={Boolean(detailProduct)}
        onClose={() => setDetailProduct(null)}
        title={detailProduct?.name || 'Detail Produk'}
        size="md"
        footer={
          detailProduct && (
            <>
              <Button variant="outline" size="sm" onClick={() => setDetailProduct(null)}>
                Tutup
              </Button>
              <Button
                variant="primary"
                size="sm"
                disabled={detailProduct.stockStatus === 'out'}
                onClick={() => {
                  const chosen = detailProduct;
                  setDetailProduct(null);
                  setOrderProduct(chosen);
                }}
              >
                {detailProduct.stockStatus === 'out' ? 'Stok Habis' : 'Pesan Sekarang'}
              </Button>
            </>
          )
        }
      >
        {detailProduct && (
          <div className="space-y-4">
            <div className="relative aspect-[4/3] w-full overflow-hidden rounded-[16px] bg-[#F6ECF5]">
              <Image
                src={detailProduct.imageUrl}
                alt={detailProduct.name}
                fill
                sizes="(max-width: 768px) 100vw, 500px"
                className="object-cover"
              />
            </div>
            <div className="flex items-center justify-between gap-2">
              <Badge tone="primary">{detailProduct.category}</Badge>
              <StatusBadge status={detailProduct.stockStatus} />
            </div>
            <p className="text-xl font-bold text-[#7D3578] tabular-nums">
              {formatIDR(detailProduct.price)}
            </p>
            <p className="text-sm text-[#50434D] leading-relaxed">
              {detailProduct.description ||
                'Informasi deskripsi detail belum ditambahkan oleh pengelola usaha.'}
            </p>
          </div>
        )}
      </Dialog>

      <OrderChannelDialog
        open={Boolean(orderProduct)}
        onClose={() => setOrderProduct(null)}
        productName={orderProduct?.name}
        channels={profile?.channels}
      />
    </div>
  );
}

export default function MenuProdukPage() {
  return (
    <Suspense fallback={<BrandLoader variant="page" label="Menyiapkan katalog menu..." />}>
      <MenuProdukContent />
    </Suspense>
  );
}
