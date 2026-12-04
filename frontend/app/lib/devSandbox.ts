import type { AppRole, ProductDTO } from './contracts';

export const SANDBOX_SCREENS = [
  { id: 'dashboard', path: '/dashboard', role: 'owner', label: 'Dashboard' },
  { id: 'products', path: '/data-master/produk', role: 'owner', label: 'Produk' },
  { id: 'inventory', path: '/operasional/persediaan', role: 'owner', label: 'Persediaan' },
  { id: 'sales', path: '/penjualan', role: 'owner', label: 'Penjualan' },
  { id: 'finance', path: '/keuangan', role: 'owner', label: 'Keuangan' },
  { id: 'reports', path: '/laporan', role: 'owner', label: 'Laporan' },
  { id: 'marketplace', path: '/marketplace/import', role: 'owner', label: 'Impor Laporan' },
  { id: 'settings', path: '/pengaturan', role: 'owner', label: 'Pengaturan' },
  { id: 'owner-pos', path: '/kasir/pos', role: 'owner', label: 'Kasir / POS' },
  { id: 'owner-shift', path: '/kasir/shift', role: 'owner', label: 'Shift Saya' },
  { id: 'pos', path: '/kasir/pos', role: 'kasir', label: 'Kasir / POS' },
  { id: 'history', path: '/kasir/riwayat', role: 'kasir', label: 'Riwayat Transaksi' },
  { id: 'shift', path: '/kasir/shift', role: 'kasir', label: 'Shift Saya' },
] as const;

export type SandboxScreenId = (typeof SANDBOX_SCREENS)[number]['id'];

export function getSandboxUrl(role: AppRole): string {
  const screen = getSandboxScreen(role, null);
  return `/dev/sandbox?devPreview=${role}&screen=${screen.id}`;
}

export function isIsolatedSandboxPreview(
  pathname: string,
  role: string | null,
  nodeEnv = process.env.NODE_ENV
): role is AppRole {
  return (
    nodeEnv === 'development' &&
    pathname === '/dev/sandbox' &&
    (role === 'owner' || role === 'kasir')
  );
}

export function upsertSandboxProduct(
  products: ProductDTO[],
  nextProduct: ProductDTO
): ProductDTO[] {
  return products.some((product) => product.id === nextProduct.id)
    ? products.map((product) => (product.id === nextProduct.id ? nextProduct : product))
    : [nextProduct, ...products];
}

export function getSandboxScreen(
  role: AppRole,
  screenId: string | null
): (typeof SANDBOX_SCREENS)[number] {
  const screen = SANDBOX_SCREENS.find(
    (candidate) => candidate.id === screenId && candidate.role === role
  );
  return (
    screen ??
    SANDBOX_SCREENS.find((candidate) => candidate.id === (role === 'owner' ? 'dashboard' : 'pos'))!
  );
}

export function getSandboxScreenForPath(
  role: AppRole,
  pathname: string
): (typeof SANDBOX_SCREENS)[number] | undefined {
  return SANDBOX_SCREENS.find(
    (candidate) => candidate.path === pathname && candidate.role === role
  );
}
