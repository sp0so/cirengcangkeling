import { NextResponse } from "next/server";

export type ApiErrorCode =
  | "VALIDATION"
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "INSUFFICIENT_STOCK"
  | "DUPLICATE"
  | "IMPORT_INVALID"
  | "UNAVAILABLE";

const STATUS_BY_CODE: Record<ApiErrorCode, number> = {
  VALIDATION: 400,
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  INSUFFICIENT_STOCK: 409,
  DUPLICATE: 409,
  IMPORT_INVALID: 422,
  UNAVAILABLE: 503,
};

export class AppError extends Error {
  readonly code: ApiErrorCode;
  readonly status: number;

  constructor(code: ApiErrorCode, message: string) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.status = STATUS_BY_CODE[code];
  }
}

interface SupabaseLikeError {
  code?: string;
  message?: string;
}

/**
 * Maps Supabase/PostgreSQL errors into the SRS §10 error taxonomy
 * without exposing internal database details.
 */
export function mapSupabaseError(err: unknown): AppError {
  if (err instanceof AppError) return err;

  const pgErr = (err ?? {}) as SupabaseLikeError;
  const code = pgErr.code ?? "";
  const msg = pgErr.message ?? "";

  if (code === "23505" || /duplicate|sudah ada|idempotency/i.test(msg)) {
    return new AppError("DUPLICATE", "Data duplikat terdeteksi.");
  }
  if (code === "PGRST116" || /tidak ditemukan/i.test(msg)) {
    return new AppError("NOT_FOUND", "Data yang diminta tidak ditemukan.");
  }
  if (/tidak mencukupi/i.test(msg)) {
    return new AppError("INSUFFICIENT_STOCK", msg);
  }
  if (/belum terautentikasi/i.test(msg)) {
    return new AppError("UNAUTHENTICATED", "Sesi login tidak valid atau telah berakhir.");
  }
  if (code === "42501" || /akses ditolak|izin/i.test(msg)) {
    return new AppError("FORBIDDEN", "Anda tidak memiliki izin untuk aksi ini.");
  }
  if (code === "40P01" || /sudah ditutup|tidak aktif/i.test(msg)) {
    return new AppError("CONFLICT", msg || "Konflik status data, silakan coba lagi.");
  }
  if (code === "23514" || code === "22P02" || /tidak valid|tidak boleh/i.test(msg)) {
    return new AppError("VALIDATION", msg || "Input tidak valid.");
  }

  return new AppError("UNAVAILABLE", "Layanan sedang tidak tersedia. Silakan coba beberapa saat lagi.");
}

export function errorResponse(err: unknown) {
  const mapped = mapSupabaseError(err);
  return NextResponse.json(
    { error: { code: mapped.code, message: mapped.message } },
    { status: mapped.status }
  );
}
