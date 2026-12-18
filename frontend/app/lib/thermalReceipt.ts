import type { TransactionDTO } from './contracts';
import { formatCurrency, formatDateTime } from './formatters';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildThermalReceiptHtml(tx: TransactionDTO): string {
  const itemsHtml = tx.items
    .map(
      (item) => `
      <div class="item">
        <div class="item-name">${escapeHtml(item.productName)}</div>
        <div class="row">
          <span>${item.quantity} x ${escapeHtml(formatCurrency(item.unitPrice))}</span>
          <span>${escapeHtml(formatCurrency(item.subtotal))}</span>
        </div>
      </div>`
    )
    .join('');

  const discountRow =
    tx.discount > 0
      ? `<div class="row"><span>Diskon</span><span>-${escapeHtml(formatCurrency(tx.discount))}</span></div>`
      : '';

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <title>Struk ${escapeHtml(tx.invoiceNumber)}</title>
  <style>
    @page {
      size: 58mm auto;
      margin: 2mm;
    }
    * {
      box-sizing: border-box;
    }
    html, body {
      margin: 0;
      padding: 0;
      width: 54mm;
      background: #ffffff;
      color: #000000;
      font-family: 'Courier New', Courier, monospace;
      font-size: 11px;
      line-height: 1.35;
    }
    .receipt {
      width: 100%;
      padding: 2mm 0;
    }
    .center {
      text-align: center;
    }
    .brand {
      font-size: 13px;
      font-weight: 700;
      letter-spacing: 0.5px;
    }
    .muted {
      font-size: 10px;
    }
    .divider {
      border-top: 1px dashed #000000;
      margin: 6px 0;
    }
    .row {
      display: flex;
      justify-content: space-between;
      gap: 6px;
    }
    .bold {
      font-weight: 700;
    }
    .item {
      margin-bottom: 4px;
    }
    .item-name {
      font-weight: 600;
      word-break: break-word;
    }
    .footer {
      margin-top: 8px;
      text-align: center;
      font-size: 10px;
    }
  </style>
</head>
<body>
  <div class="receipt">
    <div class="center">
      <div class="brand">CIRENG CANGKELING</div>
      <div class="muted">Jl. Parangtritis</div>
    </div>
    <div class="divider"></div>
    <div class="muted">
      <div>No: ${escapeHtml(tx.invoiceNumber)}</div>
      <div>Tgl: ${escapeHtml(formatDateTime(tx.occurredAt))}</div>
      <div>Kasir: ${escapeHtml(tx.cashierName || 'Kasir')}</div>
    </div>
    <div class="divider"></div>
    ${itemsHtml}
    <div class="divider"></div>
    <div class="row"><span>Subtotal</span><span>${escapeHtml(formatCurrency(tx.subtotal))}</span></div>
    ${discountRow}
    <div class="row bold"><span>TOTAL (${escapeHtml(tx.paymentMethod.toUpperCase())})</span><span>${escapeHtml(formatCurrency(tx.totalAmount))}</span></div>
    <div class="row"><span>Bayar</span><span>${escapeHtml(formatCurrency(tx.amountPaid))}</span></div>
    <div class="row"><span>Kembali</span><span>${escapeHtml(formatCurrency(tx.changeAmount))}</span></div>
    <div class="divider"></div>
    <div class="footer">
      <div>Terima kasih atas pembelian Anda!</div>
      <div>Yang Kamu Ingin, Kita Adain!</div>
    </div>
  </div>
</body>
</html>`;
}

export function printThermalReceipt(tx: TransactionDTO): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  const html = buildThermalReceiptHtml(tx);
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.setAttribute('aria-hidden', 'true');
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc || !iframe.contentWindow) {
    document.body.removeChild(iframe);
    return;
  }

  doc.open();
  doc.write(html);
  doc.close();

  const cleanup = () => {
    window.setTimeout(() => {
      if (iframe.parentNode) {
        iframe.parentNode.removeChild(iframe);
      }
    }, 500);
  };

  iframe.contentWindow.onafterprint = cleanup;
  window.setTimeout(() => {
    iframe.contentWindow?.focus();
    iframe.contentWindow?.print();
    window.setTimeout(cleanup, 2000);
  }, 100);
}
