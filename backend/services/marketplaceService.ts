import { getClientSafe } from './supabaseService';
import {
  parseReportCSV as sharedParseReportCSV,
  type MarketplaceOrderRecord,
  type MarketplaceParseError,
  type MarketplaceParseResult,
} from '../core/marketplaceParser';

export type { MarketplaceOrderRecord, MarketplaceParseError, MarketplaceParseResult };

export const marketplaceService = {
  /**
   * Parses CSV content from GoFood, GrabFood, ShopeeFood, or Shopee exports.
   * Rejects malformed/empty rows without fabricating dummy defaults.
   */
  parseReportCSV(
    csvContent: string,
    platform: 'gofood' | 'grabfood' | 'shopeefood' | 'shopee'
  ): MarketplaceParseResult {
    return sharedParseReportCSV(csvContent, platform);
  },

  async importBatch(
    platform: 'gofood' | 'grabfood' | 'shopeefood' | 'shopee',
    fileName: string,
    fileSize: number,
    records: MarketplaceOrderRecord[],
    userId?: string
  ) {
    const supabase = getClientSafe();
    if (!supabase) return null;

    if (records.length === 0) {
      throw new Error('Tidak ada data transaksi valid untuk diimpor.');
    }

    const totalGross = records.reduce((sum, r) => sum + r.grossAmount, 0);
    const totalDiscounts = records.reduce((sum, r) => sum + r.discountAmount, 0);
    const totalFees = records.reduce((sum, r) => sum + r.platformFee, 0);
    const totalNet = records.reduce((sum, r) => sum + r.netAmount, 0);

    const { data: batch, error: batchErr } = await supabase
      .from('marketplace_import_batches')
      .insert({
        platform,
        file_name: fileName,
        file_size: fileSize,
        total_orders: records.length,
        total_gross_sales: totalGross,
        total_discounts: totalDiscounts,
        total_platform_fees: totalFees,
        total_net_revenue: totalNet,
        uploaded_by: userId || null,
      })
      .select()
      .single();

    if (batchErr) throw batchErr;

    for (const rec of records) {
      const { data: sale } = await supabase
        .from('marketplace_sales')
        .upsert(
          {
            import_batch_id: batch.id,
            platform,
            platform_order_id: rec.platformOrderId,
            order_date: rec.orderDate,
            gross_amount: rec.grossAmount,
            discount_amount: rec.discountAmount,
            platform_fee: rec.platformFee,
            net_amount: rec.netAmount,
            customer_name: rec.customerName || 'Pelanggan Online',
          },
          { onConflict: 'platform,platform_order_id', ignoreDuplicates: true }
        )
        .select()
        .maybeSingle();

      if (sale && rec.productName) {
        await supabase.from('marketplace_sales_details').insert({
          marketplace_sale_id: sale.id,
          product_name: rec.productName,
          quantity: rec.quantity || 1,
          unit_price: rec.unitPrice || rec.grossAmount,
          subtotal: rec.grossAmount,
        });
      }
    }

    return batch;
  },

  async getMasterSalesSummary() {
    const supabase = getClientSafe();
    if (!supabase) return null;

    const { data, error } = await supabase
      .from('marketplace_import_batches')
      .select('*, marketplace_sales(*, marketplace_sales_details(*))')
      .order('created_at', { ascending: false });

    if (error) return null;
    return data;
  },
};
