import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { CORE_NUTRIENT_SET } from '../toolkit/food.js';
import type { NutrientIndex, NutrientRef } from '../toolkit/labels.js';
import type { NutrientDictEntry } from './nutrient-dictionary.js';

/**
 * Builds the shipped `nutrients` index — every nutrient reachable by name in
 * the user's language, by English name, or by INFOODS tagname. The keys are
 * lowercased (Latin) / as-is (CJK), so `nutrients['tryptophan']`,
 * `nutrients['トリプトファン']`, and `nutrients['trp_g']` all resolve to the
 * same ref. Lookup is case-sensitive: an object index can't be both
 * case-insensitive and autocomplete on its keys, and the autocompleting keys
 * are the point. en-US names key every locale (an English speaker can search a
 * Japanese package); the locale's own names are added on top.
 *
 * Names are already unique/qualified in the source data (`Energy` vs
 * `Calories`, `Vitamin A, RAE` vs `Vitamin A, IU`, the four folate forms), so
 * no bare ambiguous tokens are synthesized; the rare key that does collide
 * across two ids is dropped entirely (never silently mis-resolved) and
 * reported.
 */
const root = fileURLToPath(new URL('../../', import.meta.url));

/** id → INFOODS tagname, from the locale-independent committed registry. */
export function loadTagnames(): Map<number, string> {
  const doc = parse(readFileSync(`${root}l10n/nutrients/tagnames.yaml`, 'utf8')) as {
    tagnames?: Record<string, string>;
  };
  return new Map(Object.entries(doc.tagnames ?? {}).map(([k, v]) => [Number(k), v]));
}

const coreSlugById = new Map(CORE_NUTRIENT_SET.map((e) => [e.nutrientId, e.key]));
const normalizeKey = (key: string): string => key.trim().toLowerCase();

/**
 * Build a package's `nutrients` index from the dictionary, tagname registry,
 * and en-US (plus optional localized) names. Returns the index and the keys
 * dropped for being claimed by two ids.
 */
export function buildNutrientIndex(
  dict: readonly NutrientDictEntry[],
  tagnames: Map<number, string>,
  enNames: Record<string, string>,
  localizedNames: Record<string, string> = {},
): { index: NutrientIndex; dropped: string[] } {
  const index: Record<string, NutrientRef> = {};
  const owner = new Map<string, number>(); // key → id, or -1 once conflicted
  const dropped: string[] = [];

  const add = (rawKey: string, ref: NutrientRef): void => {
    const key = rawKey.trim();
    if (key === '') return;
    const existing = owner.get(key);
    if (existing === undefined) {
      owner.set(key, ref.id);
      index[key] = ref;
    } else if (existing !== ref.id && existing !== -1) {
      // A key that two ids both claim is dropped, not handed to either, so it
      // can never silently resolve to the wrong unit/isomer. This only ever
      // fires for the 5 shared INFOODS tagnames (VITD, F18D2/T, F18D3,
      // F18D1T) — never a display name, since those stay qualified in the
      // source. To instead make such a tagname resolve to a chosen member,
      // replace this drop with a total, documented tie-break (prefer the
      // core-nutrient id via coreSlugById.has(id), the SI/µg unit over IU, or
      // the higher `foods` coverage) and leave `index[key]` set. The cost of
      // resolving rather than dropping: whoever meant the OTHER member gets the
      // preferred one with no signal. Display-name keys disambiguate either way.
      delete index[key]; // ambiguous across two ids — drop, never mis-resolve
      owner.set(key, -1);
      dropped.push(`${key} (${existing} vs ${ref.id})`);
    }
  };

  for (const entry of dict) {
    const tagname = tagnames.get(entry.id) ?? '';
    const en = enNames[String(entry.id)];
    const local = localizedNames[String(entry.id)];
    const ref: NutrientRef = {
      id: entry.id,
      tagname,
      unit: entry.unit,
      name: local ?? en ?? entry.name,
    };
    if (en !== undefined) add(normalizeKey(en), ref);
    if (local !== undefined) add(normalizeKey(local), ref);
    if (tagname !== '') add(normalizeKey(tagname), ref);
    const slug = coreSlugById.get(entry.id);
    if (slug !== undefined) add(slug, ref);
  }

  return { index, dropped };
}
