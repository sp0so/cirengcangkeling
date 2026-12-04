'use client';

import React, { useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { useGSAP } from '@gsap/react';
import { motionTokens, prefersReducedMotion } from '../../lib/motion';

gsap.registerPlugin(ScrollTrigger, useGSAP);

export interface ScrollRevealProps {
  children: React.ReactNode;
  className?: string;
  staggerSelector?: string;
  stagger?: number;
  yOffset?: number;
  duration?: number;
  delay?: number;
}

export function ScrollReveal({
  children,
  className = '',
  staggerSelector,
  stagger = motionTokens.stagger.card,
  yOffset = 20,
  duration = motionTokens.duration.reveal,
  delay = 0,
}: ScrollRevealProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const root = containerRef.current;
      if (!root || prefersReducedMotion()) return;

      const targets = staggerSelector
        ? Array.from(root.querySelectorAll(staggerSelector))
        : [root];

      if (targets.length === 0) return;

      gsap.from(targets, {
        y: yOffset,
        opacity: 0,
        duration,
        delay,
        stagger: staggerSelector ? stagger : 0,
        ease: motionTokens.ease.gsapReveal,
        clearProps: 'transform,opacity',
        scrollTrigger: {
          trigger: root,
          start: 'top 88%',
          once: true,
        },
      });
    },
    { scope: containerRef, dependencies: [staggerSelector, stagger, yOffset, duration, delay] }
  );

  return (
    <div ref={containerRef} className={className}>
      {children}
    </div>
  );
}
