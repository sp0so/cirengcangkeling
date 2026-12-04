import { AppError } from "./errors";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Converts YYYY-MM-DD business dates into an inclusive-exclusive [start, nextDayEnd)
 * ISO timestamp range anchored to Asia/Jakarta (+07:00) per DatabaseArchitecture.md §1.3.
 */
export function toJakartaRange(startDate: string, endDate = startDate): {
  startIso: string;
  endExclusiveIso: string;
} {
  if (!DATE_RE.test(startDate) || !DATE_RE.test(endDate)) {
    throw new AppError("VALIDATION", "Format tanggal harus YYYY-MM-DD.");
  }
  if (endDate < startDate) {
    throw new AppError("VALIDATION", "Tanggal akhir tidak boleh lebih kecil dari tanggal awal.");
  }

  const [y, m, d] = endDate.split("-").map(Number);
  const nextDayUtc = new Date(Date.UTC(y, m - 1, d + 1));
  const nextDayStr = nextDayUtc.toISOString().slice(0, 10);

  return {
    startIso: `${startDate}T00:00:00.000+07:00`,
    endExclusiveIso: `${nextDayStr}T00:00:00.000+07:00`,
  };
}
