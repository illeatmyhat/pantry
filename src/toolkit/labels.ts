import { CORE_NUTRIENT_SET, type Food } from './food.js';

/**
 * Localization has two sides.
 *
 * AUTHORING a locale surface — putting local names, an errand, and notes onto a
 * food: either decorate a food you named with {@link localize}, or import a
 * pre-localized SR food from a shipped `@illeatmyhat/pantry-l10n-<locale>`
 * package.
 *
 * RENDERING that surface to display strings — this file: {@link localizeErrand}
 * and {@link localizeNutrients} turn a food's errand slugs and nutrient ids
 * into the locale's language, using the label tables a locale package ships at
 * its `./labels` export.
 */

/**
 * The errand slug → local-language label tables. `sections` maps an errand
 * section slug (per-locale, e.g. 'meat') to its signage label (精肉); `stores`
 * maps the three `Errand.store` enum values to their local labels (スーパー /
 * 専門店 / 通販). Built from the frozen vocabulary (l10n/vocabulary/<tag>.yaml).
 */
export interface ErrandLabels {
  readonly sections: Record<string, string>;
  readonly stores: Record<string, string>;
}

/**
 * The nutrient id → local-language name table. Keyed by the stable USDA
 * nutrient id (as a string), covering all 149 SR nutrients — the 14 core
 * nutrients and the 135 extras a `/full` view surfaces. en-US names are the
 * FDA Nutrition Facts wording + USDA names (generated); other locales
 * translate them from their national food-composition standard.
 */
export interface NutrientLabels {
  readonly nutrients: Record<string, string>;
}

/**
 * The core-nutrient slug → local-language name table
 * (`{ protein: 'たんぱく質', … }`, the 14 keys present in a complete locale).
 * Redundant with the id-keyed `nutrients` map but keyed by the stable
 * core-nutrient slug, so the generated `/full` view can add a localized
 * core-nutrient key (`nutrients['たんぱく質']`) by walking `core.nutrients`
 * without importing the toolkit's CORE_NUTRIENT_SET. Empty for a locale whose
 * nutrient names are not yet sourced.
 */
export interface CoreNutrientLabels {
  readonly coreBySlug: Record<string, string>;
}

/**
 * Everything a locale package's `./labels` export ships — the errand labels,
 * the nutrient dictionary, and the core-nutrient slug table in one object
 * (labels.js):
 *
 *   import labels from '@illeatmyhat/pantry-l10n-ja-jp/labels';
 *   // labels = { sections, stores, nutrients, coreBySlug }
 *
 * The resolvers take only the slice they need, so this whole object satisfies
 * `localizeErrand` (ErrandLabels) and `localizeNutrients` (NutrientLabels) alike.
 */
export interface LocaleLabels extends ErrandLabels, NutrientLabels, CoreNutrientLabels {}

/** A food's errand resolved to display strings in the locale's language. */
export interface LocalizedErrand {
  readonly store: string;
  readonly section: string;
}

/**
 * One nutrient's identity, the value side of a `nutrients` index entry.
 * `name` is the locale's display name (en-US for the core index); `tagname`
 * is the INFOODS component identifier; `unit` is the USDA unit token.
 */
export interface NutrientRef {
  readonly id: number;
  readonly tagname: string;
  readonly unit: string;
  readonly name: string;
}

/**
 * The shipped `./nutrients` index: every nutrient reachable by name in the
 * user's language, by English name, or by INFOODS tagname — keys lowercased
 * (Latin) / as-is (CJK), so `nutrients['tryptophan']`, `nutrients['トリプト
 * ファン']`, and `nutrients['trp_g']` all resolve. Case-sensitive by design
 * (an object index can't be both case-insensitive and autocomplete on keys);
 * the shipped `.d.ts` makes the keys autocomplete.
 */
export type NutrientIndex = Record<string, NutrientRef>;

/**
 * Resolve a food's errand to local-language display labels using a locale's
 * shipped label table — `{store, section}` slugs → スーパー / 精肉 in one call.
 *
 * Returns `null` when there is no retail errand to render: `errand: null`
 * (non-retail — fast food, subsistence) and an absent errand both collapse
 * to nothing on the shelf. A consumer that needs to tell those apart reads
 * `food.errand` directly (`null` vs `undefined`); this helper is for
 * rendering. A coined section slug with no vocabulary label (a stray) falls
 * back to the slug itself, so rendering never produces an empty cell.
 *
 * @param food The food whose `errand` to render.
 * @param labels A locale's label table (the shipped `./labels` object, or any
 *   `{ sections, stores }`); see {@link ErrandLabels}.
 * @returns `{ store, section }` in the locale's language, or `null` when the
 *   food has no retail errand.
 *
 * @example The same guanciale authored in {@link localize}, now rendered:
 * ```ts
 * import saltPork from '@illeatmyhat/pantry/sr/pork-cured-salt-pork-raw';
 * import labels from '@illeatmyhat/pantry-l10n-ja-jp/labels';
 * import { derive, localize, localizeErrand } from '@illeatmyhat/pantry';
 *
 * const guanciale = localize(derive(saltPork, { name: 'guanciale' }), {
 *   locale: 'ja-JP',
 *   name: 'グアンチャーレ',
 *   errand: { store: 'specialty', section: 'meat' },
 * });
 *
 * localizeErrand(guanciale, labels);
 * // → { store: '専門店', section: '精肉' }  (the slugs set in localize, rendered)
 * // → null when food.errand is null (non-retail) or absent
 * ```
 */
export function localizeErrand(food: Food, labels: ErrandLabels): LocalizedErrand | null {
  const { errand } = food;
  if (errand === undefined || errand === null) return null;
  return {
    store: labels.stores[errand.store] ?? errand.store,
    section: labels.sections[errand.section] ?? errand.section,
  };
}

/** One resolved nutrient row: its localized name, amount per 100 g, and unit. */
export interface LocalizedNutrient {
  readonly id: number;
  readonly name: string;
  readonly amount: number | null;
  readonly unit: string;
}

/**
 * Resolve a food's nutrients to local-language display rows. Always returns
 * the 14 core nutrients (in label order; `amount` null where SR has no row);
 * appends the 135 extras when the food is a `/full` view that carries
 * `remaining_nutrients`. Names come from the locale's nutrient table keyed by
 * stable USDA id.
 *
 * A nutrient with no entry in the table falls back to its canonical English
 * name (FDA Nutrition Facts wording for a core nutrient, USDA name for an
 * extra) so a render never produces a blank cell — the same slug-fallback spirit as
 * localizeErrand. Shipped locale tables are complete (the build tripwire
 * enforces full id coverage), so the fallback only fires for a locale whose
 * nutrient names are not yet sourced.
 *
 * @param food The food whose nutrients to render; a `/full` view adds its
 *   extras, a core food yields only the 14.
 * @param labels A locale's nutrient table (the shipped `./labels` object, or
 *   any `{ nutrients }` keyed by USDA id); see {@link NutrientLabels}.
 * @returns Display rows in label order — 14 core rows, then any extras.
 *
 * @example
 * ```ts
 * import banana from '@illeatmyhat/pantry/sr/bananas-raw/full';
 * import labels from '@illeatmyhat/pantry-l10n-ja-jp/labels';
 * import { localizeNutrients } from '@illeatmyhat/pantry';
 *
 * const rows = localizeNutrients(banana, labels);
 * // rows[0] → { id: 1008, name: 'エネルギー（kcal）', amount: 89, unit: 'kcal' }
 * // 14 core rows first (amount null where SR has no value),
 * // then this food's own extras (94 for banana) because it's a /full view.
 * ```
 */
export function localizeNutrients(food: Food, labels: NutrientLabels): LocalizedNutrient[] {
  const rows: LocalizedNutrient[] = [];
  for (const entry of CORE_NUTRIENT_SET) {
    rows.push({
      id: entry.nutrientId,
      name: labels.nutrients[String(entry.nutrientId)] ?? entry.label,
      amount: food.nutrients[entry.key],
      unit: entry.unit,
    });
  }
  for (const row of food.remaining_nutrients ?? []) {
    rows.push({
      id: row.nutrientId,
      name: labels.nutrients[String(row.nutrientId)] ?? row.name,
      amount: row.amount,
      unit: row.unit,
    });
  }
  return rows;
}
