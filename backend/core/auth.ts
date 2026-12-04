import { createClient } from "../supabase/server";
import { UserRole } from "../types";
import { AppError } from "./errors";

export type RequiredPermission =
  | "authenticated"
  | "owner"
  | "kasir"
  | "stock_receive"
  | "production_record";

export interface AuthenticatedActor {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  isActive: boolean;
  canReceiveStock: boolean;
  canRecordProduction: boolean;
}

/**
 * Pure permission check used by both server guards and unit tests.
 */
export function hasPermission(
  actor: AuthenticatedActor,
  required: RequiredPermission = "authenticated"
): boolean {
  if (!actor.isActive) return false;
  if (actor.role === "owner") return true;

  switch (required) {
    case "authenticated":
      return true;
    case "owner":
      return false;
    case "kasir":
      return actor.role === "kasir";
    case "stock_receive":
      return actor.role === "kasir" && actor.canReceiveStock;
    case "production_record":
      return actor.role === "kasir" && actor.canRecordProduction;
  }
}

/**
 * Verifies the caller's Supabase session and profile, deriving identity strictly from auth.uid().
 */
export async function requireAuth(required: RequiredPermission = "authenticated") {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    throw new AppError("UNAUTHENTICATED", "Pengguna belum terautentikasi.");
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("id, email, full_name, role, is_active, can_receive_stock, can_record_production")
    .eq("id", user.id)
    .single();

  if (profileError || !profile) {
    throw new AppError("FORBIDDEN", "Profil pengguna tidak ditemukan.");
  }

  const actor: AuthenticatedActor = {
    id: profile.id,
    email: profile.email,
    fullName: profile.full_name,
    role: profile.role as UserRole,
    isActive: Boolean(profile.is_active),
    canReceiveStock: Boolean(profile.can_receive_stock),
    canRecordProduction: Boolean(profile.can_record_production),
  };

  if (!actor.isActive) {
    throw new AppError("FORBIDDEN", "Akun pengguna tidak aktif.");
  }

  if (!hasPermission(actor, required)) {
    throw new AppError("FORBIDDEN", "Akses ditolak: izin tidak mencukupi.");
  }

  return { supabase, actor };
}
