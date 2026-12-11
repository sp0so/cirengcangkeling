import crypto from "node:crypto";
import { NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { requireAuth } from "@backend/core/auth";
import { AppError, errorResponse } from "@backend/core/errors";
import {
  parseReportCSV,
  parseTabularMarketplaceRows,
  type MarketplaceColumnMapping,
  type MarketplaceOrderRecord,
  type SupportedMarketplacePlatform,
} from "@backend/core/marketplaceParser";
import type { ImportRowPreview, OrderPlatform } from "@/app/lib/contracts";

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const ALLOWED_EXTENSIONS = new Set(["csv", "xls", "xlsx"]);

const PLATFORM_DB_MAP: Record<OrderPlatform, SupportedMarketplacePlatform> = {
  ShopeeFood: "shopeefood",
  Shopee: "shopee",
  GoFood: "gofood",
  GrabFood: "grabfood",
};

function normalizeCellValue(val: unknown): string {
  if (val === null || val === undefined) return "";
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    return val.toISOString();
  }
  return String(val).trim();
}

export async function POST(request: Request) {
  try {
    const { supabase } = await requireAuth("owner");

    const formData = await request.formData();
    const rawPlatform = String(formData.get("platform") || "") as OrderPlatform;
    const dbPlatform = PLATFORM_DB_MAP[rawPlatform];
    if (!dbPlatform) {
      throw new AppError("VALIDATION", "Platform marketplace tidak valid.");
    }

    const files = formData
      .getAll("files")
      .filter((entry): entry is File => entry instanceof File);

    if (files.length === 0) {
      throw new AppError("VALIDATION", "Pilih minimal satu file laporan (.csv, .xls, atau .xlsx).");
    }

    let customMapping: MarketplaceColumnMapping | undefined;
    const rawMapping = formData.get("mapping");
    if (typeof rawMapping === "string" && rawMapping.trim()) {
      try {
        customMapping = JSON.parse(rawMapping) as MarketplaceColumnMapping;
      } catch {
        throw new AppError("VALIDATION", "Format pemetaan kolom tidak valid.");
      }
    }

    const hash = crypto.createHash("sha256");
    let totalFileSize = 0;
    let detectedHeaders: string[] = [];
    let resolvedMapping: MarketplaceColumnMapping = {};

    const parsedRecordsWithMeta: Array<{
      fileName: string;
      rowNumber: number;
      record: MarketplaceOrderRecord;
    }> = [];
    const invalidRows: ImportRowPreview[] = [];

    for (const file of files) {
      const ext = file.name.split(".").pop()?.toLowerCase() || "";
      if (!ALLOWED_EXTENSIONS.has(ext)) {
        throw new AppError(
          "IMPORT_INVALID",
          `Format file "${file.name}" tidak didukung. Gunakan .csv, .xls, atau .xlsx.`
        );
      }
      if (file.size <= 0) {
        throw new AppError("IMPORT_INVALID", `File "${file.name}" kosong.`);
      }
      if (file.size > MAX_FILE_BYTES) {
        throw new AppError(
          "IMPORT_INVALID",
          `Ukuran file "${file.name}" melebihi batas 10 MB.`
        );
      }

      const arrayBuf = await file.arrayBuffer();
      const uint8 = new Uint8Array(arrayBuf);
      totalFileSize += file.size;
      hash.update(file.name);
      hash.update(uint8);

      let result;
      if (ext === "csv") {
        const text = new TextDecoder("utf-8").decode(uint8);
        result = parseReportCSV(text, dbPlatform, customMapping);
      } else {
        const workbook = XLSX.read(uint8, {
          type: "array",
          cellDates: false,
          cellNF: false,
          cellText: false,
        });
        const firstSheetName = workbook.SheetNames[0];
        if (!firstSheetName) {
          throw new AppError(
            "IMPORT_INVALID",
            `Workbook "${file.name}" tidak memiliki sheet data.`
          );
        }
        const sheet = workbook.Sheets[firstSheetName];
        const rawGrid = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
          header: 1,
          raw: true,
          defval: "",
        });
        const stringGrid = rawGrid.map((row) =>
          Array.isArray(row) ? row.map(normalizeCellValue) : []
        );
        result = parseTabularMarketplaceRows(stringGrid, dbPlatform, customMapping);
      }

      if (detectedHeaders.length === 0 && result.detectedHeaders.length > 0) {
        detectedHeaders = result.detectedHeaders;
        resolvedMapping = result.mapping;
      }

      result.records.forEach((rec, idx) => {
        parsedRecordsWithMeta.push({
          fileName: file.name,
          rowNumber: result.headerRowNumber + idx + 1,
          record: rec,
        });
      });

      result.errors.forEach((err) => {
        invalidRows.push({
          rowNumber: err.rowNumber,
          platformOrderId: null,
          orderDate: null,
          grossAmount: null,
          discountAmount: null,
          platformFee: null,
          refundAmount: null,
          netAmount: null,
          status: "invalid",
          reason: files.length > 1 ? `[${file.name}] ${err.reason}` : err.reason,
        });
      });
    }

    if (parsedRecordsWithMeta.length === 0 && invalidRows.length > 0) {
      return NextResponse.json(
        {
          error: {
            code: "IMPORT_INVALID",
            message: invalidRows[0].reason || "Tidak ada baris transaksi valid yang dapat dipratinjau.",
          },
          detectedHeaders,
          mapping: resolvedMapping,
          rows: invalidRows,
        },
        { status: 422 }
      );
    }

    // Cross-batch deduplication against database marketplace_sales
    const orderIds = Array.from(
      new Set(parsedRecordsWithMeta.map((item) => item.record.platformOrderId))
    );
    const existingByOrderId = new Map<string, { netAmount: number }>();

    for (let i = 0; i < orderIds.length; i += 200) {
      const slice = orderIds.slice(i, i + 200);
      if (slice.length === 0) continue;
      const { data: existingRows, error: existingErr } = await supabase
        .from("marketplace_sales")
        .select("platform_order_id, net_amount")
        .eq("platform", dbPlatform)
        .in("platform_order_id", slice);

      if (existingErr) {
        throw new AppError("UNAVAILABLE", "Gagal memverifikasi duplikat lintas batch di database.");
      }
      for (const row of existingRows || []) {
        existingByOrderId.set(String(row.platform_order_id), {
          netAmount: Number(row.net_amount ?? 0),
        });
      }
    }

    const seenInUpload = new Set<string>();
    const rows: ImportRowPreview[] = [...invalidRows];
    const validRecords: MarketplaceOrderRecord[] = [];
    const counts = {
      valid: 0,
      duplicate: 0,
      conflict: 0,
      invalid: invalidRows.length,
    };
    let acceptedNetTotal = 0;

    parsedRecordsWithMeta.forEach(({ rowNumber, record }) => {
      const id = record.platformOrderId;
      let status: ImportRowPreview["status"] = "valid";
      let reason: string | undefined;

      if (seenInUpload.has(id)) {
        status = "duplicate";
        reason = "Duplikat ID pesanan di file unggahan";
        counts.duplicate += 1;
      } else {
        seenInUpload.add(id);
        const existingDb = existingByOrderId.get(id);
        if (existingDb) {
          if (Math.round(existingDb.netAmount) === Math.round(record.netAmount)) {
            status = "duplicate";
            reason = "Pesanan sudah pernah diimpor pada batch sebelumnya";
            counts.duplicate += 1;
          } else {
            status = "conflict";
            reason = `Konflik nominal dengan data tersimpan (DB: Rp ${Math.round(existingDb.netAmount).toLocaleString("id-ID")})`;
            counts.conflict += 1;
          }
        } else {
          counts.valid += 1;
          acceptedNetTotal += record.netAmount;
          validRecords.push(record);
        }
      }

      rows.push({
        rowNumber,
        platformOrderId: id,
        orderDate: record.orderDate.slice(0, 10),
        grossAmount: record.grossAmount,
        discountAmount: record.discountAmount,
        platformFee: record.platformFee,
        refundAmount: record.refundAmount,
        netAmount: record.netAmount,
        status,
        reason,
      });
    });

    rows.sort((a, b) => a.rowNumber - b.rowNumber);

    const fileHash = hash.digest("hex");
    return NextResponse.json({
      previewId: `mkt-prev-${fileHash.slice(0, 12)}-${Date.now()}`,
      platform: rawPlatform,
      fileName: files.map((f) => f.name).join(", "),
      fileHash,
      totalFileSize,
      detectedHeaders,
      mapping: resolvedMapping,
      reportType: "order" as const,
      counts,
      acceptedNetTotal,
      rows,
      validRecords,
    });
  } catch (err) {
    return errorResponse(err);
  }
}
