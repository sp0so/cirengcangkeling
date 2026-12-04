import { createClient } from '@backend/supabase/client';
import {
  INITIAL_FIGMA_BUSINESS_PROFILE,
  INITIAL_ORDER_CHANNELS,
} from '../contracts/initialFigmaProfile';
import type {
  PublicBusinessProfile,
  PublicProduct,
  StockAvailabilityStatus,
} from '../contracts';

function resolveStockStatus(stock: number, minStock: number): StockAvailabilityStatus {
  if (stock <= 0) return 'out';
  if (stock <= minStock) return 'low';
  return 'available';
}

function resolveSafeImage(imageUrl: string | null | undefined, categoryName: string): string {
  if (imageUrl && (imageUrl.startsWith('/images/') || imageUrl.startsWith('https://'))) {
    return imageUrl;
  }
  return categoryName.toLowerCase().includes('frozen')
    ? '/images/cireng-rujak-frozen.jpg'
    : '/images/cireng-rujak-original.jpg';
}

export const publicAdapter = {
  // BACKEND REQUIRED: Requires anon-safe SELECT policy/view on active products & categories
  async getPublicProducts(): Promise<PublicProduct[]> {
    if (
      process.env.NODE_ENV === 'development' &&
      process.env.NEXT_PUBLIC_LOCAL_DATA_MODE === 'true'
    ) {
      const { getDevPublicProductsFixture } = await import('../fixtures/devFixtures');
      return getDevPublicProductsFixture();
    }

    const supabase = createClient();
    const { data, error } = await supabase
      .from('products')
      .select('id, name, selling_price, stock, min_stock, image_url, description, product_categories(name)')
      .eq('is_active', true)
      .order('name');

    if (error) {
      throw new Error('Katalog produk publik belum dapat dimuat dari server.');
    }

    if (!data) return [];

    return data.map((row) => {
      const catObj = Array.isArray(row.product_categories)
        ? row.product_categories[0]
        : row.product_categories;
      const categoryName = catObj?.name || 'Siap Makan';
      return {
        id: row.id,
        name: row.name,
        category: categoryName,
        price: Number(row.selling_price),
        imageUrl: resolveSafeImage(row.image_url, categoryName),
        stockStatus: resolveStockStatus(Number(row.stock ?? 0), Number(row.min_stock ?? 0)),
        description: row.description || null,
      };
    });
  },

  // BACKEND REQUIRED: Requires anon-safe SELECT policy/view on business_profiles
  async getPublicBusinessProfile(): Promise<PublicBusinessProfile> {
    if (
      process.env.NODE_ENV === 'development' &&
      process.env.NEXT_PUBLIC_LOCAL_DATA_MODE === 'true'
    ) {
      const { getDevPublicProfileFixture } = await import('../fixtures/devFixtures');
      return getDevPublicProfileFixture();
    }

    const supabase = createClient();
    const { data, error } = await supabase
      .from('business_profiles')
      .select('name, tagline, address, phone')
      .limit(1)
      .maybeSingle();

    if (error) {
      throw new Error('Profil usaha publik belum tersedia dari server.');
    }

    return {
      name: data?.name || INITIAL_FIGMA_BUSINESS_PROFILE.name,
      slogan: data?.tagline || INITIAL_FIGMA_BUSINESS_PROFILE.slogan,
      address: data?.address || INITIAL_FIGMA_BUSINESS_PROFILE.address,
      hours: INITIAL_FIGMA_BUSINESS_PROFILE.hours,
      whatsappUrl: null,
      whatsappDisplay: data?.phone || INITIAL_FIGMA_BUSINESS_PROFILE.whatsappDisplay,
      isPlaceholderData: !data?.address || !data?.phone,
      channels: INITIAL_ORDER_CHANNELS,
    };
  },
};
