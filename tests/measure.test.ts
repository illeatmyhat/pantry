import { describe, expect, it } from 'vitest';
import { measure } from '../src/toolkit/index.js';
import type { Food, CoreNutrients } from '../src/toolkit/index.js';

const NUTRIENTS = {
  calories: 48, fat: 0.39, saturated_fat: null, trans_fat: null, cholesterol: null,
  sodium: 1, carbohydrate: 11, fiber: 2, sugars: 9, protein: 1.4,
  vitamin_d: null, calcium: 13, iron: 0.39, potassium: 259,
} satisfies CoreNutrients;

// Apricots: portions but no density.
const apricots: Food = {
  nutrients: NUTRIENTS,
  density: null,
  portions: [
    { id: 1, amount: 1, unitName: 'undetermined', portionDescription: '', modifier: 'cup, halves', gramWeight: 155 },
    { id: 2, amount: 1, unitName: 'undetermined', portionDescription: '', modifier: 'apricot', gramWeight: 35 },
  ],
};

// A food with a density and no portions.
const oil: Food = { nutrients: NUTRIENTS, density: { density_g_per_ml: 0.92 } };

describe('measure', () => {
  it('converts canonical mass units directly, no food data needed', () => {
    const m = measure(apricots);
    expect(m.toGrams(1, 'oz')).toBeCloseTo(28.349523125);
    expect(m.toGrams(2, 'lb')).toBeCloseTo(907.18474);
    expect(m.toGrams(100, 'g')).toBe(100);
  });

  it('converts a food-specific portion label by lookup', () => {
    const m = measure(apricots);
    expect(m.toGrams(2, 'apricot')).toBe(70);
    expect(m.toGrams(1, 'cup, halves')).toBe(155);
  });

  it('returns null for a volume unit when density is null', () => {
    expect(measure(apricots).toGrams(1, 'cup')).toBeNull();
  });

  it('converts canonical volume units through density when present', () => {
    const m = measure(oil);
    expect(m.toGrams(1, 'cup')).toBeCloseTo(236.5882365 * 0.92);
    expect(m.toGrams(1, 'tbsp')).toBeCloseTo(14.78676478125 * 0.92);
  });

  it('returns null for a unit the food does not offer', () => {
    expect(measure(apricots).toGrams(1, 'banana')).toBeNull();
  });

  it('options() lists portion handles, and synthesizes volume units only with density', () => {
    const apricotOpts = measure(apricots).options();
    expect(apricotOpts).toContainEqual({ label: 'apricot', grams: 35 });
    expect(apricotOpts.some((o) => o.label === 'cup')).toBe(false); // no density → no synthesized volume

    const oilLabels = measure(oil).options().map((o) => o.label);
    expect(oilLabels).toContain('cup');
    expect(oilLabels).toContain('tbsp');
  });

  it('a real portion row wins over a synthesized volume unit of the same name', () => {
    const food: Food = {
      nutrients: NUTRIENTS,
      density: { density_g_per_ml: 0.5 },
      portions: [
        { id: 1, amount: 1, unitName: 'undetermined', portionDescription: '', modifier: 'cup', gramWeight: 200 },
      ],
    };
    const cup = measure(food).options().filter((o) => o.label === 'cup');
    expect(cup).toEqual([{ label: 'cup', grams: 200 }]); // the USDA row, not 236.59*0.5
  });

  it('treats a non-positive density as no density (no Infinity / 0-gram nonsense)', () => {
    const bad: Food = { nutrients: NUTRIENTS, density: { density_g_per_ml: 0 } };
    const m = measure(bad);
    expect(m.toGrams(1, 'cup')).toBeNull();   // not 0
    expect(m.toVolume(100, 'g')).toBeNull();  // not Infinity
    expect(m.options().some((o) => o.label === 'cup')).toBe(false); // no synthesized volume
    expect(m.toGrams(1, 'g')).toBe(1);        // mass still works
  });

  it('toVolume round-trips through density (default ml, or a target unit)', () => {
    const m = measure(oil);
    expect(m.toVolume(92, 'g')).toBeCloseTo(100); // 92 g / 0.92 = 100 ml
    expect(m.toVolume(236.5882365 * 0.92, 'g', 'cup')).toBeCloseTo(1);
    expect(measure(apricots).toVolume(35, 'apricot')).toBeNull(); // no density → no volume
  });
});
