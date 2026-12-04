import React, { Suspense } from 'react';
import { StaffShell } from '../components/shells/StaffShell';
import { BrandLoader } from '../components/feedback/BrandLoader';

export default function KasirLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<BrandLoader variant="page" label="Memuat Portal Kasir..." />}>
      <StaffShell portalRole="kasir">{children}</StaffShell>
    </Suspense>
  );
}
