'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { cashierService } from '@backend/services/cashierService';
import { calculateCartTotals, calculatePaymentChange } from '../../../lib/calculations';
import type { ProductDTO, ShiftDTO, TransactionDTO } from '../../../lib/contracts';
import { useIsolatedSandboxPreview } from '../../../lib/useIsolatedSandboxPreview';
import { formatCurrency, formatDateTime, formatNumber } from '../../../lib/formatters';
import { printThermalReceipt } from '../../../lib/thermalReceipt';
import { useSessionAndToast } from '../../../lib/state/SessionContext';
import { Card } from '../../../components/ui/Card';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Input';
import { Tabs } from '../../../components/ui/Tabs';
import { Dialog } from '../../../components/ui/Dialog';
import { EmptyState, ErrorState, PartialDataBanner } from '../../../components/feedback/StateView';
import { ProductCardSkeleton } from '../../../components/feedback/Skeleton';
import {
  IconCheckCircle,
  IconMinus,
  IconPlus,
  IconPrint,
  IconSearch,
  IconTrash,
} from '../../../components/Icons';

interface CartItem {
  product: ProductDTO;
  quantity: number;
}

function createIdempotencyKey(): string {
  return typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? `pos-${crypto.randomUUID()}`
    : `pos-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export default function CashierPosPage() {
  const searchParams = useSearchParams();
  const devPreviewParam = searchParams.get('devPreview');
  const isDevPreview = useIsolatedSandboxPreview();
  const { showToast } = useSessionAndToast();

  const [products, setProducts] = useState<ProductDTO[]>([]);
  const [activeShift, setActiveShift] = useState<ShiftDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [categoryTab, setCategoryTab] = useState<'Semua' | 'Siap Makan' | 'Frozen'>('Semua');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [paymentMethod, setPaymentMethod] = useState<'tunai' | 'qris' | 'transfer'>('tunai');
  const [cashReceived, setCashReceived] = useState('');
  const [idempotencyKey, setIdempotencyKey] = useState<string>(createIdempotencyKey);
  const [submitting, setSubmitting] = useState(false);

  const [receiptTx, setReceiptTx] = useState<TransactionDTO | null>(null);

  const loadPosData = useCallback(async () => {
    setLoading(true);
    setError(null);

    if (process.env.NODE_ENV === 'development' && isDevPreview) {
      const mod = await import('../../../lib/fixtures/devFixtures');
      setProducts(mod.getDevProductsFixture());
      setActiveShift(mod.getDevShiftFixture());
      setLoading(false);
      return;
    }

    try {
      const [prods, shift] = await Promise.all([
        cashierService.listPosProducts(),
        cashierService.getActiveShift(),
      ]);
      setProducts(prods);
      setActiveShift(shift);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data POS kasir.');
    } finally {
      setLoading(false);
    }
  }, [isDevPreview]);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void loadPosData();
    }, 0);
    return () => window.clearTimeout(id);
  }, [loadPosData]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      const matchSearch = !q || p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q);
      const matchCat =
        categoryTab === 'Semua' ||
        p.categoryName.toLowerCase().includes(categoryTab.toLowerCase());
      return matchSearch && matchCat;
    });
  }, [products, search, categoryTab]);

  const { subtotal, total: totalAmount } = useMemo(
    () =>
      calculateCartTotals(
        cart.map((c) => ({ price: c.product.sellingPrice, quantity: c.quantity })),
        0
      ),
    [cart]
  );

  const totalQty = cart.reduce((sum, item) => sum + item.quantity, 0);
  const parsedCash = Number(cashReceived) || 0;
  const effectivePaid = paymentMethod === 'tunai' ? parsedCash : totalAmount;
  const paymentCheck = calculatePaymentChange(totalAmount, paymentMethod, effectivePaid);
  const changeAmount = paymentCheck.change;
  const isShortfall = !paymentCheck.valid;

  const addToCart = (product: ProductDTO) => {
    if (product.stock <= 0) {
      showToast(`${product.name} sedang habis stok.`, 'warning');
      return;
    }
    const existing = cart.find((c) => c.product.id === product.id);
    if (existing && existing.quantity >= product.stock) {
      showToast(`Maksimal stok tersedia (${product.stock}) tercapai.`, 'warning');
      return;
    }
    setCart((prev) => {
      const found = prev.find((c) => c.product.id === product.id);
      if (found) {
        if (found.quantity >= product.stock) return prev;
        return prev.map((c) =>
          c.product.id === product.id ? { ...c, quantity: c.quantity + 1 } : c
        );
      }
      return [...prev, { product, quantity: 1 }];
    });
  };

  const updateCartQty = (productId: string, delta: number) => {
    const current = cart.find((c) => c.product.id === productId);
    if (current && current.quantity + delta > current.product.stock) {
      showToast(`Stok tersedia hanya ${current.product.stock}.`, 'warning');
      return;
    }
    setCart((prev) =>
      prev
        .map((c) => {
          if (c.product.id !== productId) return c;
          const next = c.quantity + delta;
          if (next <= 0) return null;
          if (next > c.product.stock) return c;
          return { ...c, quantity: next };
        })
        .filter((x): x is CartItem => x !== null)
    );
  };

  const handleCheckout = async () => {
    if (submitting || cart.length === 0) return;

    if (!activeShift) {
      showToast('Buka shift kasir terlebih dahulu sebelum memproses transaksi.', 'warning');
      return;
    }
    if (paymentMethod === 'tunai' && isShortfall) {
      showToast('Nominal uang tunai yang diterima kurang dari total tagihan.', 'error');
      return;
    }
    if (isDevPreview) {
      const occurredAt = new Date();
      const transaction: TransactionDTO = {
        id: `sandbox-tx-${occurredAt.getTime()}`,
        invoiceNumber: `SIM-${occurredAt.toISOString().replace(/\D/g, '').slice(0, 14)}`,
        sessionId: activeShift.id,
        cashierId: activeShift.cashierId,
        cashierName: activeShift.cashierName,
        occurredAt: occurredAt.toISOString(),
        channel: 'POS',
        items: cart.map(({ product, quantity }) => ({
          productId: product.id,
          productName: product.name,
          quantity,
          unitPrice: product.sellingPrice,
          subtotal: product.sellingPrice * quantity,
        })),
        subtotal,
        discount: 0,
        totalAmount,
        paymentMethod,
        amountPaid: effectivePaid,
        changeAmount,
        status: 'completed',
      };

      setProducts((current) =>
        current.map((product) => {
          const item = cart.find((cartItem) => cartItem.product.id === product.id);
          return item ? { ...product, stock: product.stock - item.quantity } : product;
        })
      );
      setCart([]);
      setCashReceived('');
      setIdempotencyKey(createIdempotencyKey());
      setReceiptTx(transaction);
      showToast('Checkout simulasi selesai; transaksi tidak disimpan ke database.', 'info');
      return;
    }

    setSubmitting(true);
    try {
      const tx = await cashierService.checkout({
        sessionId: activeShift.id,
        items: cart.map((c) => ({ productId: c.product.id, quantity: c.quantity })),
        paymentMethod,
        amountPaid: effectivePaid,
        discount: 0,
        idempotencyKey,
      });

      showToast(`Transaksi ${tx.invoiceNumber} berhasil disimpan.`, 'success');
      setCart([]);
      setCashReceived('');
      setIdempotencyKey(createIdempotencyKey());
      setReceiptTx(tx);
      await loadPosData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Gagal memproses transaksi POS.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col gap-5 pb-24 lg:pb-0">
      {/* Header Strip (K01 — Node 249:6500) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight text-[#231821]">
            Kasir / POS
          </h1>
          <p className="text-xs sm:text-sm text-[#6B5A68]">
            Pilih menu ke keranjang, tentukan metode pembayaran, dan selesaikan transaksi.
          </p>
        </div>
        {activeShift ? (
          <Link
            href={
              isDevPreview
                ? `/dev/sandbox?devPreview=${devPreviewParam}&screen=${devPreviewParam === 'owner' ? 'owner-shift' : 'shift'}`
                : '/kasir/shift'
            }
            className="inline-flex items-center gap-2 rounded-full bg-[#E6F4EA] border border-[#156C3B]/20 px-3.5 py-1.5 text-xs font-semibold text-[#156C3B] hover:bg-[#d7ecd9]"
          >
            <span className="w-2 h-2 rounded-full bg-[#156C3B]" aria-hidden="true" />
            Shift Aktif • {new Date(activeShift.openedAt).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}
          </Link>
        ) : (
          <Link
            href={
              isDevPreview
                ? `/dev/sandbox?devPreview=${devPreviewParam}&screen=${devPreviewParam === 'owner' ? 'owner-shift' : 'shift'}`
                : '/kasir/shift'
            }
            className="inline-flex items-center gap-2 rounded-full bg-[#FEF4D6] border border-[#C68A00]/30 px-3.5 py-1.5 text-xs font-semibold text-[#8C5B00]"
          >
            Shift Belum Dibuka — Buka Shift
          </Link>
        )}
      </div>

      {!loading && !activeShift && !error && (
        <PartialDataBanner
          title="Shift Kasir Belum Aktif"
          description="Buka shift di halaman Shift Saya agar transaksi POS dapat diproses."
        />
      )}

      {error && !loading ? (
        <ErrorState title="Gagal Memuat Kasir POS" description={error} onRetry={loadPosData} />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Product Grid */}
          <div className="lg:col-span-7 xl:col-span-8 flex flex-col gap-4">
            <Card variant="elevated" padding="sm" className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex-1">
                <Input
                  aria-label="Cari produk cepat"
                  placeholder="Cari produk cepat..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  leftIcon={<IconSearch size={17} />}
                />
              </div>
              <Tabs
                ariaLabel="Kategori produk kasir"
                activeId={categoryTab}
                onChange={(id) => setCategoryTab(id as typeof categoryTab)}
                items={[
                  { id: 'Semua', label: 'Semua' },
                  { id: 'Siap Makan', label: 'Siap Makan' },
                  { id: 'Frozen', label: 'Frozen' },
                ]}
              />
            </Card>

            {loading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                <ProductCardSkeleton />
                <ProductCardSkeleton />
                <ProductCardSkeleton />
              </div>
            ) : filteredProducts.length === 0 ? (
              <EmptyState
                title="Produk Tidak Ditemukan"
                description="Coba kata kunci pencarian lain atau pilih tab Semua."
              />
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                {filteredProducts.map((product) => {
                  const inCart = cart.find((c) => c.product.id === product.id)?.quantity ?? 0;
                  const out = product.stock <= 0;
                  return (
                    <button
                      key={product.id}
                      type="button"
                      disabled={out}
                      onClick={() => addToCart(product)}
                      className={`cc-focus-ring text-left rounded-[22px] bg-[#FEFEFE] border p-3.5 transition-all duration-150 flex flex-col gap-3 cursor-pointer ${
                        inCart > 0
                          ? 'border-[#572154] ring-2 ring-[#572154]/15 shadow-[0_8px_22px_rgba(87,33,84,0.12)]'
                          : 'border-[#EAD7E8] hover:border-[#A04D9B] hover:shadow-[0_6px_18px_rgba(87,33,84,0.08)]'
                      } disabled:opacity-55 disabled:cursor-not-allowed`}
                    >
                      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-[16px] bg-[#F6ECF5]">
                        <Image
                          src={product.imageUrl || '/images/cireng-rujak-original.jpg'}
                          alt={product.name}
                          fill
                          sizes="(max-width: 768px) 100vw, 260px"
                          className="object-cover"
                        />
                        {inCart > 0 && (
                          <span className="absolute top-2.5 right-2.5 min-w-[28px] h-7 px-2 rounded-full bg-[#FAEA10] text-[#241022] text-xs font-extrabold flex items-center justify-center shadow">
                            {inCart}x
                          </span>
                        )}
                      </div>
                      <div className="flex flex-col gap-1">
                        <span
                          className={`text-[11px] font-semibold ${
                            out
                              ? 'text-[#BA1A1A]'
                              : product.stock <= product.minStock
                              ? 'text-[#C68A00]'
                              : 'text-[#156C3B]'
                          }`}
                        >
                          {out
                            ? 'Stok Habis'
                            : product.stock <= product.minStock
                            ? `Menipis • Stok ${formatNumber(product.stock)}`
                            : `Stok: ${formatNumber(product.stock)} ${product.unit}`}
                        </span>
                        <h2 className="text-sm font-bold text-[#231821] line-clamp-1">
                          {product.name}
                        </h2>
                        <p className="text-base font-extrabold text-[#572154] tabular-nums">
                          {formatCurrency(product.sellingPrice)}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right: Sticky Current Order Panel */}
          <Card
            id="pos-cart-panel"
            variant="elevated"
            padding="lg"
            className="lg:col-span-5 xl:col-span-4 lg:sticky lg:top-6 flex flex-col gap-5"
          >
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#EAD7E8]">
              <h2 className="text-lg font-bold text-[#231821]">Pesanan Saat Ini</h2>
              {cart.length > 0 && (
                <button
                  type="button"
                  onClick={() => setCart([])}
                  className="text-xs font-semibold text-[#BA1A1A] hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <IconTrash size={13} />
                  Kosongkan
                </button>
              )}
            </div>

            {cart.length === 0 ? (
              <div className="py-8 text-center text-sm text-[#6B5A68]">
                Klik kartu produk di sebelah kiri untuk menambahkan pesanan ke keranjang.
              </div>
            ) : (
              <div className="flex flex-col gap-2.5 max-h-[280px] overflow-y-auto pr-1">
                {cart.map((item) => (
                  <div
                    key={item.product.id}
                    className="flex items-center justify-between gap-3 rounded-[16px] bg-[#FAF5FA] border border-[#EAD7E8] px-3.5 py-2.5"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#231821] truncate">
                        {item.product.name}
                      </p>
                      <p className="text-xs text-[#6B5A68] tabular-nums">
                        {formatCurrency(item.product.sellingPrice)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => updateCartQty(item.product.id, -1)}
                        aria-label={`Kurangi ${item.product.name}`}
                        className="w-8 h-8 rounded-full bg-[#FEFEFE] border border-[#DFC8DD] flex items-center justify-center text-[#572154] hover:bg-[#F6ECF5] cursor-pointer"
                      >
                        <IconMinus size={14} />
                      </button>
                      <span className="w-5 text-center text-sm font-bold tabular-nums">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateCartQty(item.product.id, 1)}
                        aria-label={`Tambah ${item.product.name}`}
                        className="w-8 h-8 rounded-full bg-[#FEFEFE] border border-[#DFC8DD] flex items-center justify-center text-[#572154] hover:bg-[#F6ECF5] cursor-pointer"
                      >
                        <IconPlus size={14} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Payment Method Pills */}
            <div className="flex flex-col gap-2">
              <p className="text-xs font-semibold text-[#6B5A68]">
                Metode Pembayaran (Pencatatan Kasir)
              </p>
              <div className="grid grid-cols-3 gap-2">
                {(['tunai', 'qris', 'transfer'] as const).map((method) => {
                  const active = paymentMethod === method;
                  return (
                    <button
                      key={method}
                      type="button"
                      onClick={() => setPaymentMethod(method)}
                      className={`min-h-[40px] rounded-full text-xs font-semibold uppercase tracking-wide transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#572154] text-[#FEFEFE] shadow-sm'
                          : 'bg-[#FAF5FA] text-[#6B5A68] border border-[#EAD7E8] hover:text-[#572154]'
                      }`}
                    >
                      {method}
                    </button>
                  );
                })}
              </div>
            </div>

            {paymentMethod === 'tunai' && totalAmount > 0 && (
              <div className="flex flex-col gap-2">
                <Input
                  label="Uang Tunai Diterima (Rp)"
                  type="number"
                  min={0}
                  value={cashReceived}
                  onChange={(e) => setCashReceived(e.target.value)}
                  placeholder={`Minimal ${totalAmount}`}
                />
                <div className="flex flex-wrap gap-1.5">
                  {[totalAmount, 50000, 100000].map((presetAmt) => (
                    <button
                      key={presetAmt}
                      type="button"
                      onClick={() => setCashReceived(String(presetAmt))}
                      className="px-2.5 py-1 rounded-full bg-[#FAF5FA] border border-[#DFC8DD] text-[11px] font-semibold text-[#572154] hover:bg-[#F6ECF5] cursor-pointer tabular-nums"
                    >
                      {presetAmt === totalAmount ? 'Uang Pas' : formatCurrency(presetAmt)}
                    </button>
                  ))}
                </div>
                {parsedCash > 0 && (
                  <p className={`text-xs font-semibold tabular-nums ${isShortfall ? 'text-[#BA1A1A]' : 'text-[#156C3B]'}`}>
                    {isShortfall
                      ? `Kurang ${formatCurrency(totalAmount - parsedCash)}`
                      : `Kembalian: ${formatCurrency(changeAmount)}`}
                  </p>
                )}
              </div>
            )}

            <div className="pt-3 border-t border-[#EAD7E8] flex flex-col gap-2 tabular-nums">
              <div className="flex justify-between text-xs text-[#6B5A68]">
                <span>Subtotal ({totalQty} item)</span>
                <span>{formatCurrency(subtotal)}</span>
              </div>
              <div className="flex justify-between items-baseline">
                <span className="text-base font-bold text-[#231821]">Total</span>
                <span className="text-xl font-extrabold text-[#572154]">
                  {formatCurrency(totalAmount)}
                </span>
              </div>
            </div>

            <Button
              variant="primary"
              size="lg"
              className="w-full"
              disabled={cart.length === 0 || !activeShift}
              loading={submitting}
              loadingText="Memproses..."
              onClick={handleCheckout}
            >
              Bayar • {formatCurrency(totalAmount)}
            </Button>
          </Card>
        </div>
      )}

      {/* Mobile Sticky Cart Summary */}
      {totalQty > 0 && (
        <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-[#FEFEFE]/95 backdrop-blur-md border-t border-[#EAD7E8] px-4 py-3 flex items-center justify-between gap-3 shadow-lg">
          <div>
            <p className="text-xs text-[#6B5A68]">{totalQty} item dipilih</p>
            <p className="text-base font-extrabold text-[#572154] tabular-nums">
              {formatCurrency(totalAmount)}
            </p>
          </div>
          <Button
            variant="primary"
            size="md"
            onClick={() =>
              document.getElementById('pos-cart-panel')?.scrollIntoView({ behavior: 'smooth' })
            }
          >
            Lihat Pesanan
          </Button>
        </div>
      )}

      {/* Receipt Modal */}
      <Dialog
        open={Boolean(receiptTx)}
        onClose={() => setReceiptTx(null)}
        title="Struk Transaksi POS"
        size="sm"
      >
        {receiptTx && (
          <div className="flex flex-col gap-4 print-report-content">
            <div className="flex items-center gap-2 text-[#156C3B] font-semibold text-sm">
              <IconCheckCircle size={18} />
              Pembayaran Tercatat
            </div>
            <div className="rounded-[16px] bg-[#FAF5FA] border border-[#EAD7E8] p-4 text-xs flex flex-col gap-2 font-mono">
              <div className="text-center border-b border-dashed border-[#DFC8DD] pb-2">
                <p className="font-bold text-sm text-[#231821]">CIRENG CANGKELING</p>
                <p className="text-[#6B5A68]">{receiptTx.invoiceNumber}</p>
                <p className="text-[#6B5A68]">{formatDateTime(receiptTx.occurredAt)}</p>
              </div>
              {receiptTx.items.map((item) => (
                <div key={item.productId} className="flex justify-between">
                  <span>
                    {item.productName} ({item.quantity}x)
                  </span>
                  <span>{formatCurrency(item.subtotal)}</span>
                </div>
              ))}
              <div className="border-t border-dashed border-[#DFC8DD] pt-2 flex flex-col gap-1">
                <div className="flex justify-between font-bold text-[#231821]">
                  <span>TOTAL ({receiptTx.paymentMethod.toUpperCase()})</span>
                  <span>{formatCurrency(receiptTx.totalAmount)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Bayar</span>
                  <span>{formatCurrency(receiptTx.amountPaid)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Kembali</span>
                  <span>{formatCurrency(receiptTx.changeAmount)}</span>
                </div>
              </div>
            </div>
            <div className="report-print-hide flex justify-end gap-2">
              <Button variant="outline" onClick={() => printThermalReceipt(receiptTx)} leftIcon={<IconPrint size={15} />}>
                Cetak Struk Termal
              </Button>
              <Button variant="primary" onClick={() => setReceiptTx(null)}>
                Selesai
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
}
