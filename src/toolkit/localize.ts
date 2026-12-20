import type { Errand, Food } from './food.js';

/**
 * One market's surface for a food: its local name + aliases, the errand
 * router (`{store, section}`), availability notes in that market's language,
 * and optional brand curation. Brands are cuisine-context judgment — a
 * consumer states them; pantry never generates them.
 */
export interface LocaleStrings {
  readonly locale: string;
  readonly name: string;
  readonly aliases?: readonly string[];
  /** `null` = non-retail in this market; flows through to Food.errand verbatim. */
  readonly errand?: Errand | null;
  readonly brands?: readonly string[];
  readonly notes?: readonly string[];
}

/**
 * Decorate a named food with a locale surface, returning a copy that carries
 * the locale's `name`, `aliases`, `errand`, `brands`, and `notes`.
 *
 * Localization targets the food you named, never its source: naming and
 * localizing are separate acts, so a guanciale derived from salt pork takes a
 * guanciale locale surface, not salt pork's. The input must therefore already
 * be named (via {@link derive}/{@link defineFood}) or carry a USDA
 * `description`; localizing a bare food throws.
 *
 * This is the authoring half. To render the resulting surface to display
 * strings, see {@link localizeErrand} and {@link localizeNutrients}.
 *
 * @param food A named or SR-described food to decorate.
 * @param strings The market's surface; see {@link LocaleStrings}.
 * @returns A new `Food` with the locale surface applied; `food` is unchanged.
 * @throws If `food` has neither a `name` nor a `description` to localize.
 *
 * @example
 * ```ts
 * import saltPork from '@illeatmyhat/pantry/sr/pork-cured-salt-pork-raw';
 * import { derive, localize } from '@illeatmyhat/pantry';
 *
 * const guanciale = derive(saltPork, { name: 'guanciale' });
 * const jp = localize(guanciale, {
 *   locale: 'ja-JP',
 *   name: 'グアンチャーレ',
 *   aliases: ['豚頬肉の塩漬け'],
 *   errand: { store: 'specialty', section: 'meat' },
 *   notes: ['輸入食材店かオンラインで'],
 * });
 * // jp.locale === 'ja-JP'; jp.name === 'グアンチャーレ'
 * ```
 */
export function localize(food: Food, strings: LocaleStrings): Food {
  if (food.name === undefined && food.description === undefined) {
    throw new Error('localize: localization decorates named foods — name (or derive) it first.');
  }
  return {
    ...food,
    locale: strings.locale,
    name: strings.name,
    ...(strings.aliases !== undefined ? { aliases: strings.aliases } : {}),
    ...(strings.errand !== undefined ? { errand: strings.errand } : {}),
    ...(strings.brands !== undefined ? { brands: strings.brands } : {}),
    ...(strings.notes !== undefined ? { notes: strings.notes } : {}),
  };
}
