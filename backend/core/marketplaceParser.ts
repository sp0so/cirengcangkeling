export type SupportedMarketplacePlatform = 'gofood' | 'grabfood' | 'shopeefood' | 'shopee';

export interface MarketplaceOrderRecord {
  platform?: SupportedMarketplacePlatform;
  platformOrderId: string;
  orderDate: string;
  deliveredTime?: string | null;
  grossAmount: number;
  discountAmount: number;
  platformFee: number;
  taxAmount?: number;
  refundAmount: number;
  merchantPromotion?: number;
  deliveryDiscount?: number;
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
  deliveredTime?: string;
  grossAmount?: string;
  discountAmount?: string;
  platformFee?: string;
  taxAmount?: string;
  netAmount?: string;
  refundAmount?: string;
  status?: string;
  productName?: string;
  quantity?: string;
  customerName?: string;
}

export interface PlatformDetectionResult {
  platform: SupportedMarketplacePlatform | null;
  confidence: 'high' | 'medium' | 'low';
  reasons: string[];
}

export interface MarketplaceParseResult {
  records: MarketplaceOrderRecord[];
  errors: MarketplaceParseError[];
  detectedHeaders: string[];
  headerRowNumber: number;
  mapping: MarketplaceColumnMapping;
  detectedPlatform?: PlatformDetectionResult;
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

export function validateFileSignature(
  ext: string,
  bytes: Uint8Array
): { valid: boolean; reason?: string } {
  if (bytes.length === 0) {
    return { valid: false, reason: 'File kosong dan tidak memiliki konten.' };
  }

  const startsWithAscii = (prefix: string) => {
    if (bytes.length < prefix.length) return false;
    for (let i = 0; i < prefix.length; i++) {
      if (bytes[i] !== prefix.charCodeAt(i)) return false;
    }
    return true;
  };

  if (ext === 'pdf') {
    const head = new TextDecoder('latin1').decode(bytes.slice(0, 64)).trimStart();
    if (!head.startsWith('%PDF-')) {
      return { valid: false, reason: 'Signature file PDF tidak valid (%PDF- tidak ditemukan).' };
    }
    return { valid: true };
  }

  if (ext === 'xlsx') {
    const isZip = bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b;
    if (!isZip) {
      return { valid: false, reason: 'Signature file XLSX tidak valid (bukan arsip OpenXML ZIP).' };
    }
    return { valid: true };
  }

  if (ext === 'xls') {
    const isOle2 =
      bytes.length >= 8 &&
      bytes[0] === 0xd0 &&
      bytes[1] === 0xcf &&
      bytes[2] === 0x11 &&
      bytes[3] === 0xe0;
    const textHead = new TextDecoder('utf-8', { fatal: false }).decode(bytes.slice(0, 128)).trimStart().toLowerCase();
    const isLegacyTextXls = textHead.startsWith('<html') || textHead.startsWith('<?xml') || textHead.startsWith('<table');
    if (!isOle2 && !isLegacyTextXls) {
      return { valid: false, reason: 'Signature file XLS tidak valid.' };
    }
    return { valid: true };
  }

  if (ext === 'csv') {
    if (startsWithAscii('%PDF-') || (bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04)) {
      return { valid: false, reason: 'Ekstensi file .csv tidak cocok dengan konten biner di dalamnya.' };
    }
    const sample = bytes.slice(0, 4096);
    for (let i = 0; i < sample.length; i++) {
      if (sample[i] === 0x00) {
        return { valid: false, reason: 'File CSV mengandung karakter biner tidak valid.' };
      }
    }
    return { valid: true };
  }

  return { valid: false, reason: `Ekstensi file .${ext} tidak didukung.` };
}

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
  let cleaned = String(raw).replace(/\s+/g, ' ').trim();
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
  // Indonesian thousands with optional decimal comma: 38.000, 9.300, 1.250.000,50
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(cleaned)) {
    parsed = Number(cleaned.replace(/\./g, '').replace(',', '.'));
  } else if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(cleaned)) {
    parsed = Number(cleaned.replace(/,/g, ''));
  } else {
    parsed = Number(cleaned.replace(',', '.'));
  }

  if (!Number.isFinite(parsed)) return NaN;
  const rounded = Math.round(parsed);
  return negative ? -rounded : rounded;
}

export function makeJakartaIso(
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
  const utcMs = Date.UTC(year, month - 1, day, hour - 7, minute, second);
  return new Date(utcMs).toISOString();
}

export function parseTimeHHMM(raw: unknown): { hour: number; minute: number; label: string } | null {
  if (raw === null || raw === undefined) return null;
  const match = String(raw)
    .trim()
    .match(/\b(\d{1,2}):(\d{2})(?::(\d{2}))?\b/);
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return null;
  return {
    hour,
    minute,
    label: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
  };
}

export function extractJakartaDateOnly(raw: unknown): string | null {
  const iso = parseMarketplaceDate(raw);
  if (!iso) return null;
  const jakartaMs = new Date(iso).getTime() + 7 * 3600 * 1000;
  return new Date(jakartaMs).toISOString().slice(0, 10);
}

export function extractDocumentReportDate(textSample: string, fileName?: string): string | null {
  // 1) Try ISO date in document text
  const isoMatch = textSample.match(/\b(20\d{2})[-/](\d{1,2})[-/](\d{1,2})\b/);
  if (isoMatch) {
    const iso = makeJakartaIso(Number(isoMatch[1]), Number(isoMatch[2]), Number(isoMatch[3]));
    if (iso) return `${isoMatch[1]}-${isoMatch[2].padStart(2, '0')}-${isoMatch[3].padStart(2, '0')}`;
  }

  // 2) Named month e.g. "04 Dec 2026" or "4 Des 2026"
  const namedMatch = textSample.match(/\b(\d{1,2})[\s-]+([A-Za-z]+)[\s-]+(20\d{2})\b/);
  if (namedMatch) {
    const m = MONTH_MAP[namedMatch[2].toLowerCase()];
    if (m) {
      const iso = makeJakartaIso(Number(namedMatch[3]), m, Number(namedMatch[1]));
      if (iso) {
        return `${namedMatch[3]}-${String(m).padStart(2, '0')}-${namedMatch[1].padStart(2, '0')}`;
      }
    }
  }

  // 3) DMY e.g. "04/12/2026" or "04-12-2026"
  const dmyMatch = textSample.match(/\b(\d{1,2})[-/](\d{1,2})[-/](20\d{2})\b/);
  if (dmyMatch) {
    const p1 = Number(dmyMatch[1]);
    const p2 = Number(dmyMatch[2]);
    const day = p2 <= 12 ? p1 : p2;
    const month = p2 <= 12 ? p2 : p1;
    const iso = makeJakartaIso(Number(dmyMatch[3]), month, day);
    if (iso) {
      return `${dmyMatch[3]}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }

  // 4) Fallback YYYYMMDD in report filename like 6-C2DFN4ADA3LDEX-20261204.pdf
  if (fileName) {
    const compactMatch = fileName.match(/(20\d{2})(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])/);
    if (compactMatch) {
      const iso = makeJakartaIso(
        Number(compactMatch[1]),
        Number(compactMatch[2]),
        Number(compactMatch[3])
      );
      if (iso) return `${compactMatch[1]}-${compactMatch[2]}-${compactMatch[3]}`;
    }
    const fnDate = extractJakartaDateOnly(fileName.replace(/[^\d-/]/g, ' ').trim());
    if (fnDate) return fnDate;
  }

  return null;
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

export function detectMarketplacePlatform(params: {
  textSample?: string;
  headers?: string[];
  rows?: string[][];
  fileName?: string;
}): PlatformDetectionResult {
  const scores: Record<SupportedMarketplacePlatform, number> = {
    grabfood: 0,
    shopeefood: 0,
    shopee: 0,
    gofood: 0,
  };
  const reasonsByPlatform: Record<SupportedMarketplacePlatform, string[]> = {
    grabfood: [],
    shopeefood: [],
    shopee: [],
    gofood: [],
  };

  const fullText = [
    params.textSample || '',
    (params.headers || []).join(' '),
    (params.rows || []).slice(0, 30).map((r) => r.join(' ')).join(' '),
  ]
    .join('\n')
    .toLowerCase();

  const headerText = (params.headers || []).join(' ').toLowerCase();

  const add = (p: SupportedMarketplacePlatform, pts: number, reason: string) => {
    scores[p] += pts;
    reasonsByPlatform[p].push(reason);
  };

  // GrabFood signals
  if (/\bgrabfood\b|\bgrab food\b|\bgrabmerchant\b|\bgrab merchant\b/.test(fullText)) {
    add('grabfood', 6, 'Keyword resmi GrabFood/GrabMerchant di dokumen');
  }
  if (/\b(daily business report|gross order value|merchant promotion|delivery discount)\b/.test(fullText)) {
    add('grabfood', 4, 'Struktur kolom laporan GrabFood');
  }
  if (/\bGF-\d{2,}\b/i.test(fullText) || /\bbooking code\b|\blong order id\b/.test(fullText)) {
    add('grabfood', 3, 'Format ID pesanan GrabFood (GF-...)');
  }

  // ShopeeFood signals (checked before generic Shopee)
  if (/\bshopeefood\b|\bshopee food\b/.test(fullText)) {
    add('shopeefood', 6, 'Keyword resmi ShopeeFood di dokumen');
  }
  if (
    headerText.includes('order complete time') ||
    (fullText.includes('delivery order') && fullText.includes('order type'))
  ) {
    add('shopeefood', 4, 'Struktur kolom ShopeeFood Income Details');
  }
  if (fullText.includes('merchant net income') || fullText.includes('food price')) {
    add('shopeefood', 2, 'Istilah nilai transaksi ShopeeFood');
  }

  // Shopee E-Commerce signals (only when not ShopeeFood)
  if (/\bshopee\b/.test(fullText) && !/\bshopeefood\b|\bshopee food\b/.test(fullText)) {
    add('shopee', 5, 'Keyword Shopee di konten/metadata laporan');
  }
  if (
    fullText.includes('dana dilepaskan') ||
    fullText.includes('no. resi') ||
    fullText.includes('biaya administrasi') ||
    fullText.includes('shopeepay')
  ) {
    add('shopee', 4, 'Struktur kolom settlement Shopee');
  }

  // GoFood signals
  if (/\bgofood\b|\bgo-food\b|\bgobiz\b|\bgojek\b|\bgopay\b/.test(fullText)) {
    add('gofood', 6, 'Keyword resmi GoFood/GoBiz/Gojek di dokumen');
  }
  if (fullText.includes('komisi gofood') || fullText.includes('gobiz merchant')) {
    add('gofood', 4, 'Struktur kolom GoFood/GoBiz');
  }

  // Filename acts only as a weak hint (+1) when content signals exist or tie-break
  const fn = (params.fileName || '').toLowerCase();
  if (fn.includes('grab')) add('grabfood', 1, 'Petunjuk nama berkas GrabFood');
  else if (fn.includes('shopeefood')) add('shopeefood', 1, 'Petunjuk nama berkas ShopeeFood');
  else if (fn.includes('shopee')) add('shopee', 1, 'Petunjuk nama berkas Shopee');
  else if (fn.includes('gofood') || fn.includes('gobiz')) add('gofood', 1, 'Petunjuk nama berkas GoFood');

  const ranked = (Object.entries(scores) as Array<[SupportedMarketplacePlatform, number]>).sort(
    (a, b) => b[1] - a[1]
  );

  const [topPlatform, topScore] = ranked[0];
  const [, secondScore] = ranked[1];

  if (topScore < 2) {
    return { platform: null, confidence: 'low', reasons: [] };
  }

  // Never trust filename alone (+1 only)
  if (topScore >= 5 && topScore - secondScore >= 2) {
    return { platform: topPlatform, confidence: 'high', reasons: reasonsByPlatform[topPlatform] };
  }

  if (topScore >= 3 && topScore > secondScore) {
    return { platform: topPlatform, confidence: 'medium', reasons: reasonsByPlatform[topPlatform] };
  }

  return {
    platform: topScore > secondScore ? topPlatform : null,
    confidence: 'low',
    reasons: topScore > secondScore ? reasonsByPlatform[topPlatform] : [],
  };
}

function normalizeHeader(value: unknown): string {
  return String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function matchHeaderScore(normHeaders: string[]): number {
  let score = 0;
  const hasOrderId = normHeaders.some(
    (h) =>
      /^(order_?id|order sn|transaction id|no\.?\s*pesanan|id pesanan|order no|order number|kode pesanan|booking code|long order id)$/.test(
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
        h.includes('delivered') ||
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
      h.includes('net revenue') ||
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
      h.includes('discount') ||
      h.includes('promotion')
  );

  if (hasOrderId) score += 3;
  if (hasDate) score += 3;
  if (hasAmount) score += 2;
  if (hasOrderTypeOrFee) score += 1;
  return score;
}

function findHeaderRowIndex(rows: string[][]): number {
  const limit = Math.min(rows.length, 30);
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
  customMapping?: MarketplaceColumnMapping,
  options?: { fallbackReportDate?: string | null; detectedPlatform?: PlatformDetectionResult }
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
      'booking code',
      'long order id',
      'transaction id',
      'id transaksi',
      'order no',
      'order number',
      'kode pesanan',
      'pesanan',
    ],
    ['type', 'tipe', 'status', 'date', 'time', 'tanggal', 'amount', 'total', 'value'],
    customMapping?.orderId
  );

  const dateIdx = findColumnIndex(
    normHeaders,
    [
      'order complete time',
      'complete time',
      'completion time',
      'waktu selesai',
      'delivered time',
      'delivered',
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

  const timeIdx = findColumnIndex(
    normHeaders,
    ['delivered time', 'delivered', 'waktu selesai', 'time', 'jam'],
    ['order complete time', 'complete time', 'order time', 'transaction time', 'date', 'tanggal'],
    customMapping?.deliveredTime
  );

  const grossIdx = findColumnIndex(
    normHeaders,
    [
      'gross order value',
      'order amount',
      'food price',
      'gross sales',
      'gross amount',
      'nilai penjualan',
      'pendapatan kotor',
      'penjualan kotor',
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
    [
      'fee',
      'komisi',
      'commission',
      'discount',
      'diskon',
      'promotion',
      'promo',
      'tax',
      'pajak',
      'net',
      'bersih',
      'penghasilan',
      'diterima',
      'dilepaskan',
      'settlement',
      'payout',
      'refund',
      'qty',
      'quantity',
    ],
    customMapping?.grossAmount
  );

  const discountIdx = findColumnIndex(
    normHeaders,
    [
      'merchant promotion',
      'merchant discount',
      'seller discount',
      'discount',
      'diskon',
      'promo',
      'promotion',
      'voucher',
      'subsidi',
      'potongan penjual',
    ],
    ['net', 'delivery'],
    customMapping?.discountAmount
  );

  const deliveryDiscountIdx = findColumnIndex(
    normHeaders,
    ['delivery discount', 'diskon ongkir', 'potongan ongkir'],
    [],
    undefined
  );

  const feeIdx = findColumnIndex(
    normHeaders,
    [
      'commission fee',
      'service fee',
      'platform fee',
      'admin fee',
      'biaya layanan',
      'biaya admin',
      'biaya administrasi',
      'biaya aplikasi',
      'komisi',
      'commission',
      'fee',
      'potongan platform',
      'potongan',
    ],
    ['discount', 'diskon', 'refund', 'tax', 'pajak'],
    customMapping?.platformFee
  );

  const taxIdx = findColumnIndex(
    normHeaders,
    ['tax', 'pajak', 'ppn', 'pb1'],
    [],
    customMapping?.taxAmount
  );

  const netIdx = findColumnIndex(
    normHeaders,
    [
      'net revenue',
      'merchant net income',
      'net income',
      'net sales',
      'net amount',
      'settlement amount',
      'total penghasilan',
      'total diterima',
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
    deliveredTime: timeIdx >= 0 ? rawHeaders[timeIdx] : undefined,
    grossAmount: grossIdx >= 0 ? rawHeaders[grossIdx] : undefined,
    discountAmount: discountIdx >= 0 ? rawHeaders[discountIdx] : undefined,
    platformFee: feeIdx >= 0 ? rawHeaders[feeIdx] : undefined,
    taxAmount: taxIdx >= 0 ? rawHeaders[taxIdx] : undefined,
    netAmount: netIdx >= 0 ? rawHeaders[netIdx] : undefined,
    refundAmount: refundIdx >= 0 ? rawHeaders[refundIdx] : undefined,
    status: statusIdx >= 0 ? rawHeaders[statusIdx] : undefined,
    productName: productIdx >= 0 ? rawHeaders[productIdx] : undefined,
    quantity: qtyIdx >= 0 ? rawHeaders[qtyIdx] : undefined,
    customerName: customerIdx >= 0 ? rawHeaders[customerIdx] : undefined,
  };

  if (orderIdIdx < 0 || (dateIdx < 0 && !options?.fallbackReportDate) || (grossIdx < 0 && netIdx < 0)) {
    const missingCols: string[] = [];
    if (orderIdIdx < 0) missingCols.push('ID Pesanan');
    if (dateIdx < 0 && !options?.fallbackReportDate) missingCols.push('Tanggal/Waktu Pesanan');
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
      detectedPlatform: options?.detectedPlatform,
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
    const rawDateCell = dateIdx >= 0 ? (cols[dateIdx] ?? '').trim() : '';

    // Ignore summary footer rows or repeated header rows
    if (/^(total|grand\s*total|subtotal|ringkasan|jumlah|summary)$/i.test(orderId)) {
      continue;
    }
    if (normalizeHeader(orderId) === normalizeHeader(rawHeaders[orderIdIdx])) {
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

    let isoDate = parseMarketplaceDate(rawDateCell);
    let deliveredTime: string | null = parseTimeHHMM(rawDateCell)?.label ?? null;

    if (!isoDate && options?.fallbackReportDate) {
      const parsedTimeOnly = parseTimeHHMM(rawDateCell || (timeIdx >= 0 ? cols[timeIdx] : ''));
      if (parsedTimeOnly && /^\d{4}-\d{2}-\d{2}$/.test(options.fallbackReportDate)) {
        const [y, m, d] = options.fallbackReportDate.split('-').map(Number);
        isoDate = makeJakartaIso(y, m, d, parsedTimeOnly.hour, parsedTimeOnly.minute, 0);
        deliveredTime = parsedTimeOnly.label;
      }
    }

    if (timeIdx >= 0 && !deliveredTime) {
      deliveredTime = parseTimeHHMM(cols[timeIdx])?.label ?? null;
    }

    if (!isoDate) {
      errors.push({
        rowNumber: i + 1,
        rawLine,
        reason: `Format tanggal tidak valid: "${rawDateCell || ''}"`,
      });
      continue;
    }

    const rawGross = grossIdx >= 0 ? parseMarketplaceMoney(cols[grossIdx]) : NaN;
    const rawNetExplicit = netIdx >= 0 ? parseMarketplaceMoney(cols[netIdx]) : NaN;

    const rawDiscount = discountIdx >= 0 ? parseMarketplaceMoney(cols[discountIdx]) : 0;
    const merchantPromo = Number.isNaN(rawDiscount) ? 0 : Math.abs(rawDiscount);

    const rawDeliveryDiscount =
      deliveryDiscountIdx >= 0 ? parseMarketplaceMoney(cols[deliveryDiscountIdx]) : 0;
    const deliveryDiscount = Number.isNaN(rawDeliveryDiscount) ? 0 : Math.abs(rawDeliveryDiscount);

    const discount = merchantPromo + deliveryDiscount;

    const rawFee = feeIdx >= 0 ? parseMarketplaceMoney(cols[feeIdx]) : 0;
    const fee = Number.isNaN(rawFee) ? 0 : Math.abs(rawFee);

    const rawTax = taxIdx >= 0 ? parseMarketplaceMoney(cols[taxIdx]) : 0;
    const tax = Number.isNaN(rawTax) ? 0 : Math.abs(rawTax);

    const rawRefund = refundIdx >= 0 ? parseMarketplaceMoney(cols[refundIdx]) : 0;
    const refund = Number.isNaN(rawRefund) ? 0 : Math.abs(rawRefund);

    let gross = rawGross;
    if (Number.isNaN(gross) && !Number.isNaN(rawNetExplicit) && rawNetExplicit >= 0) {
      gross = rawNetExplicit + discount + fee + tax + refund;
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
        : Math.max(0, gross - discount - fee - tax - refund);

    const qtyRaw = qtyIdx >= 0 && cols[qtyIdx] ? parseInt(cols[qtyIdx], 10) : NaN;
    const quantity = Number.isFinite(qtyRaw) && qtyRaw > 0 ? qtyRaw : undefined;
    const productName = productIdx >= 0 ? cols[productIdx]?.trim() || undefined : undefined;
    const customerName = customerIdx >= 0 ? cols[customerIdx]?.trim() : undefined;

    records.push({
      platform,
      platformOrderId: orderId,
      orderDate: isoDate,
      deliveredTime,
      grossAmount: gross,
      discountAmount: discount,
      platformFee: fee,
      taxAmount: tax,
      refundAmount: refund,
      merchantPromotion: merchantPromo,
      deliveryDiscount,
      netAmount: net,
      customerName,
      productName,
      quantity,
      unitPrice: quantity ? Math.round(gross / quantity) : undefined,
    });
  }

  return {
    records,
    errors,
    detectedHeaders: rawHeaders,
    headerRowNumber: headerIdx + 1,
    mapping: resolvedMapping,
    detectedPlatform: options?.detectedPlatform,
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
  const detectedPlatform = detectMarketplacePlatform({
    textSample: lines.slice(0, 15).join('\n'),
    rows,
  });
  return parseTabularMarketplaceRows(rows, platform, customMapping, { detectedPlatform });
}
