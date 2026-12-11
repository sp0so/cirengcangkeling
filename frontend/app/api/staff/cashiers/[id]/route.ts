import { NextResponse } from "next/server";
import { requireAuth } from "@backend/core/auth";
import { AppError, errorResponse } from "@backend/core/errors";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { supabase } = await requireAuth("owner");
    const { id } = await context.params;

    if (!id || !/^[0-9a-f-]{36}$/i.test(id)) {
      throw new AppError("VALIDATION", "ID akun staf tidak valid.");
    }

    const body = (await request.json().catch(() => null)) as {
      isActive?: boolean;
      permissions?: {
        stockReceive?: boolean;
        productionRecord?: boolean;
      };
    } | null;

    if (
      typeof body?.isActive !== "boolean" ||
      typeof body?.permissions?.stockReceive !== "boolean" ||
      typeof body?.permissions?.productionRecord !== "boolean"
    ) {
      throw new AppError("VALIDATION", "Parameter status aktif dan izin kasir wajib valid.");
    }

    const { data: target, error: targetError } = await supabase
      .from("profiles")
      .select("id, role")
      .eq("id", id)
      .maybeSingle();

    if (targetError || !target) {
      throw new AppError("NOT_FOUND", "Akun staf tidak ditemukan.");
    }
    if (target.role !== "kasir") {
      throw new AppError("FORBIDDEN", "Izin granular dan status ini hanya berlaku untuk akun Kasir.");
    }

    const { data: updated, error: updateError } = await supabase
      .from("profiles")
      .update({
        is_active: body.isActive,
        can_receive_stock: body.permissions.stockReceive,
        can_record_production: body.permissions.productionRecord,
      })
      .eq("id", id)
      .select("id, email, full_name, role, is_active, can_receive_stock, can_record_production")
      .single();

    if (updateError || !updated) {
      throw new AppError("UNAVAILABLE", updateError?.message || "Gagal memperbarui izin kasir.");
    }

    return NextResponse.json({
      user: {
        id: updated.id,
        fullName: updated.full_name,
        email: updated.email,
        role: "kasir",
        isActive: Boolean(updated.is_active),
        permissions: {
          stockReceive: Boolean(updated.can_receive_stock),
          productionRecord: Boolean(updated.can_record_production),
        },
      },
    });
  } catch (err) {
    return errorResponse(err);
  }
}
