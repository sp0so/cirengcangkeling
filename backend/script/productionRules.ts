export interface RecipeRequirementInput {
  packCount: number;
  standardWeightPerPack: number;
  percentage: number | null;
  quantityPerPack: number;
  recipeUnit: string;
  materialBaseUnit: string;
}

export interface RecipeValidationRow {
  rawMaterialId: string;
  quantity: string | number;
  percentage?: string | number | null;
}

export function normalizeMaterialUnit(unit: string): string {
  const normalized = unit.trim().toLowerCase();
  if (normalized === 'g' || normalized === 'gr') return 'gram';
  if (normalized === 'l' || normalized === 'ltr') return 'liter';
  return normalized;
}

/**
 * Returns compatible recipe units for a raw material's warehouse base unit.
 */
export function getCompatibleRecipeUnits(baseUnit: string): string[] {
  const normalized = normalizeMaterialUnit(baseUnit);
  if (normalized === 'kg' || normalized === 'gram') return ['gram', 'kg'];
  if (normalized === 'liter' || normalized === 'ml') return ['ml', 'liter'];
  return [baseUnit.trim() || 'pcs'];
}

/**
 * Returns whether a raw material unit supports percentage-based weight/volume composition.
 */
export function isPercentageCompatibleUnit(baseUnit: string): boolean {
  const normalized = normalizeMaterialUnit(baseUnit);
  return normalized === 'kg' || normalized === 'gram' || normalized === 'liter' || normalized === 'ml';
}

/**
 * Converts a material quantity between compatible units (gram <-> kg, ml <-> liter).
 */
export function convertMaterialUnit(quantity: number, fromUnit: string, toUnit: string): number {
  if (!Number.isFinite(quantity)) return 0;
  const from = normalizeMaterialUnit(fromUnit);
  const to = normalizeMaterialUnit(toUnit);
  if (!from || !to || from === to) return quantity;

  if (from === 'gram' && to === 'kg') {
    return Number((quantity / 1000).toFixed(4));
  }
  if (from === 'kg' && to === 'gram') {
    return Number((quantity * 1000).toFixed(3));
  }
  if (from === 'ml' && to === 'liter') {
    return Number((quantity / 1000).toFixed(4));
  }
  if (from === 'liter' && to === 'ml') {
    return Number((quantity * 1000).toFixed(3));
  }
  return quantity;
}

/**
 * Computes recipe quantity per pack from a percentage and standard pack weight (gram).
 */
export function calculateQuantityFromPercentage(
  standardWeightPerPack: number,
  percentage: number,
  targetUnit: string
): number {
  if (!Number.isFinite(standardWeightPerPack) || standardWeightPerPack <= 0) return 0;
  if (!Number.isFinite(percentage) || percentage <= 0) return 0;
  const inSmallUnit = (standardWeightPerPack * percentage) / 100;
  const normalized = normalizeMaterialUnit(targetUnit);
  if (normalized === 'kg' || normalized === 'liter') {
    return Number((inSmallUnit / 1000).toFixed(4));
  }
  return Number(inSmallUnit.toFixed(3));
}

/**
 * Computes composition percentage from a per-pack quantity and standard pack weight (gram).
 */
export function calculatePercentageFromQuantity(
  standardWeightPerPack: number,
  quantity: number,
  currentUnit: string,
  baseUnit: string
): number {
  if (!Number.isFinite(standardWeightPerPack) || standardWeightPerPack <= 0) return 0;
  if (!Number.isFinite(quantity) || quantity <= 0) return 0;
  const smallUnit = normalizeMaterialUnit(baseUnit) === 'liter' ? 'ml' : 'gram';
  const inSmall = convertMaterialUnit(quantity, currentUnit, smallUnit);
  return Number(((inSmall / standardWeightPerPack) * 100).toFixed(2));
}

/**
 * Computes required material amount in both recipe unit (e.g. gram) and warehouse base unit (e.g. kg)
 * for a given number of packs. Percentage-based items scale from packCount * standardWeightPerPack * (percentage / 100).
 */
export function calculateRecipeMaterialRequirement(input: RecipeRequirementInput): {
  recipeQuantity: number;
  recipeUnit: string;
  baseQuantity: number;
  baseUnit: string;
} {
  const packs = Math.max(0, input.packCount);
  const baseUnit = input.materialBaseUnit.trim() || 'unit';
  const recipeUnit = input.recipeUnit.trim() || baseUnit;

  let recipeQuantity: number;
  if (
    input.percentage !== null &&
    Number.isFinite(input.percentage) &&
    input.percentage > 0 &&
    Number.isFinite(input.standardWeightPerPack) &&
    input.standardWeightPerPack > 0
  ) {
    recipeQuantity = Number(
      (packs * input.standardWeightPerPack * (input.percentage / 100)).toFixed(3)
    );
  } else {
    recipeQuantity = Number((packs * Math.max(0, input.quantityPerPack)).toFixed(3));
  }

  const baseQuantity = convertMaterialUnit(recipeQuantity, recipeUnit, baseUnit);
  return {
    recipeQuantity,
    recipeUnit,
    baseQuantity,
    baseUnit,
  };
}

/**
 * Validates recipe rows for duplicates, positive quantities, and valid auto-computed percentages.
 */
export function validateRecipeComposition(
  rows: RecipeValidationRow[],
  standardWeightPerPack: number
): { valid: true } | { valid: false; error: string } {
  if (!Number.isFinite(standardWeightPerPack) || standardWeightPerPack < 0) {
    return { valid: false, error: 'Berat standar per 1 pack tidak boleh bernilai negatif.' };
  }

  const seenMaterials = new Set<string>();

  for (const row of rows) {
    if (!row.rawMaterialId) {
      return { valid: false, error: 'Pilih bahan baku untuk setiap baris resep.' };
    }
    if (seenMaterials.has(row.rawMaterialId)) {
      return { valid: false, error: 'Bahan baku pada resep tidak boleh duplikat.' };
    }
    seenMaterials.add(row.rawMaterialId);

    const qty = Number(row.quantity);
    if (!Number.isFinite(qty) || qty <= 0) {
      return { valid: false, error: 'Takaran bahan baku resep harus lebih besar dari 0.' };
    }

    const rawPct = row.percentage;
    if (rawPct !== null && rawPct !== undefined && String(rawPct).trim() !== '') {
      const pct = Number(rawPct);
      if (!Number.isFinite(pct) || pct <= 0 || pct > 100) {
        return {
          valid: false,
          error:
            'Takaran bahan baku melebihi Berat Standar Adonan per 1 Pack. Naikkan berat adonan atau sesuaikan takaran bahan.',
        };
      }
    }
  }

  return { valid: true };
}

export interface RecipeCostItemInput {
  quantity: number;
  recipeUnit: string;
  materialBaseUnit: string;
  costPerBaseUnit: number;
}

/**
 * Computes the cost of a single recipe material in Rupiah by converting from recipeUnit (e.g. gram)
 * to materialBaseUnit (e.g. kg) and multiplying by costPerBaseUnit.
 */
export function calculateMaterialUnitCost(
  quantity: number,
  recipeUnit: string,
  materialBaseUnit: string,
  costPerBaseUnit: number
): number {
  if (!Number.isFinite(quantity) || quantity <= 0) return 0;
  if (!Number.isFinite(costPerBaseUnit) || costPerBaseUnit <= 0) return 0;
  const baseQty = convertMaterialUnit(quantity, recipeUnit, materialBaseUnit);
  return baseQty * costPerBaseUnit;
}

/**
 * Computes HPP per 1 product unit/pack, gross profit, and gross margin (%) from recipe items
 * and raw material purchase prices.
 */
export function calculateProductRecipeHpp(
  items: RecipeCostItemInput[],
  sellingPrice: number
): {
  hppPerUnit: number;
  grossProfitPerUnit: number;
  grossMarginPercent: number;
  itemCosts: number[];
} {
  const itemCosts = items.map((item) =>
    calculateMaterialUnitCost(
      item.quantity,
      item.recipeUnit,
      item.materialBaseUnit,
      item.costPerBaseUnit
    )
  );
  const totalRawCost = itemCosts.reduce((sum, cost) => sum + cost, 0);
  const hppPerUnit = Math.round(totalRawCost);
  const safePrice = Number.isFinite(sellingPrice) ? Math.round(sellingPrice) : 0;
  const grossProfitPerUnit = safePrice - hppPerUnit;
  const grossMarginPercent =
    safePrice > 0 ? Number(((grossProfitPerUnit / safePrice) * 100).toFixed(1)) : 0;

  return {
    hppPerUnit,
    grossProfitPerUnit,
    grossMarginPercent,
    itemCosts,
  };
}
