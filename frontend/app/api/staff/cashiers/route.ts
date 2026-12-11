import { NextResponse } from "next/server";
import { requireAuth } from "@backend/core/auth";
import { AppError, errorResponse } from "@backend/core/errors";
import { createAdminClient } from "@backend/supabase/admin";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(request: Request) {
  try {
    await requireAuth("owner");

    const body = (await request.json().catch(() => null)) as {
      fullName?: string;
      email?: string;
      password?: string;
    } | null;

    const fullName = typeof body?.fullName === "string" ? body.fullName.trim() : "";
    const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body?.password === "string" ? body.password : "";

    if (!fullName || !EMAIL_RE.test(email) || password.length < 8) {
      throw new AppError(
        "VALIDATION",
        "Nama lengkap, format email valid, dan kata sandi minimal 8 karakter wajib diisi."
      );
    }

    let adminClient;
    try {
      adminClient = createAdminClient();
    } catch {
      throw new AppError(
        "UNAVAILABLE",
        "Konfigurasi server (SUPABASE_SERVICE_ROLE_KEY) belum tersedia untuk membuat akun."
      );
    }

    const { data: created, error: createError } = await adminClient.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: {
        full_name: fullName,
        role: "kasir",
      },
    });

    if (createError || !created.user) {
      const msg = createError?.message || "";
      if (/already|registered|exists|duplicate/i.test(msg)) {
        throw new AppError("DUPLICATE", "Email sudah terdaftar pada sistem.");
      }
      throw new AppError("UNAVAILABLE", msg || "Gagal membuat akun kasir di layanan autentikasi.");
    }

    const { data: profile, error: profileError } = await adminClient
      .from("profiles")
      .upsert(
        {
          id: created.user.id,
          email,
          full_name: fullName,
          role: "kasir",
          is_active: true,
          can_receive_stock: false,
          can_record_production: false,
        },
        { onConflict: "id" }
      )
      .select("id, email, full_name, role, is_active, can_receive_stock, can_record_production")
      .single();

    if (profileError || !profile) {
      // Best-effort cleanup so orphaned Auth user is not left without a profile
      await adminClient.auth.admin.deleteUser(created.user.id).catch(() => {});
      throw new AppError("UNAVAILABLE", "Akun autentikasi dibuat tetapi gagal menyimpan profil kasir.");
    }

    return NextResponse.json(
      {
        user: {
          id: profile.id,
          fullName: profile.full_name,
          email: profile.email,
          role: "kasir",
          isActive: Boolean(profile.is_active),
          permissions: {
            stockReceive: Boolean(profile.can_receive_stock),
            productionRecord: Boolean(profile.can_record_production),
          },
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return errorResponse(err);
  }
}
