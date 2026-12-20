import type { CoreNutrientKey, CoreNutrients, Density, Food, Provenance } from './food.js';

/**
 * The change a single {@link derive} call applies: a new name/aliases, a
 * restated density, core-nutrient overrides, and the `basis` that justifies
 * any restated number.
 *
 * Naming is curation and needs no basis; the moment the patch states data SR
 * didn't carry (`density_g_per_ml`, `nutrients`), `basis` becomes required.
 * The rule enforces *stated* provenance — that every number can say where it
 * came from — not any particular sourcing policy.
 */
export interface DerivePatch {
  readonly name?: string;
  readonly aliases?: readonly string[];
  readonly density_g_per_ml?: number;
  /** Core-nutrient overrides only — the long-tail `/full` extras aren't patchable (the core-nutrient set is the overlay surface). */
  readonly nutrients?: Partial<CoreNutrients>;
  readonly basis?: string;
}

/**
 * Build a new {@link Food} on top of an existing one — rename it, alias it,
 * proxy it, or restate its numbers — in a single act.
 *
 * USDA identity (`fdc_id`, `slug`, `description`, `category`) flows through to
 * the result so the lineage stays traceable. Curation and locale surfaces do
 * NOT inherit: the derived food starts with no name, aliases, locale, or
 * errand of the source's, because deriving guanciale from salt pork must not
 * silently adopt salt pork's name or another market's geography. The result's
 * `provenance` records the source ref, the field paths you overrode, and your
 * `basis`.
 *
 * Restating `density_g_per_ml` or any `nutrients` key requires `basis`; a
 * name-only change does not. Omitting `basis` while restating a number throws,
 * naming every field that lacked justification.
 *
 * @param source The food to build on — a generated `/sr` core, or another
 *   derived/defined food.
 * @param patch The curation and data changes to apply; see {@link DerivePatch}.
 * @returns A new `Food`; `source` is never mutated.
 * @throws If `patch` states a density or nutrient without a `basis`.
 *
 * @example
 * ```ts
 * import saltPork from '@illeatmyhat/pantry/sr/pork-cured-salt-pork-raw';
 * import { derive } from '@illeatmyhat/pantry';
 *
 * // Rename only — curation needs no basis:
 * const guanciale = derive(saltPork, { name: 'guanciale', aliases: ['cured pork jowl'] });
 * // guanciale.name === 'guanciale'
 * // guanciale.provenance.source.slug === 'pork-cured-salt-pork-raw'
 *
 * // State a number SR lacks — basis is mandatory:
 * const denser = derive(guanciale, { density_g_per_ml: 0.95, basis: 'weighed 1 cup rendered = 225 g' });
 * // denser.provenance.overrides === ['density_g_per_ml']
 *
 * derive(guanciale, { density_g_per_ml: 0.95 });
 * // throws: stating density_g_per_ml requires a basis
 * ```
 */
export function derive(source: Food, patch: DerivePatch): Food {
  const overrides: string[] = [];
  if (patch.density_g_per_ml !== undefined) overrides.push('density_g_per_ml');
  for (const key of Object.keys(patch.nutrients ?? {})) {
    overrides.push(`nutrients.${key}`);
  }
  if (overrides.length > 0 && patch.basis === undefined) {
    throw new Error(
      `derive: stating ${overrides.join(', ')} requires a basis — say where the numbers come from.`,
    );
  }

  const nutrients: CoreNutrients = { ...source.nutrients };
  for (const [key, value] of Object.entries(patch.nutrients ?? {})) {
    if (value !== undefined) nutrients[key as CoreNutrientKey] = value;
  }

  const density: Density | null =
    patch.density_g_per_ml !== undefined
      ? { density_g_per_ml: patch.density_g_per_ml }
      : source.density;

  const provenance: Provenance = {
    source:
      source.fdc_id === undefined && source.slug === undefined && source.description === undefined
        ? null
        : {
            ...(source.fdc_id !== undefined ? { fdc_id: source.fdc_id } : {}),
            ...(source.slug !== undefined ? { slug: source.slug } : {}),
            ...(source.description !== undefined ? { description: source.description } : {}),
          },
    overrides,
    basis: patch.basis ?? null,
  };

  return {
    // USDA identity is data and flows through; curation and locale surfaces
    // do NOT — a derived food must not inherit its source's name, aliases,
    // or another market's geography.
    ...(source.fdc_id !== undefined ? { fdc_id: source.fdc_id } : {}),
    ...(source.slug !== undefined ? { slug: source.slug } : {}),
    ...(source.description !== undefined ? { description: source.description } : {}),
    ...(source.category !== undefined ? { category: source.category } : {}),
    nutrients,
    density,
    ...(patch.name !== undefined ? { name: patch.name } : {}),
    ...(patch.aliases !== undefined ? { aliases: patch.aliases } : {}),
    provenance,
  };
}
