/**
 * The runtime merge behind every `/full` view, shipped as the `full-merge.js`
 * leaf that each emitted `/full` module imports by reference (composing leaves,
 * per the leaf/view law — the same shape as `nutrient-keys.js`). emit.ts and
 * emit-l10n.ts transpile THIS type-checked source into that leaf, so the merge
 * logic lives in one checked place instead of as hand-written JS strings
 * duplicated across ~23k modules.
 *
 * It folds the `core` and `extra` leaves into the name-keyed `nutrients` map
 * and returns the merged food. Inputs are the emitted leaf data (plain JSON
 * objects at consumer runtime), so the parameter types are the structural
 * runtime shapes, not the strict generator/toolkit types.
 *
 * The four cases, all expressed through the options:
 *   - core, dev/loose:   mergeFull(core, extra)
 *   - core, published:   mergeFull(core, extra, { padKeys })
 *   - locale, labelled:  mergeFull(core, extra, { strings, localeNames, coreBySlug })
 *   - locale, pending:   mergeFull(core, extra, { strings })
 */

interface CoreLeaf {
  readonly nutrients: Record<string, number | null>;
  readonly [key: string]: unknown;
}

interface ExtraLeaf {
  readonly remaining_nutrients: readonly {
    readonly nutrientId: number;
    readonly name: string;
    readonly amount: number;
  }[];
  readonly [key: string]: unknown;
}

interface FullMergeOptions {
  /** Core package: the extra-name keyspace (already normalized), padded to `null`. */
  readonly padKeys?: readonly string[];
  /** Locale: nutrient id → localized name. Every localized name pads to `null`; extras key by it. */
  readonly localeNames?: Record<string, string>;
  /** Locale: core-nutrient slug → localized name, so core amounts also key by local name. */
  readonly coreBySlug?: Record<string, string>;
  /** Locale: the strings leaf (locale, name, aliases, errand, notes) spread into the result. */
  readonly strings?: Record<string, unknown>;
}

/** Fold the core and extra leaves into a name-keyed `/full` food; see the file header for the four call shapes. */
export function mergeFull(
  core: CoreLeaf,
  extra: ExtraLeaf,
  opts: FullMergeOptions = {},
): Record<string, unknown> {
  const nutrients: Record<string, number | null> = { ...core.nutrients };
  // Pad the declared keyspace to null first, so an absent nutrient reads `null`
  // (honest `number | null`), never `undefined`.
  if (opts.padKeys) for (const key of opts.padKeys) nutrients[key] = null;
  if (opts.localeNames) {
    for (const localized of Object.values(opts.localeNames)) nutrients[localized.toLowerCase()] = null;
  }
  // A localized core nutrient also reads by its local name (slug always resolves).
  if (opts.coreBySlug) {
    for (const [slug, localized] of Object.entries(opts.coreBySlug)) {
      nutrients[localized.toLowerCase()] = core.nutrients[slug] ?? null;
    }
  }
  // Extras key by their localized name when the locale has one, else the USDA name.
  for (const n of extra.remaining_nutrients) {
    const key = (opts.localeNames?.[n.nutrientId] ?? n.name).toLowerCase();
    nutrients[key] = n.amount;
  }
  return { ...core, ...extra, ...(opts.strings ?? {}), nutrients };
}
