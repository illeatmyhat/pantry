import type { Food } from './food.js';

/**
 * measure(food) — turn a food's measures into grams (and back to volume).
 *
 * SR's only universal axis is mass: every nutrient amount is per 100 g. Two
 * kinds of unit bridge onto it:
 *
 * - **Canonical units** — a small fixed set of mass (`g`/`oz`/`lb`) and volume
 *   (`ml`/`tsp`/`cup`/…) terms. They are the same for every food, so they are
 *   a literal type and **autocomplete**. Volume needs the food's `density`
 *   (`null` ⇒ those conversions return `null`); mass is direct.
 * - **Food-specific handles** — the USDA portion rows (`apricot`, `cup, sliced`,
 *   `medium (7" to 7-7/8" long)`). There are ~1,867 of these across the
 *   dataset, mostly food-local, so they are NOT typed — you read them from
 *   {@link Measure.options} at runtime (a UI picker, a loop) and pass a label
 *   back. The "one whole banana" choice, where the data is ambiguous, stays the
 *   consumer's to assert; pantry only reports the handles SR actually carries.
 */

/** Canonical mass units → grams. */
const MASS_G = { g: 1, oz: 28.349523125, lb: 453.59237 } as const;

/** Canonical volume units → millilitres (US customary — the exact values the density rule uses). */
const VOLUME_ML = {
  ml: 1,
  l: 1000,
  tsp: 4.92892159375,
  tbsp: 14.78676478125,
  'fl oz': 29.5735295625,
  cup: 236.5882365,
  pint: 473.176473,
  quart: 946.352946,
  gallon: 3785.411784,
} as const;

export type MassUnit = keyof typeof MASS_G;
export type VolumeUnit = keyof typeof VOLUME_ML;
/** The canonical, autocompleting units — mass and volume. Food-specific portion labels are not in this set. */
export type MeasureUnit = MassUnit | VolumeUnit;

/** One row of a food's measure menu: a usable handle and its weight in grams. */
export interface MeasureOption {
  readonly label: string;
  readonly grams: number;
}

/** A food's measure calculator, returned by {@link measure}. */
export interface Measure {
  /**
   * This food's measure menu: every USDA portion handle (`apricot`→35,
   * `cup, sliced`→165), plus canonical volume units synthesized from `density`
   * when SR has one. Empty when the food has neither portions nor a density —
   * honestly "only raw grams." Read it to build a unit picker; the labels are
   * exactly what {@link toGrams}/{@link toVolume} accept.
   */
  options(): MeasureOption[];
  /**
   * Convert `amount` of `unit` to grams. `unit` is a canonical {@link MeasureUnit}
   * (autocompletes) or a food-specific label from {@link options}. Returns `null`
   * when the unit is unknown to this food, or is a volume unit and `density` is
   * `null`.
   */
  toGrams(amount: number, unit: MeasureUnit | (string & {})): number | null;
  /**
   * Convert `amount` of `unit` to a volume (default millilitres), via grams and
   * `density`. Returns `null` when {@link toGrams} can't resolve the unit or the
   * food has no `density` to turn grams into volume.
   */
  toVolume(amount: number, unit: MeasureUnit | (string & {}), into?: VolumeUnit): number | null;
}

/**
 * Build a {@link Measure} for a food — convert its measures to grams and back
 * to volume. See the unit model in this file's overview.
 *
 * @param food Any food; `/full` views carry the richest measure data (portions
 *   and, where derivable, a density).
 * @returns A {@link Measure} bound to this food — call `options()`,
 *   `toGrams()`, `toVolume()`.
 *
 * @example Volume needs a density; mass never does:
 * ```ts
 * import oil from '@illeatmyhat/pantry/sr/oil-olive-salad-or-cooking/full';
 * import { measure } from '@illeatmyhat/pantry';
 *
 * const m = measure(oil); // olive oil density ≈ 0.913 g/ml
 * m.toGrams(1, 'cup');    // → 216.0  (canonical unit, autocompletes)
 * m.toGrams(2, 'tbsp');   // → 27.0
 * m.toVolume(216, 'g', 'cup'); // → 1.0  (grams back to volume)
 * ```
 *
 * @example A food-specific handle from `options()`; volume is `null` with no density:
 * ```ts
 * import banana from '@illeatmyhat/pantry/sr/bananas-raw/full';
 * import { measure } from '@illeatmyhat/pantry';
 *
 * const m = measure(banana); // bananas have portions but no density
 * m.options();             // [{ label: 'cup, mashed', grams: 225 }, { label: 'cup, sliced', grams: 150 }, …]
 * m.toGrams(1, 'cup, sliced'); // → 150   (exact label from options())
 * m.toGrams(1, 'cup');     // → null  (canonical volume, but density is null)
 * ```
 */
export function measure(food: Food): Measure {
  // A non-positive density is meaningless (and would divide to Infinity in
  // toVolume / yield 0 g in toGrams); treat it as "no density", same as null.
  const rawDensity = food.density?.density_g_per_ml ?? null;
  const density = rawDensity !== null && rawDensity > 0 ? rawDensity : null;

  // Food-specific handles: portion modifier → grams per single unit.
  const gramsByHandle = new Map<string, number>();
  for (const p of food.portions ?? []) {
    const label = p.modifier.trim();
    if (label === '' || !(p.amount > 0) || !(p.gramWeight > 0)) continue;
    if (!gramsByHandle.has(label)) gramsByHandle.set(label, p.gramWeight / p.amount);
  }

  const gramsOf = (amount: number, unit: string): number | null => {
    const trimmedUnit = unit.trim();
    const canonicalMass = (MASS_G as Record<string, number>)[trimmedUnit.toLowerCase()];
    if (canonicalMass !== undefined) return amount * canonicalMass;
    const canonicalVolMl = (VOLUME_ML as Record<string, number>)[trimmedUnit.toLowerCase()];
    if (canonicalVolMl !== undefined) return density === null ? null : amount * canonicalVolMl * density;
    // Portion handles are keyed by trimmed modifier (case-sensitive — use the
    // exact label from options(), consistent with the nutrient-key contract).
    const handle = gramsByHandle.get(trimmedUnit);
    return handle === undefined ? null : amount * handle;
  };

  return {
    options(): MeasureOption[] {
      const rows: MeasureOption[] = [];
      for (const [label, grams] of gramsByHandle) rows.push({ label, grams });
      if (density !== null) {
        for (const unit of Object.keys(VOLUME_ML)) {
          if (gramsByHandle.has(unit)) continue; // a real portion row wins over a synthesized one
          rows.push({ label: unit, grams: VOLUME_ML[unit as VolumeUnit] * density });
        }
      }
      return rows;
    },
    toGrams: gramsOf,
    toVolume(amount, unit, into: VolumeUnit = 'ml'): number | null {
      const grams = gramsOf(amount, unit);
      if (grams === null || density === null) return null;
      return grams / density / VOLUME_ML[into];
    },
  };
}
