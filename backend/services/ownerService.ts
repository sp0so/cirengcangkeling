import { createClient } from '@backend/supabase/client';
import { formatSequentialCode } from '@/app/lib/calculations';
import { parseReportCSV } from '@/app/lib/csvParser';
import type {
  BusinessProfileSettingsDTO,
  ExpenseDTO,
  ExpenseInput,
  FinanceSummaryDTO,
  ImportPreviewResult,
  ImportRowPreview,
  MarketplaceBatchDTO,
  OrderPlatform,
  OwnerDashboardDTO,
  PaginatedResult,
  ProductDTO,
  ProductSaveInput,
  ProductionInput,
  PurchaseInput,
  RawMaterialDTO,
  ReportFilter,
  SalesTrendPoint,
  StockAdjustmentInput,
  StockMovementDTO,
  UserPermissions,
  UserSession,
} from '@/app/lib/contracts';

function toLocalIsoDate(date: Date): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export const ownerService = {
  async getDashboardOverview(): Promise<OwnerDashboardDTO> {
    const supabase = createClient();
    const today = new Date();
    const sevenDaysAgo = new Date(today);
    sevenDaysAgo.setDate(today.getDate() - 6);
    const todayIso = toLocalIsoDate(today);
    const startIso = toLocalIsoDate(sevenDaysAgo);

    const [txRes, prodRes, matRes, mktRes] = await Promise.all([
      supabase
        .from('sales_transactions')
        .select('transaction_date, total_amount, status')
        .gte('transaction_date', `${startIso}T00:00:00`)
        .eq('status', 'completed'),
      supabase
        .from('products')
        .select('id, code, name, category_id, selling_price, estimated_hpp, unit, stock, min_stock, image_url, is_active, product_categories(name)')
        .eq('is_active', true),
      supabase
        .from('raw_materials')
        .select('id, code, name, unit, stock, min_stock, cost_per_unit')
        .eq('is_active', true),
      supabase
        .from('marketplace_import_batches')
        .select('id')
        .limit(1),
    ]);

    if (txRes.error || prodRes.error || matRes.error) {
      throw new Error('Sebagian ringkasan dashboard belum tersedia dari database.');
    }

    const txRows = txRes.data || [];
    const trendMap = new Map<string, SalesTrendPoint>();
    for (let i = 6; i >= 0; i -= 1) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const iso = toLocalIsoDate(d);
      trendMap.set(iso, {
        isoDate: iso,
        dateLabel: d.toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric' }),
        totalSales: 0,
        orderCount: 0,
      });
    }

    let todaySales = 0;
    let todayOrders = 0;
    for (const row of txRows) {
      const iso = String(row.transaction_date).slice(0, 10);
      const amt = Number(row.total_amount ?? 0);
      if (iso === todayIso) {
        todaySales += amt;
        todayOrders += 1;
      }
      const pt = trendMap.get(iso);
      if (pt) {
        pt.totalSales += amt;
        pt.orderCount += 1;
      }
    }

    const products: ProductDTO[] = (prodRes.data || []).map((row) => {
      const cat = Array.isArray(row.product_categories)
        ? row.product_categories[0]
        : row.product_categories;
      return {
        id: row.id,
        sku: row.code,
        name: row.name,
        categoryId: row.category_id || '',
        categoryName: cat?.name || 'Siap Makan',
        sellingPrice: Number(row.selling_price),
        unit: row.unit || 'porsi',
        stock: Number(row.stock ?? 0),
        minStock: Number(row.min_stock ?? 0),
        imageUrl: row.image_url || '/images/cireng-rujak-original.jpg',
        isActive: Boolean(row.is_active),
      };
    });

    const materials: RawMaterialDTO[] = (matRes.data || []).map((row) => ({
      id: row.id,
      code: row.code,
      name: row.name,
      unit: row.unit,
      stock: Number(row.stock ?? 0),
      minStock: Number(row.min_stock ?? 0),
      lastPurchaseCost: row.cost_per_unit !== null ? Number(row.cost_per_unit) : null,
    }));

    const hppKnownCount = (prodRes.data || []).filter((p) => Number(p.estimated_hpp ?? 0) > 0).length;
    const hasHppCoverage = hppKnownCount > 0;

    return {
      todaySales,
      todayOrders,
      grossMarginLabel: hasHppCoverage
        ? `Estimasi HPP tersedia (${hppKnownCount}/${products.length} produk)`
        : 'Data HPP belum lengkap',
      estimatedProfit: null,
      lowStockProducts: products.filter((p) => p.stock <= p.minStock),
      lowStockMaterials: materials.filter((m) => m.stock <= m.minStock),
      salesTrend7d: Array.from(trendMap.values()),
      hasMarketplaceCoverage: (mktRes.data || []).length > 0,
      hasHppCoverage,
    };
  },

  async listProducts(params?: { search?: string; category?: string }): Promise<ProductDTO[]> {
    const supabase = createClient();
    const { data, error } = await supabase
      .from('products')
      .select('id, code, name, category_id, selling_price, unit, stock, min_stock, image_url, is_active, product_categories(name), recipes(id)')
      .order('name');

    if (error) {
      throw new Error(`Gagal memuat daftar produk: ${error.message}`);
    }

    let items: ProductDTO[] = (data || []).map((row) => {
      const cat = Array.isArray(row.product_categories)
        ? row.product_categories[0]
        : row.product_categories;
      const recipes = Array.isArray(row.recipes) ? row.recipes : row.recipes ? [row.recipes] : [];
      return {
        id: row.id,
        sku: row.code,
        name: row.name,
        categoryId: row.category_id || '',
        categoryName: cat?.name || 'Siap Makan',
        sellingPrice: Number(row.selling_price),
        unit: row.unit || 'porsi',
        stock: Number(row.stock ?? 0),
        minStock: Number(row.min_stock ?? 0),
        imageUrl: row.image_url || '/images/cireng-rujak-original.jpg',
        isActive: Boolean(row.is_active),
        hasRecipe: recipes.length > 0,
      };
    });

    if (params?.search?.trim()) {
      const q = params.search.trim().toLowerCase();
      items = items.filter((p) => p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q));
    }
    if (params?.category && params.category !== 'all') {
      items = items.filter((p) => p.categoryName.toLowerCase() === params.category!.toLowerCase());
    }
    return items;
  },

  async listCategories(): Promise<Array<{ id: string; name: string }>> {
    const supabase = createClient();
    const { data, error } = await supabase
      .from('product_categories')
      .select('id, name')
      .eq('is_active', true)
      .order('name');

    if (error) {
      throw new Error(`Gagal memuat kategori produk: ${error.message}`);
    }
    return (data || []).map((c) => ({ id: c.id, name: c.name }));
  },

  async saveProduct(input: ProductSaveInput): Promise<ProductDTO> {
    if (!input.name.trim() || !input.sku.trim()) {
      throw new Error('SKU dan nama produk wajib diisi.');
    }
    if (!Number.isFinite(input.sellingPrice) || input.sellingPrice < 0) {
      throw new Error('Harga jual harus bernilai 0 atau lebih.');
    }

    const supabase = createClient();
    if (input.id) {
      const { error } = await supabase
        .from('products')
        .update({
          code: input.sku.trim(),
          name: input.name.trim(),
          category_id: input.categoryId || null,
          selling_price: input.sellingPrice,
          unit: input.unit.trim() || 'porsi',
          min_stock: Math.max(0, Math.round(input.minStock)),
          image_url: input.imageUrl?.trim() || null,
          is_active: input.isActive,
        })
        .eq('id', input.id);

      if (error) {
        throw new Error(`Gagal memperbarui produk: ${error.message}`);
      }
    } else {
      const { error } = await supabase.from('products').insert({
        code: input.sku.trim(),
        name: input.name.trim(),
        category_id: input.categoryId || null,
        selling_price: input.sellingPrice,
        unit: input.unit.trim() || 'porsi',
        stock: 0,
        min_stock: Math.max(0, Math.round(input.minStock)),
        image_url: input.imageUrl?.trim() || null,
        is_active: input.isActive,
      });

      if (error) {
        throw new Error(`Gagal menambahkan produk baru: ${error.message}`);
      }
    }

    const all = await this.listProducts({ search: input.sku.trim() });
    const found = all.find((p) => p.sku === input.sku.trim());
    if (!found) {
      throw new Error('Produk tersimpan, tetapi gagal dimuat ulang.');
    }
    return found;
  },

  async archiveProduct(productId: string, nextActive: boolean): Promise<void> {
    const supabase = createClient();
    const { error } = await supabase
      .from('products')
      .update({ is_active: nextActive })
      .eq('id', productId);

    if (error) {
      throw new Error(`Gagal mengubah status produk: ${error.message}`);
    }
  },

  async listRawMaterials(): Promise<RawMaterialDTO[]> {
    const supabase = createClient();
    const { data, error } = await supabase
      .from('raw_materials')
      .select('id, code, name, unit, stock, min_stock, cost_per_unit')
      .eq('is_active', true)
      .order('name');

    if (error) {
      throw new Error(`Gagal memuat bahan baku: ${error.message}`);
    }

    return (data || []).map((row) => ({
      id: row.id,
      code: row.code,
      name: row.name,
      unit: row.unit,
      stock: Number(row.stock ?? 0),
      minStock: Number(row.min_stock ?? 0),
      lastPurchaseCost: row.cost_per_unit !== null ? Number(row.cost_per_unit) : null,
    }));
  },

  async listStockMovements(params?: {
    page?: number;
    pageSize?: number;
  }): Promise<PaginatedResult<StockMovementDTO>> {
    const supabase = createClient();
    const page = params?.page ?? 1;
    const pageSize = params?.pageSize ?? 25;
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;

    const { data, count, error } = await supabase
      .from('inventory_movements')
      .select('*, profiles!inventory_movements_created_by_fkey(full_name)', { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(from, to);

    if (error) {
      throw new Error(`Gagal memuat riwayat mutasi stok: ${error.message}`);
    }

    const items: StockMovementDTO[] = (data || []).map((row) => {
      const profileObj = Array.isArray(row.profiles) ? row.profiles[0] : row.profiles;
      const actorName =
        profileObj && typeof profileObj === 'object' && 'full_name' in profileObj
          ? String((profileObj as { full_name?: string }).full_name || 'Sistem')
          : 'Sistem';
      const mvType = String(row.movement_type);
      const normalizedType: StockMovementDTO['movementType'] =
        mvType === 'purchase' || mvType === 'purchase_in'
          ? 'purchase'
          : mvType === 'production_in'
          ? 'production_in'
          : mvType === 'production_out'
          ? 'production_out'
          : mvType === 'sale' || mvType === 'pos_sale_out'
          ? 'sale'
          : 'adjustment';

      return {
        id: String(row.id),
        occurredAt: String(row.created_at),
        itemType: row.item_type === 'raw_material' ? 'raw_material' : 'finished_good',
        itemName: String(row.item_name),
        movementType: normalizedType,
        delta: Number(row.quantity_change),
        previousStock: Number(row.previous_stock),
        currentStock: Number(row.current_stock),
        unit: row.item_type === 'raw_material' ? 'unit' : 'porsi',
        actorName,
        source: String(row.reference_type || normalizedType),
        reason: row.reason ? String(row.reason) : null,
      };
    });

    return {
      items,
      totalCount: count ?? 0,
      page,
      pageSize,
    };
  },

  async receivePurchase(input: PurchaseInput): Promise<{ movementId: string }> {
    if (!input.itemId || !Number.isFinite(input.quantity) || input.quantity <= 0 || !input.idempotencyKey) {
      throw new Error('Item, kuantitas (> 0), dan kunci idempotensi pembelian wajib valid.');
    }

    const supabase = createClient();
    const { data, error } = await supabase.rpc('record_purchase_receipt', {
      p_items: [
        {
          raw_material_id: input.itemId,
          quantity: input.quantity,
          unit_price: input.unitCost ?? 0,
        },
      ],
      p_purchase_date: input.purchaseDate || null,
      p_payment_status: input.paymentStatus || 'paid',
      p_payment_method: input.paymentMethod || 'transfer',
      p_notes: input.supplierName?.trim() ? `Supplier: ${input.supplierName.trim()}` : null,
      p_idempotency_key: input.idempotencyKey,
    });

    if (error) {
      throw new Error(error.message || 'Gagal mencatat penerimaan pembelian.');
    }

    return {
      movementId: String((data as { purchase_id?: string })?.purchase_id || ''),
    };
  },

  async executeProduction(input: ProductionInput): Promise<{ productionId: string; batchNumber: string }> {
    if (!input.productId || input.actualOutput <= 0) {
      throw new Error('Produk dan jumlah hasil produksi wajib valid.');
    }

    const supabase = createClient();
    const { data: userRes } = await supabase.auth.getUser();
    if (!userRes.user) {
      throw new Error('Sesi autentikasi berakhir.');
    }

    const adjustments = input.materials.map((m) => ({
      raw_material_id: m.rawMaterialId,
      actual_quantity: m.actualQuantity,
    }));

    const { data, error } = await supabase.rpc('execute_production_batch', {
      p_product_id: input.productId,
      p_planned_quantity: Math.round(input.actualOutput),
      p_actual_quantity: Math.round(input.actualOutput),
      p_raw_material_adjustments: adjustments.length > 0 ? adjustments : null,
      p_notes: input.notes?.trim() || null,
      p_user_id: userRes.user.id,
    });

    if (error) {
      throw new Error(error.message || 'Gagal mencatat batch produksi.');
    }

    return {
      productionId: String((data as { production_id?: string })?.production_id || ''),
      batchNumber: String((data as { batch_number?: string })?.batch_number || ''),
    };
  },

  async adjustStock(input: StockAdjustmentInput): Promise<{ movementId: string }> {
    if (!input.itemId || !Number.isFinite(input.delta) || input.delta === 0 || !input.reason.trim() || !input.idempotencyKey) {
      throw new Error('Item, selisih perubahan (!= 0), alasan, dan kunci idempotensi penyesuaian wajib diisi.');
    }

    const supabase = createClient();
    const { data: userRes } = await supabase.auth.getUser();
    if (!userRes.user) {
      throw new Error('Sesi autentikasi berakhir.');
    }

    const targetTable = input.itemType === 'finished_good' ? 'products' : 'raw_materials';
    const { data: itemRow, error: itemErr } = await supabase
      .from(targetTable)
      .select('id, name, stock, unit')
      .eq('id', input.itemId)
      .single();

    if (itemErr || !itemRow) {
      throw new Error('Item target penyesuaian stok tidak ditemukan.');
    }

    const systemStock = Number(itemRow.stock ?? 0);
    const physicalStock = systemStock + input.delta;
    if (physicalStock < 0) {
      throw new Error('Stok fisik hasil penyesuaian tidak boleh bernilai negatif.');
    }

    const todayDate = toLocalIsoDate(new Date());
    const adjCode = `ADJ-${todayDate.replace(/-/g, '')}-${String(Math.floor(Date.now() % 100000)).padStart(5, '0')}`;
    const { data: header, error: hdrErr } = await supabase
      .from('stock_adjustments')
      .insert({
        adjustment_code: adjCode,
        adjustment_date: todayDate,
        adjustment_type: 'opname',
        notes: input.reason.trim(),
        created_by: userRes.user.id,
      })
      .select('id')
      .single();

    if (hdrErr || !header) {
      throw new Error(hdrErr?.message || 'Gagal membuat header penyesuaian stok.');
    }

    const { data: detail, error: detErr } = await supabase
      .from('stock_adjustment_details')
      .insert({
        adjustment_id: header.id,
        item_type: input.itemType,
        item_id: input.itemId,
        item_name: itemRow.name,
        system_stock: systemStock,
        physical_stock: physicalStock,
        difference: input.delta,
        unit: itemRow.unit || 'pcs',
        reason: input.reason.trim(),
      })
      .select('id')
      .single();

    if (detErr || !detail) {
      throw new Error(detErr?.message || 'Gagal menyimpan detail penyesuaian stok.');
    }

    return { movementId: String(detail.id) };
  },

  async getFinanceSummary(filter: ReportFilter): Promise<{
    summary: FinanceSummaryDTO;
    expenses: ExpenseDTO[];
  }> {
    const supabase = createClient();
    const [txRes, expRes, mktRes] = await Promise.all([
      supabase
        .from('sales_transactions')
        .select('subtotal, discount, total_amount')
        .gte('transaction_date', `${filter.startDate}T00:00:00`)
        .lte('transaction_date', `${filter.endDate}T23:59:59`)
        .eq('status', 'completed'),
      supabase
        .from('expenses')
        .select('*, profiles!expenses_created_by_fkey(full_name)')
        .gte('expense_date', filter.startDate)
        .lte('expense_date', filter.endDate)
        .order('expense_date', { ascending: false }),
      supabase
        .from('marketplace_import_batches')
        .select('total_gross_sales, total_discounts, total_platform_fees, total_net_revenue')
        .gte('period_start', filter.startDate)
        .lte('period_end', filter.endDate),
    ]);

    if (txRes.error || expRes.error) {
      throw new Error('Gagal memuat ringkasan keuangan periode ini.');
    }

    const posGross = (txRes.data || []).reduce((acc, r) => acc + Number(r.subtotal ?? 0), 0);
    const posNet = (txRes.data || []).reduce((acc, r) => acc + Number(r.total_amount ?? 0), 0);
    const mktRows = mktRes.error ? [] : mktRes.data || [];
    const mktGross = mktRows.reduce((acc, r) => acc + Number(r.total_gross_sales ?? 0), 0);
    const mktNet = mktRows.reduce((acc, r) => acc + Number(r.total_net_revenue ?? 0), 0);

    const expenses: ExpenseDTO[] = (expRes.data || []).map((row) => {
      const profileObj = Array.isArray(row.profiles) ? row.profiles[0] : row.profiles;
      const actorName =
        profileObj && typeof profileObj === 'object' && 'full_name' in profileObj
          ? String((profileObj as { full_name?: string }).full_name || 'Owner')
          : 'Owner';
      return {
        id: String(row.id),
        code: String(row.expense_code),
        category: (row.category || 'operasional') as ExpenseDTO['category'],
        amount: Number(row.amount ?? 0),
        paymentMethod: row.payment_method === 'transfer' ? 'transfer' : 'cash',
        expenseDate: String(row.expense_date),
        description: String(row.description),
        actorName,
      };
    });

    const cashOut = expenses.reduce((acc, e) => acc + e.amount, 0);
    const hasMkt = mktRows.length > 0;

    return {
      summary: {
        grossRevenue: posGross + mktGross,
        netRevenue: posNet + mktNet,
        cashIn: posNet + mktNet,
        cashOut,
        estimatedHpp: null,
        estimatedProfit: null,
        hasSufficientCoverage: hasMkt,
        coverageNote: hasMkt
          ? 'HPP penuh membutuhkan kelengkapan biaya pembelian/produksi.'
          : 'Estimasi belum mencakup seluruh penjualan marketplace atau HPP bahan lengkap.',
      },
      expenses,
    };
  },

  async createExpense(input: ExpenseInput): Promise<ExpenseDTO> {
    if (!Number.isFinite(input.amount) || input.amount <= 0) {
      throw new Error('Nominal pengeluaran harus lebih besar dari 0.');
    }
    if (!input.description.trim()) {
      throw new Error('Deskripsi pengeluaran wajib diisi.');
    }

    const supabase = createClient();
    const { data: userRes } = await supabase.auth.getUser();
    if (!userRes.user) {
      throw new Error('Sesi autentikasi berakhir.');
    }

    const dateKey = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const expenseCode = formatSequentialCode(
      'EXP',
      dateKey,
      Math.floor(Date.now() % 10000),
      4
    );

    const { data, error } = await supabase
      .from('expenses')
      .insert({
        expense_code: expenseCode,
        category: input.category,
        amount: input.amount,
        payment_method: input.paymentMethod,
        expense_date: input.expenseDate,
        description: input.description.trim(),
        created_by: userRes.user.id,
      })
      .select('*')
      .single();

    if (error || !data) {
      throw new Error(`Gagal menyimpan pengeluaran: ${error?.message || 'Error server'}`);
    }

    return {
      id: data.id,
      code: data.expense_code,
      category: data.category,
      amount: Number(data.amount),
      paymentMethod: data.payment_method === 'transfer' ? 'transfer' : 'cash',
      expenseDate: String(data.expense_date),
      description: data.description,
      actorName: 'Owner',
    };
  },

  async listMarketplaceBatches(): Promise<MarketplaceBatchDTO[]> {
    const supabase = createClient();
    const { data, error } = await supabase
      .from('marketplace_import_batches')
      .select('*, profiles!marketplace_import_batches_uploaded_by_fkey(full_name)')
      .order('created_at', { ascending: false });

    if (error) {
      throw new Error(`Gagal memuat riwayat impor marketplace: ${error.message}`);
    }

    return (data || []).map((row) => {
      const profileObj = Array.isArray(row.profiles) ? row.profiles[0] : row.profiles;
      const importedBy =
        profileObj && typeof profileObj === 'object' && 'full_name' in profileObj
          ? String((profileObj as { full_name?: string }).full_name || 'Owner')
          : 'Owner';

      return {
        id: String(row.id),
        platform: (row.platform || 'ShopeeFood') as OrderPlatform,
        fileName: String(row.file_name),
        periodLabel:
          row.period_start && row.period_end
            ? `${row.period_start} s.d. ${row.period_end}`
            : '-',
        totalOrders: Number(row.total_orders ?? 0),
        grossAmount: Number(row.total_gross_sales ?? 0),
        discountAmount: Number(row.total_discounts ?? 0),
        platformFee: Number(row.total_platform_fees ?? 0),
        netAmount: Number(row.total_net_revenue ?? 0),
        status: row.status === 'conflict' ? 'conflict' : row.status === 'partial' ? 'partial' : 'completed',
        importedAt: String(row.created_at),
        importedBy,
      };
    });
  },

  // Client CSV preview parser; .xlsx/.xls requires backend parsing endpoint
  async previewMarketplaceImport(files: File[], platform: OrderPlatform): Promise<ImportPreviewResult> {
    if (files.length === 0) {
      throw new Error('Pilih minimal satu file laporan untuk dipratinjau.');
    }

    const firstFile = files[0];
    const ext = firstFile.name.split('.').pop()?.toLowerCase() || '';
    if (ext !== 'csv') {
      throw new Error(
        `BACKEND REQUIRED: Pratinjau file ${ext.toUpperCase()} (${firstFile.name}) membutuhkan parser server atau library Excel yang disetujui. Saat ini pratinjau lokal mendukung format .csv.`
      );
    }

    const text = await firstFile.text();
    const parsed = parseReportCSV(
      text,
      platform.toLowerCase() as 'gofood' | 'grabfood' | 'shopeefood' | 'shopee'
    );

    if (parsed.records.length === 0 && parsed.errors.length > 0) {
      throw new Error(parsed.errors[0].reason);
    }

    const seenOrderIds = new Set<string>();
    const rows: ImportRowPreview[] = [];
    const counts = { valid: 0, duplicate: 0, conflict: 0, invalid: 0 };
    let acceptedNetTotal = 0;

    parsed.records.forEach((rec, index) => {
      const duplicate = seenOrderIds.has(rec.platformOrderId);
      if (duplicate) {
        counts.duplicate += 1;
      } else {
        seenOrderIds.add(rec.platformOrderId);
        counts.valid += 1;
        acceptedNetTotal += rec.netAmount;
      }
      rows.push({
        rowNumber: index + 2,
        platformOrderId: rec.platformOrderId,
        orderDate: rec.orderDate.slice(0, 10),
        grossAmount: rec.grossAmount,
        discountAmount: rec.discountAmount,
        platformFee: rec.platformFee,
        refundAmount: 0,
        netAmount: rec.netAmount,
        status: duplicate ? 'duplicate' : 'valid',
        reason: duplicate ? 'Duplikat ID pesanan di file unggahan' : undefined,
      });
    });

    parsed.errors.forEach((err) => {
      counts.invalid += 1;
      rows.push({
        rowNumber: err.rowNumber,
        platformOrderId: null,
        orderDate: null,
        grossAmount: null,
        discountAmount: null,
        platformFee: null,
        refundAmount: null,
        netAmount: null,
        status: 'invalid',
        reason: err.reason,
      });
    });

    rows.sort((a, b) => a.rowNumber - b.rowNumber);

    return {
      previewId: `csv-preview-${Date.now()}`,
      platform,
      fileName: files.map((f) => f.name).join(', '),
      reportType: 'order',
      counts,
      acceptedNetTotal,
      rows,
    };
  },

  // BACKEND REQUIRED: Idempotent multi-file marketplace import commit endpoint
  async commitMarketplaceImport(previewId: string, idempotencyKey: string): Promise<{ batchId: string }> {
    if (!previewId.trim() || !idempotencyKey.trim()) {
      throw new Error('ID pratinjau dan kunci idempotensi impor wajib tersedia.');
    }
    throw new Error(
      'BACKEND REQUIRED: Endpoint commit impor marketplace idempoten (/api/marketplace/import/commit) dengan deteksi duplikat/konflik lintas batch belum tersedia.'
    );
  },

  async getSettingsProfile(): Promise<BusinessProfileSettingsDTO> {
    const supabase = createClient();
    const { data, error } = await supabase
      .from('business_profiles')
      .select('name, tagline, address, phone, operational_hours, gofood_url, grabfood_url, shopeefood_url, shopee_url')
      .limit(1)
      .maybeSingle();

    if (error) {
      throw new Error(`Gagal memuat profil usaha: ${error.message}`);
    }

    return {
      name: data?.name || 'Cireng Cangkeling',
      slogan: data?.tagline || 'Yang Kamu Ingin, Kita Adain!',
      address: data?.address || '',
      phone: data?.phone || '',
      hours: data?.operational_hours || 'Senin–Minggu, 09.00–21.00 WIB',
      channelLinks: [
        { platform: 'ShopeeFood', label: 'ShopeeFood', url: data?.shopeefood_url || null, isAvailable: Boolean(data?.shopeefood_url) },
        { platform: 'Shopee', label: 'Shopee', url: data?.shopee_url || null, isAvailable: Boolean(data?.shopee_url) },
        { platform: 'GoFood', label: 'GoFood', url: data?.gofood_url || null, isAvailable: Boolean(data?.gofood_url) },
        { platform: 'GrabFood', label: 'GrabFood', url: data?.grabfood_url || null, isAvailable: Boolean(data?.grabfood_url) },
      ],
    };
  },

  async saveBusinessProfile(input: {
    name: string;
    slogan: string;
    address: string;
    phone: string;
  }): Promise<void> {
    const supabase = createClient();
    const { data: existing } = await supabase.from('business_profiles').select('id').limit(1).maybeSingle();
    if (!existing) {
      throw new Error('BACKEND REQUIRED: Tabel business_profiles kosong atau belum dapat ditulis.');
    }

    const { error } = await supabase
      .from('business_profiles')
      .update({
        name: input.name.trim(),
        tagline: input.slogan.trim(),
        address: input.address.trim(),
        phone: input.phone.trim(),
      })
      .eq('id', existing.id);

    if (error) {
      throw new Error(`Gagal memperbarui profil usaha: ${error.message}`);
    }
  },

  async listStaffAccounts(): Promise<UserSession[]> {
    const supabase = createClient();
    const { data, error } = await supabase
      .from('profiles')
      .select('id, full_name, email, role, is_active, can_receive_stock, can_record_production')
      .order('created_at');

    if (error) {
      throw new Error(`Gagal memuat daftar akun staf: ${error.message}`);
    }

    return (data || []).map((row) => ({
      id: String(row.id),
      fullName: String(row.full_name || row.email),
      email: String(row.email || ''),
      role: row.role === 'owner' ? 'owner' : 'kasir',
      isActive: row.is_active !== false,
      permissions: {
        stockReceive: row.role === 'owner' || Boolean(row.can_receive_stock),
        productionRecord: row.role === 'owner' || Boolean(row.can_record_production),
      },
    }));
  },

  async createCashierAccount(input: {
    fullName: string;
    email: string;
    password: string;
  }): Promise<UserSession> {
    if (!input.fullName.trim() || !input.email.trim() || input.password.length < 8) {
      throw new Error('Nama lengkap, email valid, dan kata sandi minimal 8 karakter wajib diisi.');
    }

    const res = await fetch('/api/staff', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });

    const payload = (await res.json().catch(() => null)) as
      | (UserSession & { error?: { message?: string } })
      | null;

    if (!res.ok || !payload?.id) {
      throw new Error(payload?.error?.message || 'Gagal membuat akun kasir.');
    }

    return payload;
  },

  async updateCashierPermissions(
    userId: string,
    permissions: UserPermissions,
    isActive: boolean
  ): Promise<UserSession> {
    if (!userId.trim() || typeof isActive !== 'boolean' || typeof permissions.stockReceive !== 'boolean') {
      throw new Error('Parameter akun dan izin kasir tidak valid.');
    }

    const res = await fetch(`/api/staff/${encodeURIComponent(userId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isActive, permissions }),
    });

    const payload = (await res.json().catch(() => null)) as
      | (UserSession & { error?: { message?: string } })
      | null;

    if (!res.ok || !payload?.id) {
      throw new Error(payload?.error?.message || 'Gagal memperbarui izin kasir.');
    }

    return payload;
  },
};
