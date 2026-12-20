import { createHash } from 'node:crypto';
import { readFileSync, rmSync } from 'node:fs';
import { assemble } from '../src/generator/assemble.js';
import { emit } from '../src/generator/emit.js';
import { emitL10n } from '../src/generator/emit-l10n.js';
import { loadDataset } from '../src/generator/load.js';
import {
  buildNutrientDictionary,
  canonicalNutrientNames,
  coreFullNutrientNames,
  localeFullNutrientNames,
} from '../src/generator/nutrient-dictionary.js';
import { buildNutrientIndex, loadTagnames } from '../src/generator/nutrient-index.js';
import { BASELINE_DIR, readBaseline } from './translate/baseline.js';
import { applyGroundTruth, loadGroundTruth } from './translate/ground-truth.js';
import { root } from './translate/lib.js';
import { LOCALES } from './translate/locales.js';
import { loadAllErrandLabels, loadLocaleNutrientNames } from './translate/vocabulary.js';

/**
 * The dev/reference build: emits a SMALL, ALIGNED slice loose into generated/
 * so developers can read the result on disk instead of unpacking tarballs.
 *
 *   npm run build:dev   (chains build:toolkit, so dist/toolkit is fresh too —
 *                        the locale views import the toolkit by bare specifier)
 *
 * Scope = exactly the foods that have a localization baseline (the "current
 * 40"), emitted as the core tree AND every locale tree, so each food exists in
 * core and in en-US/ja-JP/zh-CN side by side:
 *
 *   generated/sr/<slug>.{js,extra.js,full.js}   core leaves + view
 *   generated/l10n/<tag>/sr/<slug>.{…}          locale strings + views
 *   generated/l10n/<tag>/{labels,index,nutrients}.js + types
 *
 * This is NOT the publish build. `npm run build` still emits all 7,793 cores
 * (the root package's exports resolve against that full tree), and
 * `npm run build:packages` still streams the full per-locale tarballs. This
 * command trades completeness for legibility — re-run `npm run build` to
 * restore the full core tree.
 *
 * Nutrient artifacts (the index + the /full keyspace) stay DATASET-WIDE — they
 * describe all 149 nutrients, not the food subset — so the emitted leaves are
 * structurally identical to what ships; only the food count is reduced.
 */
const zipPath = `${root}data/FoodData_Central_sr_legacy_food_csv_2018-04.zip`;
const outDir = `${root}generated`;

const pinned = readFileSync(`${root}data/CHECKSUMS.sha256`, 'utf8').trim().split(/\s+/)[0];
const actual = createHash('sha256').update(readFileSync(zipPath)).digest('hex');
if (actual !== pinned) {
  throw new Error(`Vendored zip fails its pinned checksum.\n  pinned: ${pinned ?? '(missing)'}\n  actual: ${actual}`);
}

const coreName = (JSON.parse(readFileSync(`${root}package.json`, 'utf8')) as { name: string }).name;
const dataset = loadDataset(zipPath);

// assemble() runs the slug tripwire over the FULL dataset (so the invariant
// still holds); we only narrow which assembled foods get emitted.
const allFoods = assemble(dataset);
const baselineRecords = readBaseline(BASELINE_DIR);
const localizedSlugs = new Set(baselineRecords.map((r) => r.slug));
const foods = allFoods.filter((f) => localizedSlugs.has(f.core.slug));
const missing = [...localizedSlugs].filter((s) => !foods.some((f) => f.core.slug === s));
if (missing.length > 0) {
  throw new Error(`Baseline references slugs not in the dataset: ${missing.join(', ')}`);
}

// Dataset-wide nutrient artifacts (identical to the publish build).
const dict = buildNutrientDictionary(dataset);
const tagnames = loadTagnames();
const enNames = canonicalNutrientNames(dataset);
const coreIndex = buildNutrientIndex(dict, tagnames, enNames);
const coreNutrients = {
  specifier: coreName,
  extraNames: coreFullNutrientNames(dict),
  index: coreIndex.index,
};

rmSync(outDir, { recursive: true, force: true });
emit(foods, outDir, coreNutrients);

// Locale trees, loose — same call shape as build-packages.ts (coreSpecifier set,
// so views use bare imports and the typed .d.ts files emit, matching the tarball).
const merged = applyGroundTruth(baselineRecords, loadGroundTruth(root));
const labels = loadAllErrandLabels(LOCALES, enNames);
const localeNutrients = Object.fromEntries(
  LOCALES.map((spec) => {
    const localized = spec.canonical === true ? enNames : loadLocaleNutrientNames(spec.tag);
    const built = buildNutrientIndex(dict, tagnames, enNames, localized);
    return [
      spec.tag,
      { extraNames: localeFullNutrientNames(dict, enNames, localized), index: built.index },
    ];
  }),
);
emitL10n(merged, outDir, LOCALES, { coreSpecifier: coreName, labels, nutrients: localeNutrients });

console.log(
  `Dev build: ${foods.length} foods × (core + ${LOCALES.length} locales: ${LOCALES.map((l) => l.tag).join(', ')}) → generated/ + generated/l10n/`,
);
console.log('Re-run `npm run build` to restore the full 7,793-food core tree.');
