'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { publicService } from '@backend/services/publicService';
import type { PublicBusinessProfile, PublicProduct } from '../lib/contracts';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { ProductCardSkeleton } from '../components/feedback/Skeleton';
import { EmptyState, ErrorState } from '../components/feedback/StateView';
import { SplitTextReveal } from '../components/motion/SplitTextReveal';
import { ScrollReveal } from '../components/motion/ScrollReveal';
import { useGlobalNavigation } from '../components/motion/GlobalNavigationProvider';
import { PublicProductCard } from '../features/public/ProductCard';
import { OrderChannelDialog } from '../features/public/OrderChannelDialog';
import { IconArrowUp, IconFlame, IconSnowflake, IconStore, IconUtensils } from '../components/Icons';

export default function BerandaPage() {
  const router = useRouter();
  const { beginNavigation } = useGlobalNavigation();
  const [products, setProducts] = useState<PublicProduct[]>([]);
  const [profile, setProfile] = useState<PublicBusinessProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [orderModalOpen, setOrderModalOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<PublicProduct | null>(null);

  const runFetch = useCallback(async () => {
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

      const catalogRes = catalogResult.value;
      const featured = catalogRes.filter((product) => product.isFeatured === true);
      const remaining = catalogRes.filter((product) => product.isFeatured !== true);
      setProducts([...featured, ...remaining].slice(0, 3));
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Katalog produk belum dapat dimuat saat ini. Silakan coba lagi.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  const loadData = () => {
    setLoading(true);
    setError(null);
    void runFetch();
  };

  useEffect(() => {
    const id = window.setTimeout(() => {
      void runFetch();
    }, 0);
    return () => window.clearTimeout(id);
  }, [runFetch]);

  const handleOpenOrder = (product: PublicProduct | null) => {
    setSelectedProduct(product);
    setOrderModalOpen(true);
  };

  return (
    <div className="flex flex-col gap-10">
      {/* Hero Section (P01 — Node 249:4984) */}
      <section className="rounded-[28px] bg-brand-gradient text-[#FEFEFE] p-6 sm:p-10 lg:p-12 shadow-[0_20px_36px_rgba(87,33,84,0.22)] grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        <div className="lg:col-span-7 flex flex-col gap-5">
          <SplitTextReveal
            as="h1"
            mode="chars"
            triggerOnScroll={false}
            text="Cireng Renyah & Kenyal, Hangat atau Stok Frozen"
            className="text-3xl sm:text-4xl lg:text-[48px] font-extrabold leading-[1.15] tracking-[-0.75px] text-balance"
          />
          <p className="text-sm sm:text-base leading-6 text-[#F6ECF5] max-w-xl text-pretty">
            Dibuat dari adonan pilihan dengan isian melimpah dan bumbu rujak khas. Nikmati langsung selagi hangat atau simpan versi frozen untuk camilan praktis di rumah.
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link href="/menu">
              <Button
                variant="primary"
                size="lg"
                leftIcon={<IconUtensils size={18} aria-hidden="true" />}
              >
                Jelajahi Menu
              </Button>
            </Link>
            <Link href="/cara-pesan">
              <Button variant="outline-inverse" size="lg">
                Lihat Cara Pesan
              </Button>
            </Link>
          </div>
        </div>

        <div className="lg:col-span-5">
          <div className="rounded-[24px] overflow-hidden bg-[#572154]/40 border border-[#FEFEFE]/25 p-2 shadow-[0_12px_28px_rgba(36,16,34,0.3)]">
            <div className="relative aspect-[4/3] w-full overflow-hidden rounded-[18px]">
              <Image
                src="/images/hero-cireng.jpg"
                alt="Sajian Cireng Cangkeling dengan sambal rujak"
                fill
                sizes="(max-width: 1024px) 100vw, 42vw"
                className="object-cover"
                priority
              />
            </div>
          </div>
        </div>
      </section>

      {/* Two Variant Overview Cards */}
      <ScrollReveal
        staggerSelector=".variant-card"
        className="grid grid-cols-1 md:grid-cols-2 gap-6"
      >
        <Card variant="interactive" padding="lg" className="variant-card flex flex-col justify-between gap-4">
          <div className="flex items-start gap-4">
            <span className="h-12 w-12 rounded-[14px] bg-[#F6ECF5] text-[#7D3578] inline-flex items-center justify-center shrink-0">
              <IconFlame size={22} aria-hidden="true" />
            </span>
            <div className="space-y-1.5">
              <h2 className="text-xl font-semibold text-[#231821]">Varian Siap Makan</h2>
              <p className="text-sm leading-relaxed text-[#50434D]">
                Digoreng dadakan agar luar tetap garing dan bagian dalam lembut kenyal. Cocok untuk dinikmati langsung bersama keluarga atau teman.
              </p>
            </div>
          </div>
          <div className="flex justify-end">
            <Link
              href="/menu?kategori=siap-makan"
              className="cc-focus-ring inline-flex items-center gap-1.5 text-sm font-semibold text-[#7D3578] hover:text-[#572154]"
            >
              <span>Lihat Menu Siap Makan</span>
              <IconArrowUp size={15} className="rotate-90" aria-hidden="true" />
            </Link>
          </div>
        </Card>

        <Card variant="interactive" padding="lg" className="variant-card flex flex-col justify-between gap-4">
          <div className="flex items-start gap-4">
            <span className="h-12 w-12 rounded-[14px] bg-[#F6ECF5] text-[#7D3578] inline-flex items-center justify-center shrink-0">
              <IconSnowflake size={22} aria-hidden="true" />
            </span>
            <div className="space-y-1.5">
              <h2 className="text-xl font-semibold text-[#231821]">Varian Frozen Praktis</h2>
              <p className="text-sm leading-relaxed text-[#50434D]">
                Dikemas higienis dengan segel rapat dan bumbu terpisah. Praktis disimpan di freezer dan siap digoreng kapan saja.
              </p>
            </div>
          </div>
          <div className="flex justify-end">
            <Link
              href="/menu?kategori=frozen"
              className="cc-focus-ring inline-flex items-center gap-1.5 text-sm font-semibold text-[#7D3578] hover:text-[#572154]"
            >
              <span>Lihat Menu Frozen</span>
              <IconArrowUp size={15} className="rotate-90" aria-hidden="true" />
            </Link>
          </div>
        </Card>
      </ScrollReveal>

      {/* Featured Products */}
      <section className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-2xl font-bold text-[#231821] tracking-[-0.15px]">
              Produk Pilihan
            </h2>
            <p className="text-sm text-[#50434D] mt-0.5">
              Varian favorit pelanggan yang tersedia di kanal resmi Cireng Cangkeling.
            </p>
          </div>
          <Link href="/menu">
            <Button variant="outline" size="sm">
              Semua Menu
            </Button>
          </Link>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            <ProductCardSkeleton />
            <ProductCardSkeleton />
            <ProductCardSkeleton />
          </div>
        ) : error ? (
          <div className="space-y-3">
            <ErrorState
              title="Katalog produk belum tersedia"
              description={error}
              onRetry={loadData}
            />
          </div>
        ) : products.length === 0 ? (
          <EmptyState
            title="Belum ada produk pilihan"
            description="Produk aktif akan muncul di sini setelah ditambahkan oleh Owner."
            actionLabel="Buka Semua Menu"
            onAction={() => {
              beginNavigation('Membuka semua menu...');
              router.push('/menu');
            }}
          />
        ) : (
          <ScrollReveal
            staggerSelector=".public-product-card"
            className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
          >
            {products.map((product) => (
              <PublicProductCard
                key={product.id}
                product={product}
                onOrder={(p) => handleOpenOrder(p)}
              />
            ))}
          </ScrollReveal>
        )}
      </section>

      {/* Closing CTA Banner */}
      <Card
        variant="glass"
        padding="lg"
        className="flex flex-col sm:flex-row sm:items-center justify-between gap-4"
      >
        <div className="space-y-1">
          <h2 className="text-xl font-semibold text-[#231821]">
            Siap Memesan Cireng Favoritmu?
          </h2>
          <p className="text-sm text-[#50434D]">
            Pilih saluran pemesanan resmi melalui ShopeeFood, Shopee, GoFood, atau GrabFood.
          </p>
        </div>
        <Button
          variant="primary"
          size="lg"
          onClick={() => handleOpenOrder(null)}
          leftIcon={<IconStore size={18} aria-hidden="true" />}
        >
          Pesan via Kanal Resmi
        </Button>
      </Card>

      <OrderChannelDialog
        open={orderModalOpen}
        onClose={() => setOrderModalOpen(false)}
        productName={selectedProduct?.name}
        channels={profile?.channels}
      />
    </div>
  );
}
