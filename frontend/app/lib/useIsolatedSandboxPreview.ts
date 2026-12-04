'use client';

import { usePathname, useSearchParams } from 'next/navigation';
import { isIsolatedSandboxPreview } from './devSandbox';

export function useIsolatedSandboxPreview(): boolean {
  const pathname = usePathname();
  const role = useSearchParams().get('devPreview');
  return isIsolatedSandboxPreview(pathname, role);
}
