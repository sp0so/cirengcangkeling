import { describe, expect, it } from "vitest";
import { hasPermission, type AuthenticatedActor } from "@backend/core/auth";
import { toJakartaRange } from "@backend/core/date";
import { AppError, mapSupabaseError } from "@backend/core/errors";

const ownerActor: AuthenticatedActor = {
  id: "11111111-1111-1111-1111-111111111111",
  email: "owner@cirengcangkeling.com",
  fullName: "Owner",
  role: "owner",
  isActive: true,
  canReceiveStock: false,
  canRecordProduction: false,
};

const defaultKasir: AuthenticatedActor = {
  id: "22222222-2222-2222-2222-222222222222",
  email: "kasir@cirengcangkeling.com",
  fullName: "Kasir",
  role: "kasir",
  isActive: true,
  canReceiveStock: false,
  canRecordProduction: false,
};

describe("hasPermission", () => {
  it("grants owner all permissions when active", () => {
    expect(hasPermission(ownerActor, "owner")).toBe(true);
    expect(hasPermission(ownerActor, "stock_receive")).toBe(true);
    expect(hasPermission(ownerActor, "production_record")).toBe(true);
  });

  it("denies inactive users regardless of role", () => {
    expect(hasPermission({ ...ownerActor, isActive: false }, "owner")).toBe(false);
    expect(hasPermission({ ...defaultKasir, isActive: false }, "kasir")).toBe(false);
  });

  it("enforces granular permissions for kasir", () => {
    expect(hasPermission(defaultKasir, "kasir")).toBe(true);
    expect(hasPermission(defaultKasir, "owner")).toBe(false);
    expect(hasPermission(defaultKasir, "stock_receive")).toBe(false);
    expect(hasPermission(defaultKasir, "production_record")).toBe(false);

    expect(
      hasPermission({ ...defaultKasir, canReceiveStock: true }, "stock_receive")
    ).toBe(true);
    expect(
      hasPermission({ ...defaultKasir, canRecordProduction: true }, "production_record")
    ).toBe(true);
  });
});

describe("toJakartaRange", () => {
  it("builds inclusive-exclusive +07:00 boundaries across month end", () => {
    expect(toJakartaRange("2026-12-31")).toEqual({
      startIso: "2026-12-31T00:00:00.000+07:00",
      endExclusiveIso: "2027-01-01T00:00:00.000+07:00",
    });
  });

  it("rejects invalid format or reversed dates", () => {
    expect(() => toJakartaRange("2026/12/01")).toThrow(AppError);
    expect(() => toJakartaRange("2026-12-10", "2026-12-01")).toThrow(AppError);
  });
});

describe("mapSupabaseError", () => {
  it("maps Postgres and RPC errors to SRS error taxonomy", () => {
    expect(mapSupabaseError({ code: "23505" }).code).toBe("DUPLICATE");
    expect(mapSupabaseError({ code: "PGRST116" }).code).toBe("NOT_FOUND");
    expect(mapSupabaseError({ message: "Stok produk tidak mencukupi." }).code).toBe(
      "INSUFFICIENT_STOCK"
    );
    expect(mapSupabaseError({ message: "Akses ditolak: hanya Owner" }).code).toBe(
      "FORBIDDEN"
    );
    expect(mapSupabaseError({ message: "pengguna belum terautentikasi" }).code).toBe(
      "UNAUTHENTICATED"
    );
  });
});
