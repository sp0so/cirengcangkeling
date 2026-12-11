'use client';

import React, {
  Suspense,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { BrandLoader } from '../feedback/BrandLoader';
import { motionTokens } from '../../lib/motion';

interface GlobalNavigationContextValue {
  isNavigating: boolean;
  beginNavigation: (label?: string) => void;
  endNavigation: () => void;
}

const GlobalNavigationContext = createContext<GlobalNavigationContextValue | null>(null);

const OVERLAY_REVEAL_DELAY_MS = 120;
const STUCK_NAVIGATION_FAILSAFE_MS = 10000;

function RouteCommitWatcher({ onCommit }: { onCommit: () => void }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const routeKey = `${pathname}?${searchParams.toString()}`;
  const isFirstRender = useRef(true);

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    onCommit();
  }, [routeKey, onCommit]);

  return null;
}

export function GlobalNavigationProvider({ children }: { children: React.ReactNode }) {
  const [isNavigating, setIsNavigating] = useState(false);
  const [showOverlay, setShowOverlay] = useState(false);
  const [label, setLabel] = useState('Memuat halaman...');
  const prefersReduced = useReducedMotion();

  const revealTimerRef = useRef<number | null>(null);
  const failsafeTimerRef = useRef<number | null>(null);

  const clearTimers = useCallback(() => {
    if (revealTimerRef.current !== null) {
      window.clearTimeout(revealTimerRef.current);
      revealTimerRef.current = null;
    }
    if (failsafeTimerRef.current !== null) {
      window.clearTimeout(failsafeTimerRef.current);
      failsafeTimerRef.current = null;
    }
  }, []);

  const endNavigation = useCallback(() => {
    clearTimers();
    setIsNavigating(false);
    setShowOverlay(false);
  }, [clearTimers]);

  const beginNavigation = useCallback(
    (nextLabel = 'Menyiapkan halaman...') => {
      clearTimers();
      setLabel(nextLabel);
      setIsNavigating(true);

      // Defer centered overlay slightly so prefetched instant navigations never flicker
      revealTimerRef.current = window.setTimeout(() => {
        setShowOverlay(true);
      }, OVERLAY_REVEAL_DELAY_MS);

      // Failsafe so aborted or offline navigation never leaves the UI stuck
      failsafeTimerRef.current = window.setTimeout(() => {
        endNavigation();
      }, STUCK_NAVIGATION_FAILSAFE_MS);
    },
    [clearTimers, endNavigation]
  );

  // Intercept internal link clicks and browser back/forward navigation
  useEffect(() => {
    const handleDocumentClick = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }

      const target = event.target as HTMLElement | null;
      const anchor = target?.closest('a[href]') as HTMLAnchorElement | null;
      if (!anchor) return;
      if (anchor.target === '_blank' || anchor.hasAttribute('download')) return;

      const rawHref = anchor.getAttribute('href');
      if (
        !rawHref ||
        rawHref.startsWith('#') ||
        rawHref.startsWith('mailto:') ||
        rawHref.startsWith('tel:')
      ) {
        return;
      }

      try {
        const nextUrl = new URL(anchor.href, window.location.href);
        if (nextUrl.origin !== window.location.origin) return;
        const currentUrl = new URL(window.location.href);
        // Same path and search with or without hash does not trigger route navigation
        if (nextUrl.pathname === currentUrl.pathname && nextUrl.search === currentUrl.search) {
          return;
        }
        beginNavigation('Memuat halaman...');
      } catch {
        // Ignore malformed URLs
      }
    };

    const handlePopState = () => {
      beginNavigation('Memuat riwayat navigasi...');
    };

    const handlePageHide = () => {
      endNavigation();
    };

    document.addEventListener('click', handleDocumentClick, false);
    window.addEventListener('popstate', handlePopState);
    window.addEventListener('pagehide', handlePageHide);

    return () => {
      document.removeEventListener('click', handleDocumentClick, false);
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('pagehide', handlePageHide);
      clearTimers();
    };
  }, [beginNavigation, clearTimers, endNavigation]);

  const contextValue = useMemo(
    () => ({
      isNavigating,
      beginNavigation,
      endNavigation,
    }),
    [isNavigating, beginNavigation, endNavigation]
  );

  return (
    <GlobalNavigationContext.Provider value={contextValue}>
      <Suspense fallback={null}>
        <RouteCommitWatcher onCommit={endNavigation} />
      </Suspense>

      {/* Slim brand top progress indicator during active navigation */}
      <AnimatePresence>
        {isNavigating && (
          <motion.div
            key="global-top-progress"
            aria-hidden="true"
            initial={{ opacity: 0, scaleX: 0.15 }}
            animate={{
              opacity: 1,
              scaleX: 0.85,
              transition: {
                duration: prefersReduced ? 0.05 : 0.35,
                ease: motionTokens.ease.decelerate,
              },
            }}
            exit={{
              opacity: 0,
              scaleX: 1,
              transition: { duration: prefersReduced ? 0.05 : 0.15 },
            }}
            style={{ transformOrigin: 'left center' }}
            className="fixed top-0 left-0 right-0 z-[70] h-[3px] bg-gradient-to-r from-[#572154] via-[#A04D9B] to-[#FAEA10] pointer-events-none"
          />
        )}
      </AnimatePresence>

      {/* Centered brand logo overlay shown only when route transition exceeds anti-flicker threshold */}
      <AnimatePresence>
        {showOverlay && (
          <motion.div
            key="global-brand-overlay"
            initial={{ opacity: 0 }}
            animate={{
              opacity: 1,
              transition: {
                duration: prefersReduced ? 0.05 : motionTokens.duration.fast,
                ease: motionTokens.ease.surfaceEnter,
              },
            }}
            exit={{
              opacity: 0,
              transition: {
                duration: prefersReduced ? 0.05 : motionTokens.duration.exit,
                ease: motionTokens.ease.surfaceExit,
              },
            }}
            className="fixed inset-0 z-[65] flex items-center justify-center bg-[#FAF5FA]/65 backdrop-blur-xs p-4"
          >
            <motion.div
              initial={prefersReduced ? false : { opacity: 0, scale: 0.96, y: 6 }}
              animate={{
                opacity: 1,
                scale: 1,
                y: 0,
                transition: {
                  duration: prefersReduced ? 0.05 : motionTokens.duration.normal,
                  ease: motionTokens.ease.surfaceEnter,
                },
              }}
              exit={
                prefersReduced
                  ? { opacity: 0 }
                  : {
                      opacity: 0,
                      scale: 0.97,
                      transition: {
                        duration: motionTokens.duration.exit,
                        ease: motionTokens.ease.surfaceExit,
                      },
                    }
              }
            >
              <BrandLoader
                variant="overlay"
                label={label}
                sublabel="Cireng Cangkeling — Menyiapkan tampilan terbaru"
              />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {children}
    </GlobalNavigationContext.Provider>
  );
}

export function useGlobalNavigation() {
  const ctx = useContext(GlobalNavigationContext);
  if (!ctx) {
    throw new Error('useGlobalNavigation must be used within GlobalNavigationProvider');
  }
  return ctx;
}

export function PageTransitionSurface({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const pathname = usePathname();

  return (
    <motion.div
      key={pathname}
      initial={{ opacity: 0.92, y: 6 }}
      animate={{
        opacity: 1,
        y: 0,
        transition: {
          duration: motionTokens.duration.normal,
          ease: motionTokens.ease.surfaceEnter,
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}
