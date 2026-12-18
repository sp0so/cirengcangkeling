import { describe, expect, it } from 'vitest';
import {
  calculateMaterialUnitCost,
  calculateProductRecipeHpp,
  calculateRecipeMaterialRequirement,
  convertMaterialUnit,
  getCompatibleRecipeUnits,
  isPercentageCompatibleUnit,
} from '../calculations';

describe('Unit conversion and percentage recipe calculations', () => {
  it('converts gram to kg and ml to liter accurately', () => {
    expect(convertMaterialUnit(250, 'gram', 'kg')).toBe(0.25);
    expect(convertMaterialUnit(5, 'gram', 'kg')).toBe(0.005);
    expect(convertMaterialUnit(1.5, 'kg', 'gram')).toBe(1500);
    expect(convertMaterialUnit(1500, 'ml', 'liter')).toBe(1.5);
    expect(convertMaterialUnit(2, 'liter', 'ml')).toBe(2000);
    expect(convertMaterialUnit(10, 'pcs', 'pcs')).toBe(10);
  });

  it('returns compatible recipe units for warehouse base units', () => {
    expect(getCompatibleRecipeUnits('kg')).toEqual(['gram', 'kg']);
    expect(getCompatibleRecipeUnits('liter')).toEqual(['ml', 'liter']);
    expect(getCompatibleRecipeUnits('pcs')).toEqual(['pcs']);
    expect(isPercentageCompatibleUnit('kg')).toBe(true);
    expect(isPercentageCompatibleUnit('liter')).toBe(true);
    expect(isPercentageCompatibleUnit('pcs')).toBe(false);
  });

  it('calculates restock requirements from percentage pattern and converts to kg', () => {
    // 40 packs * 250g * 60% = 6000 gram = 6 kg
    const tapioka = calculateRecipeMaterialRequirement({
      packCount: 40,
      standardWeightPerPack: 250,
      percentage: 60,
      quantityPerPack: 150,
      recipeUnit: 'gram',
      materialBaseUnit: 'kg',
    });
    expect(tapioka.recipeQuantity).toBe(6000);
    expect(tapioka.recipeUnit).toBe('gram');
    expect(tapioka.baseQuantity).toBe(6);
    expect(tapioka.baseUnit).toBe('kg');

    // 40 packs * 250g * 5% = 500 gram = 0.5 kg
    const bumbu = calculateRecipeMaterialRequirement({
      packCount: 40,
      standardWeightPerPack: 250,
      percentage: 5,
      quantityPerPack: 12.5,
      recipeUnit: 'gram',
      materialBaseUnit: 'kg',
    });
    expect(bumbu.recipeQuantity).toBe(500);
    expect(bumbu.baseQuantity).toBe(0.5);
  });

  it('calculates fixed non-percentage items like packaging pcs per pack', () => {
    const packaging = calculateRecipeMaterialRequirement({
      packCount: 40,
      standardWeightPerPack: 250,
      percentage: null,
      quantityPerPack: 1,
      recipeUnit: 'pcs',
      materialBaseUnit: 'pcs',
    });
    expect(packaging.recipeQuantity).toBe(40);
    expect(packaging.baseQuantity).toBe(40);
    expect(packaging.baseUnit).toBe('pcs');
  });

  it('computes HPP per 1 product and gross profit margin from gram/kg purchase prices', () => {
    // 150g tapioka @ Rp 15.000/kg = Rp 2.250
    expect(calculateMaterialUnitCost(150, 'gram', 'kg', 15000)).toBe(2250);

    const hpp = calculateProductRecipeHpp(
      [
        { quantity: 150, recipeUnit: 'gram', materialBaseUnit: 'kg', costPerBaseUnit: 15000 },
        { quantity: 50, recipeUnit: 'gram', materialBaseUnit: 'kg', costPerBaseUnit: 12000 },
        { quantity: 1, recipeUnit: 'pcs', materialBaseUnit: 'pcs', costPerBaseUnit: 500 },
      ],
      15000
    );

    // 2250 + 600 + 500 = 3350
    expect(hpp.hppPerUnit).toBe(3350);
    expect(hpp.grossProfitPerUnit).toBe(11650);
    expect(hpp.grossMarginPercent).toBe(77.7);
  });
});
