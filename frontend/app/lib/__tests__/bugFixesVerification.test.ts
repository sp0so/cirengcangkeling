import { describe, expect, it } from 'vitest';
import {
  formatExpenseCategoryLabel,
  formatMovementSourceLabel,
  formatMovementTypeLabel,
  getJakartaDateRange,
  getJakartaDateString,
} from '../formatters';
import {
  calculateCartTotals,
  calculatePaymentChange,
  calculateShiftDifference,
} from '../calculations';
import { buildThermalReceiptHtml } from '../thermalReceipt';
import { ownerService } from '@backend/services/ownerService';

describe('PRD-BugFixing Verification Suite', () => {
  it('replaces all internal movement and expense codes with readable Indonesian labels (BUG-O14)', () => {
    expect(formatMovementTypeLabel('purchase')).toBe('Penerimaan Stok');
    expect(formatMovementTypeLabel('purchase_in')).toBe('Penerimaan Stok');
    expect(formatMovementTypeLabel('production_in')).toBe('Hasil Produksi');
    expect(formatMovementTypeLabel('production_out')).toBe('Pemakaian Bahan Baku');
    expect(formatMovementTypeLabel('pos_sale_out')).toBe('Penjualan POS');
    expect(formatMovementTypeLabel('stock_adjustment')).toBe('Penyesuaian Stok');

    expect(formatMovementSourceLabel('sales_transaction')).toBe('Transaksi POS');
    expect(formatMovementSourceLabel('stock_adjustment')).toBe('Penyesuaian Stok');
    expect(formatMovementSourceLabel('production')).toBe('Batch Produksi');

    expect(formatExpenseCategoryLabel('bahan_baku')).toBe('Bahan Baku');
    expect(formatExpenseCategoryLabel('operasional')).toBe('Operasional');
    expect(formatExpenseCategoryLabel('gaji')).toBe('Gaji Staf');
  });

  it('computes POS cart totals, cash change, and shift difference accurately (K01/K03)', () => {
    const totals = calculateCartTotals(
      [
        { price: 15000, quantity: 2 },
        { price: 22000, quantity: 1 },
      ],
      2000
    );
    expect(totals.subtotal).toBe(52000);
    expect(totals.total).toBe(50000);

    const cashOk = calculatePaymentChange(50000, 'tunai', 100000);
    expect(cashOk.valid).toBe(true);
    expect(cashOk.change).toBe(50000);

    const cashShort = calculatePaymentChange(50000, 'tunai', 40000);
    expect(cashShort.valid).toBe(false);

    expect(calculateShiftDifference(350000, 350000)).toBe(0);
    expect(calculateShiftDifference(345000, 350000)).toBe(-5000);
  });

  it('enforces server-side/service validation on products, purchases, adjustments, expenses, and staff', async () => {
    await expect(
      ownerService.saveProduct({
        sku: '',
        name: 'Cireng Test',
        categoryId: '',
        sellingPrice: 15000,
        unit: 'porsi',
        minStock: 5,
        isActive: true,
      })
    ).rejects.toThrow();

    await expect(
      ownerService.saveProduct({
        sku: 'CRG-NEG',
        name: 'Cireng Negatif',
        categoryId: '',
        sellingPrice: -1000,
        unit: 'porsi',
        minStock: 5,
        isActive: true,
      })
    ).rejects.toThrow();

    await expect(
      ownerService.saveProduct({
        sku: 'CRG-NOUNIT',
        name: 'Cireng Tanpa Satuan',
        categoryId: '',
        sellingPrice: 15000,
        unit: '   ',
        minStock: 5,
        isActive: true,
      })
    ).rejects.toThrow();

    await expect(
      ownerService.saveProduct({
        sku: 'CRG-NEGMIN',
        name: 'Cireng Min Negatif',
        categoryId: '',
        sellingPrice: 15000,
        unit: 'porsi',
        minStock: -2,
        isActive: true,
      })
    ).rejects.toThrow();

    await expect(
      ownerService.createCashierAccount({
        fullName: 'Kasir Uji',
        email: 'bukan-email-valid',
        password: 'password123',
      })
    ).rejects.toThrow();

    await expect(
      ownerService.receivePurchase({
        itemType: 'raw_material',
        itemId: '',
        quantity: 0,
        unitCost: 10000,
        purchaseDate: '2026-12-18',
        paymentStatus: 'paid',
        idempotencyKey: 'pur-test',
      })
    ).rejects.toThrow();

    await expect(
      ownerService.adjustStock({
        itemType: 'raw_material',
        itemId: 'mat-1',
        delta: 0,
        reason: 'Opname',
        idempotencyKey: 'adj-test',
      })
    ).rejects.toThrow();

    await expect(
      ownerService.createExpense({
        category: 'operasional',
        paymentMethod: 'cash',
        amount: 0,
        expenseDate: '2026-12-18',
        description: 'Listrik',
        idempotencyKey: 'exp-test',
      })
    ).rejects.toThrow();
  });

  it('computes Asia/Jakarta dates accurately even past 17:00 UTC (00:00 WIB)', () => {
    expect(getJakartaDateString(new Date('2026-12-18T18:00:00Z'))).toBe('2026-12-19');
    const range = getJakartaDateRange('today');
    expect(range.startDate).toBe(range.endDate);
  });

  it('builds 58mm thermal receipt HTML containing invoice, items, and totals', () => {
    const html = buildThermalReceiptHtml({
      id: 'tx-1',
      invoiceNumber: 'INV-20261218-0001',
      sessionId: 'shift-1',
      cashierId: 'kasir-1',
      cashierName: 'Yuni',
      occurredAt: '2026-12-18T12:30:00+07:00',
      channel: 'POS',
      items: [
        {
          productId: 'p-1',
          productName: 'Cireng Rujak Original',
          quantity: 2,
          unitPrice: 15000,
          subtotal: 30000,
        },
      ],
      subtotal: 30000,
      discount: 0,
      totalAmount: 30000,
      paymentMethod: 'tunai',
      amountPaid: 50000,
      changeAmount: 20000,
      status: 'completed',
    });

    expect(html).toContain('size: 58mm auto');
    expect(html).toContain('INV-20261218-0001');
    expect(html).toContain('Cireng Rujak Original');
    expect(html).toContain('Rp 30.000');
    expect(html).toContain('Rp 20.000');
  });
});
