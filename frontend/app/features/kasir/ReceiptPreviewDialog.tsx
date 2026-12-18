'use client';

import React from 'react';
import type { TransactionDTO } from '../../lib/contracts';
import { formatCurrency, formatDateTime } from '../../lib/formatters';
import { printThermalReceipt } from '../../lib/thermalReceipt';
import { Dialog } from '../../components/ui/Dialog';
import { Button } from '../../components/ui/Button';
import { IconCheckCircle, IconPrint } from '../../components/Icons';

export interface ReceiptPreviewDialogProps {
  transaction: TransactionDTO | null;
  onClose: () => void;
  title?: string;
  showSuccessBanner?: boolean;
  closeLabel?: string;
  printLabel?: string;
}

export function ReceiptPreviewDialog({
  transaction,
  onClose,
  title,
  showSuccessBanner = false,
  closeLabel = 'Tutup',
  printLabel = 'Cetak Struk Termal',
}: ReceiptPreviewDialogProps) {
  return (
    <Dialog
      open={Boolean(transaction)}
      onClose={onClose}
      title={title ?? (transaction ? `Struk ${transaction.invoiceNumber}` : 'Struk Transaksi')}
      size="sm"
    >
      {transaction && (
        <div className="flex flex-col gap-4 print-report-content">
          {showSuccessBanner && (
            <div className="flex items-center gap-2 text-[#156C3B] font-semibold text-sm">
              <IconCheckCircle size={18} />
              Pembayaran Tercatat
            </div>
          )}
          <div className="rounded-[16px] bg-[#FAF5FA] border border-[#EAD7E8] p-4 text-xs flex flex-col gap-2 font-mono">
            <div className="text-center border-b border-dashed border-[#DFC8DD] pb-2">
              <p className="font-bold text-sm text-[#231821]">CIRENG CANGKELING</p>
              <p className="text-[#6B5A68]">{transaction.invoiceNumber}</p>
              <p className="text-[#6B5A68]">{formatDateTime(transaction.occurredAt)}</p>
            </div>
            {transaction.items.map((item, idx) => (
              <div key={`${item.productId}-${idx}`} className="flex justify-between gap-2">
                <span>
                  {item.productName} ({item.quantity}x)
                </span>
                <span className="tabular-nums">{formatCurrency(item.subtotal)}</span>
              </div>
            ))}
            <div className="border-t border-dashed border-[#DFC8DD] pt-2 flex flex-col gap-1">
              {transaction.discount > 0 && (
                <div className="flex justify-between">
                  <span>Diskon</span>
                  <span className="tabular-nums">-{formatCurrency(transaction.discount)}</span>
                </div>
              )}
              <div className="flex justify-between font-bold text-[#231821]">
                <span>TOTAL ({transaction.paymentMethod.toUpperCase()})</span>
                <span className="tabular-nums">{formatCurrency(transaction.totalAmount)}</span>
              </div>
              <div className="flex justify-between">
                <span>Bayar</span>
                <span className="tabular-nums">{formatCurrency(transaction.amountPaid)}</span>
              </div>
              <div className="flex justify-between">
                <span>Kembali</span>
                <span className="tabular-nums">{formatCurrency(transaction.changeAmount)}</span>
              </div>
            </div>
          </div>
          <div className="report-print-hide flex justify-end gap-2">
            <Button
              variant="outline"
              onClick={() => printThermalReceipt(transaction)}
              leftIcon={<IconPrint size={15} />}
            >
              {printLabel}
            </Button>
            <Button variant="primary" onClick={onClose}>
              {closeLabel}
            </Button>
          </div>
        </div>
      )}
    </Dialog>
  );
}
