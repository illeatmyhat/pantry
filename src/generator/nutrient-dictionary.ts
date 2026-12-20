import { CORE_NUTRIENT_SET } from '../toolkit/food.js';
import type { Dataset } from './load.js';

/**
 * The nutrient dictionary: every distinct SR Legacy nutrient, keyed by its
 * stable USDA id. This is the en-US localization source for nutrient NAMES —
 * generated mechanically from the vendored zip (never committed, same rule as
 * cores), exactly as a food's en-US name is its USDA description copied.
 *
 * A locale's nutrient label table (labels.nutrients, id → localized name) is
 * validated to cover exactly this id set: every nutrient a `/full` view can
 * surface has a name in every shipped locale, or the locale ships none yet
 * (missing means missing). The frozen dataset yields 149 distinct nutrients —
 * 14 core + 135 extra — pinned by the invariant suite.
 */
export interface NutrientDictEntry {
  readonly id: number;
  /** USDA nutrient.csv name (en-US, mechanical). Core-nutrient ids carry the FDA label instead — see canonicalNutrientNames. */
  readonly name: string;
  /** USDA unit token (G, MG, UG, IU, kJ, kcal …). Names localize; units are international and do not. */
  readonly unit: string;
  /** How many SR foods carry this nutrient — coverage, for review ordering. */
  readonly foods: number;
  /** True for the 14 core nutrients of the FDA Nutrition Facts label (core.nutrients). */
  readonly core: boolean;
}

const CORE_NUTRIENT_IDS = new Set(CORE_NUTRIENT_SET.map((e) => e.nutrientId));

/** Distinct nutrients across the dataset, ascending by id (the stable key). */
export function buildNutrientDictionary(dataset: Dataset): NutrientDictEntry[] {
  const seen = new Map<number, { name: string; unit: string; foods: number }>();
  for (const food of dataset.foods) {
    for (const n of food.nutrients) {
      const cur = seen.get(n.nutrientId);
      if (cur === undefined) seen.set(n.nutrientId, { name: n.name, unit: n.unit, foods: 1 });
      else cur.foods += 1;
    }
  }
  return [...seen.entries()]
    .map(([id, v]) => ({ id, name: v.name, unit: v.unit, foods: v.foods, core: CORE_NUTRIENT_IDS.has(id) }))
    .sort((a, b) => a.id - b.id);
}

/**
 * The canonical en-US nutrient names, id → name: the FDA Nutrition Facts
 * wording for the 14 core-nutrient ids ("Total Fat", not USDA's "Total lipid (fat)"),
 * the USDA name for the 135 extras. This is the en-US slice of
 * labels.nutrients; other locales translate these.
 */
export function canonicalNutrientNames(dataset: Dataset): Record<string, string> {
  const labelById = new Map(CORE_NUTRIENT_SET.map((e) => [e.nutrientId, e.label]));
  const out: Record<string, string> = {};
  for (const entry of buildNutrientDictionary(dataset)) {
    out[String(entry.id)] = labelById.get(entry.id) ?? entry.name;
  }
  return out;
}

/**
 * The names a CORE `/full` view keys nutrients by, beyond the 14 core-nutrient
 * slugs: the 135 extra USDA names. (The core nutrients stay keyed by slug only
 * — the core package carries no display-name keys.) The keyspace for the
 * generated `full.d.ts`; the renderer lowercases and dedupes.
 */
export function coreFullNutrientNames(dict: readonly NutrientDictEntry[]): string[] {
  return dict.filter((e) => !e.core).map((e) => e.name);
}

/**
 * The names a LOCALE `/full` view keys nutrients by, mirroring the emitted
 * inline merge exactly: each core nutrient by its localized name (only when
 * the locale has sourced it — `labels.coreBySlug` carries only those), each
 * extra by its localized name or the USDA fallback. For a complete locale this
 * is all 149 localized names; for a pending locale (no sourced names) it is the
 * 135 USDA extra names, identical to core.
 */
export function localeFullNutrientNames(
  dict: readonly NutrientDictEntry[],
  enNames: Record<string, string>,
  localized: Record<string, string>,
): string[] {
  const out: string[] = [];
  for (const e of dict) {
    const id = String(e.id);
    if (e.core) {
      if (localized[id] !== undefined) out.push(localized[id]);
    } else {
      out.push(localized[id] ?? enNames[id] ?? e.name);
    }
  }
  return out;
}
