import React, { Suspense } from 'react';
import { StaffShell } from '../components/shells/StaffShell';
import { BrandLoader } from '../components/feedback/BrandLoader';

export default function OwnerLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<BrandLoader variant="page" label="Memuat Portal Pemilik..." />}>
      <StaffShell portalRole="owner">{children}</StaffShell>
    </Suspense>
  );
}
