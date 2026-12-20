import { CORE_NUTRIENT_KEYS, type CoreNutrients, type Density, type Food } from './food.js';

/**
 * The full statement of a standalone food SR doesn't carry — a name, its
 * core nutrients, an optional density, and the `basis` behind the numbers.
 *
 * Unlike a {@link DerivePatch}, there is no source to inherit from: every
 * number here is the author's own claim, so `basis` is required outright
 * rather than only when a number is stated.
 */
export interface FoodDefinition {
  readonly name: string;
  readonly aliases?: readonly string[];
  readonly nutrients: Partial<CoreNutrients>;
  readonly density_g_per_ml?: number;
  readonly basis: string;
}

/**
 * Create a {@link Food} from scratch — a food SR has no row for at all.
 *
 * The result has no USDA identity (`provenance.source` is `null`) because it
 * descends from nothing. All 14 core-nutrient keys are present on the result:
 * any you omit are set to `null` (genuinely "not stated"), and only the keys
 * you supplied are listed in `provenance.overrides`. A `basis` is always
 * required — a standalone food has to say where its numbers come from.
 *
 * @param definition The food's name, nutrients, optional density, and basis;
 *   see {@link FoodDefinition}.
 * @returns A new standalone `Food` with `provenance.source === null`.
 * @throws If `basis` is missing or blank.
 *
 * @example
 * ```ts
 * import { defineFood } from '@illeatmyhat/pantry';
 *
 * const lardo = defineFood({
 *   name: 'lardo di Colonnata',
 *   nutrients: { calories: 902, fat: 100, protein: 0 },
 *   density_g_per_ml: 0.92,
 *   basis: 'cured pork back fat; macros per USDA pork fat, density weighed',
 * });
 * // lardo.nutrients.sodium === null  (omitted keys default to null)
 * // lardo.provenance.source === null
 * // lardo.provenance.overrides === ['density_g_per_ml', 'nutrients.calories', …]
 *
 * defineFood({ name: 'x', nutrients: {}, basis: '' });
 * // throws: a standalone food states everything — basis is required
 * ```
 */
export function defineFood(definition: FoodDefinition): Food {
  if (typeof definition.basis !== 'string' || definition.basis.trim() === '') {
    throw new Error('defineFood: a standalone food states everything — basis is required.');
  }

  const nutrients = {} as CoreNutrients;
  const overrides: string[] = [];
  for (const key of CORE_NUTRIENT_KEYS) {
    const value = definition.nutrients[key];
    nutrients[key] = value ?? null;
    if (value !== undefined) overrides.push(`nutrients.${key}`);
  }

  const density: Density | null =
    definition.density_g_per_ml !== undefined
      ? { density_g_per_ml: definition.density_g_per_ml }
      : null;
  if (density !== null) overrides.unshift('density_g_per_ml');

  return {
    name: definition.name,
    ...(definition.aliases !== undefined ? { aliases: definition.aliases } : {}),
    nutrients,
    density,
    provenance: { source: null, overrides, basis: definition.basis },
  };
}
