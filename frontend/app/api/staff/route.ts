import { NextResponse } from "next/server";
import { AppError, errorResponse, requireAuth } from "@backend/core";
import { createAdminClient } from "@backend/supabase/admin";

export async function POST(request: Request) {
  try {
    await requireAuth("owner");

    const body = (await request.json().catch(() => null)) as {
      fullName?: string;
      email?: string;
      password?: string;
    } | null;

    const fullName = body?.fullName?.trim() || "";
    const email = body?.email?.trim().toLowerCase() || "";
    const password = body?.password || "";
    const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!fullName || !EMAIL_RE.test(email) || password.length < 8) {
      throw new AppError(
        "VALIDATION",
        "Nama lengkap, format email valid, dan kata sandi minimal 8 karakter wajib diisi."
      );
    }

    const admin = createAdminClient();
    const { data: created, error: authErr } = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName, role: "kasir" },
    });

    if (authErr || !created.user) {
      if (authErr?.message?.toLowerCase().includes("already")) {
        throw new AppError("DUPLICATE", "Email sudah terdaftar.");
      }
      throw new AppError("VALIDATION", authErr?.message || "Gagal membuat akun kasir.");
    }

    const { data: profile, error: profErr } = await admin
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
      .select("id, full_name, email, role, is_active, can_receive_stock, can_record_production")
      .single();

    if (profErr || !profile) {
      await admin.auth.admin.deleteUser(created.user.id);
      throw new AppError("UNAVAILABLE", "Gagal menyimpan profil kasir.");
    }

    return NextResponse.json(
      {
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
      { status: 201 }
    );
  } catch (err) {
    return errorResponse(err);
  }
}
