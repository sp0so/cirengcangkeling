import { describe, expect, it } from 'vitest';
import type { ProductDTO } from '../contracts';
import {
  getSandboxUrl,
  getSandboxScreenForPath,
  isIsolatedSandboxPreview,
  upsertSandboxProduct,
} from '../devSandbox';

const product: ProductDTO = {
  id: 'demo-new',
  sku: 'CRG-007',
  name: 'Cireng Demo',
  categoryId: 'cat-siap-makan',
  categoryName: 'Siap Makan',
  sellingPrice: 17000,
  unit: 'porsi',
  stock: 5,
  minStock: 2,
  imageUrl: '/images/cireng-rujak-original.jpg',
  isActive: true,
};

describe('isolated development sandbox', () => {
  it('builds login-entry URLs without exposing query parameters to the user workflow', () => {
    expect(getSandboxUrl('owner')).toBe('/dev/sandbox?devPreview=owner&screen=dashboard');
    expect(getSandboxUrl('kasir')).toBe('/dev/sandbox?devPreview=kasir&screen=pos');
  });

  it('only enables role previews at the sandbox URL in development', () => {
    expect(isIsolatedSandboxPreview('/dev/sandbox', 'owner', 'development')).toBe(true);
    expect(isIsolatedSandboxPreview('/dev/sandbox', 'kasir', 'development')).toBe(true);
    expect(isIsolatedSandboxPreview('/dashboard', 'owner', 'development')).toBe(false);
    expect(isIsolatedSandboxPreview('/dev/sandbox', 'owner', 'production')).toBe(false);
    expect(isIsolatedSandboxPreview('/dev/sandbox', 'guest', 'development')).toBe(false);
  });

  it('maps every staff navigation path, including the Owner internal POS entry', () => {
    expect(
      [
        ['/dashboard', 'dashboard'],
        ['/data-master/produk', 'products'],
        ['/operasional/persediaan', 'inventory'],
        ['/penjualan', 'sales'],
        ['/keuangan', 'finance'],
        ['/laporan', 'reports'],
        ['/marketplace/import', 'marketplace'],
        ['/pengaturan', 'settings'],
        ['/kasir/pos', 'owner-pos'],
        ['/kasir/shift', 'owner-shift'],
      ].map(([path]) => getSandboxScreenForPath('owner', path)?.id)
    ).toEqual([
      'dashboard',
      'products',
      'inventory',
      'sales',
      'finance',
      'reports',
      'marketplace',
      'settings',
      'owner-pos',
      'owner-shift',
    ]);
    expect(getSandboxScreenForPath('kasir', '/kasir/pos')?.id).toBe('pos');
    expect(getSandboxScreenForPath('kasir', '/kasir/riwayat')?.id).toBe('history');
    expect(getSandboxScreenForPath('kasir', '/kasir/shift')?.id).toBe('shift');
  });

  it('adds and edits products in an immutable local catalog', () => {
    const initial: ProductDTO[] = [{ ...product, id: 'demo-existing', name: 'Produk Lama' }];
    const added = upsertSandboxProduct(initial, product);
    const edited = upsertSandboxProduct(added, { ...product, name: 'Produk Diperbarui' });

    expect(added).toHaveLength(2);
    expect(edited).toHaveLength(2);
    expect(edited[0].name).toBe('Produk Diperbarui');
    expect(initial).toHaveLength(1);
    expect(initial[0].name).toBe('Produk Lama');
  });
});
