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
