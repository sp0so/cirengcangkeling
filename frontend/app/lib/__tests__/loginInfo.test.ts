import { afterEach, describe, expect, it, vi } from 'vitest';
import { getLocalLoginCredential } from '../fixtures/localLoginCredentials';

describe('Local Development Login Credentials Resolver', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('returns null when local login credentials are not configured', () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('NEXT_PUBLIC_LOCAL_LOGIN_ENABLED', 'false');
    expect(getLocalLoginCredential('kasir')).toBeNull();
    expect(getLocalLoginCredential('owner')).toBeNull();
  });

  it('resolves Astriana and Yuni credentials when enabled on loopback host in development', () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('NEXT_PUBLIC_LOCAL_LOGIN_ENABLED', 'true');
    vi.stubEnv('NEXT_PUBLIC_LOCAL_LOGIN_OWNER_EMAIL', 'owner@cirengcangkeling.com');
    vi.stubEnv('NEXT_PUBLIC_LOCAL_LOGIN_OWNER_PASSWORD', 'dev-owner-pass');
    vi.stubEnv('NEXT_PUBLIC_LOCAL_LOGIN_KASIR_EMAIL', 'kasir@cirengcangkeling.com');
    vi.stubEnv('NEXT_PUBLIC_LOCAL_LOGIN_KASIR_PASSWORD', 'dev-kasir-pass');

    expect(getLocalLoginCredential('owner')).toEqual({
      role: 'owner',
      title: 'Informasi Login Owner',
      fullName: 'Astriana',
      displayRole: 'Pemilik Usaha',
      email: 'owner@cirengcangkeling.com',
      password: 'dev-owner-pass',
    });
    expect(getLocalLoginCredential('kasir')).toEqual({
      role: 'kasir',
      title: 'Informasi Login Kasir',
      fullName: 'Yuni',
      displayRole: 'Karyawan',
      email: 'kasir@cirengcangkeling.com',
      password: 'dev-kasir-pass',
    });
  });

  it('returns null when hosted on a non-loopback address in development', () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('NEXT_PUBLIC_LOCAL_LOGIN_ENABLED', 'true');
    vi.stubEnv('NEXT_PUBLIC_LOCAL_LOGIN_KASIR_EMAIL', 'kasir@cirengcangkeling.com');
    vi.stubEnv('NEXT_PUBLIC_LOCAL_LOGIN_KASIR_PASSWORD', 'dev-kasir-pass');
    vi.stubGlobal('window', { location: { hostname: '192.168.1.25' } });

    expect(getLocalLoginCredential('kasir')).toBeNull();
  });

  it('throws error when invoked in production environment', () => {
    vi.stubEnv('NODE_ENV', 'production');
    expect(() => getLocalLoginCredential('kasir')).toThrow(
      'Local development login information is prohibited in production.'
    );
  });
});
