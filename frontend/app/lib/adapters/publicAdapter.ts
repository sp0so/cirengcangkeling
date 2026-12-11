import { createClient } from '@backend/supabase/client';
import { INITIAL_FIGMA_BUSINESS_PROFILE } from '../contracts/initialFigmaProfile';
import type {
  OrderChannelLink,
  OrderPlatform,
  PublicBusinessProfile,
  PublicProduct,
  StockAvailabilityStatus,
} from '../contracts';

function normalizeStockStatus(rawStatus: unknown): StockAvailabilityStatus {
  if (rawStatus === 'out' || rawStatus === 'low' || rawStatus === 'available') {
    return rawStatus;
  }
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

function cleanText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function sanitizeChannelUrl(rawUrl: unknown): string | null {
  const trimmed = cleanText(rawUrl);
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function buildWhatsappUrl(rawPhone: string): string | null {
  const digits = rawPhone.replace(/\D/g, '');
  if (digits.length < 9) return null;
  // Known unverified seed numbers should display cleanly without claiming verified WA deep-link
  if (digits === '081234567890') return null;
  if (digits.startsWith('0')) return `https://wa.me/62${digits.slice(1)}`;
  if (digits.startsWith('62')) return `https://wa.me/${digits}`;
  return `https://wa.me/${digits}`;
}

function buildOrderChannels(row?: {
  shopeefood_url?: unknown;
  shopee_url?: unknown;
  gofood_url?: unknown;
  grabfood_url?: unknown;
} | null): OrderChannelLink[] {
  const entries: Array<{ platform: OrderPlatform; raw: unknown }> = [
    { platform: 'ShopeeFood', raw: row?.shopeefood_url },
    { platform: 'Shopee', raw: row?.shopee_url },
    { platform: 'GoFood', raw: row?.gofood_url },
    { platform: 'GrabFood', raw: row?.grabfood_url },
  ];

  return entries.map(({ platform, raw }) => {
    const url = sanitizeChannelUrl(raw);
    return {
      platform,
      label: platform,
      url,
      isAvailable: Boolean(url),
    };
  });
}

export const publicAdapter = {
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
      .from('v_public_catalog')
      .select('id, name, category_name, selling_price, image_url, description, is_featured, featured_order, stock_status')
      .order('featured_order', { ascending: true })
      .order('name', { ascending: true });

    if (error) {
      throw new Error('Katalog produk publik belum dapat dimuat dari server.');
    }

    if (!data) return [];

    return data.map((row) => {
      const categoryName = cleanText(row.category_name) || 'Siap Makan';
      return {
        id: String(row.id),
        name: String(row.name),
        category: categoryName,
        price: Number(row.selling_price ?? 0),
        imageUrl: resolveSafeImage(cleanText(row.image_url) || null, categoryName),
        stockStatus: normalizeStockStatus(row.stock_status),
        description: cleanText(row.description) || null,
        isFeatured: Boolean(row.is_featured),
      };
    });
  },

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
      .from('v_public_business_profile')
      .select(
        'name, tagline, address, phone, operational_hours, whatsapp_number, gofood_url, grabfood_url, shopeefood_url, shopee_url'
      )
      .limit(1)
      .maybeSingle();

    if (error) {
      throw new Error('Profil usaha publik belum tersedia dari server.');
    }

    const dbAddress = cleanText(data?.address);
    const isSeedBandung = dbAddress.toLowerCase().includes('terusan buah batu');
    const resolvedAddress =
      dbAddress && !isSeedBandung ? dbAddress : INITIAL_FIGMA_BUSINESS_PROFILE.address;

    const dbHours = cleanText(data?.operational_hours);
    const resolvedHours = dbHours || INITIAL_FIGMA_BUSINESS_PROFILE.hours;

    const dbWhatsapp = cleanText(data?.whatsapp_number);
    const dbPhone = cleanText(data?.phone);
    const rawContact =
      dbWhatsapp || (dbPhone && dbPhone !== '0812-3456-7890' ? dbPhone : '');
    const resolvedWhatsappDisplay =
      rawContact || INITIAL_FIGMA_BUSINESS_PROFILE.whatsappDisplay;

    const channels = buildOrderChannels(data);

    return {
      name: cleanText(data?.name) || INITIAL_FIGMA_BUSINESS_PROFILE.name,
      slogan: cleanText(data?.tagline) || INITIAL_FIGMA_BUSINESS_PROFILE.slogan,
      address: resolvedAddress,
      hours: resolvedHours,
      whatsappUrl: buildWhatsappUrl(resolvedWhatsappDisplay),
      whatsappDisplay: resolvedWhatsappDisplay,
      isPlaceholderData: !dbAddress || isSeedBandung || !dbHours || !rawContact,
      channels,
    };
  },
};
