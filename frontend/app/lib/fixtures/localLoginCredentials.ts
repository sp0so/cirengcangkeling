import type { AppRole } from '../contracts';

export interface LocalLoginCredential {
  role: AppRole;
  title: string;
  fullName: string;
  displayRole: string;
  email: string;
  password: string;
}

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

export function isLoopbackOrigin(): boolean {
  if (typeof window === 'undefined') {
    return true;
  }
  return LOOPBACK_HOSTS.has(window.location.hostname.toLowerCase());
}

/**
 * DEVELOPMENT-ONLY LOCAL LOGIN INFORMATION RESOLVER
 * Strictly prohibited in production builds and non-loopback network hosts.
 * Reads explicitly configured disposable local accounts from `.env.development.local`
 * (excluded from Git tracking and never loaded by `next build`).
 */
export function getLocalLoginCredential(role: AppRole): LocalLoginCredential | null {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Local development login information is prohibited in production.');
  }

  if (!isLoopbackOrigin()) {
    return null;
  }

  if (process.env.NEXT_PUBLIC_LOCAL_LOGIN_ENABLED !== 'true') {
    return null;
  }

  const email =
    role === 'owner'
      ? process.env.NEXT_PUBLIC_LOCAL_LOGIN_OWNER_EMAIL?.trim()
      : process.env.NEXT_PUBLIC_LOCAL_LOGIN_KASIR_EMAIL?.trim();

  const password =
    role === 'owner'
      ? process.env.NEXT_PUBLIC_LOCAL_LOGIN_OWNER_PASSWORD
      : process.env.NEXT_PUBLIC_LOCAL_LOGIN_KASIR_PASSWORD;

  if (!email || !password) {
    return null;
  }

  if (role === 'owner') {
    return {
      role: 'owner',
      title: 'Informasi Login Owner',
      fullName: 'Astriana',
      displayRole: 'Pemilik Usaha',
      email,
      password,
    };
  }

  return {
    role: 'kasir',
    title: 'Informasi Login Kasir',
    fullName: 'Yuni',
    displayRole: 'Karyawan',
    email,
    password,
  };
}
