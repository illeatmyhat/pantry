/**
 * The `Food` interface every layer speaks. Generated cores, derived foods,
 * defined foods, and localized foods are
 * all structurally this shape; layers differ only in which optional
 * surfaces are present.
 */

/** The core nutrients: the 14 keys of the US Nutrition Facts label — an externally defined subset, not our taste. */
export const CORE_NUTRIENT_KEYS = [
  'calories',
  'fat',
  'saturated_fat',
  'trans_fat',
  'cholesterol',
  'sodium',
  'carbohydrate',
  'fiber',
  'sugars',
  'protein',
  'vitamin_d',
  'calcium',
  'iron',
  'potassium',
] as const;

export type CoreNutrientKey = (typeof CORE_NUTRIENT_KEYS)[number];

/** Amounts per 100 g in label units (kcal / g / mg / mcg). `null` = SR has no row. */
export type CoreNutrients = Record<CoreNutrientKey, number | null>;

/**
 * A food's `nutrients` map. The 14 core-nutrient slugs are always present and
 * precisely typed; a `/full` view additionally keys the 135 extras by name,
 * so any nutrient reads as an amount. The exact, autocompleting key set per
 * view/locale is narrowed by each package's generated ambient `.d.ts`; this
 * loose shape is the general `Food` contract.
 */
export type NutrientAmounts = CoreNutrients & Record<string, number | null>;

/** One row of the core-nutrient mapping: a key, the SR id it reads, its unit, and FDA label. */
export interface CoreNutrientDef {
  readonly key: CoreNutrientKey;
  /** The SR Legacy nutrient id this core nutrient reads from. */
  readonly nutrientId: number;
  readonly unit: 'kcal' | 'g' | 'mg' | 'mcg';
  /** The FDA Nutrition Facts display name — the canonical en-US label for this key. */
  readonly label: string;
}

/**
 * The core-nutrient ↔ SR-nutrient-id ↔ unit ↔ FDA-label mapping. Single
 * source of truth: the generator's buildCoreNutrients reads it, and
 * localizeNutrients uses it to resolve a
 * core-nutrient key to its stable nutrient id. `label` is the FDA Nutrition
 * Facts wording ("Total Fat", not USDA's "Total lipid (fat)") — the canonical
 * en-US name other locales translate.
 */
export const CORE_NUTRIENT_SET: readonly CoreNutrientDef[] = [
  { key: 'calories', nutrientId: 1008, unit: 'kcal', label: 'Calories' },
  { key: 'fat', nutrientId: 1004, unit: 'g', label: 'Total Fat' },
  { key: 'saturated_fat', nutrientId: 1258, unit: 'g', label: 'Saturated Fat' },
  { key: 'trans_fat', nutrientId: 1257, unit: 'g', label: 'Trans Fat' },
  { key: 'cholesterol', nutrientId: 1253, unit: 'mg', label: 'Cholesterol' },
  { key: 'sodium', nutrientId: 1093, unit: 'mg', label: 'Sodium' },
  { key: 'carbohydrate', nutrientId: 1005, unit: 'g', label: 'Total Carbohydrate' },
  { key: 'fiber', nutrientId: 1079, unit: 'g', label: 'Dietary Fiber' },
  { key: 'sugars', nutrientId: 2000, unit: 'g', label: 'Total Sugars' },
  { key: 'protein', nutrientId: 1003, unit: 'g', label: 'Protein' },
  { key: 'vitamin_d', nutrientId: 1114, unit: 'mcg', label: 'Vitamin D' },
  { key: 'calcium', nutrientId: 1087, unit: 'mg', label: 'Calcium' },
  { key: 'iron', nutrientId: 1089, unit: 'mg', label: 'Iron' },
  { key: 'potassium', nutrientId: 1092, unit: 'mg', label: 'Potassium' },
];

/**
 * One row of the `extra` leaf — a nutrient outside the 14 core nutrients,
 * carried on `/full` views. Keyed by the stable SR nutrient id; `name`/`unit`
 * are the USDA values, `amount` is per 100 g.
 */
export interface ExtraNutrient {
  readonly nutrientId: number;
  readonly name: string;
  readonly unit: string;
  readonly amount: number;
  /**
   * USDA analytical sample count behind `amount` — `0` means the value was not
   * directly measured (calculated, imputed, or assumed). Always present.
   */
  readonly dataPoints: number;
  /**
   * How USDA obtained the value ('Analytical', 'Calculated', 'Assumed zero', …)
   * — the quality signal paired with {@link dataPoints}. `null` where SR states
   * no derivation (~28% of rows).
   */
  readonly derivation: string | null;
}

/**
 * A USDA household measure with its gram weight — `1 cup, sliced` → 165 g,
 * `1 apricot` → 35 g. Carried on `/full` views (from the extra leaf). This is
 * the richest measure→weight data SR offers, and it exists for many foods that
 * have no derived `density` — so it's the fallback for turning a recipe's
 * "1 cup" or "2 apricots" into grams when `density` is `null`.
 */
export interface Portion {
  readonly id: number;
  readonly amount: number;
  /** USDA measure unit (`cup`, `tbsp`, …), or `undetermined` when the row gives only a `modifier`. */
  readonly unitName: string;
  readonly portionDescription: string;
  /** Free-text qualifier — `cup, sliced`, `apricot`, `large`. */
  readonly modifier: string;
  readonly gramWeight: number;
}

/** USDA Atwater factors — kcal per gram of each macronutrient; any may be `null`. */
export interface CalorieConversionFactor {
  readonly protein: number | null;
  readonly fat: number | null;
  readonly carbohydrate: number | null;
}

/** The USDA portion row a mechanically derived {@link Density} was computed from. */
export interface DensityCitation {
  readonly portionId: number;
  readonly amount: number;
  readonly unitName: string;
  readonly gramWeight: number;
  readonly volumeMl: number;
}

/** A food's density in g/ml. A `citation` is present iff it was mechanically derived from USDA data. */
export interface Density {
  readonly density_g_per_ml: number;
  /**
   * Present iff mechanically derived from a USDA portion row — and its presence
   * IS the provenance signal: a density you state via `derive`/`defineFood`
   * carries none, so `citation === undefined` means author-asserted (see
   * `provenance.basis` for the why). Filter on it to keep only USDA-grounded densities.
   */
  readonly citation?: DensityCitation;
}

/**
 * The errand router: which shopping trip the food belongs to (primary
 * supermarket / specialty shop / order online) and the section —
 * the shelf walk within THAT store. Section vocabulary is per-locale.
 */
export interface Errand {
  readonly store: 'primary' | 'specialty' | 'online';
  readonly section: string;
}

/** Identity of the food a derived food came from — whichever SR identity fields the source carried. */
export interface ProvenanceSource {
  readonly fdc_id?: number;
  readonly slug?: string;
  readonly description?: string;
}

/** Where a food's stated data comes from: its source (if any), the fields the author set, and the basis behind them. */
export interface Provenance {
  /** The food this one was derived from; null for standalone definitions. */
  readonly source: ProvenanceSource | null;
  /** Field paths the author overrode or stated, e.g. 'nutrients.sodium'. */
  readonly overrides: readonly string[];
  readonly basis: string | null;
}

/**
 * A single food, in any layer. Generated SR cores, derived foods, defined
 * foods, and localized foods are all this shape; they differ only in which
 * optional surfaces (identity, `/full` nutrition, locale) are present.
 */
export interface Food {
  readonly nutrients: NutrientAmounts;
  /**
   * Mechanically derived from a USDA volume portion. `null` for ~70% of foods
   * (2,344 of 7,793 have a usable row) — SR has nothing to derive from, not a
   * zero. Need one anyway? State it via `derive`/`defineFood` with a `basis`.
   */
  readonly density: Density | null;
  /** USDA identity — data, present on everything rooted in SR. */
  readonly fdc_id?: number;
  readonly slug?: string;
  readonly description?: string;
  readonly category?: string;
  /** Curation — an overlay act, never invented by pantry. */
  readonly name?: string;
  readonly aliases?: readonly string[];
  /** The long tail of SR nutrients — present on `/full` views (core + extra). */
  readonly remaining_nutrients?: readonly ExtraNutrient[];
  /**
   * USDA household measures with gram weights — present on `/full` views.
   * Measure→weight for recipe conversions, available for many foods that have
   * no derived `density`; see {@link Portion}.
   */
  readonly portions?: readonly Portion[];
  /** USDA Atwater calorie factors — present on `/full` views. */
  readonly calorie_conversion_factor?: CalorieConversionFactor | null;
  /** USDA nitrogen→protein factor — present on `/full` views. */
  readonly protein_conversion_factor?: number | null;
  /** USDA legacy NDB number (identity) — present on `/full` views. */
  readonly ndb_number?: string;
  /** Locale surface — present on localized foods only. */
  readonly locale?: string;
  /** `null` = non-retail (no store sells it — fast food, subsistence); absent = no errand stated. */
  readonly errand?: Errand | null;
  /** Brand recommendations are consumer curation (cuisine context), never generated. */
  readonly brands?: readonly string[];
  readonly notes?: readonly string[];
  readonly provenance?: Provenance;
}
