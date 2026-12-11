export type SupportedMarketplacePlatform = 'gofood' | 'grabfood' | 'shopeefood' | 'shopee';

export interface MarketplaceOrderRecord {
  platformOrderId: string;
  orderDate: string;
  grossAmount: number;
  discountAmount: number;
  platformFee: number;
  refundAmount: number;
  netAmount: number;
  customerName?: string;
  productName?: string;
  quantity?: number;
  unitPrice?: number;
}

export interface MarketplaceParseError {
  rowNumber: number;
  rawLine: string;
  reason: string;
}

export interface MarketplaceColumnMapping {
  orderId?: string;
  orderDate?: string;
  grossAmount?: string;
  discountAmount?: string;
  platformFee?: string;
  netAmount?: string;
  refundAmount?: string;
  status?: string;
  productName?: string;
  quantity?: string;
  customerName?: string;
}

export interface MarketplaceParseResult {
  records: MarketplaceOrderRecord[];
  errors: MarketplaceParseError[];
  detectedHeaders: string[];
  headerRowNumber: number;
  mapping: MarketplaceColumnMapping;
}

const MONTH_MAP: Record<string, number> = {
  jan: 1,
  januari: 1,
  january: 1,
  feb: 2,
  februari: 2,
  february: 2,
  mar: 3,
  maret: 3,
  march: 3,
  apr: 4,
  april: 4,
  mei: 5,
  may: 5,
  jun: 6,
  juni: 6,
  june: 6,
  jul: 7,
  juli: 7,
  july: 7,
  agu: 8,
  ags: 8,
  agust: 8,
  agustus: 8,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  okt: 10,
  oktober: 10,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  des: 12,
  desember: 12,
  dec: 12,
  december: 12,
};

export function splitCsvLine(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === delimiter && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  result.push(current.trim());
  return result;
}

function countOutsideQuotes(line: string, delimiter: string): number {
  let count = 0;
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      count++;
    }
  }
  return count;
}

export function detectDelimiter(sampleLines: string[]): string {
  const candidates = [',', ';', '\t', '|'];
  let bestDelim = ',';
  let bestScore = -1;

  for (const delim of candidates) {
    const counts = sampleLines
      .slice(0, 15)
      .map((l) => countOutsideQuotes(l, delim))
      .filter((c) => c > 0);
    if (counts.length === 0) continue;
    // Prefer delimiter that appears consistently across multiple rows
    const maxCols = Math.max(...counts);
    const score = counts.length * 10 + maxCols;
    if (score > bestScore) {
      bestScore = score;
      bestDelim = delim;
    }
  }
  return bestDelim;
}

export function parseMarketplaceMoney(raw: unknown): number {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? Math.round(raw) : NaN;
  }
  if (raw === null || raw === undefined) return NaN;
  let cleaned = String(raw).trim();
  if (!cleaned || cleaned === '-' || cleaned === '—' || /^n\/?a$/i.test(cleaned)) {
    return NaN;
  }

  let negative = false;
  if (/^\(.*\)$/.test(cleaned)) {
    negative = true;
    cleaned = cleaned.slice(1, -1).trim();
  }
  if (cleaned.startsWith('-')) {
    negative = true;
    cleaned = cleaned.slice(1).trim();
  } else if (cleaned.startsWith('+')) {
    cleaned = cleaned.slice(1).trim();
  }

  cleaned = cleaned.replace(/rp\.?|idr/gi, '').replace(/\s+/g, '');
  if (!cleaned) return NaN;
  if (cleaned.startsWith('-')) {
    negative = true;
    cleaned = cleaned.slice(1);
  }

  let parsed = NaN;
  // Indonesian thousands with optional decimal comma: 25.000 or 1.250.000,50
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(cleaned)) {
    parsed = Number(cleaned.replace(/\./g, '').replace(',', '.'));
  } else if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(cleaned)) {
    // US/marketplace thousands comma: 25,000 or 1,250,000.50
    parsed = Number(cleaned.replace(/,/g, ''));
  } else {
    parsed = Number(cleaned.replace(',', '.'));
  }

  if (!Number.isFinite(parsed)) return NaN;
  const rounded = Math.round(parsed);
  return negative ? -rounded : rounded;
}

function makeJakartaIso(
  year: number,
  month: number,
  day: number,
  hour = 12,
  minute = 0,
  second = 0
): string | null {
  if (
    year < 2000 ||
    year > 2100 ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31 ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59 ||
    second < 0 ||
    second > 59
  ) {
    return null;
  }
  const probe = new Date(Date.UTC(year, month - 1, day, hour, minute, second));
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() !== month - 1 ||
    probe.getUTCDate() !== day
  ) {
    return null;
  }
  // Convert Jakarta local time (+07:00) into canonical UTC ISO
  const utcMs = Date.UTC(year, month - 1, day, hour - 7, minute, second);
  return new Date(utcMs).toISOString();
}

export function parseMarketplaceDate(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null;

  const trimmed = typeof raw === 'number' ? '' : String(raw).trim();
  const serialNum =
    typeof raw === 'number'
      ? raw
      : /^\d{5}(?:\.\d+)?$/.test(trimmed)
      ? Number(trimmed)
      : NaN;

  if (Number.isFinite(serialNum) && serialNum > 36526 && serialNum < 73050) {
    const wholeDays = Math.floor(serialNum);
    const fracDay = serialNum - wholeDays;
    const excelEpochUtc = Date.UTC(1899, 11, 30);
    const dayUtc = new Date(excelEpochUtc + wholeDays * 86400000);
    const totalSeconds = Math.round(fracDay * 86400);
    const hour = Math.floor(totalSeconds / 3600) % 24;
    const minute = Math.floor((totalSeconds % 3600) / 60);
    const second = totalSeconds % 60;
    return makeJakartaIso(
      dayUtc.getUTCFullYear(),
      dayUtc.getUTCMonth() + 1,
      dayUtc.getUTCDate(),
      hour,
      minute,
      second
    );
  }

  if (typeof raw === 'number') return null;
  if (!trimmed) return null;

  // Reject pure time or non-date words immediately
  if (!/\d{2,4}/.test(trimmed)) return null;

  // 1) Strict ISO timestamp with timezone (e.g. 2026-12-04T14:30:00Z or +07:00)
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(trimmed)) {
    const parsed = new Date(trimmed);
    return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
  }

  // 2) YYYY-MM-DD or YYYY/MM/DD with optional HH:mm[:ss]
  const ymd = trimmed.match(
    /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/
  );
  if (ymd) {
    return makeJakartaIso(
      Number(ymd[1]),
      Number(ymd[2]),
      Number(ymd[3]),
      ymd[4] ? Number(ymd[4]) : 12,
      ymd[5] ? Number(ymd[5]) : 0,
      ymd[6] ? Number(ymd[6]) : 0
    );
  }

  // 3) Indonesian / marketplace DMY: DD-MM-YYYY or DD/MM/YYYY with optional HH:mm[:ss]
  const dmy = trimmed.match(
    /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})(?:[,\sT]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/
  );
  if (dmy) {
    const p1 = Number(dmy[1]);
    const p2 = Number(dmy[2]);
    // Standard Indonesia / ShopeeFood / GrabFood export uses DD-MM-YYYY or DD/MM/YYYY
    const day = p2 <= 12 ? p1 : p2;
    const month = p2 <= 12 ? p2 : p1;
    return makeJakartaIso(
      Number(dmy[3]),
      month,
      day,
      dmy[4] ? Number(dmy[4]) : 12,
      dmy[5] ? Number(dmy[5]) : 0,
      dmy[6] ? Number(dmy[6]) : 0
    );
  }

  // 4) Named month formats: "04 Dec 2026 14:30" or "04 Des 2026, 14:30:00"
  const named = trimmed.match(
    /^(\d{1,2})[\s-]+([A-Za-z]+)[\s-]+(\d{4})(?:[,\s]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/
  );
  if (named) {
    const month = MONTH_MAP[named[2].toLowerCase()];
    if (month) {
      return makeJakartaIso(
        Number(named[3]),
        month,
        Number(named[1]),
        named[4] ? Number(named[4]) : 12,
        named[5] ? Number(named[5]) : 0,
        named[6] ? Number(named[6]) : 0
      );
    }
  }

  return null;
}

function normalizeHeader(value: unknown): string {
  return String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function matchHeaderScore(normHeaders: string[]): number {
  let score = 0;
  const hasOrderId = normHeaders.some((h) =>
    /^(order_?id|order sn|transaction id|no\.?\s*pesanan|id pesanan|order no|order number|kode pesanan)$/.test(
      h
    ) ||
    ((h.includes('order id') ||
      h.includes('order_id') ||
      h.includes('order sn') ||
      h.includes('no. pesanan') ||
      h.includes('no pesanan') ||
      h.includes('id pesanan') ||
      h.includes('id transaksi') ||
      h.includes('transaction id')) &&
      !h.includes('type') &&
      !h.includes('status'))
  );
  const hasDate = normHeaders.some(
    (h) =>
      !h.includes('type') &&
      !h.includes('tipe') &&
      (h.includes('complete time') ||
        h.includes('order time') ||
        h.includes('creation time') ||
        h.includes('transaction date') ||
        h.includes('tanggal') ||
        h.includes('waktu') ||
        h.includes('date') ||
        h.includes('created') ||
        h === 'tgl' ||
        h === 'time')
  );
  const hasAmount = normHeaders.some(
    (h) =>
      h.includes('gross') ||
      h.includes('total') ||
      h.includes('amount') ||
      h.includes('net income') ||
      h.includes('penghasilan') ||
      h.includes('pendapatan') ||
      h.includes('omzet') ||
      h.includes('subtotal') ||
      h.includes('harga') ||
      h.includes('settlement')
  );
  const hasOrderTypeOrFee = normHeaders.some(
    (h) =>
      h.includes('order type') ||
      h.includes('commission') ||
      h.includes('komisi') ||
      h.includes('service fee') ||
      h.includes('biaya layanan') ||
      h.includes('diskon') ||
      h.includes('discount')
  );

  if (hasOrderId) score += 3;
  if (hasDate) score += 3;
  if (hasAmount) score += 2;
  if (hasOrderTypeOrFee) score += 1;
  return score;
}

function findHeaderRowIndex(rows: string[][]): number {
  const limit = Math.min(rows.length, 25);
  let bestIdx = 0;
  let bestScore = -1;

  for (let i = 0; i < limit; i++) {
    const nonEmpty = rows[i].filter((c) => c.trim().length > 0);
    if (nonEmpty.length < 3) continue;
    const norm = rows[i].map(normalizeHeader);
    const score = matchHeaderScore(norm);
    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }
  return bestIdx;
}

function findColumnIndex(
  headers: string[],
  keywords: string[],
  excludeKeywords: string[] = [],
  overrideHeader?: string
): number {
  if (overrideHeader) {
    const target = normalizeHeader(overrideHeader);
    const overrideIdx = headers.findIndex((h) => h === target);
    if (overrideIdx >= 0) return overrideIdx;
  }

  for (const kw of keywords) {
    const idx = headers.findIndex(
      (h) => h.includes(kw) && !excludeKeywords.some((ex) => h.includes(ex))
    );
    if (idx >= 0) return idx;
  }
  return -1;
}

export function parseTabularMarketplaceRows(
  rawRows: string[][],
  platform: SupportedMarketplacePlatform,
  customMapping?: MarketplaceColumnMapping
): MarketplaceParseResult {
  if (!platform) {
    return {
      records: [],
      errors: [{ rowNumber: 1, rawLine: '', reason: 'Platform marketplace tidak valid.' }],
      detectedHeaders: [],
      headerRowNumber: 1,
      mapping: {},
    };
  }

  const nonEmptyRows = rawRows.filter((cols) => cols.some((c) => c.trim().length > 0));
  if (nonEmptyRows.length === 0) {
    return {
      records: [],
      errors: [{ rowNumber: 1, rawLine: '', reason: 'File kosong dan tidak memiliki baris data.' }],
      detectedHeaders: [],
      headerRowNumber: 1,
      mapping: {},
    };
  }

  const headerIdx = findHeaderRowIndex(nonEmptyRows);
  const rawHeaders = nonEmptyRows[headerIdx].map((h) => h.trim());
  const normHeaders = rawHeaders.map(normalizeHeader);

  if (nonEmptyRows.length - headerIdx <= 1) {
    return {
      records: [],
      errors: [
        {
          rowNumber: headerIdx + 1,
          rawLine: rawHeaders.join(', '),
          reason: 'File hanya berisi header tanpa baris transaksi.',
        },
      ],
      detectedHeaders: rawHeaders,
      headerRowNumber: headerIdx + 1,
      mapping: {},
    };
  }

  const orderIdIdx = findColumnIndex(
    normHeaders,
    [
      'order_id',
      'order id',
      'order sn',
      'no. pesanan',
      'no pesanan',
      'id pesanan',
      'transaction id',
      'id transaksi',
      'order no',
      'order number',
      'kode pesanan',
      'pesanan',
    ],
    ['type', 'tipe', 'status', 'date', 'time', 'tanggal', 'amount', 'total'],
    customMapping?.orderId
  );

  const dateIdx = findColumnIndex(
    normHeaders,
    [
      'order complete time',
      'complete time',
      'completion time',
      'waktu selesai',
      'order creation time',
      'order time',
      'waktu pesanan',
      'transaction date',
      'transaction time',
      'tanggal pesanan',
      'tanggal transaksi',
      'created time',
      'paid time',
      'date',
      'tanggal',
      'waktu',
      'created',
      'tgl',
      'time',
    ],
    ['type', 'tipe', 'status', 'settlement', 'payout'],
    customMapping?.orderDate
  );

  const grossIdx = findColumnIndex(
    normHeaders,
    [
      'order amount',
      'food price',
      'gross sales',
      'gross amount',
      'total penjualan',
      'total pesanan',
      'subtotal',
      'omzet',
      'harga jual',
      'total harga',
      'nilai transaksi',
      'gross',
      'total',
      'amount',
      'harga',
    ],
    ['fee', 'komisi', 'commission', 'discount', 'diskon', 'net', 'bersih', 'penghasilan', 'settlement', 'payout', 'refund', 'qty', 'quantity'],
    customMapping?.grossAmount
  );

  const discountIdx = findColumnIndex(
    normHeaders,
    ['merchant discount', 'seller discount', 'discount', 'diskon', 'promo', 'voucher', 'subsidi', 'potongan penjual'],
    ['net'],
    customMapping?.discountAmount
  );

  const feeIdx = findColumnIndex(
    normHeaders,
    ['commission fee', 'service fee', 'platform fee', 'admin fee', 'biaya layanan', 'biaya admin', 'biaya aplikasi', 'komisi', 'commission', 'fee', 'potongan platform', 'potongan'],
    ['discount', 'diskon', 'refund'],
    customMapping?.platformFee
  );

  const netIdx = findColumnIndex(
    normHeaders,
    [
      'merchant net income',
      'net income',
      'net sales',
      'net amount',
      'settlement amount',
      'total penghasilan',
      'penghasilan bersih',
      'pendapatan bersih',
      'dana dilepaskan',
      'payout',
      'net',
    ],
    ['discount', 'fee'],
    customMapping?.netAmount
  );

  const refundIdx = findColumnIndex(
    normHeaders,
    ['refund amount', 'refund', 'pengembalian'],
    [],
    customMapping?.refundAmount
  );

  const statusIdx = findColumnIndex(
    normHeaders,
    ['order status', 'status pesanan', 'status'],
    ['settlement status', 'payment status'],
    customMapping?.status
  );

  const productIdx = findColumnIndex(
    normHeaders,
    ['product name', 'item name', 'nama produk', 'product', 'produk', 'menu', 'item'],
    ['id', 'sku'],
    customMapping?.productName
  );

  const qtyIdx = findColumnIndex(
    normHeaders,
    ['qty', 'quantity', 'jumlah'],
    ['amount', 'total', 'harga'],
    customMapping?.quantity
  );

  const customerIdx = findColumnIndex(
    normHeaders,
    ['customer name', 'nama pembeli', 'nama pelanggan', 'customer', 'pelanggan', 'pembeli'],
    ['id'],
    customMapping?.customerName
  );

  const resolvedMapping: MarketplaceColumnMapping = {
    orderId: orderIdIdx >= 0 ? rawHeaders[orderIdIdx] : undefined,
    orderDate: dateIdx >= 0 ? rawHeaders[dateIdx] : undefined,
    grossAmount: grossIdx >= 0 ? rawHeaders[grossIdx] : undefined,
    discountAmount: discountIdx >= 0 ? rawHeaders[discountIdx] : undefined,
    platformFee: feeIdx >= 0 ? rawHeaders[feeIdx] : undefined,
    netAmount: netIdx >= 0 ? rawHeaders[netIdx] : undefined,
    refundAmount: refundIdx >= 0 ? rawHeaders[refundIdx] : undefined,
    status: statusIdx >= 0 ? rawHeaders[statusIdx] : undefined,
    productName: productIdx >= 0 ? rawHeaders[productIdx] : undefined,
    quantity: qtyIdx >= 0 ? rawHeaders[qtyIdx] : undefined,
    customerName: customerIdx >= 0 ? rawHeaders[customerIdx] : undefined,
  };

  if (orderIdIdx < 0 || dateIdx < 0 || (grossIdx < 0 && netIdx < 0)) {
    const missingCols: string[] = [];
    if (orderIdIdx < 0) missingCols.push('ID Pesanan');
    if (dateIdx < 0) missingCols.push('Tanggal/Waktu Pesanan');
    if (grossIdx < 0 && netIdx < 0) missingCols.push('Nilai Transaksi / Pendapatan');
    return {
      records: [],
      errors: [
        {
          rowNumber: headerIdx + 1,
          rawLine: rawHeaders.join(', '),
          reason: `Kolom wajib (${missingCols.join(', ')}) tidak terdeteksi di header laporan. Sesuaikan pemetaan kolom.`,
        },
      ],
      detectedHeaders: rawHeaders,
      headerRowNumber: headerIdx + 1,
      mapping: resolvedMapping,
    };
  }

  const records: MarketplaceOrderRecord[] = [];
  const errors: MarketplaceParseError[] = [];

  for (let i = headerIdx + 1; i < nonEmptyRows.length; i++) {
    const cols = nonEmptyRows[i];
    const rawLine = cols.join(', ');

    if (cols.length < 3) {
      errors.push({
        rowNumber: i + 1,
        rawLine,
        reason: 'Jumlah kolom tidak mencukupi (minimal Order ID, Tanggal, dan Total Nilai).',
      });
      continue;
    }

    const orderId = (cols[orderIdIdx] ?? '').trim();
    const rawDate = (cols[dateIdx] ?? '').trim();

    // Ignore summary footer rows such as "Total" with no date
    if (/^(total|grand\s*total|subtotal|ringkasan)$/i.test(orderId) && !rawDate) {
      continue;
    }

    if (!orderId) {
      errors.push({
        rowNumber: i + 1,
        rawLine,
        reason: 'ID Pesanan kosong.',
      });
      continue;
    }

    if (statusIdx >= 0) {
      const statusText = (cols[statusIdx] ?? '').trim().toLowerCase();
      if (/^(cancel|cancelled|canceled|dibatalkan|batal|void|failed|gagal)$/i.test(statusText)) {
        errors.push({
          rowNumber: i + 1,
          rawLine,
          reason: `Pesanan ${orderId} berstatus "${cols[statusIdx].trim()}" dan tidak dihitung sebagai omzet.`,
        });
        continue;
      }
    }

    const isoDate = parseMarketplaceDate(rawDate);
    if (!rawDate || !isoDate) {
      errors.push({
        rowNumber: i + 1,
        rawLine,
        reason: `Format tanggal tidak valid: "${rawDate || ''}"`,
      });
      continue;
    }

    const rawGross = grossIdx >= 0 ? parseMarketplaceMoney(cols[grossIdx]) : NaN;
    const rawNetExplicit = netIdx >= 0 ? parseMarketplaceMoney(cols[netIdx]) : NaN;

    const rawDiscount = discountIdx >= 0 ? parseMarketplaceMoney(cols[discountIdx]) : 0;
    const discount = Number.isNaN(rawDiscount) ? 0 : Math.abs(rawDiscount);

    const rawFee = feeIdx >= 0 ? parseMarketplaceMoney(cols[feeIdx]) : 0;
    const fee = Number.isNaN(rawFee) ? 0 : Math.abs(rawFee);

    const rawRefund = refundIdx >= 0 ? parseMarketplaceMoney(cols[refundIdx]) : 0;
    const refund = Number.isNaN(rawRefund) ? 0 : Math.abs(rawRefund);

    let gross = rawGross;
    if (Number.isNaN(gross) && !Number.isNaN(rawNetExplicit) && rawNetExplicit >= 0) {
      gross = rawNetExplicit + discount + fee + refund;
    }

    if (Number.isNaN(gross) || gross < 0) {
      errors.push({
        rowNumber: i + 1,
        rawLine,
        reason: `Nilai transaksi tidak valid: "${grossIdx >= 0 ? cols[grossIdx] || '' : cols[netIdx] || ''}"`,
      });
      continue;
    }

    const net =
      !Number.isNaN(rawNetExplicit) && rawNetExplicit >= 0
        ? rawNetExplicit
        : Math.max(0, gross - discount - fee - refund);

    const qtyRaw = qtyIdx >= 0 && cols[qtyIdx] ? parseInt(cols[qtyIdx], 10) : 1;
    const quantity = Number.isFinite(qtyRaw) && qtyRaw > 0 ? qtyRaw : 1;
    const productName = productIdx >= 0 ? cols[productIdx]?.trim() || 'Item Marketplace' : 'Item Marketplace';
    const customerName = customerIdx >= 0 ? cols[customerIdx]?.trim() : undefined;

    records.push({
      platformOrderId: orderId,
      orderDate: isoDate,
      grossAmount: gross,
      discountAmount: discount,
      platformFee: fee,
      refundAmount: refund,
      netAmount: net,
      customerName: customerName || 'Pelanggan Marketplace',
      productName,
      quantity,
      unitPrice: Math.round(gross / quantity),
    });
  }

  return {
    records,
    errors,
    detectedHeaders: rawHeaders,
    headerRowNumber: headerIdx + 1,
    mapping: resolvedMapping,
  };
}

export function parseReportCSV(
  csvContent: string,
  platform: SupportedMarketplacePlatform,
  customMapping?: MarketplaceColumnMapping
): MarketplaceParseResult {
  if (!platform) {
    return {
      records: [],
      errors: [{ rowNumber: 1, rawLine: '', reason: 'Platform marketplace tidak valid.' }],
      detectedHeaders: [],
      headerRowNumber: 1,
      mapping: {},
    };
  }

  const cleanText = csvContent.replace(/^\uFEFF/, '');
  const lines = cleanText.split(/\r?\n/).filter((line) => line.trim().length > 0);

  if (lines.length === 0) {
    return {
      records: [],
      errors: [{ rowNumber: 1, rawLine: '', reason: 'File kosong dan tidak memiliki baris data.' }],
      detectedHeaders: [],
      headerRowNumber: 1,
      mapping: {},
    };
  }

  const delimiter = detectDelimiter(lines);
  const rows = lines.map((line) => splitCsvLine(line, delimiter));
  return parseTabularMarketplaceRows(rows, platform, customMapping);
}
