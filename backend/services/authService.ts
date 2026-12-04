import { createClient } from '@backend/supabase/client';
import type { ApiError, AppRole, UserSession } from '@/app/lib/contracts';

function makeAuthError(code: ApiError['code'], message: string): ApiError & Error {
  const err = new Error(message) as ApiError & Error;
  err.code = code;
  return err;
}

export const authService = {
  async loginWithRole(
    roleSelected: AppRole,
    email: string,
    password: string
  ): Promise<UserSession> {
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      throw makeAuthError('VALIDATION', 'Email/username dan kata sandi wajib diisi.');
    }

    let supabase;
    try {
      supabase = createClient();
    } catch {
      throw makeAuthError(
        'UNAVAILABLE',
        'Layanan autentikasi belum terkonfigurasi pada environment ini.'
      );
    }

    const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
      email: trimmedEmail,
      password,
    });

    if (authError || !authData.user) {
      throw makeAuthError('UNAUTHENTICATED', 'Kredensial tidak valid atau akun tidak ditemukan.');
    }

    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('id, email, full_name, role, is_active, can_receive_stock, can_record_production')
      .eq('id', authData.user.id)
      .single();

    if (profileError || !profile || !profile.is_active) {
      await supabase.auth.signOut();
      throw makeAuthError(
        'FORBIDDEN',
        'Akun tidak aktif atau profil pengguna belum tersedia.'
      );
    }

    const actualRole: AppRole = profile.role === 'owner' ? 'owner' : 'kasir';
    if (actualRole !== roleSelected) {
      await supabase.auth.signOut();
      throw makeAuthError(
        'FORBIDDEN',
        'Peran yang dipilih tidak sesuai dengan otoritas akun terdaftar.'
      );
    }

    return {
      id: profile.id,
      fullName: profile.full_name,
      email: profile.email,
      role: actualRole,
      isActive: Boolean(profile.is_active),
      // BACKEND REQUIRED: Read stock_receive & production_record once added to profiles/RLS
      permissions: {
        stockReceive: actualRole === 'owner' || Boolean(profile.can_receive_stock),
        productionRecord: actualRole === 'owner' || Boolean(profile.can_record_production),
      },
    };
  },

  async getCurrentSession(): Promise<UserSession | null> {
    let supabase;
    try {
      supabase = createClient();
    } catch {
      return null;
    }

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) return null;

    const { data: profile, error } = await supabase
      .from('profiles')
      .select('id, email, full_name, role, is_active, can_receive_stock, can_record_production')
      .eq('id', user.id)
      .single();

    if (error || !profile || !profile.is_active) {
      return null;
    }

    const actualRole: AppRole = profile.role === 'owner' ? 'owner' : 'kasir';
    return {
      id: profile.id,
      fullName: profile.full_name,
      email: profile.email,
      role: actualRole,
      isActive: Boolean(profile.is_active),
      permissions: {
        stockReceive: actualRole === 'owner' || Boolean(profile.can_receive_stock),
        productionRecord: actualRole === 'owner' || Boolean(profile.can_record_production),
      },
    };
  },

  async logout(): Promise<void> {
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
    } catch {
      // Ignore client init errors on signout
    }
  },
};
