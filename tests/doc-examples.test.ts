import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  CORE_NUTRIENT_KEYS,
  derive,
  defineFood,
  localize,
  localizeErrand,
  localizeNutrients,
  measure,
  searchFoods,
} from '../src/toolkit/index.js';
import type { CoreNutrients, Food } from '../src/toolkit/index.js';
import { allFoods, food } from './fixtures/dataset.js';
import { loadErrandLabels, loadLocaleNutrientNames } from '../scripts/translate/vocabulary.js';
import { LOCALES } from '../scripts/translate/locales.js';

/**
 * Keeps the toolkit's worked @example blocks honest. Part A extracts every
 * ```ts block from the docstrings and type-checks it against the real API, so a
 * renamed export or changed signature breaks the build instead of rotting the
 * docs. Part B executes the value claims (`// → …`) against the real dataset, so
 * a wrong number can't slip through type-checking (three of these were wrong on
 * first write and only manual review caught them).
 */
const repoRoot = fileURLToPath(new URL('../', import.meta.url)).replace(/\\/g, '/').replace(/\/$/, '');
const TOOLKIT_SOURCES = [
  'derive.ts',
  'define.ts',
  'localize.ts',
  'labels.ts',
  'measure.ts',
  'search.ts',
  'overlay.ts',
];

// Pull each fenced ```ts block out of the JSDoc, stripping the ` * ` margin.
function extractExamples(source: string): string[] {
  const fence = /^[ \t]*\* ```ts\n([\s\S]*?)^[ \t]*\* ```/gm;
  const blocks: string[] = [];
  let match: RegExpExecArray | null;
  while ((match = fence.exec(source)) !== null) {
    const body = match[1];
    if (body === undefined) continue;
    blocks.push(
      body
        .split('\n')
        .map((line) => line.replace(/^[ \t]*\*[ ]?/, ''))
        .join('\n'),
    );
  }
  return blocks;
}

// Ambient stubs for the specifiers the examples import that have no in-repo
// source: the generated food modules, the manifest, and a locale label package.
const SHIMS = `
declare module '@illeatmyhat/pantry/sr/*' {
  import type { Food } from '@illeatmyhat/pantry';
  const food: Food;
  export default food;
}
declare module '@illeatmyhat/pantry/manifest.json' {
  import type { ManifestEntry } from '@illeatmyhat/pantry';
  const manifest: ManifestEntry[];
  export default manifest;
}
declare module '@illeatmyhat/pantry-l10n-ja-jp/labels' {
  import type { LocaleLabels } from '@illeatmyhat/pantry';
  const labels: LocaleLabels;
  export default labels;
}
`;

// Strict like the repo, minus noUncheckedIndexedAccess — examples idiomatically
// write hits[0].slug. The package specifiers map to the live source.
const TSCONFIG = {
  compilerOptions: {
    target: 'ES2023',
    module: 'NodeNext',
    moduleResolution: 'NodeNext',
    lib: ['ES2023'],
    strict: true,
    exactOptionalPropertyTypes: true,
    verbatimModuleSyntax: true,
    skipLibCheck: true,
    noEmit: true,
    types: ['node'],
    typeRoots: [`${repoRoot}/node_modules/@types`],
    paths: {
      '@illeatmyhat/pantry': [`${repoRoot}/src/toolkit/index.ts`],
      '@illeatmyhat/pantry/overlay': [`${repoRoot}/src/toolkit/overlay.ts`],
    },
  },
  include: ['./**/*.ts'],
};

describe('doc examples — Part A: type-check against the real API', () => {
  it('every toolkit @example block compiles', () => {
    const tmp = mkdtempSync(join(tmpdir(), 'pantry-doc-'));
    try {
      writeFileSync(join(tmp, 'package.json'), JSON.stringify({ type: 'module' }));
      writeFileSync(join(tmp, 'shims.d.ts'), SHIMS);
      writeFileSync(join(tmp, 'tsconfig.json'), JSON.stringify(TSCONFIG));

      let count = 0;
      for (const file of TOOLKIT_SOURCES) {
        const source = readFileSync(join(repoRoot, 'src', 'toolkit', file), 'utf8');
        extractExamples(source).forEach((block, i) => {
          writeFileSync(join(tmp, `example-${file.replace('.ts', '')}-${i}.ts`), block);
          count += 1;
        });
      }
      expect(count, 'no @example blocks extracted — the extractor regex broke').toBeGreaterThan(6);

      const tsc = join(repoRoot, 'node_modules', 'typescript', 'bin', 'tsc');
      try {
        execFileSync(process.execPath, [tsc, '--noEmit', '-p', join(tmp, 'tsconfig.json')], {
          encoding: 'utf8',
          stdio: 'pipe',
        });
      } catch (err) {
        const e = err as { stdout?: string; stderr?: string };
        throw new Error(`doc examples failed to type-check:\n${e.stdout ?? ''}${e.stderr ?? ''}`);
      }
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});

const NUTRIENTS = Object.fromEntries(CORE_NUTRIENT_KEYS.map((k) => [k, null])) as CoreNutrients;

// A Food built from a fixture food's leaves — what the consumer imports.
const asFood = (slug: string, full = false): Food => {
  const f = food(slug);
  return {
    nutrients: f.core.nutrients,
    density: f.core.density,
    ...(full ? { portions: f.extra.portions, remaining_nutrients: f.extra.remaining_nutrients } : {}),
  };
};

describe('doc examples — Part B: value claims hold against real data', () => {
  it('derive: rename needs no basis; restating a number does', () => {
    const saltPork: Food = { slug: 'pork-cured-salt-pork-raw', nutrients: NUTRIENTS, density: null };
    const guanciale = derive(saltPork, { name: 'guanciale', aliases: ['cured pork jowl'] });
    expect(guanciale.name).toBe('guanciale');
    expect(guanciale.provenance?.source?.slug).toBe('pork-cured-salt-pork-raw');

    const denser = derive(guanciale, { density_g_per_ml: 0.95, basis: 'weighed 1 cup = 225 g' });
    expect(denser.provenance?.overrides).toEqual(['density_g_per_ml']);
    expect(() => derive(guanciale, { density_g_per_ml: 0.95 })).toThrow(/basis/i);
  });

  it('defineFood: omitted keys default to null; missing basis throws', () => {
    const lardo = defineFood({
      name: 'lardo',
      nutrients: { calories: 902, fat: 100, protein: 0 },
      density_g_per_ml: 0.92,
      basis: 'cured pork back fat',
    });
    expect(lardo.nutrients.sodium).toBeNull();
    expect(lardo.provenance?.source).toBeNull();
    expect(lardo.provenance?.overrides).toContain('density_g_per_ml');
    expect(lardo.provenance?.overrides).toContain('nutrients.calories');
    expect(() => defineFood({ name: 'x', nutrients: {}, basis: '' })).toThrow(/basis/i);
  });

  it('measure: olive oil volume↔mass; banana handles and null volume', () => {
    const oil = measure(asFood('oil-olive-salad-or-cooking', true));
    expect(oil.toGrams(1, 'cup')).toBeCloseTo(216, 0);
    expect(oil.toGrams(2, 'tbsp')).toBeCloseTo(27, 0);
    expect(oil.toVolume(216, 'g', 'cup')).toBeCloseTo(1, 5);

    const banana = measure(asFood('bananas-raw', true));
    expect(banana.options()[0]).toEqual({ label: 'cup, mashed', grams: 225 });
    expect(banana.toGrams(1, 'cup, sliced')).toBe(150);
    expect(banana.toGrams(1, 'cup')).toBeNull(); // no density → no canonical volume
  });

  it('searchFoods: "salt table" tops out at salt-table', () => {
    const manifest = allFoods().map((f) => ({
      slug: f.core.slug,
      fdc_id: f.core.fdc_id,
      description: f.core.description,
      category: f.core.category,
    }));
    const hits = searchFoods(manifest, 'salt table', { limit: 3 });
    expect(hits[0]?.slug).toBe('salt-table');
  });

  it('localizeNutrients: 14 core rows then the food’s own extras, named in ja-JP', () => {
    const banana = food('bananas-raw');
    expect(banana.extra.remaining_nutrients).toHaveLength(94); // the doc says "94 for banana"
    const labels = { nutrients: loadLocaleNutrientNames('ja-JP') };
    const rows = localizeNutrients(asFood('bananas-raw', true), labels);
    expect(rows[0]).toEqual({ id: 1008, name: 'エネルギー（kcal）', amount: 89, unit: 'kcal' });
    expect(rows).toHaveLength(14 + 94);
  });

  it('localizeErrand: ja-JP slugs render to signage', () => {
    const jaSpec = LOCALES.find((spec) => spec.tag === 'ja-JP');
    if (jaSpec === undefined) throw new Error('ja-JP locale missing');
    const labels = loadErrandLabels(jaSpec, {});
    const guanciale = localize(
      derive({ slug: 'pork-cured-salt-pork-raw', nutrients: NUTRIENTS, density: null }, { name: 'guanciale' }),
      { locale: 'ja-JP', name: 'グアンチャーレ', errand: { store: 'specialty', section: 'meat' } },
    );
    expect(localizeErrand(guanciale, labels)).toEqual({ store: '専門店', section: '精肉' });
  });
});
