import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { Plus_Jakarta_Sans, Source_Code_Pro } from 'next/font/google';
import './globals.css';
import { SessionAndToastProvider } from './lib/state/SessionContext';
import { MotionProvider } from './components/motion/MotionPrimitives';
import { PublicSmoothScroll } from './components/motion/PublicSmoothScroll';
import { GlobalNavigationProvider } from './components/motion/GlobalNavigationProvider';

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-jakarta',
  display: 'swap',
});

const sourceCodePro = Source_Code_Pro({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-source-code',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Cireng Cangkeling — Sistem Informasi Manajemen & POS',
  description: 'Aplikasi Manajemen Operasional, Kasir POS, dan Katalog Cireng Cangkeling',
  icons: {
    icon: '/images/logo-cireng-cangkeling.png',
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="id"
      className={`h-full antialiased ${plusJakartaSans.variable} ${sourceCodePro.variable}`}
    >
      <body className="min-h-full flex flex-col font-sans bg-[#FAF5FA] text-[#231821]">
        <MotionProvider>
          <SessionAndToastProvider>
            <GlobalNavigationProvider>
              <PublicSmoothScroll>{children}</PublicSmoothScroll>
            </GlobalNavigationProvider>
          </SessionAndToastProvider>
        </MotionProvider>
      </body>
    </html>
  );
}
