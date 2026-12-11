import { extractTextItems, inspectPages } from 'unpdf';
import {
  detectMarketplacePlatform,
  extractDocumentReportDate,
  makeJakartaIso,
  parseMarketplaceDate,
  parseMarketplaceMoney,
  parseTabularMarketplaceRows,
  parseTimeHHMM,
  validateFileSignature,
  type MarketplaceColumnMapping,
  type MarketplaceOrderRecord,
  type MarketplaceParseResult,
  type PlatformDetectionResult,
  type SupportedMarketplacePlatform,
} from './marketplaceParser';

interface PdfTextItem {
  str: string;
  x: number;
  y: number;
  width: number;
  height: number;
  fontSize: number;
  hasEOL: boolean;
}

interface PdfVisualRow {
  pageNumber: number;
  y: number;
  items: PdfTextItem[];
  text: string;
}

interface ColumnBand {
  header: string;
  xCenter: number;
  leftBound: number;
  rightBound: number;
}

const SUMMARY_OR_HEADER_ROW_PATTERN =
  /^(total(\s+orders|\s+pesanan|\s+pendapatan|\s+penjualan|\s+gross|\s+net)?|grand\s*total|subtotal|ringkasan|summary|total\s+keseluruhan|jumlah\s+pesanan|page\s+\d+|halaman\s+\d+)\b/i;

const GLOSSARY_SECTION_PATTERN =
  /^(glossary|glosarium|definitions?|terms?\s*(&|and)\s*definitions?|istilah(\s+penting)?|keterangan\s+(kolom|istilah)|notes?\s*(&|and)\s*disclaimers?|disclaimer)\b/i;

const HEADER_KEYWORDS = [
  'order id',
  'order no',
  'order number',
  'booking id',
  'short order',
  'id pesanan',
  'no pesanan',
  'nomor pesanan',
  'delivered',
  'delivery time',
  'waktu selesai',
  'waktu pesanan',
  'tanggal',
  'date',
  'gross',
  'subtotal',
  'merchant promotion',
  'merchant promo',
  'promo merchant',
  'service fee',
  'komisi',
  'platform fee',
  'delivery discount',
  'diskon ongkir',
  'net revenue',
  'net sales',
  'net amount',
  'pendapatan bersih',
  'penghasilan bersih',
  'tax',
  'pajak',
  'refund',
  'status',
];

function joinInlineTokens(items: PdfTextItem[]): string {
  if (items.length === 0) return '';
  let out = items[0].str;
  for (let i = 1; i < items.length; i++) {
    const prev = items[i - 1];
    const curr = items[i];
    const gap = curr.x - (prev.x + (prev.width || 0));
    const prevEndsCurrencyPrefix = /(-|rp)$/i.test(out.trim());
    const currStartsNumberOrRp = /^(\d|rp|\.)/i.test(curr.str.trim());

    if (gap <= 1.2 || (prevEndsCurrencyPrefix && currStartsNumberOrRp && gap < 14)) {
      out += curr.str;
    } else {
      out += ` ${curr.str}`;
    }
  }
  return out.replace(/\s+/g, ' ').trim();
}

function clusterRowSegments(items: PdfTextItem[], cellGapThreshold = 12): Array<{ xCenter: number; text: string }> {
  if (items.length === 0) return [];
  const sorted = [...items].sort((a, b) => a.x - b.x);
  const groups: PdfTextItem[][] = [[sorted[0]]];

  for (let i = 1; i < sorted.length; i++) {
    const prev = sorted[i - 1];
    const curr = sorted[i];
    const prevRight = prev.x + (prev.width > 0 ? prev.width : prev.str.length * Math.max(4, prev.fontSize * 0.45));
    const gap = curr.x - prevRight;

    if (gap > cellGapThreshold) {
      groups.push([curr]);
    } else {
      groups[groups.length - 1].push(curr);
    }
  }

  return groups
    .map((group) => {
      const firstX = group[0].x;
      const last = group[group.length - 1];
      const lastRight = last.x + (last.width > 0 ? last.width : last.str.length * 5);
      return {
        xCenter: (firstX + lastRight) / 2,
        text: joinInlineTokens(group),
      };
    })
    .filter((seg) => seg.text.length > 0);
}

function groupPageItemsIntoRows(rawItems: PdfTextItem[], pageNumber: number): PdfVisualRow[] {
  const cleanItems = rawItems.filter((item) => item.str && item.str.trim().length > 0);
  if (cleanItems.length === 0) return [];

  // PDF coordinates have origin at bottom-left, so larger y is higher on the page.
  const sorted = [...cleanItems].sort((a, b) => {
    if (Math.abs(b.y - a.y) > 3.5) return b.y - a.y;
    return a.x - b.x;
  });

  const rows: Array<{ y: number; items: PdfTextItem[] }> = [];
  for (const item of sorted) {
    const existing = rows.find((row) => Math.abs(row.y - item.y) <= 3.5);
    if (existing) {
      existing.items.push(item);
    } else {
      rows.push({ y: item.y, items: [item] });
    }
  }

  return rows.map((row) => {
    const lineItems = [...row.items].sort((a, b) => a.x - b.x);
    return {
      pageNumber,
      y: row.y,
      items: lineItems,
      text: joinInlineTokens(lineItems),
    };
  });
}

function scoreHeaderLine(text: string): number {
  const lower = text.toLowerCase();
  let score = 0;
  for (const kw of HEADER_KEYWORDS) {
    if (lower.includes(kw)) {
      score += 1;
    }
  }
  return score;
}

function mergeTwoLineHeaderSegments(
  topSegments: Array<{ xCenter: number; text: string }>,
  nextRow?: PdfVisualRow,
  topY?: number
): { headers: Array<{ xCenter: number; text: string }>; consumedNextRow: boolean } {
  if (!nextRow || topY === undefined) {
    return { headers: topSegments, consumedNextRow: false };
  }

  const dy = topY - nextRow.y;
  if (dy <= 0 || dy > 22) {
    return { headers: topSegments, consumedNextRow: false };
  }

  // If nextRow looks like actual transaction data (order ID, Rp value, or full timestamp), don't merge it as header
  const nextText = nextRow.text.trim();
  if (/\b(gf|sf|gk|sp)-\d+/i.test(nextText) || /rp\s*[\d.]+/i.test(nextText) || /^\d{1,2}:\d{2}/.test(nextText)) {
    return { headers: topSegments, consumedNextRow: false };
  }

  const nextSegments = clusterRowSegments(nextRow.items, 10);
  if (nextSegments.length === 0) {
    return { headers: topSegments, consumedNextRow: false };
  }

  // Only treat nextRow as wrapped header continuation if its fragments align horizontally with header columns
  // and look like header words (alphabetic labels, <= 3 words each)
  const allLookLikeHeaderFragments = nextSegments.every(
    (seg) => /^[a-zA-Z0-9/%()&\s-]{2,28}$/.test(seg.text) && !/\d{4}/.test(seg.text)
  );
  if (!allLookLikeHeaderFragments) {
    return { headers: topSegments, consumedNextRow: false };
  }

  const merged = topSegments.map((seg) => ({ ...seg }));
  for (const cont of nextSegments) {
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < merged.length; i++) {
      const dist = Math.abs(merged[i].xCenter - cont.xCenter);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    }
    if (bestDist <= 65) {
      merged[bestIdx].text = `${merged[bestIdx].text} ${cont.text}`.replace(/\s+/g, ' ').trim();
    } else {
      merged.push({ ...cont });
    }
  }
  merged.sort((a, b) => a.xCenter - b.xCenter);
  return { headers: merged, consumedNextRow: true };
}

function buildColumnBands(headerSegments: Array<{ xCenter: number; text: string }>): ColumnBand[] {
  const sorted = [...headerSegments].sort((a, b) => a.xCenter - b.xCenter);
  return sorted.map((seg, idx) => {
    const leftBound = idx === 0 ? -Infinity : (sorted[idx - 1].xCenter + seg.xCenter) / 2;
    const rightBound = idx === sorted.length - 1 ? Infinity : (seg.xCenter + sorted[idx + 1].xCenter) / 2;
    return {
      header: seg.text,
      xCenter: seg.xCenter,
      leftBound,
      rightBound,
    };
  });
}

function findColumnIndexByBands(xCenter: number, bands: ColumnBand[]): number {
  for (let i = 0; i < bands.length; i++) {
    if (xCenter >= bands[i].leftBound && xCenter < bands[i].rightBound) {
      return i;
    }
  }
  return bands.length - 1;
}

function mergeCellValue(existing: string, addition: string): string {
  const a = existing.trim();
  const b = addition.trim();
  if (!a) return b;
  if (!b) return a;
  if (a === '-' || a === '−' || /^-\s*rp$/i.test(a)) {
    return `${a.replace(/\s+/g, '')}${b.replace(/\s+/g, '')}`.replace(/^−/, '-');
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(a) && /^\d{1,2}:\d{2}/.test(b)) {
    return `${a} ${b}`;
  }
  return `${a} ${b}`;
}

function looksLikeOrderIdCell(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (SUMMARY_OR_HEADER_ROW_PATTERN.test(trimmed)) return false;
  return /^(#|gf|sf|gk|sp|gof|grb)?[a-z0-9][a-z0-9_-]{2,}$/i.test(trimmed);
}

function extractRowsViaColumnBands(
  allRows: PdfVisualRow[]
): { headers: string[]; rows: string[][]; headerRowNumber: number } | null {
  let headerRowIdx = -1;
  let bands: ColumnBand[] = [];
  let skipHeaderContinuation = false;

  for (let i = 0; i < allRows.length; i++) {
    const row = allRows[i];
    if (GLOSSARY_SECTION_PATTERN.test(row.text)) {
      break;
    }

    const segments = clusterRowSegments(row.items, 10);
    if (segments.length < 3) continue;

    const mergedCandidate = mergeTwoLineHeaderSegments(segments, allRows[i + 1], row.y);
    const combinedHeaderText = mergedCandidate.headers.map((s) => s.text).join(' ');
    const score = scoreHeaderLine(combinedHeaderText);
    const hasOrderCol = mergedCandidate.headers.some((h) =>
      /(order\s*id|id\s*pesanan|no\.?\s*pesanan|nomor\s*pesanan|order\s*no|short\s*order|booking\s*id)/i.test(
        h.text
      )
    );

    if (hasOrderCol && score >= 2 && mergedCandidate.headers.length >= 3) {
      headerRowIdx = i;
      bands = buildColumnBands(mergedCandidate.headers);
      skipHeaderContinuation = mergedCandidate.consumedNextRow;
      break;
    }
  }

  if (headerRowIdx < 0 || bands.length < 3) {
    return null;
  }

  const orderBandIdx = bands.findIndex((b) =>
    /(order\s*id|id\s*pesanan|no\s*pesanan|order\s*no|short\s*order|booking\s*id)/i.test(b.header)
  );
  const resolvedOrderIdx = orderBandIdx >= 0 ? orderBandIdx : 0;

  const logicalRows: string[][] = [];
  let currentCells: string[] | null = null;
  let currentPageNumber: number | null = null;

  const flushCurrent = () => {
    if (!currentCells) return;
    if (currentCells.some((cell) => cell.trim().length > 0)) {
      logicalRows.push(currentCells);
    }
    currentCells = null;
  };

  const startIndex = headerRowIdx + 1 + (skipHeaderContinuation ? 1 : 0);

  for (let i = startIndex; i < allRows.length; i++) {
    const row = allRows[i];
    const trimmedText = row.text.trim();

    if (!trimmedText) continue;
    if (GLOSSARY_SECTION_PATTERN.test(trimmedText)) {
      flushCurrent();
      break;
    }
    if (/^(page|halaman)\s+\d+(\s+(of|dari)\s+\d+)?$/i.test(trimmedText)) {
      continue;
    }
    if (SUMMARY_OR_HEADER_ROW_PATTERN.test(trimmedText)) {
      flushCurrent();
      continue;
    }

    // Skip repeated table headers on subsequent pages
    if (scoreHeaderLine(trimmedText) >= 3 && clusterRowSegments(row.items, 10).length >= 3) {
      flushCurrent();
      if (allRows[i + 1] && row.y - allRows[i + 1].y <= 22 && row.y - allRows[i + 1].y > 0) {
        const contCheck = mergeTwoLineHeaderSegments(clusterRowSegments(row.items, 10), allRows[i + 1], row.y);
        if (contCheck.consumedNextRow) {
          i += 1;
        }
      }
      continue;
    }

    const rowSegments = clusterRowSegments(row.items, 10);
    const mappedCells = new Array<string>(bands.length).fill('');
    for (const seg of rowSegments) {
      const colIdx = findColumnIndexByBands(seg.xCenter, bands);
      mappedCells[colIdx] = mergeCellValue(mappedCells[colIdx], seg.text);
    }

    const orderCell = mappedCells[resolvedOrderIdx].trim();
    if (SUMMARY_OR_HEADER_ROW_PATTERN.test(orderCell)) {
      flushCurrent();
      continue;
    }

    const isSamePageAsActive = currentPageNumber === row.pageNumber;
    const hasNewOrderId = looksLikeOrderIdCell(orderCell);

    if (hasNewOrderId) {
      flushCurrent();
      currentCells = mappedCells;
      currentPageNumber = row.pageNumber;
    } else if (currentCells && isSamePageAsActive) {
      // Continuation line of active transaction row (e.g. "-Rp9.300" split across two Y lines)
      for (let c = 0; c < bands.length; c++) {
        if (mappedCells[c]) {
          currentCells[c] = mergeCellValue(currentCells[c], mappedCells[c]);
        }
      }
    }
  }

  flushCurrent();

  return {
    headers: bands.map((b) => b.header),
    rows: logicalRows,
    headerRowNumber: headerRowIdx + 1,
  };
}

/**
 * Fallback extractor for GrabFood Daily Business Reports where the summary block
 * and order row use non-aligned text blocks or wrapped negative values.
 */
function extractGrabFoodFallbackRecords(
  allRows: PdfVisualRow[],
  fallbackReportDate: string | null,
  platform: SupportedMarketplacePlatform
): MarketplaceOrderRecord[] {
  const linesBeforeGlossary: PdfVisualRow[] = [];
  for (const row of allRows) {
    if (GLOSSARY_SECTION_PATTERN.test(row.text)) break;
    linesBeforeGlossary.push(row);
  }

  const orderIndices: number[] = [];
  for (let i = 0; i < linesBeforeGlossary.length; i++) {
    const text = linesBeforeGlossary[i].text;
    if (/\bGF-\d+[A-Z0-9-]*\b/i.test(text) && !SUMMARY_OR_HEADER_ROW_PATTERN.test(text)) {
      orderIndices.push(i);
    }
  }

  if (orderIndices.length === 0) return [];

  const records: MarketplaceOrderRecord[] = [];
  for (let idx = 0; idx < orderIndices.length; idx++) {
    const start = orderIndices[idx];
    const end = idx + 1 < orderIndices.length ? orderIndices[idx + 1] : Math.min(linesBeforeGlossary.length, start + 6);
    const blockRows = linesBeforeGlossary.slice(start, end);
    const blockText = blockRows.map((r) => r.text).join(' ');

    if (GLOSSARY_SECTION_PATTERN.test(blockText)) continue;

    const orderMatch = blockText.match(/\b(GF-\d+[A-Z0-9-]*)\b/i);
    if (!orderMatch) continue;
    const orderId = orderMatch[1].toUpperCase();

    const fullDateIso = parseMarketplaceDate(blockText);
    const timeOnly = parseTimeHHMM(blockText);
    let isoDate = fullDateIso;
    if (!isoDate && timeOnly && fallbackReportDate && /^\d{4}-\d{2}-\d{2}$/.test(fallbackReportDate)) {
      const [y, m, d] = fallbackReportDate.split('-').map(Number);
      isoDate = makeJakartaIso(y, m, d, timeOnly.hour, timeOnly.minute, 0);
    }
    if (!isoDate) continue;

    // Extract money tokens allowing split negative sign like "- Rp9.300"
    const normalizedBlock = blockText.replace(/-\s+(rp\s*[\d.,]+)/gi, '-$1');
    const moneyMatches = normalizedBlock.match(/-?\s*rp\s*[\d.,]+/gi) ?? [];
    const parsedAmounts = moneyMatches
      .map((token) => parseMarketplaceMoney(token))
      .filter((val) => !Number.isNaN(val));

    if (parsedAmounts.length < 2) continue;

    // GrabFood standard order: Gross order value, Merchant promotion, Service fee, Delivery discount, Net revenue
    if (parsedAmounts.length >= 5) {
      const gross = Math.abs(parsedAmounts[0]);
      const merchantPromo = Math.abs(parsedAmounts[1]);
      const serviceFee = Math.abs(parsedAmounts[2]);
      const deliveryDiscount = Math.abs(parsedAmounts[3]);
      const net = Math.abs(parsedAmounts[parsedAmounts.length - 1]);

      records.push({
        platform,
        platformOrderId: orderId,
        orderDate: isoDate,
        deliveredTime: timeOnly?.label ?? null,
        grossAmount: gross,
        discountAmount: merchantPromo + deliveryDiscount,
        platformFee: serviceFee,
        taxAmount: 0,
        refundAmount: 0,
        merchantPromotion: merchantPromo,
        deliveryDiscount,
        netAmount: net,
      });
    } else {
      const gross = Math.abs(parsedAmounts[0]);
      const net = Math.abs(parsedAmounts[parsedAmounts.length - 1]);
      const middleNegatives = parsedAmounts.slice(1, -1).reduce((sum, n) => sum + Math.abs(n), 0);
      records.push({
        platform,
        platformOrderId: orderId,
        orderDate: isoDate,
        deliveredTime: timeOnly?.label ?? null,
        grossAmount: gross,
        discountAmount: 0,
        platformFee: middleNegatives,
        taxAmount: 0,
        refundAmount: 0,
        merchantPromotion: 0,
        deliveryDiscount: 0,
        netAmount: net,
      });
    }
  }

  return records;
}

export async function parseReportPDF(
  pdfBytes: Uint8Array,
  options?: {
    fileName?: string;
    platformOverride?: SupportedMarketplacePlatform;
    customMapping?: MarketplaceColumnMapping;
  }
): Promise<MarketplaceParseResult> {
  const sigCheck = validateFileSignature('pdf', pdfBytes);
  if (!sigCheck.valid) {
    return {
      records: [],
      errors: [{ rowNumber: 1, rawLine: '', reason: sigCheck.reason || 'File PDF tidak valid.' }],
      detectedHeaders: [],
      headerRowNumber: 1,
      mapping: {},
    };
  }

  let inspection;
  let extracted;
  try {
    inspection = await inspectPages(pdfBytes.slice());
    if (inspection.totalPages === 0 || inspection.pages.every((page) => page.textLength === 0)) {
      return {
        records: [],
        errors: [
          {
            rowNumber: 1,
            rawLine: '',
            reason:
              'Dokumen PDF tidak memiliki teks yang dapat diekstrak (kemungkinan dokumen hasil pindaian/gambar). Unggah laporan PDF digital asli atau format CSV/Excel.',
          },
        ],
        detectedHeaders: [],
        headerRowNumber: 1,
        mapping: {},
      };
    }

    extracted = await extractTextItems(pdfBytes.slice());
  } catch (err) {
    return {
      records: [],
      errors: [
        {
          rowNumber: 1,
          rawLine: '',
          reason: `Gagal membaca struktur PDF: ${err instanceof Error ? err.message : 'dokumen rusak atau terenkripsi.'}`,
        },
      ],
      detectedHeaders: [],
      headerRowNumber: 1,
      mapping: {},
    };
  }

  const allRows: PdfVisualRow[] = [];
  extracted.items.forEach((pageItems, idx) => {
    const pageRows = groupPageItemsIntoRows(pageItems as PdfTextItem[], idx + 1);
    allRows.push(...pageRows);
  });

  if (allRows.length === 0) {
    return {
      records: [],
      errors: [{ rowNumber: 1, rawLine: '', reason: 'Dokumen PDF tidak berisi baris teks transaksi.' }],
      detectedHeaders: [],
      headerRowNumber: 1,
      mapping: {},
    };
  }

  const fullText = allRows.map((row) => row.text).join('\n');
  const detectedPlatform: PlatformDetectionResult = detectMarketplacePlatform({
    textSample: fullText,
    fileName: options?.fileName,
  });

  const effectivePlatform: SupportedMarketplacePlatform | undefined =
    options?.platformOverride ?? detectedPlatform.platform ?? undefined;

  const fallbackReportDate = extractDocumentReportDate(fullText, options?.fileName);
  const tableExtraction = extractRowsViaColumnBands(allRows);

  if (tableExtraction && tableExtraction.rows.length > 0 && effectivePlatform) {
    const parsed = parseTabularMarketplaceRows(
      [tableExtraction.headers, ...tableExtraction.rows],
      effectivePlatform,
      options?.customMapping,
      {
        fallbackReportDate,
        detectedPlatform,
      }
    );

    if (parsed.records.length > 0) {
      return {
        ...parsed,
        headerRowNumber: tableExtraction.headerRowNumber,
        detectedPlatform,
      };
    }

    if (effectivePlatform === 'grabfood') {
      const grabFallback = extractGrabFoodFallbackRecords(allRows, fallbackReportDate, effectivePlatform);
      if (grabFallback.length > 0) {
        return {
          records: grabFallback,
          errors: [],
          detectedHeaders: tableExtraction.headers,
          headerRowNumber: tableExtraction.headerRowNumber,
          mapping: parsed.mapping,
          detectedPlatform,
        };
      }
    }

    return {
      ...parsed,
      headerRowNumber: tableExtraction.headerRowNumber,
      detectedPlatform,
    };
  }

  if (effectivePlatform === 'grabfood') {
    const grabFallback = extractGrabFoodFallbackRecords(allRows, fallbackReportDate, effectivePlatform);
    if (grabFallback.length > 0) {
      return {
        records: grabFallback,
        errors: [],
        detectedHeaders: tableExtraction?.headers ?? [],
        headerRowNumber: tableExtraction?.headerRowNumber ?? 1,
        mapping: {},
        detectedPlatform,
      };
    }
  }

  if (!effectivePlatform) {
    return {
      records: [],
      errors: [
        {
          rowNumber: 1,
          rawLine: allRows.slice(0, 3).map((r) => r.text).join(' | '),
          reason:
            'Platform sumber tidak terdeteksi secara otomatis dari isi PDF. Pilih konfirmasi platform secara manual untuk melanjutkan.',
        },
      ],
      detectedHeaders: tableExtraction?.headers ?? [],
      headerRowNumber: tableExtraction?.headerRowNumber ?? 1,
      mapping: {},
      detectedPlatform,
    };
  }

  return {
    records: [],
    errors: [
      {
        rowNumber: 1,
        rawLine: allRows.slice(0, 3).map((r) => r.text).join(' | '),
        reason:
          'Tabel transaksi tidak ditemukan di dokumen PDF atau kolom wajib belum terpetakan.',
      },
    ],
    detectedHeaders: tableExtraction?.headers ?? [],
    headerRowNumber: tableExtraction?.headerRowNumber ?? 1,
    mapping: {},
    detectedPlatform,
  };
}
