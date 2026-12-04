/**
 * Cireng Cangkeling v2.4 — S02 Semantic Motion Design Tokens & Variants
 * - state-change: 150ms ease-out
 * - surface-enter: 250ms cubic-bezier(0.2, 0, 0, 1)
 * - surface-exit: 180ms cubic-bezier(0.3, 0, 1, 1)
 */

export const motionTokens = {
  duration: {
    instant: 0.08,
    fast: 0.15,
    normal: 0.25,
    exit: 0.18,
    component: 0.35,
    slow: 0.45,
    reveal: 0.7,
    expressive: 0.85,
  },
  stagger: {
    char: 0.03,
    micro: 0.045,
    card: 0.075,
  },
  ease: {
    stateChange: 'easeOut' as const,
    surfaceEnter: [0.2, 0, 0, 1] as const,
    surfaceExit: [0.3, 0, 1, 1] as const,
    standard: [0.2, 0, 0, 1] as const,
    decelerate: [0.0, 0.0, 0.2, 1] as const,
    accelerate: [0.3, 0, 1, 1] as const,
    gsapReveal: 'power3.out',
  },
  spring: {
    gentle: { type: 'spring' as const, damping: 26, stiffness: 220 },
    subtle: { type: 'spring' as const, damping: 24, stiffness: 300 },
    snappy: { type: 'spring' as const, damping: 20, stiffness: 380 },
  },
};

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export const pageVariants = {
  initial: { opacity: 0, y: 8 },
  animate: {
    opacity: 1,
    y: 0,
    transition: {
      duration: motionTokens.duration.normal,
      ease: motionTokens.ease.surfaceEnter,
    },
  },
  exit: {
    opacity: 0,
    y: -6,
    transition: {
      duration: motionTokens.duration.exit,
      ease: motionTokens.ease.surfaceExit,
    },
  },
};

export const fadeUpVariant = {
  hidden: { opacity: 0, y: 18 },
  visible: (customDelay = 0) => ({
    opacity: 1,
    y: 0,
    transition: {
      duration: motionTokens.duration.component,
      ease: motionTokens.ease.surfaceEnter,
      delay: customDelay,
    },
  }),
};

export const modalBackdropVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { duration: motionTokens.duration.normal, ease: motionTokens.ease.surfaceEnter },
  },
  exit: {
    opacity: 0,
    transition: { duration: motionTokens.duration.exit, ease: motionTokens.ease.surfaceExit },
  },
};

export const modalContentVariants = {
  hidden: { opacity: 0, scale: 0.96, y: 10 },
  visible: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: { duration: motionTokens.duration.normal, ease: motionTokens.ease.surfaceEnter },
  },
  exit: {
    opacity: 0,
    scale: 0.97,
    y: 6,
    transition: { duration: motionTokens.duration.exit, ease: motionTokens.ease.surfaceExit },
  },
};

export const dropdownVariants = {
  hidden: { opacity: 0, scale: 0.97, y: -4 },
  visible: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: { duration: motionTokens.duration.fast, ease: motionTokens.ease.surfaceEnter },
  },
  exit: {
    opacity: 0,
    scale: 0.98,
    y: -4,
    transition: { duration: motionTokens.duration.exit, ease: motionTokens.ease.surfaceExit },
  },
};

export const hoverScale = {
  card: { y: -3, transition: { duration: motionTokens.duration.fast, ease: motionTokens.ease.stateChange } },
  button: { scale: 1.01, transition: { duration: motionTokens.duration.fast, ease: motionTokens.ease.stateChange } },
  tap: { scale: 0.98, transition: { duration: motionTokens.duration.instant } },
};
