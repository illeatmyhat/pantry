import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as ts from 'typescript';
import type { GeneratedFood } from './assemble.js';
import { normalizeKeys, renderCoreDts, renderFullDts, renderIndexDts, renderIndexJs } from './emit-types.js';
import type { TarEntry } from './tarball.js';
import type { NutrientIndex } from '../toolkit/labels.js';

/**
 * The `full-merge.js` leaf shipped in every package: the `mergeFull` runtime
 * helper, transpiled from its type-checked source (`full-merge.ts`) so the
 * `/full` merge logic is checked once here, not hand-written as JS strings in
 * the emitters. Every emitted `/full` view imports it by reference.
 */
export const FULL_MERGE_LEAF = ts.transpileModule(
  readFileSync(fileURLToPath(new URL('./full-merge.ts', import.meta.url)), 'utf8'),
  { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, removeComments: true } },
).outputText;

/**
 * Emits the generated module tree. Every module is either a leaf of unique
 * data or a view that composes leaves by reference, inlining none of their
 * bytes:
 *
 *   sr/<slug>.js        core leaf (default export, plain data)
 *   sr/<slug>.extra.js  extra leaf
 *   sr/<slug>.full.js   VIEW — imports both leaves + the merge helper, inlines nothing
 *   full-merge.js       the shared mergeFull runtime leaf (FULL_MERGE_LEAF)
 *   manifest.json       slug ↔ fdc_id ↔ description (search CLI, aliases)
 *
 * Import-path routing (sr/<slug> → sr/<slug>.js, /full → .full.js) is the
 * package.json exports map's job, not the file layout's.
 *
 * coreEntries() is the source of truth; emit() materializes it loose for
 * dev/debug, build-packages.ts streams it into the publish tarball
 * without touching disk — materializing ~23k loose files is the slowest
 * possible I/O shape on Windows.
 */
/**
 * The package-level nutrient artifacts: the typed `./nutrients` lookup index
 * and the ambient `.d.ts` that
 * make `nutrients['tryptophan']` autocomplete. Passed by the publish build;
 * omitted by the loose dev/debug emit (which ships no exports map to wire them
 * into). `specifier` is the package's own name (the core self-references it);
 * `extraNames` is the 135 USDA names this core `/full` view keys.
 */
export interface CoreNutrientArtifacts {
  readonly specifier: string;
  readonly extraNames: readonly string[];
  readonly index: NutrientIndex;
}

export function* coreEntries(
  foods: readonly GeneratedFood[],
  nutrients?: CoreNutrientArtifacts,
): Generator<TarEntry> {
  // With the nutrient artifact (the publish/`npm run build` path), the /full
  // view pads its extra keyspace to `null` from the shared nutrient-keys leaf,
  // so the `number | null` .d.ts is honest — an absent nutrient reads `null`,
  // never `undefined`. The bare loose emit (tests, no artifact) ships no types
  // and no keyspace leaf, so its views stay present-only.
  const padExtras = nutrients !== undefined;
  for (const food of foods) {
    const { slug } = food.core;
    yield { path: `sr/${slug}.js`, data: dataModule(food.core) };
    yield { path: `sr/${slug}.extra.js`, data: dataModule(food.extra) };
    yield {
      path: `sr/${slug}.full.js`,
      data:
        // A view: composes the leaves and the merge helper by reference (no
        // bytes inlined). mergeFull keys core-nutrient slugs + the 135 extras
        // by name, padding the declared keyspace to null on the publish path.
        // Verified end-to-end by tests/consumer.test.ts and tests/full-padding.test.ts.
        `import core from './${slug}.js';\n` +
        `import extra from './${slug}.extra.js';\n` +
        (padExtras ? `import keys from '../nutrient-keys.js';\n` : '') +
        `import { mergeFull } from '../full-merge.js';\n` +
        `export default mergeFull(core, extra${padExtras ? ', { padKeys: keys }' : ''});\n`,
    };
  }
  // The shared merge runtime, imported by every /full view above.
  yield { path: 'full-merge.js', data: FULL_MERGE_LEAF };
  const manifest = foods.map((f) => ({
    slug: f.core.slug,
    fdc_id: f.core.fdc_id,
    description: f.core.description,
    category: f.core.category,
  }));
  yield { path: 'manifest.json', data: `${JSON.stringify(manifest, null, 1)}\n` };

  if (nutrients !== undefined) {
    yield { path: 'nutrients.js', data: renderIndexJs(nutrients.index) };
    yield { path: 'nutrients.d.ts', data: renderIndexDts(nutrients.specifier, nutrients.index) };
    yield { path: 'types/core.d.ts', data: renderCoreDts(nutrients.specifier) };
    yield { path: 'types/full.d.ts', data: renderFullDts(nutrients.specifier, nutrients.extraNames) };
    // The shared keyspace leaf the /full views pad from — the SAME normalized
    // names renderFullDts declares, so the runtime keys and the .d.ts members
    // cannot drift (one source, per the leaf/view law).
    yield {
      path: 'nutrient-keys.js',
      data: `export default ${JSON.stringify(normalizeKeys(nutrients.extraNames))};\n`,
    };
  }
}

/** Materialize {@link coreEntries} as loose files under `outDir` — the dev/debug emit. */
export function emit(
  foods: readonly GeneratedFood[],
  outDir: string,
  nutrients?: CoreNutrientArtifacts,
): void {
  const madeDirs = new Set<string>();
  for (const entry of coreEntries(foods, nutrients)) {
    const filePath = join(outDir, entry.path);
    const dir = dirname(filePath);
    if (!madeDirs.has(dir)) {
      mkdirSync(dir, { recursive: true });
      madeDirs.add(dir);
    }
    writeFileSync(filePath, entry.data);
  }
}

function dataModule(data: unknown): string {
  // Pretty-printed so a leaf is legible when opened directly. Packaged size
  // is unaffected — the tarball gzips the whitespace away — and the loose
  // tree is dev/debug only. The composed views are reference-only and stay
  // as import+spread.
  return `export default ${JSON.stringify(data, null, 2)};\n`;
}
