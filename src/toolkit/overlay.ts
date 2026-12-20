import { readFile } from 'node:fs/promises';
import { parse } from 'yaml';
import { defineFood } from './define.js';
import { derive } from './derive.js';
import type { CoreNutrients, Food } from './food.js';

/** Options for {@link loadOverlay} / {@link loadOverlayFiles}. */
export interface OverlayOptions {
  /** Resolves a `source` ref (an /sr slug, by convention) to its Food. */
  readonly resolve: (ref: string) => Food | Promise<Food>;
}

const KNOWN_FIELDS = new Set([
  'source',
  'name',
  'aliases',
  'density_g_per_ml',
  'nutrients',
  'basis',
]);

/**
 * Load YAML overlay text into a map of entry-key → {@link Food}, applying the
 * same provenance gate as the API: an entry with a `source` goes through
 * {@link derive}, an entry without goes through {@link defineFood}. So a YAML
 * author who restates a number without a `basis` gets the same error a code
 * author would. Each entry's `name` defaults to its key.
 *
 * Pass several texts to stack overlays; they merge by key with later texts
 * winning, so a local file can override an upstream one. Unknown fields on an
 * entry are rejected rather than silently dropped, to catch typos.
 *
 * @param yamlTexts One overlay document, or several to stack (earliest first).
 * @param options `{ resolve }` — turns an entry's `source` ref into its Food.
 * @returns A map from entry key to the built Food.
 * @throws If the YAML isn't a map, an entry isn't a map, an entry has an
 *   unknown field, or a sourceless entry omits `basis`.
 *
 * @example
 * ```ts
 * import { loadOverlay } from '@illeatmyhat/pantry/overlay';
 *
 * const yaml = `
 * guanciale:
 *   source: pork-cured-salt-pork-raw
 *   aliases: [cured pork jowl]
 * lardo:
 *   nutrients: { calories: 902, fat: 100 }
 *   basis: cured pork back fat
 * `;
 *
 * const foods = await loadOverlay(yaml, {
 *   resolve: (slug) => import(`@illeatmyhat/pantry/sr/${slug}`).then((m) => m.default),
 * });
 * foods.get('guanciale')?.name; // → 'guanciale' (defaults to the key)
 * ```
 */
export async function loadOverlay(
  yamlTexts: string | readonly string[],
  options: OverlayOptions,
): Promise<Map<string, Food>> {
  const texts = typeof yamlTexts === 'string' ? [yamlTexts] : yamlTexts;
  const overlay = new Map<string, Food>();
  for (const text of texts) {
    const doc: unknown = parse(text);
    if (doc === null || doc === undefined) continue;
    if (typeof doc !== 'object' || Array.isArray(doc)) {
      throw new Error('Overlay YAML must be a map of entry-key → entry.');
    }
    for (const [key, raw] of Object.entries(doc)) {
      overlay.set(key, await buildEntry(key, raw, options));
    }
  }
  return overlay;
}

/**
 * Read overlay files from disk and load them via {@link loadOverlay}. Files are
 * read in `paths` order, so a later path overrides an earlier one per key.
 *
 * @param paths Overlay file paths, earliest (lowest priority) first.
 * @param options `{ resolve }` — see {@link loadOverlay}.
 * @returns A map from entry key to the built Food.
 */
export async function loadOverlayFiles(
  paths: readonly string[],
  options: OverlayOptions,
): Promise<Map<string, Food>> {
  const texts = await Promise.all(paths.map((p) => readFile(p, 'utf8')));
  return loadOverlay(texts, options);
}

interface OverlayEntry {
  readonly source?: string;
  readonly name?: string;
  readonly aliases?: readonly string[];
  readonly density_g_per_ml?: number;
  readonly nutrients?: Partial<CoreNutrients>;
  readonly basis?: string;
}

async function buildEntry(key: string, raw: unknown, options: OverlayOptions): Promise<Food> {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error(`Overlay entry "${key}" must be a map.`);
  }
  for (const field of Object.keys(raw)) {
    if (!KNOWN_FIELDS.has(field)) {
      throw new Error(`Overlay entry "${key}" has unknown field "${field}".`);
    }
  }
  const entry = raw as OverlayEntry;
  const name = entry.name ?? key;

  if (entry.source !== undefined) {
    const source = await options.resolve(entry.source);
    return derive(source, {
      name,
      ...(entry.aliases !== undefined ? { aliases: entry.aliases } : {}),
      ...(entry.density_g_per_ml !== undefined
        ? { density_g_per_ml: entry.density_g_per_ml }
        : {}),
      ...(entry.nutrients !== undefined ? { nutrients: entry.nutrients } : {}),
      ...(entry.basis !== undefined ? { basis: entry.basis } : {}),
    });
  }

  if (entry.basis === undefined) {
    throw new Error(`Overlay entry "${key}" has no source — basis is required.`);
  }
  return defineFood({
    name,
    ...(entry.aliases !== undefined ? { aliases: entry.aliases } : {}),
    nutrients: entry.nutrients ?? {},
    ...(entry.density_g_per_ml !== undefined
      ? { density_g_per_ml: entry.density_g_per_ml }
      : {}),
    basis: entry.basis,
  });
}
