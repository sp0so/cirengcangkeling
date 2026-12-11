import { describe, expect, it } from 'vitest';
import {
  detectMarketplacePlatform,
  parseReportCSV,
  parseTabularMarketplaceRows,
  validateFileSignature,
} from '@backend/core/marketplaceParser';
import { parseReportPDF } from '@backend/core/pdfReportParser';

interface PdfTextCommand {
  x: number;
  y: number;
  text: string;
  fontSize?: number;
}

function escapePdfString(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

/**
 * Builds a minimal, standards-compliant PDF 1.4 binary buffer with positioned text items
 * across one or more A4 pages (width=595, height=842). Zero external dependencies.
 */
function buildTestPdf(pages: PdfTextCommand[][]): Uint8Array {
  const objects: string[] = [];
  // 1: Catalog, 2: Pages, 3: Font Helvetica
  objects.push('<< /Type /Catalog /Pages 2 0 R >>');
  const pageObjStart = 4;
  const kidsRefs = pages.map((_, idx) => `${pageObjStart + idx * 2} 0 R`).join(' ');
  objects.push(`<< /Type /Pages /Kids [${kidsRefs}] /Count ${pages.length} >>`);
  objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');

  pages.forEach((commands, idx) => {
    const pageObjId = pageObjStart + idx * 2;
    const contentObjId = pageObjId + 1;
    const streamBody = commands
      .map((cmd) => {
        const size = cmd.fontSize ?? 9;
        return `BT /F1 ${size} Tf 1 0 0 1 ${cmd.x} ${cmd.y} Tm (${escapePdfString(cmd.text)}) Tj ET`;
      })
      .join('\n');

    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${contentObjId} 0 R >>`
    );
    objects.push(`<< /Length ${Buffer.byteLength(streamBody, 'utf8')} >>\nstream\n${streamBody}\nendstream`);
  });

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  objects.forEach((body, index) => {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += `${index + 1} 0 obj\n${body}\nendobj\n`;
  });

  const xrefStart = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  return new Uint8Array(Buffer.from(pdf, 'utf8'));
}

describe('Universal Smart Marketplace Import', () => {
  it('extracts GrabFood Daily Business Report PDF (6-C2DFN4ADA3LDEX-20261204.pdf fixture) accurately without importing summary or glossary rows', async () => {
    const grabFoodPdf = buildTestPdf([
      [
        // Report header & metadata
        { x: 40, y: 800, text: 'GrabFood Merchant Daily Business Report', fontSize: 12 },
        { x: 40, y: 782, text: 'Store ID: 6-C2DFN4ADA3LDEX  |  Outlet: Cireng Cangkeling' },
        { x: 40, y: 766, text: 'Report Date: 2026-12-04' },

        // Summary KPI box at top (must NOT be parsed as transactions)
        { x: 40, y: 736, text: 'Summary' },
        { x: 40, y: 720, text: 'Total orders: 1' },
        { x: 150, y: 720, text: 'Gross order value: Rp38.000' },
        { x: 310, y: 720, text: 'Merchant promotion: -Rp9.300' },
        { x: 40, y: 706, text: 'Service fee: -Rp5.740' },
        { x: 180, y: 706, text: 'Delivery discount: -Rp1.000' },
        { x: 340, y: 706, text: 'Net revenue: Rp21.960' },

        // Two-line wrapped transaction table header
        { x: 40, y: 660, text: 'Order ID' },
        { x: 110, y: 660, text: 'Delivered' },
        { x: 175, y: 660, text: 'Gross order' },
        { x: 255, y: 660, text: 'Merchant' },
        { x: 335, y: 660, text: 'Service' },
        { x: 410, y: 660, text: 'Delivery' },
        { x: 495, y: 660, text: 'Net' },

        { x: 175, y: 648, text: 'value' },
        { x: 255, y: 648, text: 'promotion' },
        { x: 335, y: 648, text: 'fee' },
        { x: 410, y: 648, text: 'discount' },
        { x: 495, y: 648, text: 'revenue' },

        // Transaction row with multiline negative amount (- on line 1, Rp9.300 on line 2)
        { x: 40, y: 620, text: 'GF-776' },
        { x: 110, y: 620, text: '18:26' },
        { x: 175, y: 620, text: 'Rp38.000' },
        { x: 255, y: 620, text: '-' },
        { x: 335, y: 620, text: '-Rp5.740' },
        { x: 410, y: 620, text: '-Rp1.000' },
        { x: 495, y: 620, text: 'Rp21.960' },

        { x: 255, y: 608, text: 'Rp9.300' },

        // Repeated footer totals (must be ignored)
        { x: 40, y: 575, text: 'Total' },
        { x: 175, y: 575, text: 'Rp38.000' },
        { x: 255, y: 575, text: '-Rp9.300' },
        { x: 335, y: 575, text: '-Rp5.740' },
        { x: 410, y: 575, text: '-Rp1.000' },
        { x: 495, y: 575, text: 'Rp21.960' },
        { x: 40, y: 558, text: 'Total Orders: 1' },

        // Glossary section (must be ignored)
        { x: 40, y: 520, text: 'Glossary' },
        { x: 40, y: 505, text: 'Gross order value: Menu price before merchant promotion.' },
        { x: 40, y: 492, text: 'Net revenue: Amount transferred to merchant GF-999 example.' },
      ],
    ]);

    const result = await parseReportPDF(grabFoodPdf, {
      fileName: '6-C2DFN4ADA3LDEX-20261204.pdf',
    });

    expect(result.detectedPlatform?.platform).toBe('grabfood');
    expect(result.detectedPlatform?.confidence).not.toBe('low');
    expect(result.errors).toHaveLength(0);
    expect(result.records).toHaveLength(1);

    const rec = result.records[0];
    expect(rec.platform).toBe('grabfood');
    expect(rec.platformOrderId).toBe('GF-776');
    expect(rec.orderDate.slice(0, 10)).toBe('2026-12-04');
    expect(rec.deliveredTime).toBe('18:26');
    expect(rec.grossAmount).toBe(38000);
    expect(rec.merchantPromotion).toBe(9300);
    expect(rec.platformFee).toBe(5740);
    expect(rec.deliveryDiscount).toBe(1000);
    expect(rec.discountAmount).toBe(10300);
    expect(rec.netAmount).toBe(21960);
    // Reconciliation check
    expect(rec.grossAmount - rec.discountAmount - rec.platformFee).toBe(rec.netAmount);
  });

  it('parses multi-page PDF tables and skips repeated page headers and running footers', async () => {
    const multiPagePdf = buildTestPdf([
      [
        { x: 40, y: 800, text: 'GrabFood Merchant Statement' },
        { x: 40, y: 784, text: 'Periode: 04 Des 2026' },
        { x: 40, y: 750, text: 'Order ID' },
        { x: 120, y: 750, text: 'Delivered' },
        { x: 200, y: 750, text: 'Gross order value' },
        { x: 320, y: 750, text: 'Service fee' },
        { x: 440, y: 750, text: 'Net revenue' },
        { x: 40, y: 725, text: 'GF-101' },
        { x: 120, y: 725, text: '11:15' },
        { x: 200, y: 725, text: 'Rp45.000' },
        { x: 320, y: 725, text: '-Rp6.750' },
        { x: 440, y: 725, text: 'Rp38.250' },
        { x: 40, y: 40, text: 'Page 1 of 2' },
      ],
      [
        { x: 40, y: 800, text: 'Page 2 of 2' },
        // Repeated header on page 2
        { x: 40, y: 750, text: 'Order ID' },
        { x: 120, y: 750, text: 'Delivered' },
        { x: 200, y: 750, text: 'Gross order value' },
        { x: 320, y: 750, text: 'Service fee' },
        { x: 440, y: 750, text: 'Net revenue' },
        { x: 40, y: 725, text: 'GF-102' },
        { x: 120, y: 725, text: '19:40' },
        { x: 200, y: 725, text: 'Rp30.000' },
        { x: 320, y: 725, text: '-Rp4.500' },
        { x: 440, y: 725, text: 'Rp25.500' },
        { x: 40, y: 690, text: 'Grand Total' },
        { x: 440, y: 690, text: 'Rp63.750' },
      ],
    ]);

    const result = await parseReportPDF(multiPagePdf, { fileName: 'multi-page.pdf' });
    expect(result.detectedPlatform?.platform).toBe('grabfood');
    expect(result.records).toHaveLength(2);
    expect(result.records.map((r) => r.platformOrderId)).toEqual(['GF-101', 'GF-102']);
    expect(result.records[0].netAmount + result.records[1].netAmount).toBe(63750);
  });

  it('detects platform from document content & headers even when the filename is misleading', async () => {
    const csvContent = [
      'Outlet GrabFood;Order ID;Delivered;Gross order value;Merchant promotion;Service fee;Net revenue',
      'Cireng;GF-776;2026-12-04 18:26;Rp38.000;-Rp9.300;-Rp5.740;Rp22.960',
    ].join('\n');

    const detected = detectMarketplacePlatform({
      textSample: csvContent,
      fileName: 'shopee-disguised-report.csv',
    });

    expect(detected.platform).toBe('grabfood');
    expect(detected.confidence).toBe('high');

    const shopeeFoodPdf = buildTestPdf([
      [
        { x: 40, y: 800, text: 'ShopeeFood Merchant Settlement Report' },
        { x: 40, y: 760, text: 'ID Pesanan' },
        { x: 160, y: 760, text: 'Tanggal Selesai' },
        { x: 290, y: 760, text: 'Nominal Pesanan' },
        { x: 400, y: 760, text: 'Komisi Platform' },
        { x: 495, y: 760, text: 'Pendapatan Bersih' },
        { x: 40, y: 735, text: 'SF-88912' },
        { x: 160, y: 735, text: '2026-12-04 14:10' },
        { x: 290, y: 735, text: 'Rp50.000' },
        { x: 400, y: 735, text: '-Rp10.000' },
        { x: 495, y: 735, text: 'Rp40.000' },
      ],
    ]);

    const pdfParsed = await parseReportPDF(shopeeFoodPdf, {
      fileName: 'laporan-tanpa-nama-platform.pdf',
    });
    expect(pdfParsed.detectedPlatform?.platform).toBe('shopeefood');
    expect(pdfParsed.records[0].platformOrderId).toBe('SF-88912');
    expect(pdfParsed.records[0].netAmount).toBe(40000);
  });

  it('rejects invalid file signatures, scanned textless PDFs, and corrupt documents', async () => {
    expect(validateFileSignature('pdf', new Uint8Array([0x50, 0x4b, 0x03, 0x04])).valid).toBe(false);
    expect(validateFileSignature('xlsx', Buffer.from('%PDF-1.4\n', 'utf8')).valid).toBe(false);
    expect(validateFileSignature('csv', new Uint8Array([0x41, 0x00, 0x42])).valid).toBe(false);

    const corruptResult = await parseReportPDF(new Uint8Array(Buffer.from('NOT_A_PDF', 'utf8')), {
      fileName: 'broken.pdf',
    });
    expect(corruptResult.records).toHaveLength(0);
    expect(corruptResult.errors[0].reason).toMatch(/tidak valid|rusak/i);

    const emptyScannedPdf = buildTestPdf([[]]);
    const scannedResult = await parseReportPDF(emptyScannedPdf, { fileName: 'scan.pdf' });
    expect(scannedResult.records).toHaveLength(0);
    expect(scannedResult.errors[0].reason).toMatch(/pindaian|tidak memiliki teks/i);
  });

  it('preserves ShopeeFood CSV parsing with metadata header skipping and GoFood table normalization without inventing product quantities', () => {
    const shopeeFoodCsv = [
      'ShopeeFood Partner Report',
      'Tipe Layanan: Delivery order',
      'Order ID,Tanggal Pesanan,Tipe Pesanan,Gross,Komisi,Bersih',
      'SF-2001,04/12/2026 12:30,Delivery order,Rp 42.000,-Rp 8.400,Rp 33.600',
      'SF-2002,04/12/2026 13:00,Delivery order,Rp 25.000,-Rp 5.000,Rp 20.000',
    ].join('\n');

    const csvParsed = parseReportCSV(shopeeFoodCsv, 'shopeefood');
    expect(csvParsed.errors).toHaveLength(0);
    expect(csvParsed.records).toHaveLength(2);
    expect(csvParsed.records[0].platformOrderId).toBe('SF-2001');
    expect(csvParsed.records[0].netAmount).toBe(33600);
    expect(csvParsed.records[0].productName).toBeUndefined();
    expect(csvParsed.records[0].quantity).toBeUndefined();

    const goFoodGrid = [
      ['GoBiz / GoFood Payout Detail'],
      ['No Pesanan', 'Waktu Transaksi', 'Nilai Penjualan', 'Potongan Promo', 'Biaya Layanan', 'Total Diterima'],
      ['F-991827', '2026-12-04 19:05:00', 'Rp 60.000', '-Rp 5.000', '-Rp 12.000', 'Rp 43.000'],
    ];
    const goFoodDetected = detectMarketplacePlatform({
      textSample: goFoodGrid.map((r) => r.join(' ')).join('\n'),
      rows: goFoodGrid,
    });
    expect(goFoodDetected.platform).toBe('gofood');

    const goFoodParsed = parseTabularMarketplaceRows(goFoodGrid, 'gofood', undefined, {
      detectedPlatform: goFoodDetected,
    });
    expect(goFoodParsed.errors).toHaveLength(0);
    expect(goFoodParsed.records).toHaveLength(1);
    expect(goFoodParsed.records[0].platformOrderId).toBe('F-991827');
    expect(goFoodParsed.records[0].netAmount).toBe(43000);
  });
});
