import React from 'react';
import { PublicShell } from '../components/shells/PublicShell';
import { PublicSmoothScroll } from '../components/motion/PublicSmoothScroll';

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <PublicSmoothScroll>
      <PublicShell>{children}</PublicShell>
    </PublicSmoothScroll>
  );
}
