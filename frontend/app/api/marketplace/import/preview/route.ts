import crypto from "node:crypto";
import { NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { requireAuth } from "@backend/core/auth";
import { AppError, errorResponse } from "@backend/core/errors";
import {
  detectDelimiter,
  detectMarketplacePlatform,
  extractDocumentReportDate,
  parseTabularMarketplaceRows,
  splitCsvLine,
  validateFileSignature,
  type MarketplaceColumnMapping,
  type MarketplaceOrderRecord,
  type MarketplaceParseResult,
  type SupportedMarketplacePlatform,
} from "@backend/core/marketplaceParser";
import { parseReportPDF } from "@backend/core/pdfReportParser";
import type {
  ImportFileDetection,
  ImportRowPreview,
  OrderPlatform,
} from "@/app/lib/contracts";

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const ALLOWED_EXTENSIONS = new Set<"pdf" | "csv" | "xls" | "xlsx">(["pdf", "csv", "xls", "xlsx"]);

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

function normalizeCellValue(val: unknown): string {
  if (val === null || val === undefined) return "";
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    return val.toISOString();
  }
  return String(val).trim();
}

function parseJsonMap<T>(rawValue: FormDataEntryValue | null, label: string): Record<string, T> {
  if (typeof rawValue !== "string" || !rawValue.trim()) {
    return {};
  }
  try {
    const parsed = JSON.parse(rawValue);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, T>;
    }
  } catch {
    throw new AppError("VALIDATION", `Format ${label} tidak valid.`);
  }
  throw new AppError("VALIDATION", `Format ${label} harus berupa objek JSON.`);
}

async function parseSingleUploadedFile(
  fileName: string,
  ext: "pdf" | "csv" | "xls" | "xlsx",
  uint8: Uint8Array,
  platformOverride?: SupportedMarketplacePlatform,
  customMapping?: MarketplaceColumnMapping
): Promise<{
  parseResult: MarketplaceParseResult;
  detectedDbPlatform: SupportedMarketplacePlatform | null;
  confidence: "high" | "medium" | "low";
  reasons: string[];
}> {
  if (ext === "pdf") {
    const pdfResult = await parseReportPDF(uint8, {
      fileName,
      platformOverride,
      customMapping,
    });
    const detected = pdfResult.detectedPlatform;
    const effective = platformOverride ?? detected?.platform ?? null;
    return {
      parseResult: pdfResult,
      detectedDbPlatform: effective,
      confidence: platformOverride ? "high" : detected?.confidence ?? "low",
      reasons: detected?.reasons ?? [],
    };
  }

  let rows: string[][] = [];
  let textSample = "";

  if (ext === "csv") {
    const cleanText = new TextDecoder("utf-8").decode(uint8).replace(/^\uFEFF/, "");
    const lines = cleanText.split(/\r?\n/).filter((line) => line.trim().length > 0);
    if (lines.length === 0) {
      return {
        parseResult: {
          records: [],
          errors: [{ rowNumber: 1, rawLine: "", reason: "File CSV kosong dan tidak memiliki baris data." }],
          detectedHeaders: [],
          headerRowNumber: 1,
          mapping: {},
        },
        detectedDbPlatform: platformOverride ?? null,
        confidence: "low",
        reasons: [],
      };
    }
    const delimiter = detectDelimiter(lines);
    rows = lines.map((line) => splitCsvLine(line, delimiter));
    textSample = lines.slice(0, 20).join("\n");
  } else {
    let workbook: XLSX.WorkBook;
    try {
      workbook = XLSX.read(uint8, {
        type: "array",
        cellDates: false,
        cellNF: false,
        cellText: false,
      });
    } catch {
      return {
        parseResult: {
          records: [],
          errors: [{ rowNumber: 1, rawLine: "", reason: `File Excel "${fileName}" rusak atau tidak dapat dibaca.` }],
          detectedHeaders: [],
          headerRowNumber: 1,
          mapping: {},
        },
        detectedDbPlatform: platformOverride ?? null,
        confidence: "low",
        reasons: [],
      };
    }

    const firstSheetName = workbook.SheetNames[0];
    if (!firstSheetName) {
      return {
        parseResult: {
          records: [],
          errors: [{ rowNumber: 1, rawLine: "", reason: `Workbook "${fileName}" tidak memiliki sheet data.` }],
          detectedHeaders: [],
          headerRowNumber: 1,
          mapping: {},
        },
        detectedDbPlatform: platformOverride ?? null,
        confidence: "low",
        reasons: [],
      };
    }
    const sheet = workbook.Sheets[firstSheetName];
    const rawGrid = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
      header: 1,
      raw: true,
      defval: "",
    });
    rows = rawGrid.map((row) => (Array.isArray(row) ? row.map(normalizeCellValue) : []));
    textSample = rows
      .slice(0, 20)
      .map((r) => r.join(" "))
      .join("\n");
  }

  const detected = detectMarketplacePlatform({
    textSample,
    rows,
    fileName,
  });

  const effective = platformOverride ?? detected.platform;
  if (!effective) {
    // Still probe headers & mapping structure without guessing platform permanently
    const probe = parseTabularMarketplaceRows(rows, "shopee", customMapping, {
      fallbackReportDate: extractDocumentReportDate(textSample, fileName),
      detectedPlatform: detected,
    });
    return {
      parseResult: {
        records: [],
        errors: [
          {
            rowNumber: probe.headerRowNumber || 1,
            rawLine: probe.detectedHeaders.join(", "),
            reason:
              "Platform marketplace tidak terdeteksi otomatis dengan pasti dari isi file. Pilih konfirmasi platform secara manual.",
          },
        ],
        detectedHeaders: probe.detectedHeaders,
        headerRowNumber: probe.headerRowNumber,
        mapping: probe.mapping,
        detectedPlatform: detected,
      },
      detectedDbPlatform: null,
      confidence: detected.confidence,
      reasons: detected.reasons,
    };
  }

  const fallbackReportDate = extractDocumentReportDate(textSample, fileName);
  const parsed = parseTabularMarketplaceRows(rows, effective, customMapping, {
    fallbackReportDate,
    detectedPlatform: detected,
  });

  return {
    parseResult: parsed,
    detectedDbPlatform: effective,
    confidence: platformOverride ? "high" : detected.confidence,
    reasons: detected.reasons,
  };
}

export async function POST(request: Request) {
  try {
    const { supabase } = await requireAuth("owner");

    const formData = await request.formData();
    const legacyPlatformRaw = String(formData.get("platform") || "") as OrderPlatform;
    const legacyPlatformOverride = PLATFORM_TO_DB[legacyPlatformRaw];

    const filePlatformInputs = parseJsonMap<OrderPlatform>(formData.get("filePlatforms"), "filePlatforms");
    const fileMappingInputs = parseJsonMap<MarketplaceColumnMapping>(
      formData.get("fileMappings"),
      "fileMappings"
    );

    let legacyMapping: MarketplaceColumnMapping | undefined;
    const rawMapping = formData.get("mapping");
    if (typeof rawMapping === "string" && rawMapping.trim()) {
      try {
        legacyMapping = JSON.parse(rawMapping) as MarketplaceColumnMapping;
      } catch {
        throw new AppError("VALIDATION", "Format pemetaan kolom tidak valid.");
      }
    }

    const files = formData
      .getAll("files")
      .filter((entry): entry is File => entry instanceof File);

    if (files.length === 0) {
      throw new AppError(
        "VALIDATION",
        "Pilih minimal satu file laporan (.pdf, .csv, .xls, atau .xlsx)."
      );
    }

    const combinedHash = crypto.createHash("sha256");
    let totalFileSize = 0;
    let firstDetectedHeaders: string[] = [];
    let firstResolvedMapping: MarketplaceColumnMapping = {};

    const fileDetections: ImportFileDetection[] = [];
    const parsedRecordsWithMeta: Array<{
      fileName: string;
      rowNumber: number;
      dbPlatform: SupportedMarketplacePlatform;
      record: MarketplaceOrderRecord;
    }> = [];
    const invalidRows: ImportRowPreview[] = [];
    let hardCorruptCount = 0;

    for (const file of files) {
      const ext = (file.name.split(".").pop()?.toLowerCase() || "") as "pdf" | "csv" | "xls" | "xlsx";
      if (!ALLOWED_EXTENSIONS.has(ext)) {
        throw new AppError(
          "IMPORT_INVALID",
          `Format file "${file.name}" tidak didukung. Gunakan .pdf, .csv, .xls, atau .xlsx.`
        );
      }
      if (file.size <= 0) {
        throw new AppError("IMPORT_INVALID", `File "${file.name}" kosong.`);
      }
      if (file.size > MAX_FILE_BYTES) {
        throw new AppError("IMPORT_INVALID", `Ukuran file "${file.name}" melebihi batas 10 MB.`);
      }

      const arrayBuf = await file.arrayBuffer();
      const uint8 = new Uint8Array(arrayBuf);
      const fileHash = crypto.createHash("sha256").update(uint8).digest("hex");

      totalFileSize += file.size;
      combinedHash.update(file.name);
      combinedHash.update(uint8);

      const sigCheck = validateFileSignature(ext, uint8);
      if (!sigCheck.valid) {
        hardCorruptCount += 1;
        fileDetections.push({
          fileName: file.name,
          fileExtension: ext,
          fileHash,
          fileSize: file.size,
          platform: null,
          confidence: "low",
          reasons: [],
          detectedHeaders: [],
          mapping: {},
          needsConfirmation: false,
          rowCount: 0,
          errorMessage: sigCheck.reason,
        });
        invalidRows.push({
          rowNumber: invalidRows.length + 1,
          fileName: file.name,
          platformOrderId: null,
          orderDate: null,
          grossAmount: null,
          discountAmount: null,
          platformFee: null,
          refundAmount: null,
          netAmount: null,
          status: "invalid",
          reason: `[${file.name}] ${sigCheck.reason || "Tanda tangan file tidak valid."}`,
        });
        continue;
      }

      const overrideOrderPlatform = filePlatformInputs[file.name];
      const dbOverride =
        (overrideOrderPlatform ? PLATFORM_TO_DB[overrideOrderPlatform] : undefined) ??
        legacyPlatformOverride;
      const customMapping = fileMappingInputs[file.name] ?? legacyMapping;

      const { parseResult, detectedDbPlatform, confidence, reasons } = await parseSingleUploadedFile(
        file.name,
        ext,
        uint8,
        dbOverride,
        customMapping
      );

      if (firstDetectedHeaders.length === 0 && parseResult.detectedHeaders.length > 0) {
        firstDetectedHeaders = parseResult.detectedHeaders;
        firstResolvedMapping = parseResult.mapping;
      }

      const needsConfirmation = !detectedDbPlatform || (confidence === "low" && !dbOverride);
      const hasMappingError = parseResult.errors.some((e) => /pemetaan kolom|kolom wajib/i.test(e.reason));

      fileDetections.push({
        fileName: file.name,
        fileExtension: ext,
        fileHash,
        fileSize: file.size,
        platform: detectedDbPlatform ? DB_TO_PLATFORM[detectedDbPlatform] : null,
        confidence,
        reasons,
        headerRowNumber: parseResult.headerRowNumber,
        detectedHeaders: parseResult.detectedHeaders,
        mapping: parseResult.mapping,
        needsConfirmation,
        needsColumnMapping: hasMappingError,
        rowCount: parseResult.records.length,
        errorMessage: parseResult.records.length === 0 ? parseResult.errors[0]?.reason : undefined,
      });

      if (detectedDbPlatform && !needsConfirmation) {
        parseResult.records.forEach((rec, idx) => {
          const recPlatform = rec.platform ?? detectedDbPlatform;
          parsedRecordsWithMeta.push({
            fileName: file.name,
            rowNumber: parseResult.headerRowNumber + idx + 1,
            dbPlatform: recPlatform,
            record: { ...rec, platform: recPlatform },
          });
        });
      }

      parseResult.errors.forEach((err) => {
        invalidRows.push({
          rowNumber: err.rowNumber,
          fileName: file.name,
          platform: detectedDbPlatform ? DB_TO_PLATFORM[detectedDbPlatform] : undefined,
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

    const hasInteractiveNeeds = fileDetections.some((d) => d.needsConfirmation || d.needsColumnMapping);

    if (parsedRecordsWithMeta.length === 0 && invalidRows.length > 0 && !hasInteractiveNeeds) {
      return NextResponse.json(
        {
          error: {
            code: "IMPORT_INVALID",
            message: invalidRows[0].reason || "Tidak ada baris transaksi valid yang dapat dipratinjau.",
          },
          detectedHeaders: firstDetectedHeaders,
          mapping: firstResolvedMapping,
          fileDetections,
          rows: invalidRows,
        },
        { status: hardCorruptCount === files.length ? 422 : 422 }
      );
    }

    // Cross-batch deduplication against database marketplace_sales grouped per platform
    const orderIdsByPlatform = new Map<SupportedMarketplacePlatform, Set<string>>();
    for (const item of parsedRecordsWithMeta) {
      const set = orderIdsByPlatform.get(item.dbPlatform) ?? new Set<string>();
      set.add(item.record.platformOrderId);
      orderIdsByPlatform.set(item.dbPlatform, set);
    }

    const existingByPlatformOrder = new Map<string, { netAmount: number }>();

    for (const [dbPlat, idSet] of orderIdsByPlatform.entries()) {
      const ids = Array.from(idSet);
      for (let i = 0; i < ids.length; i += 200) {
        const slice = ids.slice(i, i + 200);
        if (slice.length === 0) continue;
        const { data: existingRows, error: existingErr } = await supabase
          .from("marketplace_sales")
          .select("platform_order_id, net_amount")
          .eq("platform", dbPlat)
          .in("platform_order_id", slice);

        if (existingErr) {
          throw new AppError("UNAVAILABLE", "Gagal memverifikasi duplikat lintas batch di database.");
        }
        for (const row of existingRows || []) {
          existingByPlatformOrder.set(`${dbPlat}:${String(row.platform_order_id)}`, {
            netAmount: Number(row.net_amount ?? 0),
          });
        }
      }
    }

    // Cross-file deduplication across PDF / CSV / XLSX within the same upload batch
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

    parsedRecordsWithMeta.forEach(({ fileName, rowNumber, dbPlatform, record }) => {
      const compositeKey = `${dbPlatform}:${record.platformOrderId}`;
      const orderPlatLabel = DB_TO_PLATFORM[dbPlatform];
      let status: ImportRowPreview["status"] = "valid";
      let reason: string | undefined;

      if (seenInUpload.has(compositeKey)) {
        status = "duplicate";
        reason = `Duplikat ID pesanan ${record.platformOrderId} antar file/baris unggahan`;
        counts.duplicate += 1;
      } else {
        seenInUpload.add(compositeKey);
        const existingDb = existingByPlatformOrder.get(compositeKey);
        if (existingDb) {
          if (Math.round(existingDb.netAmount) === Math.round(record.netAmount)) {
            status = "duplicate";
            reason = "Pesanan sudah pernah diimpor pada batch sebelumnya (PDF/CSV/Excel)";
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
        platform: orderPlatLabel,
        fileName,
        deliveredTime: record.deliveredTime ?? null,
        platformOrderId: record.platformOrderId,
        orderDate: record.orderDate.slice(0, 10),
        grossAmount: record.grossAmount,
        discountAmount: record.discountAmount,
        platformFee: record.platformFee,
        taxAmount: record.taxAmount ?? 0,
        refundAmount: record.refundAmount,
        netAmount: record.netAmount,
        status,
        reason,
      });
    });

    rows.sort((a, b) => a.rowNumber - b.rowNumber);

    const uniqueDetectedPlatforms = Array.from(
      new Set(
        fileDetections
          .map((d) => d.platform)
          .filter((p): p is OrderPlatform => p !== null)
      )
    );
    const summaryPlatform: OrderPlatform | "Campuran" =
      uniqueDetectedPlatforms.length === 1 ? uniqueDetectedPlatforms[0] : "Campuran";

    const fileHash = combinedHash.digest("hex");
    return NextResponse.json({
      previewId: `mkt-prev-${fileHash.slice(0, 12)}-${Date.now()}`,
      platform: summaryPlatform,
      fileName: files.map((f) => f.name).join(", "),
      fileHash,
      totalFileSize,
      detectedHeaders: firstDetectedHeaders,
      mapping: firstResolvedMapping,
      fileDetections,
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
