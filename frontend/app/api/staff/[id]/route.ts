import { NextResponse } from "next/server";
import { AppError, errorResponse, requireAuth } from "@backend/core";
import { createAdminClient } from "@backend/supabase/admin";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { actor } = await requireAuth("owner");
    const { id } = await context.params;

    const body = (await request.json().catch(() => null)) as {
      isActive?: boolean;
      permissions?: {
        stockReceive?: boolean;
        productionRecord?: boolean;
      };
    } | null;

    if (
      !id ||
      typeof body?.isActive !== "boolean" ||
      typeof body?.permissions?.stockReceive !== "boolean" ||
      typeof body?.permissions?.productionRecord !== "boolean"
    ) {
      throw new AppError("VALIDATION", "Parameter akun dan izin kasir tidak valid.");
    }

    if (id === actor.id && !body.isActive) {
      throw new AppError("VALIDATION", "Owner tidak dapat menonaktifkan akun sendiri.");
    }

    const admin = createAdminClient();
    const { data: updated, error } = await admin
      .from("profiles")
      .update({
        is_active: body.isActive,
        can_receive_stock: body.permissions.stockReceive,
        can_record_production: body.permissions.productionRecord,
      })
      .eq("id", id)
      .eq("role", "kasir")
      .select("id, full_name, email, role, is_active, can_receive_stock, can_record_production")
      .single();

    if (error || !updated) {
      throw new AppError("NOT_FOUND", "Akun kasir tidak ditemukan.");
    }

    return NextResponse.json({
      id: updated.id,
      fullName: updated.full_name,
      email: updated.email,
      role: "kasir",
      isActive: Boolean(updated.is_active),
      permissions: {
        stockReceive: Boolean(updated.can_receive_stock),
        productionRecord: Boolean(updated.can_record_production),
      },
    });
  } catch (err) {
    return errorResponse(err);
  }
}
