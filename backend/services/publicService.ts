import { createClient } from '@backend/supabase/client';
import {
  INITIAL_FIGMA_BUSINESS_PROFILE,
  INITIAL_ORDER_CHANNELS,
} from '@/app/lib/contracts/initialFigmaProfile';
import type {
  PublicBusinessProfile,
  PublicProduct,
  StockAvailabilityStatus,
} from '@/app/lib/contracts';

function resolveStockStatus(rawStatus: unknown): StockAvailabilityStatus {
  if (rawStatus === 'out' || rawStatus === 'low' || rawStatus === 'available') {
    return rawStatus;
  }
  return 'available';
}

function buildWhatsappUrl(phoneOrWa: string | null | undefined): string | null {
  if (!phoneOrWa) return null;
  const digits = phoneOrWa.replace(/\D+/g, '');
  if (!digits) return null;
  const normalized = digits.startsWith('0') ? `62${digits.slice(1)}` : digits;
  return `https://wa.me/${normalized}`;
}

function resolveSafeImage(imageUrl: string | null | undefined, categoryName: string): string {
  if (imageUrl && (imageUrl.startsWith('/images/') || imageUrl.startsWith('https://'))) {
    return imageUrl;
  }
  return categoryName.toLowerCase().includes('frozen')
    ? '/images/cireng-rujak-frozen.jpg'
    : '/images/cireng-rujak-original.jpg';
}

export const publicService = {
  async getPublicProducts(): Promise<PublicProduct[]> {
    if (
      process.env.NODE_ENV === 'development' &&
      process.env.NEXT_PUBLIC_LOCAL_DATA_MODE === 'true'
    ) {
      const { getDevPublicProductsFixture } = await import('@/app/lib/fixtures/devFixtures');
      return getDevPublicProductsFixture();
    }

    const supabase = createClient();
    const { data, error } = await supabase
      .from('v_public_catalog')
      .select('id, name, category_name, selling_price, image_url, stock_status, description, is_featured, featured_order')
      .order('featured_order', { ascending: true });

    if (error) {
      throw new Error('Katalog produk publik belum dapat dimuat dari server.');
    }

    if (!data) return [];

    return data.map((row) => {
      const categoryName = row.category_name || 'Siap Makan';
      return {
        id: row.id,
        name: row.name,
        category: categoryName,
        price: Number(row.selling_price),
        imageUrl: resolveSafeImage(row.image_url, categoryName),
        stockStatus: resolveStockStatus(row.stock_status),
        description: row.description || null,
        isFeatured: Boolean(row.is_featured),
      };
    });
  },

  async getPublicBusinessProfile(): Promise<PublicBusinessProfile> {
    if (
      process.env.NODE_ENV === 'development' &&
      process.env.NEXT_PUBLIC_LOCAL_DATA_MODE === 'true'
    ) {
      const { getDevPublicProfileFixture } = await import('@/app/lib/fixtures/devFixtures');
      return getDevPublicProfileFixture();
    }

    const supabase = createClient();
    const { data, error } = await supabase
      .from('v_public_business_profile')
      .select('name, tagline, address, phone, operational_hours, whatsapp_number, gofood_url, grabfood_url, shopeefood_url, shopee_url')
      .limit(1)
      .maybeSingle();

    if (error) {
      throw new Error('Profil usaha publik belum tersedia dari server.');
    }

    const whatsappRaw = data?.whatsapp_number || data?.phone || null;
    const channels = [
      {
        platform: 'ShopeeFood' as const,
        label: 'ShopeeFood',
        url: data?.shopeefood_url || null,
        isAvailable: Boolean(data?.shopeefood_url),
      },
      {
        platform: 'Shopee' as const,
        label: 'Shopee',
        url: data?.shopee_url || null,
        isAvailable: Boolean(data?.shopee_url),
      },
      {
        platform: 'GoFood' as const,
        label: 'GoFood',
        url: data?.gofood_url || null,
        isAvailable: Boolean(data?.gofood_url),
      },
      {
        platform: 'GrabFood' as const,
        label: 'GrabFood',
        url: data?.grabfood_url || null,
        isAvailable: Boolean(data?.grabfood_url),
      },
    ];

    return {
      name: data?.name || INITIAL_FIGMA_BUSINESS_PROFILE.name,
      slogan: data?.tagline || INITIAL_FIGMA_BUSINESS_PROFILE.slogan,
      address: data?.address || INITIAL_FIGMA_BUSINESS_PROFILE.address,
      hours: data?.operational_hours || INITIAL_FIGMA_BUSINESS_PROFILE.hours,
      whatsappUrl: buildWhatsappUrl(whatsappRaw),
      whatsappDisplay: whatsappRaw || INITIAL_FIGMA_BUSINESS_PROFILE.whatsappDisplay,
      isPlaceholderData: !data?.address || !whatsappRaw,
      channels: channels.some((c) => c.isAvailable) ? channels : INITIAL_ORDER_CHANNELS,
    };
  },
};
