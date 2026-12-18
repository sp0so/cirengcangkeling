import { createClient } from '@backend/supabase/client';
import { formatSequentialCode } from '@/app/lib/calculations';
import { getJakartaDateString } from '@/app/lib/formatters';
import type {
  CheckoutInput,
  PaginatedResult,
  ProductDTO,
  ReportFilter,
  ShiftDTO,
  TransactionDTO,
} from '@/app/lib/contracts';

function mapShiftRow(row: Record<string, unknown>, fallbackName = 'Kasir'): ShiftDTO {
  const profileObj = Array.isArray(row.profiles) ? row.profiles[0] : row.profiles;
  const profileName =
    profileObj && typeof profileObj === 'object' && 'full_name' in profileObj
      ? String((profileObj as { full_name?: string }).full_name || fallbackName)
      : fallbackName;

  const rawStatus = String(row.status || 'active');
  const status: ShiftDTO['status'] =
    rawStatus === 'active'
      ? 'open'
      : rawStatus === 'force_closed'
      ? 'force_closed'
      : 'closed';

  return {
    id: String(row.id),
    cashierId: String(row.user_id),
    cashierName: profileName,
    mode: row.mode === 'owner_kasir' ? 'owner_kasir' : 'kasir',
    status,
    openingCash: Number(row.opening_cash ?? 0),
    expectedCash: Number(row.expected_cash ?? Number(row.opening_cash ?? 0) + Number(row.total_cash_sales ?? 0) - Number(row.total_cash_expenses ?? 0) - Number(row.total_cash_refunds ?? 0)),
    actualCash: row.actual_cash !== null && row.actual_cash !== undefined ? Number(row.actual_cash) : null,
    difference:
      row.cash_difference !== null && row.cash_difference !== undefined
        ? Number(row.cash_difference)
        : null,
    openedAt: String(row.opened_at),
    closedAt: row.closed_at ? String(row.closed_at) : null,
    notes: row.force_close_reason
      ? String(row.force_close_reason)
      : row.notes
      ? String(row.notes)
      : null,
  };
}

export function mapTransactionRow(row: Record<string, unknown>): TransactionDTO {
  const profileObj = Array.isArray(row.profiles) ? row.profiles[0] : row.profiles;
  const cashierName =
    profileObj && typeof profileObj === 'object' && 'full_name' in profileObj
      ? String((profileObj as { full_name?: string }).full_name || 'Kasir')
      : 'Kasir';

  const detailRows = Array.isArray(row.sales_transaction_details)
    ? (row.sales_transaction_details as Array<Record<string, unknown>>)
    : [];

  return {
    id: String(row.id),
    invoiceNumber: String(row.invoice_number),
    sessionId: String(row.cashier_session_id),
    cashierId: String(row.user_id),
    cashierName,
    occurredAt: String(row.transaction_date || row.created_at),
    channel: 'POS',
    items: detailRows.map((d) => ({
      productId: String(d.product_id),
      productName: String(d.product_name),
      quantity: Number(d.quantity),
      unitPrice: Number(d.unit_price),
      subtotal: Number(d.subtotal),
    })),
    subtotal: Number(row.subtotal ?? 0),
    discount: Number(row.discount ?? 0),
    totalAmount: Number(row.total_amount ?? 0),
    paymentMethod:
      row.payment_method === 'qris'
        ? 'qris'
        : row.payment_method === 'transfer'
        ? 'transfer'
        : 'tunai',
    amountPaid: Number(row.amount_paid ?? 0),
    changeAmount: Number(row.change_amount ?? 0),
    status:
      row.status === 'cancelled'
        ? 'cancelled'
        : row.status === 'refunded'
        ? 'refunded'
        : 'completed',
  };
}

export const cashierService = {
  async listPosProducts(): Promise<ProductDTO[]> {
    const supabase = createClient();
    const { data, error } = await supabase
      .from('products')
      .select('id, code, name, category_id, selling_price, unit, stock, min_stock, image_url, is_active, product_categories(name)')
      .eq('is_active', true)
      .order('name');

    if (error) {
      throw new Error(`Gagal memuat produk kasir: ${error.message}`);
    }

    return (data || []).map((row) => {
      const cat = Array.isArray(row.product_categories)
        ? row.product_categories[0]
        : row.product_categories;
      const categoryName = cat?.name || 'Siap Makan';
      return {
        id: row.id,
        sku: row.code,
        name: row.name,
        categoryId: row.category_id || '',
        categoryName,
        sellingPrice: Number(row.selling_price),
        unit: row.unit || 'porsi',
        stock: Number(row.stock ?? 0),
        minStock: Number(row.min_stock ?? 0),
        imageUrl:
          row.image_url && (row.image_url.startsWith('/images/') || row.image_url.startsWith('https://'))
            ? row.image_url
            : categoryName.toLowerCase().includes('frozen')
            ? '/images/cireng-rujak-frozen.jpg'
            : '/images/cireng-rujak-original.jpg',
        isActive: Boolean(row.is_active),
      };
    });
  },

  async getActiveShift(): Promise<ShiftDTO | null> {
    const supabase = createClient();
    const { data, error } = await supabase
      .from('cashier_sessions')
      .select('*, profiles!cashier_sessions_user_id_fkey(full_name)')
      .eq('status', 'active')
      .limit(1)
      .maybeSingle();

    if (error) {
      throw new Error(`Gagal memeriksa shift aktif: ${error.message}`);
    }
    if (!data) return null;
    return mapShiftRow(data as Record<string, unknown>);
  },

  async listShiftHistory(params?: {
    ownOnly?: boolean;
    page?: number;
    pageSize?: number;
  }): Promise<PaginatedResult<ShiftDTO>> {
    const supabase = createClient();
    const page = params?.page ?? 1;
    const pageSize = params?.pageSize ?? 20;
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;

    let query = supabase
      .from('cashier_sessions')
      .select('*, profiles!cashier_sessions_user_id_fkey(full_name)', { count: 'exact' })
      .order('opened_at', { ascending: false })
      .range(from, to);

    if (params?.ownOnly) {
      const { data: userRes } = await supabase.auth.getUser();
      if (!userRes.user) {
        throw new Error('Sesi autentikasi berakhir. Silakan login kembali.');
      }
      query = query.eq('user_id', userRes.user.id);
    }

    const { data, count, error } = await query;
    if (error) {
      throw new Error(`Gagal memuat riwayat shift: ${error.message}`);
    }

    return {
      items: (data || []).map((row) => mapShiftRow(row as Record<string, unknown>)),
      totalCount: count ?? 0,
      page,
      pageSize,
    };
  },

  async openShift(openingCash: number, notes?: string, mode: 'kasir' | 'owner_kasir' = 'kasir'): Promise<ShiftDTO> {
    if (!Number.isFinite(openingCash) || openingCash < 0) {
      throw new Error('Modal kas awal tidak boleh bernilai negatif.');
    }

    const supabase = createClient();
    const { data: userRes } = await supabase.auth.getUser();
    if (!userRes.user) {
      throw new Error('Sesi autentikasi tidak ditemukan.');
    }

    const { data: activeCheck, error: activeError } = await supabase
      .from('cashier_sessions')
      .select('id, user_id')
      .eq('status', 'active')
      .limit(1)
      .maybeSingle();

    if (activeError) {
      throw new Error(`Gagal memverifikasi status shift: ${activeError.message}`);
    }
    if (activeCheck) {
      throw new Error('Sudah ada shift kasir yang sedang aktif. Tutup shift aktif sebelum membuka shift baru.');
    }

    const now = new Date();
    const dateKey = getJakartaDateString(now).replace(/-/g, '');
    const seqSuffix = Math.floor((now.getTime() % 100000) / 10);
    const sessionCode = formatSequentialCode('SHF', dateKey, seqSuffix, 4);

    const { data, error } = await supabase
      .from('cashier_sessions')
      .insert({
        session_code: sessionCode,
        user_id: userRes.user.id,
        mode,
        status: 'active',
        opening_cash: openingCash,
        notes: notes?.trim() || null,
      })
      .select('*, profiles!cashier_sessions_user_id_fkey(full_name)')
      .single();

    if (error) {
      throw new Error(`Gagal membuka shift kasir: ${error.message}`);
    }

    return mapShiftRow(data as Record<string, unknown>);
  },

  async closeShift(
    sessionId: string,
    actualCash: number,
    notes?: string,
    isForceClose = false,
    forceReason?: string
  ): Promise<ShiftDTO> {
    if (!Number.isFinite(actualCash) || actualCash < 0) {
      throw new Error('Kas fisik aktual harus bernilai 0 atau lebih.');
    }
    if (isForceClose && !forceReason?.trim()) {
      throw new Error('Alasan force close wajib diisi.');
    }

    const supabase = createClient();
    const { data: userRes } = await supabase.auth.getUser();
    if (!userRes.user) {
      throw new Error('Sesi autentikasi tidak ditemukan.');
    }

    const { error: rpcError } = await supabase.rpc('close_cashier_shift', {
      p_session_id: sessionId,
      p_actual_cash: actualCash,
      p_notes: notes?.trim() || null,
      p_closed_by: userRes.user.id,
      p_is_force_close: isForceClose,
      p_force_reason: forceReason?.trim() || null,
    });

    if (rpcError) {
      throw new Error(rpcError.message || 'Gagal menutup shift kasir.');
    }

    const { data: updated, error: fetchError } = await supabase
      .from('cashier_sessions')
      .select('*, profiles!cashier_sessions_user_id_fkey(full_name)')
      .eq('id', sessionId)
      .single();

    if (fetchError || !updated) {
      throw new Error('Shift ditutup, tetapi ringkasan terbaru gagal dimuat.');
    }

    return mapShiftRow(updated as Record<string, unknown>);
  },

  // BACKEND REQUIRED: Patch process_pos_checkout RPC to resolve unit_price server-side from DB products
  async checkout(input: CheckoutInput): Promise<TransactionDTO> {
    if (input.items.length === 0) {
      throw new Error('Keranjang transaksi masih kosong.');
    }

    const supabase = createClient();
    const { data: userRes } = await supabase.auth.getUser();
    if (!userRes.user) {
      throw new Error('Sesi autentikasi tidak ditemukan. Silakan login kembali.');
    }

    const { data: sessionRow } = await supabase
      .from('cashier_sessions')
      .select('id, user_id, status')
      .eq('id', input.sessionId)
      .maybeSingle();

    if (!sessionRow || sessionRow.status !== 'active') {
      throw new Error('Shift kasir tidak aktif. Buka shift terlebih dahulu sebelum melakukan transaksi.');
    }
    if (sessionRow.user_id !== userRes.user.id) {
      throw new Error('Transaksi ditolak: shift kasir yang sedang aktif dimiliki oleh akun lain.');
    }

    // Re-query authoritative active product prices immediately before checkout RPC
    const productIds = input.items.map((item) => item.productId);
    const { data: products, error: prodError } = await supabase
      .from('products')
      .select('id, name, selling_price, stock, is_active')
      .in('id', productIds);

    if (prodError || !products) {
      throw new Error('Gagal memverifikasi harga produk terbaru dari server.');
    }

    const productMap = new Map(products.map((p) => [p.id, p]));
    const rpcItems = input.items.map((item) => {
      const prod = productMap.get(item.productId);
      if (!prod || !prod.is_active) {
        throw new Error('Salah satu produk tidak lagi aktif.');
      }
      if (Number(prod.stock) < item.quantity) {
        throw new Error(`Stok ${prod.name} tidak mencukupi (tersisa ${prod.stock}).`);
      }
      return {
        product_id: prod.id,
        product_name: prod.name,
        quantity: item.quantity,
        unit_price: Number(prod.selling_price),
      };
    });

    const { data: rpcData, error: rpcError } = await supabase.rpc('process_pos_checkout', {
      p_session_id: input.sessionId,
      p_user_id: userRes.user.id,
      p_items: rpcItems,
      p_payment_method: input.paymentMethod,
      p_amount_paid: input.amountPaid,
      p_discount: input.discount ?? 0,
      p_notes: null,
      p_idempotency_key: input.idempotencyKey,
    });

    if (rpcError) {
      throw new Error(rpcError.message || 'Gagal memproses transaksi POS.');
    }

    const txId =
      rpcData && typeof rpcData === 'object' && 'transaction_id' in rpcData
        ? String((rpcData as { transaction_id: string }).transaction_id)
        : null;

    if (!txId) {
      throw new Error('Transaksi diproses tetapi ID transaksi tidak dikembalikan server.');
    }

    const { data: txRow, error: txError } = await supabase
      .from('sales_transactions')
      .select('*, profiles!sales_transactions_user_id_fkey(full_name), sales_transaction_details(*)')
      .eq('id', txId)
      .single();

    if (txError || !txRow) {
      throw new Error('Transaksi tersimpan, namun rincian struk gagal dimuat.');
    }

    return mapTransactionRow(txRow as Record<string, unknown>);
  },

  async listTransactions(params?: {
    ownOnly?: boolean;
    filter?: ReportFilter;
  }): Promise<PaginatedResult<TransactionDTO>> {
    const supabase = createClient();
    const page = params?.filter?.page ?? 1;
    const pageSize = params?.filter?.pageSize ?? 25;
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;

    let query = supabase
      .from('sales_transactions')
      .select('*, profiles!sales_transactions_user_id_fkey(full_name), sales_transaction_details(*)', {
        count: 'exact',
      })
      .order('transaction_date', { ascending: false })
      .range(from, to);

    if (params?.ownOnly) {
      const { data: userRes } = await supabase.auth.getUser();
      if (!userRes.user) {
        throw new Error('Sesi autentikasi berakhir. Silakan login kembali.');
      }
      query = query.eq('user_id', userRes.user.id);
    }

    if (params?.filter?.startDate) {
      query = query.gte('transaction_date', `${params.filter.startDate}T00:00:00`);
    }
    if (params?.filter?.endDate) {
      query = query.lte('transaction_date', `${params.filter.endDate}T23:59:59`);
    }

    const { data, count, error } = await query;
    if (error) {
      throw new Error(`Gagal memuat riwayat transaksi: ${error.message}`);
    }

    return {
      items: (data || []).map((row) => mapTransactionRow(row as Record<string, unknown>)),
      totalCount: count ?? 0,
      page,
      pageSize,
    };
  },
};
