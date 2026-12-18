import { createClient } from '@backend/supabase/client';
import type { MarketplaceOrderRecord } from '@backend/core/marketplaceParser';
import { calculateProductRecipeHpp } from '@backend/script';
import { mapTransactionRow } from '@backend/services/cashierService';
import { getJakartaDateString } from '@/app/lib/formatters';
import { INITIAL_FIGMA_BUSINESS_PROFILE } from '@/app/lib/contracts/initialFigmaProfile';
import type {
  BusinessProfileSettingsDTO,
  ExpenseDTO,
  ExpenseInput,
  FinanceSummaryDTO,
  ImportColumnMapping,
  ImportFileDetection,
  ImportPreviewResult,
  MarketplaceBatchDTO,
  OrderPlatform,
  OwnerDashboardDTO,
  PaginatedResult,
  ProductDTO,
  ProductRecipeDTO,
  ProductSaveInput,
  ProductionInput,
  PurchaseInput,
  RawMaterialDTO,
  RawMaterialSaveInput,
  ReportFilter,
  SalesTrendPoint,
  StockAdjustmentInput,
  StockMovementDTO,
  TransactionDTO,
  UserPermissions,
  UserSession,
} from '@/app/lib/contracts';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isUuid(value: string | null | undefined): value is string {
  return typeof value === 'string' && UUID_RE.test(value.trim());
}

function normalizePlatformLabel(raw: unknown): OrderPlatform {
  const val = String(raw || '').trim().toLowerCase();
  if (val === 'shopee') return 'Shopee';
  if (val === 'gofood') return 'GoFood';
  if (val === 'grabfood') return 'GrabFood';
  return 'ShopeeFood';
}

interface CachedImportPreview {
  platform: OrderPlatform | 'Campuran';
  fileName: string;
  fileHash?: string;
  totalFileSize?: number;
  fileDetections?: ImportFileDetection[];
  counts: ImportPreviewResult['counts'];
  validRecords: MarketplaceOrderRecord[];
}

const previewCache = new Map<string, CachedImportPreview>();

function toLocalIsoDate(date: Date): string {
  return getJakartaDateString(date);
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
      throw new Error('Sebagian ringkasan dashboard belum dapat dimuat saat ini.');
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
        estimatedHpp:
          row.estimated_hpp !== null && row.estimated_hpp !== undefined
            ? Number(row.estimated_hpp)
            : null,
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
      .select('id, code, name, category_id, selling_price, estimated_hpp, unit, stock, min_stock, image_url, is_active, is_featured, product_categories(name), recipes(id)')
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
        estimatedHpp:
          row.estimated_hpp !== null && row.estimated_hpp !== undefined
            ? Number(row.estimated_hpp)
            : null,
        unit: row.unit || 'porsi',
        stock: Number(row.stock ?? 0),
        minStock: Number(row.min_stock ?? 0),
        imageUrl: row.image_url || '/images/cireng-rujak-original.jpg',
        isActive: Boolean(row.is_active),
        isFeatured: Boolean(row.is_featured),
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
    if (!input.name.trim() || !input.sku.trim() || !input.unit.trim()) {
      throw new Error('SKU, nama produk, dan satuan wajib diisi.');
    }
    if (!Number.isFinite(input.sellingPrice) || input.sellingPrice < 0) {
      throw new Error('Harga jual harus bernilai 0 atau lebih.');
    }
    if (!Number.isFinite(input.minStock) || input.minStock < 0) {
      throw new Error('Batas stok minimum harus bernilai 0 atau lebih.');
    }

    const resolvedCategoryId = isUuid(input.categoryId) ? input.categoryId.trim() : null;
    const supabase = createClient();
    if (input.id) {
      const { error } = await supabase
        .from('products')
        .update({
          code: input.sku.trim(),
          name: input.name.trim(),
          category_id: resolvedCategoryId,
          selling_price: input.sellingPrice,
          ...(input.estimatedHpp !== undefined && input.estimatedHpp !== null && Number.isFinite(input.estimatedHpp)
            ? { estimated_hpp: Math.max(0, Math.round(input.estimatedHpp)) }
            : {}),
          unit: input.unit.trim(),
          min_stock: Math.round(input.minStock),
          image_url: input.imageUrl?.trim() || null,
          is_active: input.isActive,
          is_featured: Boolean(input.isFeatured),
        })
        .eq('id', input.id);

      if (error) {
        throw new Error(`Gagal memperbarui produk: ${error.message}`);
      }
    } else {
      const { error } = await supabase.from('products').insert({
        code: input.sku.trim(),
        name: input.name.trim(),
        category_id: resolvedCategoryId,
        selling_price: input.sellingPrice,
        ...(input.estimatedHpp !== undefined && input.estimatedHpp !== null && Number.isFinite(input.estimatedHpp)
          ? { estimated_hpp: Math.max(0, Math.round(input.estimatedHpp)) }
          : {}),
        unit: input.unit.trim(),
        stock: 0,
        min_stock: Math.round(input.minStock),
        image_url: input.imageUrl?.trim() || null,
        is_active: input.isActive,
        is_featured: Boolean(input.isFeatured),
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

  async deleteOrArchiveProduct(productId: string): Promise<{ action: 'deleted' | 'archived' }> {
    const supabase = createClient();
    const [txRef, prodRef, adjRef] = await Promise.all([
      supabase.from('sales_transaction_details').select('id').eq('product_id', productId).limit(1),
      supabase.from('productions').select('id').eq('product_id', productId).limit(1),
      supabase.from('stock_adjustment_details').select('id').eq('item_id', productId).limit(1),
    ]);

    const hasHistory =
      (txRef.data && txRef.data.length > 0) ||
      (prodRef.data && prodRef.data.length > 0) ||
      (adjRef.data && adjRef.data.length > 0);

    if (hasHistory) {
      await this.archiveProduct(productId, false);
      return { action: 'archived' };
    }

    const { error } = await supabase.from('products').delete().eq('id', productId);
    if (error) {
      // Fallback to archive if foreign key constraint prevents hard delete
      if (error.code === '23503') {
        await this.archiveProduct(productId, false);
        return { action: 'archived' };
      }
      throw new Error(`Gagal menghapus produk: ${error.message}`);
    }
    return { action: 'deleted' };
  },

  async getProductRecipe(productId: string): Promise<ProductRecipeDTO> {
    const supabase = createClient();
    const { data: recipe, error } = await supabase
      .from('recipes')
      .select('id, standard_weight_per_pack, recipe_details(raw_material_id, quantity, unit, percentage)')
      .eq('product_id', productId)
      .maybeSingle();

    if (error) {
      throw new Error(`Gagal memuat resep produk: ${error.message}`);
    }
    if (!recipe) {
      return { standardWeightPerPack: 0, items: [] };
    }

    const details = Array.isArray(recipe.recipe_details)
      ? (recipe.recipe_details as Array<{
          raw_material_id?: string;
          quantity?: number;
          unit?: string;
          percentage?: number | null;
        }>)
      : [];

    return {
      standardWeightPerPack: Number((recipe as { standard_weight_per_pack?: number }).standard_weight_per_pack ?? 0),
      items: details
        .filter((d) => d.raw_material_id && Number(d.quantity) > 0)
        .map((d) => ({
          rawMaterialId: String(d.raw_material_id),
          quantity: Number(d.quantity),
          unit: String(d.unit || 'unit'),
          percentage: d.percentage !== null && d.percentage !== undefined ? Number(d.percentage) : null,
        })),
    };
  },

  async saveProductRecipe(
    productId: string,
    items: Array<{ rawMaterialId: string; quantity: number; unit?: string; percentage?: number | null }>,
    standardWeightPerPack = 0
  ): Promise<void> {
    const supabase = createClient();
    const cleanItems = items.filter(
      (i) => i.rawMaterialId.trim() && Number.isFinite(i.quantity) && i.quantity > 0
    );

    if (cleanItems.length === 0) {
      const { error } = await supabase.from('recipes').delete().eq('product_id', productId);
      if (error) {
        throw new Error(`Gagal menghapus resep produk: ${error.message}`);
      }
      return;
    }

    const { data: matRows, error: matErr } = await supabase
      .from('raw_materials')
      .select('id, unit, cost_per_unit')
      .in(
        'id',
        cleanItems.map((i) => i.rawMaterialId)
      );

    if (matErr) {
      throw new Error(`Gagal memverifikasi satuan bahan baku resep: ${matErr.message}`);
    }

    const matMap = new Map(
      (matRows || []).map((m) => [
        String(m.id),
        {
          unit: String(m.unit || 'unit'),
          costPerUnit: Number(m.cost_per_unit ?? 0),
        },
      ])
    );
    const safeStandardWeight =
      Number.isFinite(standardWeightPerPack) && standardWeightPerPack > 0
        ? Number(standardWeightPerPack.toFixed(3))
        : 0;

    const { data: recipeRow, error: recipeErr } = await supabase
      .from('recipes')
      .upsert(
        {
          product_id: productId,
          yield_quantity: 1,
          standard_weight_per_pack: safeStandardWeight,
        },
        { onConflict: 'product_id' }
      )
      .select('id')
      .single();

    if (recipeErr || !recipeRow) {
      throw new Error(`Gagal menyimpan header resep: ${recipeErr?.message || 'Error server'}`);
    }

    const { error: delErr } = await supabase
      .from('recipe_details')
      .delete()
      .eq('recipe_id', recipeRow.id);

    if (delErr) {
      throw new Error(`Gagal memperbarui detail resep: ${delErr.message}`);
    }

    const { error: insErr } = await supabase.from('recipe_details').insert(
      cleanItems.map((item) => ({
        recipe_id: recipeRow.id,
        raw_material_id: item.rawMaterialId,
        quantity: Number(item.quantity.toFixed(3)),
        unit: item.unit?.trim() || matMap.get(item.rawMaterialId)?.unit || 'unit',
        percentage:
          item.percentage !== null && item.percentage !== undefined && Number.isFinite(item.percentage) && item.percentage > 0
            ? Number(item.percentage.toFixed(2))
            : null,
      }))
    );

    if (insErr) {
      throw new Error(`Gagal menyimpan bahan resep: ${insErr.message}`);
    }

    // Auto-update product estimated_hpp from recipe material costs (gram->kg, ml->liter)
    const { hppPerUnit } = calculateProductRecipeHpp(
      cleanItems.map((item) => {
        const matInfo = matMap.get(item.rawMaterialId);
        const baseUnit = matInfo?.unit || 'unit';
        return {
          quantity: item.quantity,
          recipeUnit: item.unit?.trim() || baseUnit,
          materialBaseUnit: baseUnit,
          costPerBaseUnit: matInfo?.costPerUnit ?? 0,
        };
      }),
      0
    );

    if (hppPerUnit > 0) {
      await supabase
        .from('products')
        .update({ estimated_hpp: hppPerUnit })
        .eq('id', productId);
    }
  },

  async saveRawMaterial(input: RawMaterialSaveInput): Promise<RawMaterialDTO> {
    const code = input.code.trim().toUpperCase();
    const name = input.name.trim();
    const unit = input.unit.trim().toLowerCase();
    const minStock = Number(input.minStock);
    const costPerUnit = Number(input.costPerUnit);
    const initialStock = input.initialStock !== undefined ? Number(input.initialStock) : 0;

    if (!code || !name || !unit) {
      throw new Error('Kode, nama bahan baku, dan satuan wajib diisi.');
    }
    if (!Number.isFinite(minStock) || minStock < 0) {
      throw new Error('Batas stok minimum bahan baku tidak boleh negatif.');
    }
    if (!Number.isFinite(costPerUnit) || costPerUnit < 0) {
      throw new Error('Harga per satuan bahan baku tidak boleh negatif.');
    }
    if (!Number.isFinite(initialStock) || initialStock < 0) {
      throw new Error('Stok awal bahan baku tidak boleh negatif.');
    }

    const supabase = createClient();

    if (input.id) {
      const { data, error } = await supabase
        .from('raw_materials')
        .update({
          code,
          name,
          unit,
          min_stock: minStock,
          cost_per_unit: costPerUnit,
        })
        .eq('id', input.id)
        .select('id, code, name, unit, stock, min_stock, cost_per_unit')
        .single();

      if (error || !data) {
        throw new Error(`Gagal memperbarui bahan baku: ${error?.message || 'Error server'}`);
      }

      return {
        id: data.id,
        code: data.code,
        name: data.name,
        unit: data.unit,
        stock: Number(data.stock ?? 0),
        minStock: Number(data.min_stock ?? 0),
        lastPurchaseCost: data.cost_per_unit !== null ? Number(data.cost_per_unit) : null,
      };
    }

    const { data, error } = await supabase
      .from('raw_materials')
      .insert({
        code,
        name,
        unit,
        stock: initialStock,
        min_stock: minStock,
        cost_per_unit: costPerUnit,
        is_active: true,
      })
      .select('id, code, name, unit, stock, min_stock, cost_per_unit')
      .single();

    if (error || !data) {
      throw new Error(`Gagal menambahkan bahan baku: ${error?.message || 'Error server'}`);
    }

    if (initialStock > 0) {
      const { data: userRes } = await supabase.auth.getUser();
      await supabase.from('inventory_movements').insert({
        item_type: 'raw_material',
        item_id: data.id,
        item_name: data.name,
        movement_type: 'adjustment',
        quantity_change: initialStock,
        previous_stock: 0,
        current_stock: initialStock,
        reference_type: 'initial_stock',
        reason: `Stok awal bahan baku (${initialStock} ${data.unit})`,
        created_by: userRes.user?.id || null,
      });
    }

    return {
      id: data.id,
      code: data.code,
      name: data.name,
      unit: data.unit,
      stock: Number(data.stock ?? 0),
      minStock: Number(data.min_stock ?? 0),
      lastPurchaseCost: data.cost_per_unit !== null ? Number(data.cost_per_unit) : null,
    };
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
    startDate?: string;
    endDate?: string;
  }): Promise<PaginatedResult<StockMovementDTO>> {
    const supabase = createClient();
    const page = params?.page ?? 1;
    const pageSize = params?.pageSize ?? 25;
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;

    let query = supabase
      .from('inventory_movements')
      .select('*, profiles!inventory_movements_created_by_fkey(full_name)', { count: 'exact' })
      .order('created_at', { ascending: false })
      .range(from, to);

    if (params?.startDate) {
      query = query.gte('created_at', `${params.startDate}T00:00:00+07:00`);
    }
    if (params?.endDate) {
      query = query.lte('created_at', `${params.endDate}T23:59:59+07:00`);
    }

    const { data, count, error } = await query;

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

  async listConsolidatedSales(params?: {
    startDate?: string;
    endDate?: string;
  }): Promise<TransactionDTO[]> {
    const supabase = createClient();

    let posQuery = supabase
      .from('sales_transactions')
      .select('*, profiles!sales_transactions_user_id_fkey(full_name), sales_transaction_details(*)')
      .order('transaction_date', { ascending: false })
      .limit(100);

    let mktQuery = supabase
      .from('marketplace_sales')
      .select('*, marketplace_sale_details(*)')
      .order('order_date', { ascending: false })
      .limit(200);

    if (params?.startDate) {
      posQuery = posQuery.gte('transaction_date', `${params.startDate}T00:00:00`);
      mktQuery = mktQuery.gte('order_date', `${params.startDate}T00:00:00`);
    }
    if (params?.endDate) {
      posQuery = posQuery.lte('transaction_date', `${params.endDate}T23:59:59`);
      mktQuery = mktQuery.lte('order_date', `${params.endDate}T23:59:59`);
    }

    const [posRes, mktRes] = await Promise.all([posQuery, mktQuery]);
    if (posRes.error) {
      throw new Error(`Gagal memuat data penjualan POS: ${posRes.error.message}`);
    }

    const posItems: TransactionDTO[] = (posRes.data || []).map((row) =>
      mapTransactionRow(row as Record<string, unknown>)
    );

    const mktItems: TransactionDTO[] = (mktRes.error ? [] : mktRes.data || []).map((row) => {
      const detailRows = Array.isArray(row.marketplace_sale_details)
        ? (row.marketplace_sale_details as Array<Record<string, unknown>>)
        : [];
      const platform = normalizePlatformLabel(row.platform);
      return {
        id: `mkt-${row.id}`,
        invoiceNumber: String(row.platform_order_id),
        sessionId: String(row.import_batch_id || ''),
        cashierId: '',
        cashierName: row.customer_name ? String(row.customer_name) : `Impor ${platform}`,
        occurredAt: String(row.order_date || row.created_at),
        channel: platform,
        items: detailRows.map((d, idx) => ({
          productId: `mkt-item-${idx}`,
          productName: String(d.product_name || 'Produk Marketplace'),
          quantity: Number(d.quantity ?? 1),
          unitPrice: Number(d.unit_price ?? 0),
          subtotal: Number(d.subtotal ?? 0),
        })),
        subtotal: Number(row.gross_amount ?? 0),
        discount: Number(row.discount_amount ?? 0),
        totalAmount: Number(row.net_amount ?? 0),
        paymentMethod: 'transfer',
        amountPaid: Number(row.net_amount ?? 0),
        changeAmount: 0,
        status:
          row.status === 'cancelled'
            ? 'cancelled'
            : row.status === 'refunded'
            ? 'refunded'
            : 'completed',
      };
    });

    return [...posItems, ...mktItems].sort((a, b) =>
      b.occurredAt.localeCompare(a.occurredAt)
    );
  },

  async receivePurchase(input: PurchaseInput): Promise<{ movementId: string }> {
    if (!input.itemId || !Number.isFinite(input.quantity) || input.quantity <= 0 || !input.idempotencyKey) {
      throw new Error('Item dan kuantitas (> 0) wajib diisi dengan benar.');
    }
    if (input.itemType !== 'raw_material') {
      const supplierNote = input.supplierName?.trim()
        ? `Pembelian produk jadi (Supplier: ${input.supplierName.trim()})`
        : 'Pembelian produk jadi (Retail)';
      const adj = await this.adjustStock({
        itemType: 'finished_good',
        itemId: input.itemId,
        delta: input.quantity,
        reason: supplierNote,
        idempotencyKey: input.idempotencyKey,
      });

      if (
        input.paymentStatus === 'paid' &&
        input.unitCost !== null &&
        Number.isFinite(input.unitCost) &&
        input.unitCost > 0
      ) {
        await this.createExpense({
          category: 'bahan_baku',
          paymentMethod: input.paymentMethod ?? 'cash',
          amount: Math.round(input.quantity * input.unitCost),
          expenseDate: input.purchaseDate || toLocalIsoDate(new Date()),
          description: `${supplierNote} — ${input.quantity} unit`,
          idempotencyKey: `${input.idempotencyKey}-exp`,
        });
      }
      return adj;
    }

    const supabase = createClient();
    let supplierId: string | null = null;
    const supplierText = input.supplierName?.trim() || '';
    if (supplierText) {
      const { data: supplierMatch } = await supabase
        .from('suppliers')
        .select('id')
        .ilike('name', supplierText)
        .limit(1)
        .maybeSingle();
      if (supplierMatch?.id) {
        supplierId = String(supplierMatch.id);
      }
    }

    const { data, error } = await supabase.rpc('record_purchase_receipt', {
      p_items: [
        {
          raw_material_id: input.itemId,
          quantity: input.quantity,
          unit_price: input.unitCost !== null && Number.isFinite(input.unitCost) ? Math.max(0, input.unitCost) : 0,
        },
      ],
      p_supplier_id: supplierId,
      p_purchase_date: input.purchaseDate || null,
      p_payment_status: input.paymentStatus || 'paid',
      p_paid_amount: null,
      p_payment_method: input.paymentStatus === 'paid' ? input.paymentMethod ?? 'cash' : 'transfer',
      p_invoice_number: null,
      p_notes: supplierText ? `Supplier: ${supplierText}` : null,
      p_idempotency_key: input.idempotencyKey,
    });

    if (error) {
      throw new Error(error.message || 'Gagal mencatat penerimaan pembelian.');
    }

    const purchaseId =
      data && typeof data === 'object' && 'purchase_id' in data
        ? String((data as { purchase_id?: string }).purchase_id || '')
        : '';
    return { movementId: purchaseId || input.idempotencyKey };
  },

  async executeProduction(input: ProductionInput): Promise<{ productionId: string; batchNumber: string }> {
    if (!input.productId || !Number.isFinite(input.actualOutput) || input.actualOutput <= 0) {
      throw new Error('Produk dan jumlah hasil produksi wajib valid.');
    }

    const supabase = createClient();
    const { data: userRes } = await supabase.auth.getUser();
    if (!userRes.user) {
      throw new Error('Sesi autentikasi berakhir.');
    }

    const adjustments = input.materials
      .filter((m) => m.rawMaterialId && Number.isFinite(m.actualQuantity) && m.actualQuantity >= 0)
      .map((m) => ({
        raw_material_id: m.rawMaterialId,
        actual_quantity: m.actualQuantity,
        ...(m.unit ? { unit: m.unit } : {}),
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
      throw new Error('Item, selisih perubahan (tidak 0), dan alasan penyesuaian wajib diisi.');
    }

    const supabase = createClient();
    const { data: userRes } = await supabase.auth.getUser();
    if (!userRes.user) {
      throw new Error('Sesi autentikasi berakhir.');
    }

    const table = input.itemType === 'raw_material' ? 'raw_materials' : 'products';
    const { data: item, error: itemError } = await supabase
      .from(table)
      .select('id, name, stock, unit')
      .eq('id', input.itemId)
      .single();

    if (itemError || !item) {
      throw new Error('Item target penyesuaian stok tidak ditemukan.');
    }

    const systemStock = Number(item.stock ?? 0);
    const physicalStock = systemStock + input.delta;
    if (physicalStock < 0) {
      throw new Error('Penyesuaian ditolak: stok akhir tidak boleh kurang dari 0.');
    }

    const adjustmentCode = `ADJ-${input.idempotencyKey.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 85)}`;
    const { data: header, error: headerError } = await supabase
      .from('stock_adjustments')
      .insert({
        adjustment_code: adjustmentCode,
        adjustment_date: toLocalIsoDate(new Date()),
        adjustment_type: 'opname',
        notes: input.reason.trim(),
        created_by: userRes.user.id,
      })
      .select('id')
      .single();

    if (headerError || !header) {
      if (headerError?.code === '23505') {
        throw new Error('Penyesuaian stok dengan kunci transaksi ini sudah tercatat sebelumnya.');
      }
      throw new Error(headerError?.message || 'Gagal membuat header penyesuaian stok.');
    }

    const { error: detailError } = await supabase.from('stock_adjustment_details').insert({
      adjustment_id: header.id,
      item_type: input.itemType,
      item_id: input.itemId,
      item_name: String(item.name),
      system_stock: systemStock,
      physical_stock: physicalStock,
      difference: input.delta,
      unit: String(item.unit || (input.itemType === 'raw_material' ? 'kg' : 'porsi')),
      reason: input.reason.trim(),
    });

    if (detailError) {
      await supabase.from('stock_adjustments').delete().eq('id', header.id);
      throw new Error(detailError.message || 'Gagal menyimpan detail penyesuaian stok.');
    }

    return { movementId: String(header.id) };
  },

  async getFinanceSummary(filter: ReportFilter): Promise<{
    summary: FinanceSummaryDTO;
    expenses: ExpenseDTO[];
  }> {
    const supabase = createClient();
    const [txRes, expRes, mktRes] = await Promise.all([
      supabase
        .from('sales_transactions')
        .select('subtotal, discount, total_amount, sales_transaction_details(quantity, products(estimated_hpp))')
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

    let posHppTotal = 0;
    let hasPosHpp = false;
    for (const tx of txRes.data || []) {
      const details = Array.isArray((tx as { sales_transaction_details?: unknown[] }).sales_transaction_details)
        ? ((tx as { sales_transaction_details?: Array<{ quantity?: number; products?: { estimated_hpp?: number } | Array<{ estimated_hpp?: number }> }> }).sales_transaction_details || [])
        : [];
      for (const detail of details) {
        const prodObj = Array.isArray(detail.products) ? detail.products[0] : detail.products;
        const unitHpp = Number(prodObj?.estimated_hpp ?? 0);
        const qty = Number(detail.quantity ?? 0);
        if (unitHpp > 0 && qty > 0) {
          posHppTotal += Math.round(unitHpp * qty);
          hasPosHpp = true;
        }
      }
    }

    const totalNet = posNet + mktNet;
    const estimatedHpp = hasPosHpp ? posHppTotal : null;
    const estimatedProfit = estimatedHpp !== null ? totalNet - estimatedHpp - cashOut : null;

    return {
      summary: {
        grossRevenue: posGross + mktGross,
        netRevenue: totalNet,
        cashIn: totalNet,
        cashOut,
        estimatedHpp,
        estimatedProfit,
        hasSufficientCoverage: hasMkt && hasPosHpp,
        coverageNote: !hasPosHpp
          ? 'Isi resep dan harga bahan baku produk agar HPP & estimasi laba dapat dihitung otomatis.'
          : hasMkt
          ? 'Estimasi laba dihitung dari pendapatan bersih dikurangi HPP produk & pengeluaran operasional.'
          : 'Estimasi belum mencakup penjualan marketplace pada periode ini.',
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

    const dateKey = getJakartaDateString(new Date()).replace(/-/g, '');
    const keyPart = input.idempotencyKey
      ? input.idempotencyKey.replace(/[^a-zA-Z0-9]/g, '').slice(-8)
      : '';
    const randomPart =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID().replace(/-/g, '').slice(0, 6).toUpperCase()
        : String(Math.floor(Date.now() % 100000)).padStart(5, '0');
    const expenseCode = `EXP-${dateKey}-${keyPart || randomPart}`;

    if (input.idempotencyKey) {
      const { data: existingExp } = await supabase
        .from('expenses')
        .select('*')
        .eq('expense_code', expenseCode)
        .maybeSingle();

      if (existingExp) {
        return {
          id: existingExp.id,
          code: existingExp.expense_code,
          category: existingExp.category,
          amount: Number(existingExp.amount),
          paymentMethod: existingExp.payment_method === 'transfer' ? 'transfer' : 'cash',
          expenseDate: String(existingExp.expense_date),
          description: existingExp.description,
          actorName: 'Owner',
        };
      }
    }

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
        platform: normalizePlatformLabel(row.canonical_channel || row.platform),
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

  async previewMarketplaceImport(
    files: File[],
    options?:
      | {
          platformOverrides?: Record<string, OrderPlatform>;
          mappingOverrides?: Record<string, ImportColumnMapping>;
          defaultMapping?: ImportColumnMapping;
        }
      | OrderPlatform,
    customMapping?: ImportColumnMapping
  ): Promise<ImportPreviewResult> {
    if (files.length === 0) {
      throw new Error('Pilih minimal satu file laporan untuk dipratinjau.');
    }

    const formData = new FormData();
    files.forEach((file) => formData.append('files', file));

    if (typeof options === 'string') {
      formData.set('platform', options);
      if (customMapping && Object.keys(customMapping).length > 0) {
        formData.set('mapping', JSON.stringify(customMapping));
      }
    } else if (options) {
      if (options.platformOverrides && Object.keys(options.platformOverrides).length > 0) {
        formData.set('filePlatforms', JSON.stringify(options.platformOverrides));
      }
      if (options.mappingOverrides && Object.keys(options.mappingOverrides).length > 0) {
        formData.set('fileMappings', JSON.stringify(options.mappingOverrides));
      }
      const mappingFallback = options.defaultMapping ?? customMapping;
      if (mappingFallback && Object.keys(mappingFallback).length > 0) {
        formData.set('mapping', JSON.stringify(mappingFallback));
      }
    }

    const response = await fetch('/api/marketplace/import/preview', {
      method: 'POST',
      body: formData,
    });
    const payload = (await response.json().catch(() => null)) as
      | (ImportPreviewResult & {
          fileHash?: string;
          totalFileSize?: number;
          validRecords?: MarketplaceOrderRecord[];
          error?: { message?: string };
        })
      | null;

    if (!response.ok || !payload || !Array.isArray(payload.rows)) {
      throw new Error(payload?.error?.message || 'Gagal memproses pratinjau file laporan.');
    }

    previewCache.set(payload.previewId, {
      platform: payload.platform,
      fileName: payload.fileName,
      fileHash: payload.fileHash,
      totalFileSize: payload.totalFileSize,
      fileDetections: payload.fileDetections,
      counts: payload.counts,
      validRecords: Array.isArray(payload.validRecords) ? payload.validRecords : [],
    });

    return {
      previewId: payload.previewId,
      platform: payload.platform,
      fileName: payload.fileName,
      fileHash: payload.fileHash,
      detectedHeaders: payload.detectedHeaders,
      mapping: payload.mapping,
      fileDetections: payload.fileDetections,
      reportType: payload.reportType,
      counts: payload.counts,
      acceptedNetTotal: payload.acceptedNetTotal,
      rows: payload.rows,
    };
  },

  async commitMarketplaceImport(previewId: string, idempotencyKey: string): Promise<{ batchId: string }> {
    if (!previewId.trim() || !idempotencyKey.trim()) {
      throw new Error('Data pratinjau tidak valid. Silakan muat ulang pratinjau.');
    }
    const cached = previewCache.get(previewId);
    if (!cached) {
      throw new Error('Data pratinjau sudah kedaluwarsa. Klik Pratinjau Data ulang sebelum menyimpan.');
    }

    const response = await fetch('/api/marketplace/import/commit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        previewId,
        idempotencyKey,
        platform: cached.platform,
        fileName: cached.fileName,
        fileHash: cached.fileHash,
        totalFileSize: cached.totalFileSize,
        fileDetections: cached.fileDetections,
        counts: cached.counts,
        records: cached.validRecords,
      }),
    });
    const payload = (await response.json().catch(() => null)) as {
      batchId?: string;
      error?: { message?: string };
    } | null;

    if (!response.ok || !payload?.batchId) {
      throw new Error(payload?.error?.message || 'Gagal menyimpan batch impor marketplace.');
    }

    previewCache.delete(previewId);
    return { batchId: payload.batchId };
  },

  async getSettingsProfile(): Promise<BusinessProfileSettingsDTO> {
    const supabase = createClient();
    const { data, error } = await supabase
      .from('business_profiles')
      .select(
        'name, tagline, address, phone, operational_hours, whatsapp_number, shopeefood_url, shopee_url, gofood_url, grabfood_url'
      )
      .limit(1)
      .maybeSingle();

    if (error) {
      throw new Error(`Gagal memuat profil usaha: ${error.message}`);
    }

    const channels: OrderPlatform[] = ['ShopeeFood', 'Shopee', 'GoFood', 'GrabFood'];
    const rawMap: Record<OrderPlatform, string | null> = {
      ShopeeFood: typeof data?.shopeefood_url === 'string' && data.shopeefood_url.trim() ? data.shopeefood_url.trim() : null,
      Shopee: typeof data?.shopee_url === 'string' && data.shopee_url.trim() ? data.shopee_url.trim() : null,
      GoFood: typeof data?.gofood_url === 'string' && data.gofood_url.trim() ? data.gofood_url.trim() : null,
      GrabFood: typeof data?.grabfood_url === 'string' && data.grabfood_url.trim() ? data.grabfood_url.trim() : null,
    };

    return {
      name: data?.name || INITIAL_FIGMA_BUSINESS_PROFILE.name,
      slogan: data?.tagline || INITIAL_FIGMA_BUSINESS_PROFILE.slogan,
      address: data?.address || '',
      phone: data?.whatsapp_number || data?.phone || '',
      hours: data?.operational_hours || INITIAL_FIGMA_BUSINESS_PROFILE.hours,
      channelLinks: channels.map((platform) => ({
        platform,
        label: platform,
        url: rawMap[platform],
        isAvailable: Boolean(rawMap[platform]),
      })),
    };
  },

  async saveBusinessProfile(input: {
    name: string;
    slogan: string;
    address: string;
    phone: string;
    hours?: string;
    channelUrls?: Partial<Record<OrderPlatform, string>>;
  }): Promise<void> {
    const supabase = createClient();
    const { data: existing } = await supabase.from('business_profiles').select('id').limit(1).maybeSingle();
    if (!existing) {
      throw new Error('Data profil usaha belum tersedia untuk diperbarui.');
    }

    const normalizeUrl = (val?: string) => {
      const trimmed = val?.trim() || '';
      return trimmed ? trimmed : null;
    };

    const { error } = await supabase
      .from('business_profiles')
      .update({
        name: input.name.trim(),
        tagline: input.slogan.trim(),
        address: input.address.trim(),
        phone: input.phone.trim(),
        whatsapp_number: input.phone.trim() || null,
        operational_hours: input.hours?.trim() || null,
        ...(input.channelUrls
          ? {
              shopeefood_url: normalizeUrl(input.channelUrls.ShopeeFood),
              shopee_url: normalizeUrl(input.channelUrls.Shopee),
              gofood_url: normalizeUrl(input.channelUrls.GoFood),
              grabfood_url: normalizeUrl(input.channelUrls.GrabFood),
            }
          : {}),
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

    return (data || []).map((row) => {
      const role = row.role === 'owner' ? 'owner' : 'kasir';
      return {
        id: String(row.id),
        fullName: String(row.full_name || row.email),
        email: String(row.email || ''),
        role,
        isActive: row.is_active !== false,
        permissions: {
          stockReceive: role === 'owner' || Boolean(row.can_receive_stock),
          productionRecord: role === 'owner' || Boolean(row.can_record_production),
        },
      };
    });
  },

  async createCashierAccount(input: {
    fullName: string;
    email: string;
    password: string;
  }): Promise<UserSession> {
    if (!input.fullName.trim() || !EMAIL_RE.test(input.email.trim()) || input.password.length < 8) {
      throw new Error('Nama lengkap, format email valid, dan kata sandi minimal 8 karakter wajib diisi.');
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
