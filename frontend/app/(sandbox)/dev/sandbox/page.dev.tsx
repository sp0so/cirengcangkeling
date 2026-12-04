import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import type { AppRole } from '../../../lib/contracts';
import {
  getSandboxScreen,
  isIsolatedSandboxPreview,
} from '../../../lib/devSandbox';
import { BrandLoader } from '../../../components/feedback/BrandLoader';
import { SandboxClient } from '../../../components/sandbox/SandboxClient';

interface SandboxPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function DevelopmentSandboxPage({ searchParams }: SandboxPageProps) {
  const params = await searchParams;
  const requestedRole = typeof params.devPreview === 'string' ? params.devPreview : null;

  if (!isIsolatedSandboxPreview('/dev/sandbox', requestedRole)) {
    redirect('/dev/sandbox?devPreview=owner&screen=dashboard');
  }

  const persona: AppRole = requestedRole;
  const requestedScreen = typeof params.screen === 'string' ? params.screen : null;
  const screen = getSandboxScreen(persona, requestedScreen);

  if (requestedScreen !== screen.id) {
    redirect(`/dev/sandbox?devPreview=${persona}&screen=${screen.id}`);
  }

  return (
    <Suspense fallback={<BrandLoader variant="page" label="Memuat sandbox frontend..." />}>
      <SandboxClient persona={persona} screenId={screen.id} />
    </Suspense>
  );
}
