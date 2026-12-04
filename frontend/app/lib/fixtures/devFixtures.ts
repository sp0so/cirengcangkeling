import {
  INITIAL_FIGMA_BUSINESS_PROFILE,
  INITIAL_ORDER_CHANNELS,
} from '../contracts/initialFigmaProfile';
import type {
  BusinessProfileSettingsDTO,
  ExpenseDTO,
  FinanceSummaryDTO,
  MarketplaceBatchDTO,
  OwnerDashboardDTO,
  ProductDTO,
  PublicBusinessProfile,
  PublicProduct,
  RawMaterialDTO,
  ShiftDTO,
  StockMovementDTO,
  TransactionDTO,
  UserSession,
} from '../contracts';

/**
 * DEVELOPMENT-ONLY ISOLATED FIXTURES
 * Guarded to prevent production usage and never imported synchronously into production routes.
 * Single authoritative source of initial Figma-aligned development product, material, and profile fixtures.
 */

function assertDevelopmentOrTest(): void {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Development fixtures are strictly prohibited in production.');
  }
}

interface InitialProductDefinition {
  id: string;
  sku: string;
  name: string;
  categoryId: string;
  categoryName: 'Siap Makan' | 'Frozen';
  sellingPrice: number;
  unit: string;
  stock: number;
  minStock: number;
  imageUrl: string;
  isFeatured: boolean;
  hasRecipe: boolean;
  description: string;
}

// Single source of initial product catalog matching Figma P02 (primary), O02, and K01
const INITIAL_FIGMA_PRODUCTS: InitialProductDefinition[] = [
  {
    id: 'demo-p1',
    sku: 'CRG-001',
    name: 'Cireng Rujak Original',
    categoryId: 'cat-siap-makan',
    categoryName: 'Siap Makan',
    sellingPrice: 15000,
    unit: 'porsi',
    stock: 24,
    minStock: 10,
    imageUrl: '/images/cireng-rujak-original.jpg',
    isFeatured: true,
    hasRecipe: true,
    description: 'Porsi 8 pcs + sambal rujak',
  },
  {
    id: 'demo-p2',
    sku: 'CRG-002',
    name: 'Cireng Isi Keju Lumer',
    categoryId: 'cat-siap-makan',
    categoryName: 'Siap Makan',
    sellingPrice: 18000,
    unit: 'porsi',
    stock: 20,
    minStock: 10,
    imageUrl: '/images/cireng-isi-keju-lumer.jpg',
    isFeatured: true,
    hasRecipe: true,
    description: 'Porsi 5 pcs hangat',
  },
  {
    id: 'demo-p3',
    sku: 'CRG-003',
    name: 'Cireng Isi Ayam Suwir Pedas',
    categoryId: 'cat-siap-makan',
    categoryName: 'Siap Makan',
    sellingPrice: 18000,
    unit: 'porsi',
    stock: 18,
    minStock: 10,
    imageUrl: '/images/cireng-isi-ayam-suwir-pedas.jpg',
    isFeatured: false,
    hasRecipe: true,
    description: 'Porsi 5 pcs hangat',
  },
  {
    id: 'demo-p4',
    sku: 'FRZ-001',
    name: 'Cireng Rujak Frozen (15 pcs)',
    categoryId: 'cat-frozen',
    categoryName: 'Frozen',
    sellingPrice: 22000,
    unit: 'pack',
    stock: 18,
    minStock: 8,
    imageUrl: '/images/cireng-rujak-frozen.jpg',
    isFeatured: true,
    hasRecipe: false,
    description: 'Kemasan vakum + bumbu',
  },
  {
    id: 'demo-p5',
    sku: 'FRZ-002',
    name: 'Cireng Ayam Suwir Frozen (10 pcs)',
    categoryId: 'cat-frozen',
    categoryName: 'Frozen',
    sellingPrice: 28000,
    unit: 'pack',
    stock: 12,
    minStock: 6,
    imageUrl: '/images/cireng-paket-frozen.jpg',
    isFeatured: false,
    hasRecipe: false,
    description: 'Kemasan vakum isi ayam suwir pedas',
  },
  {
    id: 'demo-p6',
    sku: 'FRZ-003',
    name: 'Cireng Keju Lumer Frozen (10 pcs)',
    categoryId: 'cat-frozen',
    categoryName: 'Frozen',
    sellingPrice: 28000,
    unit: 'pack',
    stock: 3,
    minStock: 5,
    imageUrl: '/images/cireng-keju-lumer-frozen.jpg',
    isFeatured: false,
    hasRecipe: false,
    description: 'Kemasan vakum isi keju lumer',
  },
];

export function getDevPublicProfileFixture(): PublicBusinessProfile {
  assertDevelopmentOrTest();
  return INITIAL_FIGMA_BUSINESS_PROFILE;
}

export function getDevPublicProductsFixture(): PublicProduct[] {
  assertDevelopmentOrTest();
  return INITIAL_FIGMA_PRODUCTS.map((p) => ({
    id: p.id,
    name: p.name,
    category: p.categoryName,
    price: p.sellingPrice,
    imageUrl: p.imageUrl,
    stockStatus: p.stock <= 0 ? 'out' : p.stock <= p.minStock ? 'low' : 'available',
    description: p.description,
    isFeatured: p.isFeatured,
  }));
}

export function getDevProductsFixture(): ProductDTO[] {
  assertDevelopmentOrTest();
  return INITIAL_FIGMA_PRODUCTS.map((p) => ({
    id: p.id,
    sku: p.sku,
    name: p.name,
    categoryId: p.categoryId,
    categoryName: p.categoryName,
    sellingPrice: p.sellingPrice,
    unit: p.unit,
    stock: p.stock,
    minStock: p.minStock,
    imageUrl: p.imageUrl,
    isActive: true,
    hasRecipe: p.hasRecipe,
  }));
}

export function getDevRawMaterialsFixture(): RawMaterialDTO[] {
  assertDevelopmentOrTest();
  return [
    {
      id: 'demo-rm1',
      code: 'BHN-001',
      name: 'Tepung Tapioka',
      unit: 'kg',
      stock: 4,
      minStock: 10,
      lastPurchaseCost: 16000,
    },
    {
      id: 'demo-rm2',
      code: 'BHN-002',
      name: 'Daging Ayam Fillet',
      unit: 'kg',
      stock: 12,
      minStock: 5,
      lastPurchaseCost: 42000,
    },
    {
      id: 'demo-rm3',
      code: 'BHN-003',
      name: 'Keju Mozzarella',
      unit: 'kg',
      stock: 1.5,
      minStock: 3,
      lastPurchaseCost: 95000,
    },
  ];
}

export function getDevStockMovementsFixture(): StockMovementDTO[] {
  assertDevelopmentOrTest();
  const now = Date.now();
  return [
    {
      id: 'demo-mv1',
      occurredAt: new Date(now - 3600_000).toISOString(),
      itemType: 'finished_good',
      itemName: INITIAL_FIGMA_PRODUCTS[0].name,
      movementType: 'sale',
      delta: -4,
      previousStock: 28,
      currentStock: 24,
      unit: 'porsi',
      actorName: 'Yuni',
      source: 'POS Kasir',
    },
    {
      id: 'demo-mv2',
      occurredAt: new Date(now - 7200_000).toISOString(),
      itemType: 'finished_good',
      itemName: INITIAL_FIGMA_PRODUCTS[1].name,
      movementType: 'production_in',
      delta: 15,
      previousStock: 5,
      currentStock: 20,
      unit: 'porsi',
      actorName: 'Astriana',
      source: 'Produksi Batch',
    },
    {
      id: 'demo-mv3',
      occurredAt: new Date(now - 14400_000).toISOString(),
      itemType: 'raw_material',
      itemName: 'Tepung Tapioka',
      movementType: 'purchase',
      delta: 10,
      previousStock: 4,
      currentStock: 14,
      unit: 'kg',
      actorName: 'Astriana',
      source: 'Pembelian Supplier',
    },
  ];
}

export function getDevShiftFixture(): ShiftDTO {
  assertDevelopmentOrTest();
  return {
    id: 'demo-shift-1',
    cashierId: 'demo-kasir-yuni',
    cashierName: 'Yuni',
    mode: 'kasir',
    status: 'open',
    openingCash: 250000,
    expectedCash: 895000,
    actualCash: null,
    difference: null,
    openedAt: new Date(Date.now() - 4 * 3600_000).toISOString(),
    closedAt: null,
    notes: 'Fixture pengembangan (bukan shift nyata)',
  };
}

export function getDevShiftHistoryFixture(): ShiftDTO[] {
  assertDevelopmentOrTest();
  const now = Date.now();
  return [
    getDevShiftFixture(),
    {
      id: 'demo-shift-0',
      cashierId: 'demo-kasir-yuni',
      cashierName: 'Yuni',
      mode: 'kasir',
      status: 'closed',
      openingCash: 250000,
      expectedCash: 810000,
      actualCash: 810000,
      difference: 0,
      openedAt: new Date(now - 28 * 3600_000).toISOString(),
      closedAt: new Date(now - 20 * 3600_000).toISOString(),
      notes: 'Tutup shift normal tanpa selisih',
    },
  ];
}

export function getDevTransactionsFixture(): TransactionDTO[] {
  assertDevelopmentOrTest();
  const now = Date.now();
  const p1 = INITIAL_FIGMA_PRODUCTS[0];
  const p2 = INITIAL_FIGMA_PRODUCTS[1];
  const p4 = INITIAL_FIGMA_PRODUCTS[3];

  return [
    {
      id: 'demo-tx-1',
      invoiceNumber: 'INV-20261203-0014',
      sessionId: 'demo-shift-1',
      cashierId: 'demo-kasir-yuni',
      cashierName: 'Yuni',
      occurredAt: new Date(now - 1800_000).toISOString(),
      channel: 'POS',
      items: [
        {
          productId: p1.id,
          productName: p1.name,
          quantity: 2,
          unitPrice: p1.sellingPrice,
          subtotal: p1.sellingPrice * 2,
        },
        {
          productId: p2.id,
          productName: p2.name,
          quantity: 1,
          unitPrice: p2.sellingPrice,
          subtotal: p2.sellingPrice,
        },
      ],
      subtotal: p1.sellingPrice * 2 + p2.sellingPrice,
      discount: 0,
      totalAmount: p1.sellingPrice * 2 + p2.sellingPrice,
      paymentMethod: 'tunai',
      amountPaid: 50000,
      changeAmount: 2000,
      status: 'completed',
    },
    {
      id: 'demo-tx-2',
      invoiceNumber: 'INV-20261203-0013',
      sessionId: 'demo-shift-1',
      cashierId: 'demo-kasir-yuni',
      cashierName: 'Yuni',
      occurredAt: new Date(now - 5400_000).toISOString(),
      channel: 'POS',
      items: [
        {
          productId: p4.id,
          productName: p4.name,
          quantity: 2,
          unitPrice: p4.sellingPrice,
          subtotal: p4.sellingPrice * 2,
        },
      ],
      subtotal: p4.sellingPrice * 2,
      discount: 0,
      totalAmount: p4.sellingPrice * 2,
      paymentMethod: 'qris',
      amountPaid: p4.sellingPrice * 2,
      changeAmount: 0,
      status: 'completed',
    },
  ];
}

export function getDevOwnerDashboardFixture(): OwnerDashboardDTO {
  assertDevelopmentOrTest();
  const products = getDevProductsFixture();
  const materials = getDevRawMaterialsFixture();
  const today = new Date();
  const trendValues = [680000, 740000, 625000, 890000, 960000, 1120000, 845000];
  const orderCounts = [19, 22, 17, 26, 29, 34, 24];

  return {
    todaySales: 845000,
    todayOrders: 24,
    grossMarginLabel: 'Estimasi (HPP tersedia sebagian)',
    estimatedProfit: 312000,
    lowStockProducts: products.filter((p) => p.stock <= p.minStock),
    lowStockMaterials: materials.filter((m) => m.stock <= m.minStock),
    salesTrend7d: trendValues.map((totalSales, idx) => {
      const d = new Date(today);
      d.setDate(today.getDate() - (6 - idx));
      return {
        isoDate: d.toISOString().slice(0, 10),
        dateLabel: d.toLocaleDateString('id-ID', { weekday: 'short', day: 'numeric' }),
        totalSales,
        orderCount: orderCounts[idx],
      };
    }),
    hasMarketplaceCoverage: false,
    hasHppCoverage: true,
  };
}

export function getDevFinanceFixture(): {
  summary: FinanceSummaryDTO;
  expenses: ExpenseDTO[];
} {
  assertDevelopmentOrTest();
  return {
    summary: {
      grossRevenue: 4260000,
      netRevenue: 4145000,
      cashIn: 4145000,
      cashOut: 1620000,
      estimatedHpp: 1840000,
      estimatedProfit: 1185000,
      hasSufficientCoverage: false,
      coverageNote: 'Data estimasi (sebagian kanal marketplace belum diimpor untuk periode ini).',
    },
    expenses: [
      {
        id: 'demo-exp-1',
        code: 'EXP-20261203-01',
        category: 'bahan_baku',
        amount: 420000,
        paymentMethod: 'cash',
        expenseDate: new Date().toISOString().slice(0, 10),
        description: 'Pembelian Tepung Tapioka & Keju Mozzarella',
        actorName: 'Astriana',
      },
      {
        id: 'demo-exp-2',
        code: 'EXP-20261202-04',
        category: 'operasional',
        amount: 165000,
        paymentMethod: 'transfer',
        expenseDate: new Date(Date.now() - 86400_000).toISOString().slice(0, 10),
        description: 'Gas LPG 12 kg & Kemasan Vakum',
        actorName: 'Astriana',
      },
    ],
  };
}

export function getDevMarketplaceBatchesFixture(): MarketplaceBatchDTO[] {
  assertDevelopmentOrTest();
  return [
    {
      id: 'demo-batch-1',
      platform: 'ShopeeFood',
      fileName: 'shopeefood_orders_nov_w4.xlsx',
      periodLabel: '24–30 Nov 2026',
      totalOrders: 68,
      grossAmount: 2140000,
      discountAmount: 195000,
      platformFee: 385000,
      netAmount: 1560000,
      status: 'completed',
      importedAt: new Date(Date.now() - 2 * 86400_000).toISOString(),
      importedBy: 'Astriana',
    },
    {
      id: 'demo-batch-2',
      platform: 'GoFood',
      fileName: 'gofood_settlement_nov_w4.csv',
      periodLabel: '24–30 Nov 2026',
      totalOrders: 41,
      grossAmount: 1420000,
      discountAmount: 90000,
      platformFee: 266000,
      netAmount: 1064000,
      status: 'completed',
      importedAt: new Date(Date.now() - 2 * 86400_000).toISOString(),
      importedBy: 'Astriana',
    },
  ];
}

export function getDevStaffAccountsFixture(): UserSession[] {
  assertDevelopmentOrTest();
  return [
    {
      id: 'dev-owner-astriana',
      fullName: 'Astriana',
      email: 'owner@cirengcangkeling.com',
      role: 'owner',
      isActive: true,
      permissions: { stockReceive: true, productionRecord: true },
    },
    {
      id: 'dev-kasir-yuni',
      fullName: 'Yuni',
      email: 'kasir@cirengcangkeling.com',
      role: 'kasir',
      isActive: true,
      permissions: { stockReceive: false, productionRecord: false },
    },
  ];
}

export function getDevSettingsProfileFixture(): BusinessProfileSettingsDTO {
  assertDevelopmentOrTest();
  return {
    name: INITIAL_FIGMA_BUSINESS_PROFILE.name,
    slogan: INITIAL_FIGMA_BUSINESS_PROFILE.slogan,
    address: INITIAL_FIGMA_BUSINESS_PROFILE.address,
    phone: INITIAL_FIGMA_BUSINESS_PROFILE.whatsappDisplay,
    hours: INITIAL_FIGMA_BUSINESS_PROFILE.hours,
    channelLinks: INITIAL_ORDER_CHANNELS,
  };
}
