'use client';

import type { ComponentType } from 'react';
import type { AppRole } from '../../lib/contracts';
import type { SandboxScreenId } from '../../lib/devSandbox';
import OwnerDashboardPage from '../../(owner)/dashboard/page';
import OwnerProductsPage from '../../(owner)/data-master/produk/page';
import OwnerInventoryPage from '../../(owner)/operasional/persediaan/page';
import OwnerSalesPage from '../../(owner)/penjualan/page';
import OwnerFinancePage from '../../(owner)/keuangan/page';
import OwnerReportsPage from '../../(owner)/laporan/page';
import OwnerMarketplaceImportPage from '../../(owner)/marketplace/import/page';
import OwnerSettingsPage from '../../(owner)/pengaturan/page';
import CashierPosPage from '../../(kasir)/kasir/pos/page';
import CashierHistoryPage from '../../(kasir)/kasir/riwayat/page';
import CashierShiftPage from '../../(kasir)/kasir/shift/page';
import { StaffShell } from '../shells/StaffShell';

const SCREEN_COMPONENTS: Record<SandboxScreenId, ComponentType> = {
  dashboard: OwnerDashboardPage,
  products: OwnerProductsPage,
  inventory: OwnerInventoryPage,
  sales: OwnerSalesPage,
  finance: OwnerFinancePage,
  reports: OwnerReportsPage,
  marketplace: OwnerMarketplaceImportPage,
  settings: OwnerSettingsPage,
  pos: CashierPosPage,
  history: CashierHistoryPage,
  shift: CashierShiftPage,
  'owner-pos': CashierPosPage,
  'owner-shift': CashierShiftPage,
};

interface SandboxClientProps {
  persona: AppRole;
  screenId: SandboxScreenId;
}

export function SandboxClient({ persona, screenId }: SandboxClientProps) {
  const ActiveScreen = SCREEN_COMPONENTS[screenId];

  return (
    <StaffShell portalRole={persona} sandbox>
      <ActiveScreen key={`${persona}:${screenId}`} />
    </StaffShell>
  );
}
