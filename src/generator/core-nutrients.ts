/**
 * The US Nutrition Facts core-nutrient set ↔ SR nutrient-id mapping, verified
 * against the frozen distribution:
 *
 * - Sugars is nutrient 2000 ("Sugars, Total", nbr 269); the NLEA row (1063)
 *   never appears in SR Legacy.
 * - Vitamin D ships in mcg via nutrient 1114 (D2+D3); the IU row (1110)
 *   covers 4 fewer foods and IU is the legacy label unit.
 * - Energy is 1008 (kcal); 1062 is the kJ twin and is left to `extra`.
 *
 * Coverage is complete (7,793) only for calories/protein/fat/carbohydrate;
 * everything else is null where SR has no row. Amounts are per 100 g.
 */
import {
  CORE_NUTRIENT_KEYS,
  CORE_NUTRIENT_SET,
  type CoreNutrientDef,
  type CoreNutrientKey,
  type CoreNutrients,
} from '../toolkit/food.js';

// CORE_NUTRIENT_SET lives in the toolkit (the published Food contract) so the
// runtime resolver and the generator read one mapping; re-exported here for
// the generator's existing importers.
export {
  CORE_NUTRIENT_KEYS,
  CORE_NUTRIENT_SET,
  type CoreNutrientDef,
  type CoreNutrientKey,
  type CoreNutrients,
};

/** One SR nutrient reading: a nutrient id and its per-100 g amount. */
export interface NutrientAmount {
  readonly nutrientId: number;
  readonly amount: number;
}

/** Project SR nutrient readings onto the 14 core keys; a key with no SR row is `null`. */
export function buildCoreNutrients(rows: readonly NutrientAmount[]): CoreNutrients {
  const byId = new Map<number, number>();
  for (const row of rows) byId.set(row.nutrientId, row.amount);
  const result = {} as CoreNutrients;
  for (const entry of CORE_NUTRIENT_SET) {
    result[entry.key] = byId.get(entry.nutrientId) ?? null;
  }
  return result;
}
