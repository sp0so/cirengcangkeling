import { NextResponse } from "next/server";
import { requireAuth } from "@backend/core/auth";
import { AppError, errorResponse } from "@backend/core/errors";
import type { MarketplaceOrderRecord } from "@backend/core/marketplaceParser";
import type { OrderPlatform } from "@/app/lib/contracts";

const PLATFORM_DB_MAP: Record<OrderPlatform, "shopeefood" | "shopee" | "gofood" | "grabfood"> = {
  ShopeeFood: "shopeefood",
  Shopee: "shopee",
  GoFood: "gofood",
  GrabFood: "grabfood",
};

interface CommitRequestBody {
  previewId?: string;
  idempotencyKey?: string;
  platform?: OrderPlatform;
  fileName?: string;
  fileHash?: string;
  totalFileSize?: number;
  counts?: {
    valid?: number;
    duplicate?: number;
    conflict?: number;
    invalid?: number;
  };
  records?: MarketplaceOrderRecord[];
}

export async function POST(request: Request) {
  try {
    const { supabase, actor } = await requireAuth("owner");

    const body = (await request.json().catch(() => null)) as CommitRequestBody | null;
    const previewId = body?.previewId?.trim() || "";
    const idempotencyKey = body?.idempotencyKey?.trim() || "";
    const rawPlatform = body?.platform as OrderPlatform | undefined;
    const dbPlatform = rawPlatform ? PLATFORM_DB_MAP[rawPlatform] : undefined;
    const fileName = body?.fileName?.trim() || "marketplace-report";
    const fileHash = body?.fileHash?.trim() || null;
    const records = Array.isArray(body?.records) ? body.records : [];

    if (!previewId || !idempotencyKey || !dbPlatform) {
      throw new AppError("VALIDATION", "Parameter pratinjau, platform, dan kunci idempotensi wajib valid.");
    }

    if (records.length === 0) {
      throw new AppError("VALIDATION", "Tidak ada baris transaksi valid untuk disimpan ke database.");
    }

    // Revalidate against existing file_hash first for idempotent replay protection
    if (fileHash) {
      const { data: existingBatch } = await supabase
        .from("marketplace_import_batches")
        .select("id")
        .eq("platform", dbPlatform)
        .eq("file_hash", fileHash)
        .limit(1)
        .maybeSingle();

      if (existingBatch) {
        throw new AppError(
          "DUPLICATE",
          "File laporan identik ini sudah pernah di-commit sebelumnya."
        );
      }
    }

    // Revalidate order IDs cross-batch before inserting
    const orderIds = Array.from(new Set(records.map((r) => r.platformOrderId)));
    const existingSet = new Set<string>();

    for (let i = 0; i < orderIds.length; i += 200) {
      const slice = orderIds.slice(i, i + 200);
      const { data: existingRows, error: checkErr } = await supabase
        .from("marketplace_sales")
        .select("platform_order_id")
        .eq("platform", dbPlatform)
        .in("platform_order_id", slice);

      if (checkErr) {
        throw new AppError("UNAVAILABLE", "Gagal memverifikasi duplikasi pesanan sebelum commit.");
      }
      for (const row of existingRows || []) {
        existingSet.add(String(row.platform_order_id));
      }
    }

    const acceptedRecords = records.filter((r) => !existingSet.has(r.platformOrderId));
    if (acceptedRecords.length === 0) {
      throw new AppError(
        "DUPLICATE",
        "Seluruh pesanan dalam pratinjau ini sudah tercatat sebelumnya."
      );
    }

    const isoDates = acceptedRecords
      .map((r) => r.orderDate.slice(0, 10))
      .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
      .sort();

    const periodStart = isoDates[0] || null;
    const periodEnd = isoDates[isoDates.length - 1] || null;

    const totalGross = acceptedRecords.reduce((sum, r) => sum + Number(r.grossAmount || 0), 0);
    const totalDiscounts = acceptedRecords.reduce((sum, r) => sum + Number(r.discountAmount || 0), 0);
    const totalFees = acceptedRecords.reduce((sum, r) => sum + Number(r.platformFee || 0), 0);
    const totalNet = acceptedRecords.reduce((sum, r) => sum + Number(r.netAmount || 0), 0);

    const skippedDuplicates = records.length - acceptedRecords.length;
    const batchInvalid = Number(body?.counts?.invalid ?? 0);
    const batchDuplicate = Number(body?.counts?.duplicate ?? 0) + skippedDuplicates;
    const batchConflict = Number(body?.counts?.conflict ?? 0);
    const batchStatus = batchConflict > 0 ? "conflict" : batchInvalid > 0 ? "partial" : "completed";

    const { data: batch, error: batchError } = await supabase
      .from("marketplace_import_batches")
      .insert({
        platform: dbPlatform,
        file_name: fileName.slice(0, 250),
        file_size: typeof body?.totalFileSize === "number" ? Math.round(body.totalFileSize) : null,
        period_start: periodStart,
        period_end: periodEnd,
        total_orders: acceptedRecords.length,
        total_gross_sales: totalGross,
        total_discounts: totalDiscounts,
        total_platform_fees: totalFees,
        total_net_revenue: totalNet,
        status: batchStatus,
        file_hash: fileHash,
        canonical_channel: rawPlatform,
        report_type: "order",
        mapping_version: "v2.4-auto",
        valid_count: acceptedRecords.length,
        invalid_count: batchInvalid,
        duplicate_count: batchDuplicate,
        conflict_count: batchConflict,
        uploaded_by: actor.id,
      })
      .select("id")
      .single();

    if (batchError || !batch) {
      throw new AppError("UNAVAILABLE", batchError?.message || "Gagal membuat batch impor marketplace.");
    }

    // Insert sales rows; historical marketplace imports never deduct current inventory
    const salesPayload = acceptedRecords.map((rec) => ({
      import_batch_id: batch.id,
      platform: dbPlatform,
      platform_order_id: rec.platformOrderId,
      order_date: rec.orderDate,
      status: "completed",
      gross_amount: rec.grossAmount,
      discount_amount: rec.discountAmount,
      platform_fee: rec.platformFee,
      refund_amount: rec.refundAmount ?? 0,
      net_amount: rec.netAmount,
      customer_name: rec.customerName || "Pelanggan Marketplace",
      canonical_identity: `${dbPlatform}:${rec.platformOrderId}`,
      is_aggregate: false,
    }));

    const { data: insertedSales, error: salesError } = await supabase
      .from("marketplace_sales")
      .insert(salesPayload)
      .select("id, platform_order_id");

    if (salesError || !insertedSales) {
      // Roll back empty batch header if sales rows fail atomically
      await supabase.from("marketplace_import_batches").delete().eq("id", batch.id);
      throw new AppError("UNAVAILABLE", salesError?.message || "Gagal menyimpan rincian penjualan marketplace.");
    }

    const saleIdByOrder = new Map(
      insertedSales.map((s) => [String(s.platform_order_id), String(s.id)])
    );

    const detailRows = acceptedRecords
      .map((rec) => {
        const saleId = saleIdByOrder.get(rec.platformOrderId);
        if (!saleId || !rec.productName) return null;
        return {
          marketplace_sale_id: saleId,
          product_name: rec.productName,
          quantity: rec.quantity || 1,
          unit_price: rec.unitPrice ?? rec.grossAmount,
          subtotal: rec.grossAmount,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);

    if (detailRows.length > 0) {
      await supabase.from("marketplace_sales_details").insert(detailRows);
    }

    return NextResponse.json(
      {
        batchId: batch.id,
        importedCount: acceptedRecords.length,
        netTotal: totalNet,
      },
      { status: 201 }
    );
  } catch (err) {
    return errorResponse(err);
  }
}
