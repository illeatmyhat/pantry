import { deriveDensity, type DerivedDensity } from './density.js';
import { buildCoreNutrients, CORE_NUTRIENT_SET, type CoreNutrients } from './core-nutrients.js';
import { assignSlugs } from './slug.js';
import type { CalorieConversionFactor, Dataset, NutrientRow, PortionRow } from './load.js';

/**
 * The leaf data model. `core` is the core-nutrient set + identity + derived
 * density; `extra` is every remaining nutrient row, portions, and conversion
 * factors. Views compose these by reference — never inline them.
 */

/** The core leaf: identity, the 14 core nutrients, and the derived density. */
export interface FoodCore {
  readonly fdc_id: number;
  readonly slug: string;
  readonly description: string;
  readonly category: string;
  readonly nutrients: CoreNutrients;
  readonly density: DerivedDensity | null;
}

/** The extra leaf: the long tail of nutrients, portions, and conversion factors a `/full` view adds. */
export interface FoodExtra {
  readonly fdc_id: number;
  readonly ndb_number: string;
  /** Named so a full view can be `{...core, ...extra}` without clobbering core.nutrients. */
  readonly remaining_nutrients: readonly NutrientRow[];
  readonly portions: readonly PortionRow[];
  readonly calorie_conversion_factor: CalorieConversionFactor | null;
  readonly protein_conversion_factor: number | null;
}

/** One food's two leaves, paired — what {@link assemble} produces per SR row. */
export interface GeneratedFood {
  readonly core: FoodCore;
  readonly extra: FoodExtra;
}

const CORE_NUTRIENT_IDS = new Set(CORE_NUTRIENT_SET.map((e) => e.nutrientId));

/** Turn a parsed {@link Dataset} into per-food leaves: assign slugs, split core from extra. */
export function assemble(dataset: Dataset): GeneratedFood[] {
  const slugs = assignSlugs(dataset.foods);
  return dataset.foods.map((food) => {
    const slug = slugs.get(food.fdcId);
    if (slug === undefined) throw new Error(`No slug assigned for fdc_id ${food.fdcId}`);
    return {
      core: {
        fdc_id: food.fdcId,
        slug,
        description: food.description,
        category: food.category,
        nutrients: buildCoreNutrients(food.nutrients),
        density: deriveDensity(food.portions),
      },
      extra: {
        fdc_id: food.fdcId,
        ndb_number: food.ndbNumber,
        remaining_nutrients: food.nutrients.filter((n) => !CORE_NUTRIENT_IDS.has(n.nutrientId)),
        portions: food.portions,
        calorie_conversion_factor: food.calorieConversionFactor,
        protein_conversion_factor: food.proteinConversionFactor,
      },
    };
  });
}
