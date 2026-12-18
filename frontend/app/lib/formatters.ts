/**
 * Format helpers for Cireng Cangkeling v2.4
 * - Rupiah formatting distinguishes null/undefined from 0 (SRS Section 4 & 5)
 * - Dates formatted in Asia/Jakarta timezone
 */

const idrFormatter = new Intl.NumberFormat('id-ID', {
  maximumFractionDigits: 0,
});

const dateFormatter = new Intl.DateTimeFormat('id-ID', {
  timeZone: 'Asia/Jakarta',
  day: '2-digit',
  month: 'short',
  year: 'numeric',
});

const dateTimeFormatter = new Intl.DateTimeFormat('id-ID', {
  timeZone: 'Asia/Jakarta',
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

export function formatIDR(
  value: number | null | undefined,
  missingLabel = 'Belum tersedia'
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return missingLabel;
  }
  const rounded = Math.round(value);
  if (rounded < 0) {
    return `-Rp ${idrFormatter.format(Math.abs(rounded))}`;
  }
  return `Rp ${idrFormatter.format(rounded)}`;
}

export function formatDateID(
  input: string | Date | null | undefined,
  missingLabel = 'Belum tersedia'
): string {
  if (!input) return missingLabel;
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return missingLabel;
  return dateFormatter.format(date);
}

export function formatDateTimeID(
  input: string | Date | null | undefined,
  missingLabel = 'Belum tersedia'
): string {
  if (!input) return missingLabel;
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return missingLabel;
  return `${dateTimeFormatter.format(date)} WIB`;
}

export function formatStockQty(
  qty: number | null | undefined,
  unit: string,
  missingLabel = '—'
): string {
  if (qty === null || qty === undefined || !Number.isFinite(qty)) {
    return missingLabel;
  }
  const formatted = Number.isInteger(qty)
    ? qty.toLocaleString('id-ID')
    : qty.toLocaleString('id-ID', { maximumFractionDigits: 2 });
  return unit ? `${formatted} ${unit}` : formatted;
}

export function formatNumber(
  value: number | null | undefined,
  maxDecimals = 2,
  missingLabel = '—'
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return missingLabel;
  }
  return Number.isInteger(value)
    ? value.toLocaleString('id-ID')
    : value.toLocaleString('id-ID', { maximumFractionDigits: maxDecimals });
}

export const formatCurrency = formatIDR;
export const formatDateTime = formatDateTimeID;

const MOVEMENT_TYPE_LABELS: Record<string, string> = {
  purchase: 'Penerimaan Stok',
  purchase_in: 'Penerimaan Stok',
  production_in: 'Hasil Produksi',
  production_out: 'Pemakaian Bahan Baku',
  sale: 'Penjualan POS',
  sales: 'Penjualan POS',
  pos_sale_out: 'Penjualan POS',
  adjustment: 'Penyesuaian Stok',
  stock_adjustment: 'Penyesuaian Stok',
};

const MOVEMENT_SOURCE_LABELS: Record<string, string> = {
  purchase: 'Pembelian Stok',
  production: 'Batch Produksi',
  stock_adjustment: 'Penyesuaian Stok',
  sales_transaction: 'Transaksi POS',
  adjustment: 'Penyesuaian Stok',
  manual: 'Input Manual',
};

const EXPENSE_CATEGORY_LABELS: Record<string, string> = {
  bahan_baku: 'Bahan Baku',
  operasional: 'Operasional',
  utilitas: 'Utilitas',
  gaji: 'Gaji Staf',
  lainnya: 'Lainnya',
};

export function formatMovementTypeLabel(movementType: string | null | undefined): string {
  if (!movementType) return 'Mutasi Stok';
  const normalized = movementType.trim().toLowerCase();
  return MOVEMENT_TYPE_LABELS[normalized] ?? movementType.replaceAll('_', ' ');
}

export function formatMovementSourceLabel(source: string | null | undefined): string {
  if (!source) return 'Sistem';
  const normalized = source.trim().toLowerCase();
  return MOVEMENT_SOURCE_LABELS[normalized] ?? formatMovementTypeLabel(normalized);
}

export function formatExpenseCategoryLabel(category: string | null | undefined): string {
  if (!category) return 'Operasional';
  const normalized = category.trim().toLowerCase();
  return EXPENSE_CATEGORY_LABELS[normalized] ?? category.replaceAll('_', ' ');
}

const jakartaIsoDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Jakarta',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function getJakartaDateString(date: Date = new Date()): string {
  return jakartaIsoDateFormatter.format(date);
}

export function getJakartaDateRange(preset: 'today' | '7d' | 'month'): {
  preset: 'today' | '7d' | 'month';
  startDate: string;
  endDate: string;
} {
  const endDate = getJakartaDateString();
  if (preset === 'today') {
    return { preset, startDate: endDate, endDate };
  }
  if (preset === 'month') {
    return { preset, startDate: `${endDate.slice(0, 8)}01`, endDate };
  }
  const [y, m, d] = endDate.split('-').map(Number);
  const start = new Date(Date.UTC(y, m - 1, d - 6));
  return { preset, startDate: start.toISOString().slice(0, 10), endDate };
}

export function createIdempotencyKey(prefix: string): string {
  return typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? `${prefix}-${crypto.randomUUID()}`
    : `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}
