'use client';

import React, { useEffect } from 'react';
import { ErrorState } from './components/feedback/StateView';

export default function RootError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('Application route error:', error.digest || error.message);
  }, [error]);

  return (
    <div className="min-h-screen bg-[#FAF5FA] flex items-center justify-center p-6">
      <div className="w-full max-w-md">
        <ErrorState
          title="Halaman tidak dapat dimuat"
          description="Terjadi gangguan tak terduga saat memuat halaman ini. Anda dapat mencoba memuat ulang tanpa mengubah data yang sudah tersimpan."
          onRetry={reset}
          retryLabel="Muat Ulang Halaman"
        />
      </div>
    </div>
  );
}
