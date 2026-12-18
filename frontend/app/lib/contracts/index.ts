/**
 * Cireng Cangkeling v2.4 — Explicit Frontend–Backend Integration Contracts
 * Derived from docs/PRD.md & docs/SRS.md.
 * Proposed contracts remain subject to Backend Team alignment.
 */

export type AppRole = 'owner' | 'kasir';

export type OrderPlatform = 'ShopeeFood' | 'Shopee' | 'GoFood' | 'GrabFood';
export type SalesChannelSource = 'POS' | OrderPlatform | 'Manual';

export type ApiErrorCode =
  | 'VALIDATION'
  | 'UNAUTHENTICATED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'INSUFFICIENT_STOCK'
  | 'DUPLICATE'
  | 'IMPORT_INVALID'
  | 'UNAVAILABLE';

export interface ApiError {
  code: ApiErrorCode;
  message: string;
  fieldErrors?: Record<string, string>;
}

export type AsyncStatus =
  | 'idle'
  | 'loading'
  | 'success'
  | 'empty'
  | 'filtered-empty'
  | 'partial'
  | 'error';

export interface AsyncState<T> {
  status: AsyncStatus;
  data: T | null;
  error: ApiError | null;
}

export interface PaginatedResult<T> {
  items: T[];
  totalCount: number;
  page: number;
  pageSize: number;
}

export interface UserPermissions {
  stockReceive: boolean;
  productionRecord: boolean;
}

export interface UserSession {
  id: string;
  fullName: string;
  email: string;
  role: AppRole;
  isActive: boolean;
  permissions: UserPermissions;
}

export type StockAvailabilityStatus = 'available' | 'low' | 'out';

export interface PublicProduct {
  id: string;
  name: string;
  category: 'Siap Makan' | 'Frozen' | string;
  price: number;
  imageUrl: string;
  stockStatus: StockAvailabilityStatus;
  description?: string | null;
  isFeatured?: boolean;
}

export interface OrderChannelLink {
  platform: OrderPlatform;
  label: string;
  url: string | null;
  isAvailable: boolean;
}

export interface PublicBusinessProfile {
  name: string;
  slogan: string;
  address: string;
  hours: string;
  whatsappUrl: string | null;
  whatsappDisplay: string;
  isPlaceholderData: boolean;
  channels: OrderChannelLink[];
}

export interface ProductDTO {
  id: string;
  sku: string;
  name: string;
  categoryId: string;
  categoryName: string;
  sellingPrice: number;
  estimatedHpp?: number | null;
  unit: string;
  stock: number;
  minStock: number;
  imageUrl: string;
  isActive: boolean;
  isFeatured?: boolean;
  hasRecipe?: boolean;
}

export interface RawMaterialDTO {
  id: string;
  code: string;
  name: string;
  unit: string;
  stock: number;
  minStock: number;
  lastPurchaseCost: number | null;
}

export interface RawMaterialSaveInput {
  id?: string;
  code: string;
  name: string;
  unit: string;
  initialStock?: number;
  minStock: number;
  costPerUnit: number;
}

export interface ProductRecipeItemDTO {
  rawMaterialId: string;
  quantity: number;
  unit: string;
  percentage: number | null;
}

export interface ProductRecipeDTO {
  standardWeightPerPack: number;
  items: ProductRecipeItemDTO[];
}

export interface StockMovementDTO {
  id: string;
  occurredAt: string;
  itemType: 'raw_material' | 'finished_good';
  itemName: string;
  movementType: 'purchase' | 'production_in' | 'production_out' | 'sale' | 'adjustment';
  delta: number;
  previousStock: number;
  currentStock: number;
  unit: string;
  actorName: string;
  source: string;
  reason?: string | null;
}

export interface PurchaseInput {
  itemType: 'raw_material' | 'finished_good';
  itemId: string;
  quantity: number;
  unitCost: number | null;
  supplierName?: string;
  purchaseDate: string;
  paymentStatus: 'paid' | 'unpaid';
  paymentMethod?: 'cash' | 'transfer';
  idempotencyKey: string;
}

export interface ProductionInput {
  productId: string;
  actualOutput: number;
  materials: Array<{
    rawMaterialId: string;
    actualQuantity: number;
    unit?: string;
  }>;
  notes?: string;
  idempotencyKey: string;
}

export interface StockAdjustmentInput {
  itemType: 'raw_material' | 'finished_good';
  itemId: string;
  delta: number;
  reason: string;
  idempotencyKey: string;
}

export interface ShiftDTO {
  id: string;
  cashierId: string;
  cashierName: string;
  mode: 'kasir' | 'owner_kasir';
  status: 'open' | 'closed' | 'force_closed';
  openingCash: number;
  expectedCash: number;
  actualCash: number | null;
  difference: number | null;
  openedAt: string;
  closedAt: string | null;
  notes?: string | null;
}

export interface CheckoutInput {
  sessionId: string;
  items: Array<{ productId: string; quantity: number }>;
  paymentMethod: 'tunai' | 'qris' | 'transfer';
  amountPaid: number;
  discount?: number;
  idempotencyKey: string;
}

export interface TransactionDTO {
  id: string;
  invoiceNumber: string;
  sessionId: string;
  cashierId: string;
  cashierName: string;
  occurredAt: string;
  channel: SalesChannelSource;
  items: Array<{
    productId: string;
    productName: string;
    quantity: number;
    unitPrice: number;
    subtotal: number;
  }>;
  subtotal: number;
  discount: number;
  totalAmount: number;
  paymentMethod: 'tunai' | 'qris' | 'transfer';
  amountPaid: number;
  changeAmount: number;
  status: 'completed' | 'cancelled' | 'refunded';
}

export interface FinanceSummaryDTO {
  grossRevenue: number | null;
  netRevenue: number | null;
  cashIn: number | null;
  cashOut: number | null;
  estimatedHpp: number | null;
  estimatedProfit: number | null;
  hasSufficientCoverage: boolean;
  coverageNote?: string | null;
}

export interface ImportRowPreview {
  rowNumber: number;
  platform?: OrderPlatform;
  fileName?: string;
  deliveredTime?: string | null;
  platformOrderId: string | null;
  orderDate: string | null;
  grossAmount: number | null;
  discountAmount: number | null;
  platformFee: number | null;
  taxAmount?: number | null;
  refundAmount: number | null;
  netAmount: number | null;
  status: 'valid' | 'duplicate' | 'conflict' | 'invalid';
  reason?: string;
}

export interface ImportColumnMapping {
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

export interface ImportFileDetection {
  fileName: string;
  fileExtension: 'pdf' | 'csv' | 'xls' | 'xlsx';
  fileHash: string;
  fileSize: number;
  platform: OrderPlatform | null;
  confidence: 'high' | 'medium' | 'low';
  reasons: string[];
  headerRowNumber?: number;
  detectedHeaders: string[];
  mapping: ImportColumnMapping;
  needsConfirmation: boolean;
  needsColumnMapping?: boolean;
  rowCount: number;
  errorMessage?: string;
}

export interface ImportPreviewResult {
  previewId: string;
  platform: OrderPlatform | 'Campuran';
  fileName: string;
  fileHash?: string;
  detectedHeaders?: string[];
  mapping?: ImportColumnMapping;
  fileDetections?: ImportFileDetection[];
  reportType: 'order' | 'item' | 'aggregate';
  counts: {
    valid: number;
    duplicate: number;
    conflict: number;
    invalid: number;
  };
  acceptedNetTotal: number;
  rows: ImportRowPreview[];
}

export interface ReportFilter {
  preset: 'today' | '7d' | 'month' | 'custom';
  startDate: string;
  endDate: string;
  channel?: SalesChannelSource | 'all';
  page?: number;
  pageSize?: number;
}

export interface SalesTrendPoint {
  dateLabel: string;
  isoDate: string;
  totalSales: number;
  orderCount: number;
}

export interface OwnerDashboardDTO {
  todaySales: number | null;
  todayOrders: number;
  grossMarginLabel: string;
  estimatedProfit: number | null;
  lowStockProducts: ProductDTO[];
  lowStockMaterials: RawMaterialDTO[];
  salesTrend7d: SalesTrendPoint[];
  hasMarketplaceCoverage: boolean;
  hasHppCoverage: boolean;
}

export interface ExpenseDTO {
  id: string;
  code: string;
  category: 'bahan_baku' | 'operasional' | 'utilitas' | 'gaji' | 'lainnya';
  amount: number;
  paymentMethod: 'cash' | 'transfer';
  expenseDate: string;
  description: string;
  actorName: string;
}

export interface ExpenseInput {
  category: ExpenseDTO['category'];
  amount: number;
  paymentMethod: 'cash' | 'transfer';
  expenseDate: string;
  description: string;
  idempotencyKey: string;
}

export interface MarketplaceBatchDTO {
  id: string;
  platform: OrderPlatform;
  fileName: string;
  periodLabel: string;
  totalOrders: number;
  grossAmount: number;
  discountAmount: number;
  platformFee: number;
  netAmount: number;
  status: 'completed' | 'partial' | 'conflict';
  importedAt: string;
  importedBy: string;
}

export interface ProductSaveInput {
  id?: string;
  sku: string;
  name: string;
  categoryId: string;
  sellingPrice: number;
  estimatedHpp?: number | null;
  unit: string;
  minStock: number;
  imageUrl?: string;
  isActive: boolean;
  isFeatured?: boolean;
  recipeMaterials?: Array<{
    rawMaterialId: string;
    quantity: number;
    unit: string;
  }>;
  yieldQuantity?: number;
}

export interface BusinessProfileSettingsDTO {
  name: string;
  slogan: string;
  address: string;
  phone: string;
  hours: string;
  channelLinks: OrderChannelLink[];
}
