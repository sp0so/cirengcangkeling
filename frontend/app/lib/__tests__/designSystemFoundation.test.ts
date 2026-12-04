import { describe, it, expect, afterEach } from 'vitest';
import { formatIDR, formatDateID, formatDateTimeID, formatStockQty } from '../formatters';
import { motionTokens } from '../motion';
import {
  getDevPublicProfileFixture,
  getDevPublicProductsFixture,
  getDevShiftFixture,
} from '../fixtures/devFixtures';

describe('S02 Formatters (IDR, Asia/Jakarta, Stock)', () => {
  it('distinguishes null/undefined from zero in IDR formatting', () => {
    expect(formatIDR(null)).toBe('Belum tersedia');
    expect(formatIDR(undefined)).toBe('Belum tersedia');
    expect(formatIDR(0)).toBe('Rp 0');
    expect(formatIDR(25000)).toBe('Rp 25.000');
    expect(formatIDR(-15000)).toBe('-Rp 15.000');
  });

  it('formats dates in Asia/Jakarta without failing on invalid inputs', () => {
    expect(formatDateID(null)).toBe('Belum tersedia');
    expect(formatDateID('invalid-date')).toBe('Belum tersedia');
    const formatted = formatDateID('2026-11-29T10:00:00.000Z');
    expect(formatted).toContain('2026');

    const dt = formatDateTimeID('2026-11-29T10:00:00.000Z');
    expect(dt).toContain('WIB');
    expect(dt).toContain('17.00');
  });

  it('formats stock quantities cleanly with units', () => {
    expect(formatStockQty(null, 'kg')).toBe('—');
    expect(formatStockQty(4, 'kg')).toBe('4 kg');
    expect(formatStockQty(1.5, 'kg')).toBe('1,5 kg');
  });
});

describe('S02 Motion Tokens', () => {
  it('enforces S02 timing specifications', () => {
    expect(motionTokens.duration.fast).toBe(0.15);
    expect(motionTokens.duration.normal).toBe(0.25);
    expect(motionTokens.duration.exit).toBe(0.18);
  });
});

describe('Development-only Fixture Guard', () => {
  const originalEnv = process.env.NODE_ENV;

  afterEach(() => {
    (process.env as Record<string, string | undefined>).NODE_ENV = originalEnv;
  });

  it('returns fixtures in test/development and throws in production', () => {
    expect(getDevPublicProductsFixture().length).toBeGreaterThan(0);
    expect(getDevPublicProfileFixture().isPlaceholderData).toBe(true);
    expect(getDevShiftFixture().status).toBe('open');

    (process.env as Record<string, string | undefined>).NODE_ENV = 'production';
    expect(() => getDevPublicProductsFixture()).toThrow();
    expect(() => getDevPublicProfileFixture()).toThrow();
    expect(() => getDevShiftFixture()).toThrow();
  });
});
