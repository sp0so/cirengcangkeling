import type {
  AppRole,
  CheckoutInput,
  FinanceSummaryDTO,
  ImportPreviewResult,
  OrderPlatform,
  PaginatedResult,
  ProductDTO,
  ProductionInput,
  PublicBusinessProfile,
  PublicProduct,
  PurchaseInput,
  RawMaterialDTO,
  ReportFilter,
  ShiftDTO,
  StockAdjustmentInput,
  StockMovementDTO,
  TransactionDTO,
  UserPermissions,
  UserSession,
} from '@/app/lib/contracts';

/**
 * Typed Service Adapter Boundaries (Frontend-Ready Integration Layer).
 * Methods annotated with BACKEND REQUIRED indicate capabilities that the
 * backend team must provide before full end-to-end production integration.
 */

export interface AuthAdapter {
  loginWithRole(roleSelected: AppRole, email: string, password: string): Promise<UserSession>;
  getCurrentSession(): Promise<UserSession | null>;
  logout(): Promise<void>;
}

export interface PublicCatalogAdapter {
  // BACKEND REQUIRED: Anon-safe projection or public API endpoint without cost/HPP fields
  getPublicProducts(): Promise<PublicProduct[]>;
  getPublicBusinessProfile(): Promise<PublicBusinessProfile>;
}

export interface InventoryAdapter {
  listProducts(params?: { search?: string; category?: string }): Promise<ProductDTO[]>;
  listRawMaterials(params?: { search?: string }): Promise<RawMaterialDTO[]>;
  listStockMovements(params?: { page?: number; pageSize?: number }): Promise<PaginatedResult<StockMovementDTO>>;
  // BACKEND REQUIRED: Atomic purchase receipt RPC with idempotency & optional cash expense link
  receivePurchase(input: PurchaseInput): Promise<{ movementId: string }>;
  // BACKEND REQUIRED: Extend execute_production_batch to support non-recipe manual material input
  executeProduction(input: ProductionInput): Promise<{ productionId: string; batchNumber: string }>;
  // BACKEND REQUIRED: Atomic stock adjustment RPC with row locking & negative-stock rejection
  adjustStock(input: StockAdjustmentInput): Promise<{ movementId: string }>;
}

export interface PosAndShiftAdapter {
  getActiveShift(): Promise<ShiftDTO | null>;
  listShiftHistory(params?: { ownOnly?: boolean; page?: number; pageSize?: number }): Promise<PaginatedResult<ShiftDTO>>;
  openShift(openingCash: number, notes?: string): Promise<ShiftDTO>;
  closeShift(sessionId: string, actualCash: number, reason?: string): Promise<ShiftDTO>;
  forceCloseShift(sessionId: string, actualCash: number, reason: string): Promise<ShiftDTO>;
  // BACKEND REQUIRED: Patch process_pos_checkout to enforce authoritative DB product prices
  checkout(input: CheckoutInput): Promise<TransactionDTO>;
  listTransactions(params?: { ownOnly?: boolean; filter?: ReportFilter }): Promise<PaginatedResult<TransactionDTO>>;
}

export interface FinanceAndReportAdapter {
  getFinanceSummary(filter: ReportFilter): Promise<FinanceSummaryDTO>;
  // BACKEND REQUIRED: Unified multi-file XLSX/XLS/CSV preview & idempotent commit endpoints
  previewMarketplaceImport(files: File[], platform: OrderPlatform): Promise<ImportPreviewResult>;
  commitMarketplaceImport(previewId: string, idempotencyKey: string): Promise<{ batchId: string }>;
  exportReport(tab: string, filter: ReportFilter, format: 'xlsx' | 'pdf'): Promise<Blob>;
}

export interface SettingsAndUserAdapter {
  // BACKEND REQUIRED: Owner-only server endpoint for cashier provisioning & granular permissions
  listStaffAccounts(): Promise<UserSession[]>;
  createCashierAccount(input: { fullName: string; email: string; password: string }): Promise<UserSession>;
  updateCashierPermissions(userId: string, permissions: UserPermissions, isActive: boolean): Promise<UserSession>;
}
