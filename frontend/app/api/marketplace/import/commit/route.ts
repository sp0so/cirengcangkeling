import { NextResponse } from "next/server";
import { requireAuth } from "@backend/core/auth";
import { AppError, errorResponse } from "@backend/core/errors";
import type {
  MarketplaceOrderRecord,
  SupportedMarketplacePlatform,
} from "@backend/core/marketplaceParser";
import type { ImportFileDetection, OrderPlatform } from "@/app/lib/contracts";

const PLATFORM_TO_DB: Record<OrderPlatform, SupportedMarketplacePlatform> = {
  ShopeeFood: "shopeefood",
  Shopee: "shopee",
  GoFood: "gofood",
  GrabFood: "grabfood",
};

const DB_TO_PLATFORM: Record<SupportedMarketplacePlatform, OrderPlatform> = {
  shopeefood: "ShopeeFood",
  shopee: "Shopee",
  gofood: "GoFood",
  grabfood: "GrabFood",
};

interface CommitRequestBody {
  previewId?: string;
  idempotencyKey?: string;
  platform?: OrderPlatform | "Campuran";
  fileName?: string;
  fileHash?: string;
  totalFileSize?: number;
  fileDetections?: ImportFileDetection[];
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
    const fallbackOrderPlat =
      body?.platform && body.platform !== "Campuran" ? (body.platform as OrderPlatform) : undefined;
    const fallbackDbPlatform = fallbackOrderPlat ? PLATFORM_TO_DB[fallbackOrderPlat] : undefined;
    const fallbackFileName = body?.fileName?.trim() || "marketplace-report";
    const fallbackFileHash = body?.fileHash?.trim() || null;
    const fileDetections = Array.isArray(body?.fileDetections) ? body.fileDetections : [];
    const records = Array.isArray(body?.records) ? body.records : [];

    if (!previewId || !idempotencyKey) {
      throw new AppError("VALIDATION", "Parameter pratinjau dan kunci idempotensi wajib valid.");
    }

    if (records.length === 0) {
      throw new AppError("VALIDATION", "Tidak ada baris transaksi valid untuk disimpan ke database.");
    }

    const groupedByPlatform = new Map<SupportedMarketplacePlatform, MarketplaceOrderRecord[]>();
    for (const rec of records) {
      const dbPlat = rec.platform ?? fallbackDbPlatform;
      if (!dbPlat) {
        throw new AppError(
          "VALIDATION",
          `Platform untuk pesanan ${rec.platformOrderId} belum terkonfirmasi.`
        );
      }
      const list = groupedByPlatform.get(dbPlat) ?? [];
      list.push({ ...rec, platform: dbPlat });
      groupedByPlatform.set(dbPlat, list);
    }

    const createdBatchIds: string[] = [];
    let totalImportedCount = 0;
    let totalImportedNet = 0;

    for (const [dbPlatform, groupRecords] of groupedByPlatform.entries()) {
      const canonicalPlatform = DB_TO_PLATFORM[dbPlatform];
      const matchingFiles = fileDetections.filter((d) => d.platform === canonicalPlatform);
      const groupFileName =
        matchingFiles.length > 0
          ? matchingFiles.map((d) => d.fileName).join(", ")
          : fallbackFileName;
      const groupFileHash =
        matchingFiles.length === 1
          ? matchingFiles[0].fileHash
          : matchingFiles.length > 1
            ? matchingFiles.map((d) => d.fileHash.slice(0, 16)).join("+")
            : fallbackFileHash;
      const groupFileSize =
        matchingFiles.length > 0
          ? matchingFiles.reduce((sum, d) => sum + Number(d.fileSize || 0), 0)
          : typeof body?.totalFileSize === "number"
            ? Math.round(body.totalFileSize)
            : null;

      if (groupFileHash) {
        const { data: existingBatch } = await supabase
          .from("marketplace_import_batches")
          .select("id")
          .eq("platform", dbPlatform)
          .eq("file_hash", groupFileHash)
          .limit(1)
          .maybeSingle();

        if (existingBatch) {
          throw new AppError(
            "DUPLICATE",
            `File laporan identik untuk ${canonicalPlatform} sudah pernah di-commit sebelumnya.`
          );
        }
      }

      const orderIds = Array.from(new Set(groupRecords.map((r) => r.platformOrderId)));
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

      const acceptedRecords = groupRecords.filter((r) => !existingSet.has(r.platformOrderId));
      if (acceptedRecords.length === 0) {
        continue;
      }

      const isoDates = acceptedRecords
        .map((r) => r.orderDate.slice(0, 10))
        .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
        .sort();

      const periodStart = isoDates[0] || null;
      const periodEnd = isoDates[isoDates.length - 1] || null;

      const totalGross = acceptedRecords.reduce((sum, r) => sum + Number(r.grossAmount || 0), 0);
      const totalDiscounts = acceptedRecords.reduce(
        (sum, r) => sum + Number(r.discountAmount || 0),
        0
      );
      const totalFees = acceptedRecords.reduce((sum, r) => sum + Number(r.platformFee || 0), 0);
      const totalNet = acceptedRecords.reduce((sum, r) => sum + Number(r.netAmount || 0), 0);

      const skippedDuplicates = groupRecords.length - acceptedRecords.length;
      const isSingleGroup = groupedByPlatform.size === 1;
      const batchInvalid = isSingleGroup ? Number(body?.counts?.invalid ?? 0) : 0;
      const batchDuplicate =
        (isSingleGroup ? Number(body?.counts?.duplicate ?? 0) : 0) + skippedDuplicates;
      const batchConflict = isSingleGroup ? Number(body?.counts?.conflict ?? 0) : 0;
      const batchStatus =
        batchConflict > 0 ? "conflict" : batchInvalid > 0 ? "partial" : "completed";

      const { data: batch, error: batchError } = await supabase
        .from("marketplace_import_batches")
        .insert({
          platform: dbPlatform,
          file_name: groupFileName.slice(0, 250),
          file_size: groupFileSize,
          period_start: periodStart,
          period_end: periodEnd,
          total_orders: acceptedRecords.length,
          total_gross_sales: totalGross,
          total_discounts: totalDiscounts,
          total_platform_fees: totalFees,
          total_net_revenue: totalNet,
          status: batchStatus,
          file_hash: groupFileHash,
          canonical_channel: canonicalPlatform,
          report_type: "order",
          mapping_version: "v2.4-universal",
          valid_count: acceptedRecords.length,
          invalid_count: batchInvalid,
          duplicate_count: batchDuplicate,
          conflict_count: batchConflict,
          uploaded_by: actor.id,
        })
        .select("id")
        .single();

      if (batchError || !batch) {
        throw new AppError(
          "UNAVAILABLE",
          batchError?.message || `Gagal membuat batch impor ${canonicalPlatform}.`
        );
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
        customer_name: rec.customerName ?? null,
        canonical_identity: `${dbPlatform}:${rec.platformOrderId}`,
        is_aggregate: false,
      }));

      const { data: insertedSales, error: salesError } = await supabase
        .from("marketplace_sales")
        .insert(salesPayload)
        .select("id, platform_order_id");

      if (salesError || !insertedSales) {
        await supabase.from("marketplace_import_batches").delete().eq("id", batch.id);
        throw new AppError(
          "UNAVAILABLE",
          salesError?.message || `Gagal menyimpan rincian penjualan ${canonicalPlatform}.`
        );
      }

      const saleIdByOrder = new Map(
        insertedSales.map((s) => [String(s.platform_order_id), String(s.id)])
      );

      const detailRows = acceptedRecords
        .map((rec) => {
          const saleId = saleIdByOrder.get(rec.platformOrderId);
          if (!saleId || !rec.productName || !rec.quantity) return null;
          return {
            marketplace_sale_id: saleId,
            product_name: rec.productName,
            quantity: rec.quantity,
            unit_price: rec.unitPrice ?? rec.grossAmount,
            subtotal: rec.grossAmount,
          };
        })
        .filter((item): item is NonNullable<typeof item> => item !== null);

      if (detailRows.length > 0) {
        await supabase.from("marketplace_sales_details").insert(detailRows);
      }

      createdBatchIds.push(batch.id);
      totalImportedCount += acceptedRecords.length;
      totalImportedNet += totalNet;
    }

    if (createdBatchIds.length === 0) {
      throw new AppError(
        "DUPLICATE",
        "Seluruh pesanan dalam pratinjau ini sudah tercatat sebelumnya."
      );
    }

    return NextResponse.json(
      {
        batchId: createdBatchIds[0],
        batchIds: createdBatchIds,
        importedCount: totalImportedCount,
        netTotal: totalImportedNet,
      },
      { status: 201 }
    );
  } catch (err) {
    return errorResponse(err);
  }
}
