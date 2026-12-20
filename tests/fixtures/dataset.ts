import { assemble } from '../../src/generator/assemble.js';
import { loadDataset } from '../../src/generator/load.js';
import type { GeneratedFood } from '../../src/generator/assemble.js';
import type { Dataset } from '../../src/generator/load.js';

/**
 * Shared access to the real vendored dataset, for the test tier that must run
 * against true data — the full-dataset invariants and the doc-example value
 * locks. Parsing the zip costs ~0.8s, so it is memoized per worker; call freely.
 *
 * Logic tests that only need a shape or two should build inline fixtures
 * instead of pulling the whole dataset — that is the fast tier, decoupled from
 * the zip. Treat everything returned here as READ-ONLY: it is shared across
 * callers in the same worker.
 */
let datasetCache: Dataset | undefined;
let foodsCache: GeneratedFood[] | undefined;

/** The raw parsed distribution (nutrient rows, portions, factors). */
export function dataset(): Dataset {
  datasetCache ??= loadDataset();
  return datasetCache;
}

/** Every food assembled into core + extra leaves. */
export function allFoods(): GeneratedFood[] {
  foodsCache ??= assemble(dataset());
  return foodsCache;
}

/** One assembled food by slug; throws if the slug is absent. */
export function food(slug: string): GeneratedFood {
  const match = allFoods().find((f) => f.core.slug === slug);
  if (match === undefined) throw new Error(`fixture: no food with slug "${slug}"`);
  return match;
}
