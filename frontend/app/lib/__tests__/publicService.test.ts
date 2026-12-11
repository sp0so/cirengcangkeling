import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { createClient, from, select, orderSecond, maybeSingle } = vi.hoisted(() => {
  const orderSecond = vi.fn();
  const orderFirst = vi.fn(() => ({ order: orderSecond }));
  const maybeSingle = vi.fn();
  const limit = vi.fn(() => ({ maybeSingle }));
  const select = vi.fn(() => ({ order: orderFirst, limit }));
  const from = vi.fn(() => ({ select }));
  const createClient = vi.fn(() => ({ from }));

  return { createClient, from, select, orderSecond, maybeSingle };
});

vi.mock('@backend/supabase/client', () => ({ createClient }));

import { publicService } from '@backend/services/publicService';

describe('public adapter local development data mode', () => {
  beforeEach(() => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('NEXT_PUBLIC_LOCAL_DATA_MODE', 'true');
    orderSecond.mockReset();
    maybeSingle.mockReset();
    from.mockClear();
    select.mockClear();
    createClient.mockClear();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('returns the original six Figma products without creating a Supabase client', async () => {
    const products = await publicService.getPublicProducts();

    expect(products.map(({ name, category, price, imageUrl, isFeatured }) => [
      name,
      category,
      price,
      imageUrl,
      isFeatured,
    ])).toEqual([
      ['Cireng Rujak Original', 'Siap Makan', 15000, '/images/cireng-rujak-original.jpg', true],
      ['Cireng Isi Keju Lumer', 'Siap Makan', 18000, '/images/cireng-isi-keju-lumer.jpg', true],
      ['Cireng Isi Ayam Suwir Pedas', 'Siap Makan', 18000, '/images/cireng-isi-ayam-suwir-pedas.jpg', false],
      ['Cireng Rujak Frozen (15 pcs)', 'Frozen', 22000, '/images/cireng-rujak-frozen.jpg', true],
      ['Cireng Ayam Suwir Frozen (10 pcs)', 'Frozen', 28000, '/images/cireng-paket-frozen.jpg', false],
      ['Cireng Keju Lumer Frozen (10 pcs)', 'Frozen', 28000, '/images/cireng-keju-lumer-frozen.jpg', false],
    ]);
    expect(createClient).not.toHaveBeenCalled();
  });

  it('returns the local business profile without creating a Supabase client', async () => {
    const profile = await publicService.getPublicBusinessProfile();

    expect(profile.name).toBe('Cireng Cangkeling');
    expect(profile.channels).toHaveLength(4);
    expect(createClient).not.toHaveBeenCalled();
  });

  it('reads anon-safe v_public_catalog and v_public_business_profile when disabled or in production', async () => {
    vi.stubEnv('NEXT_PUBLIC_LOCAL_DATA_MODE', 'false');
    orderSecond.mockResolvedValue({
      data: [
        {
          id: 'p1',
          name: 'Cireng Rujak Original',
          category_name: 'Siap Makan',
          selling_price: 15000,
          image_url: '/images/cireng-rujak-original.jpg',
          description: null,
          is_featured: true,
          stock_status: 'available',
        },
      ],
      error: null,
    });
    maybeSingle.mockResolvedValue({
      data: {
        name: 'Cireng Cangkeling',
        tagline: 'Yang Kamu Ingin, Kita Adain!',
        address: 'Jl. Terusan Buah Batu No. 45, Bandung, Jawa Barat',
        phone: '0812-3456-7890',
        operational_hours: 'Senin–Minggu, 09.00–21.00 WIB',
        whatsapp_number: '0857-0138-8614',
        shopeefood_url: 'https://shopee.co.id/cireng-cangkeling',
        shopee_url: null,
        gofood_url: 'https://gofood.co.id/cireng-cangkeling',
        grabfood_url: '',
      },
      error: null,
    });

    const products = await publicService.getPublicProducts();
    const profile = await publicService.getPublicBusinessProfile();

    expect(from).toHaveBeenCalledWith('v_public_catalog');
    expect(from).toHaveBeenCalledWith('v_public_business_profile');
    expect(products).toHaveLength(1);
    expect(products[0].isFeatured).toBe(true);
    expect(profile.address).not.toContain('Buah Batu');
    expect(profile.whatsappUrl).toBe('https://wa.me/6285701388614');
    expect(profile.channels.find((c) => c.platform === 'ShopeeFood')?.isAvailable).toBe(true);
    expect(profile.channels.find((c) => c.platform === 'Shopee')?.isAvailable).toBe(false);
  });

  it('does not replace a failed backend response with local fixtures when disabled', async () => {
    vi.stubEnv('NEXT_PUBLIC_LOCAL_DATA_MODE', 'false');
    orderSecond.mockResolvedValue({ data: null, error: new Error('read denied') });

    await expect(publicService.getPublicProducts()).rejects.toThrow(
      'Katalog produk publik belum dapat dimuat dari server.'
    );
    expect(createClient).toHaveBeenCalledOnce();
  });

  it('keeps production backend failures visible when the local flag is true', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    orderSecond.mockResolvedValue({ data: null, error: new Error('read denied') });

    await expect(publicService.getPublicProducts()).rejects.toThrow(
      'Katalog produk publik belum dapat dimuat dari server.'
    );
    expect(createClient).toHaveBeenCalledOnce();
  });
});
