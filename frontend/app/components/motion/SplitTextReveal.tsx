'use client';

import React, { useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import { useGSAP } from '@gsap/react';
import { motionTokens, prefersReducedMotion } from '../../lib/motion';

gsap.registerPlugin(ScrollTrigger, SplitText, useGSAP);

export interface SplitTextRevealProps {
  text: string;
  as?: 'h1' | 'h2' | 'h3' | 'h4' | 'p' | 'span' | 'div';
  mode?: 'chars' | 'words' | 'lines';
  masked?: boolean;
  triggerOnScroll?: boolean;
  delay?: number;
  duration?: number;
  stagger?: number;
  yOffset?: number;
  className?: string;
}

export function SplitTextReveal({
  text,
  as: Tag = 'h2',
  mode = 'chars',
  masked = true,
  triggerOnScroll = true,
  delay = 0,
  duration = motionTokens.duration.reveal,
  stagger,
  yOffset = 20,
  className = '',
}: SplitTextRevealProps) {
  const elRef = useRef<HTMLElement | null>(null);

  const resolvedStagger =
    stagger ??
    (mode === 'chars'
      ? motionTokens.stagger.char
      : mode === 'words'
      ? motionTokens.stagger.micro
      : motionTokens.stagger.card);

  useGSAP(
    () => {
      const target = elRef.current;
      if (!target || prefersReducedMotion()) return;

      const split = SplitText.create(target, {
        type: mode === 'chars' ? 'words,chars' : mode,
        mask: masked ? mode : undefined,
        aria: 'auto',
        autoSplit: true,
        onSplit(self) {
          const items =
            mode === 'chars' ? self.chars : mode === 'words' ? self.words : self.lines;
          if (!items || items.length === 0) return;

          return gsap.from(items, {
            y: yOffset,
            opacity: 0,
            duration,
            stagger: resolvedStagger,
            delay,
            ease: motionTokens.ease.gsapReveal,
            clearProps: 'transform,opacity',
            ...(triggerOnScroll
              ? {
                  scrollTrigger: {
                    trigger: target,
                    start: 'top 88%',
                    once: true,
                  },
                }
              : {}),
          });
        },
      });

      return () => {
        split.revert();
      };
    },
    { scope: elRef, dependencies: [text, mode, masked, triggerOnScroll, delay, duration, resolvedStagger, yOffset] }
  );

  return (
    <Tag
      ref={elRef as React.RefObject<never>}
      className={className}
    >
      {text}
    </Tag>
  );
}
