/**
 * Offline search over the generated manifest — the in-package analogue of
 * recipes' `fetch-usda.mjs --search`, without the network.
 */
export interface ManifestEntry {
  readonly slug: string;
  readonly fdc_id: number;
  readonly description: string;
  readonly category: string;
}

/**
 * One row of a locale package's index (`./search` → its `index.js`): the
 * localized searchable text + the slug to import. Distinct from
 * {@link ManifestEntry} — this carries the locale `name` + `aliases` (what you
 * match against), not the English `description`/`category`. Use it to search,
 * or to enumerate the locale's coverage for bulk work; bring your own matcher,
 * pantry ships the index, not a ranking engine.
 */
export interface IndexEntry {
  readonly slug: string;
  readonly fdc_id?: number;
  readonly name: string;
  readonly aliases: readonly string[];
}

/** Options for {@link searchFoods}. */
export interface SearchOptions {
  /** Max rows to return. Defaults to 25. */
  readonly limit?: number;
}

/**
 * Find SR foods in the generated manifest by substring. Every whitespace token
 * in `query` must appear (case-insensitively) somewhere in a food's
 * `description` or `slug` — an AND match, not a ranked relevance score. Hits
 * are ordered by description length so the plainest food wins ("Salt, table"
 * ahead of a 130-character branded entry), tie-broken by slug.
 *
 * @param manifest The manifest array (`@illeatmyhat/pantry/manifest.json`).
 * @param query Space-separated terms; all must match. Empty ⇒ no results.
 * @param options `{ limit }` — caps the result count (default 25).
 * @returns Matching {@link ManifestEntry} rows; each `slug` is an import path.
 *
 * @example
 * ```ts
 * import manifest from '@illeatmyhat/pantry/manifest.json' with { type: 'json' };
 * import { searchFoods } from '@illeatmyhat/pantry';
 *
 * const hits = searchFoods(manifest, 'salt table', { limit: 3 });
 * // hits[0].slug === 'salt-table'  ('Salt, table' — shortest description wins)
 *
 * // The slug is the import specifier:
 * const salt = await import(`@illeatmyhat/pantry/sr/${hits[0].slug}`);
 * ```
 */
export function searchFoods(
  manifest: readonly ManifestEntry[],
  query: string,
  options: SearchOptions = {},
): ManifestEntry[] {
  const tokens = query.toLowerCase().split(/\s+/).filter((t) => t !== '');
  if (tokens.length === 0) return [];
  const hits = manifest.filter((entry) => {
    const haystack = `${entry.description} ${entry.slug}`.toLowerCase();
    return tokens.every((t) => haystack.includes(t));
  });
  // Tighter descriptions rank first: "Salt, table" beats a 130-char recipe food.
  hits.sort(
    (a, b) => a.description.length - b.description.length || a.slug.localeCompare(b.slug),
  );
  return hits.slice(0, options.limit ?? 25);
}
