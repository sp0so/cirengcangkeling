import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { createClient, order } = vi.hoisted(() => {
  const order = vi.fn();
  const eq = vi.fn(() => ({ order }));
  const select = vi.fn(() => ({ eq, order }));
  const from = vi.fn(() => ({ select }));
  const createClient = vi.fn(() => ({ from }));

  return { createClient, order };
});

vi.mock('@backend/supabase/client', () => ({ createClient }));

import { publicService } from '@backend/services/publicService';

describe('public adapter local development data mode', () => {
  beforeEach(() => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('NEXT_PUBLIC_LOCAL_DATA_MODE', 'true');
    order.mockReset();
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

  it('does not replace a failed backend response with local fixtures when disabled', async () => {
    vi.stubEnv('NEXT_PUBLIC_LOCAL_DATA_MODE', 'false');
    order.mockResolvedValue({ data: null, error: new Error('read denied') });

    await expect(publicService.getPublicProducts()).rejects.toThrow(
      'Katalog produk publik belum dapat dimuat dari server.'
    );
    expect(createClient).toHaveBeenCalledOnce();
  });

  it('keeps production backend failures visible when the local flag is true', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    order.mockResolvedValue({ data: null, error: new Error('read denied') });

    await expect(publicService.getPublicProducts()).rejects.toThrow(
      'Katalog produk publik belum dapat dimuat dari server.'
    );
    expect(createClient).toHaveBeenCalledOnce();
  });
});
