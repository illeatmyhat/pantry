import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { FULL_MERGE_LEAF } from './emit.js';
import { renderCoreDts, renderFullDts, renderIndexDts, renderIndexJs } from './emit-types.js';
import type { NutrientIndex } from '../toolkit/labels.js';
import type { IndexEntry } from '../toolkit/search.js';

/**
 * Emits locale surfaces from reviewed translation records (baseline +
 * corrections already merged), per the leaf/view law:
 *
 *   l10n/<tag>/sr/<slug>.strings.js   strings leaf (locale, name, aliases,
 *                                     errand, notes — nothing else)
 *   l10n/<tag>/sr/<slug>.js           VIEW = core + strings
 *   l10n/<tag>/sr/<slug>.full.js      VIEW = core + extra + strings
 *
 * Invariants this emitter enforces:
 * - The emitter iterates the LOCALE TABLE, never the record's keys: a
 *   stray root key (a bare 'ja', a typo'd tag) must never become a
 *   published locale directory.
 * - Corrections are invisible: internal markers (`corrected`) never ship.
 * - The canonical locale's name IS the USDA description, copied
 *   mechanically; a generated name there is a contract breach, not data.
 * - Missing means missing: a locale absent from a record emits nothing;
 *   a PRESENT locale missing its name is an error — never fall back to
 *   the English description for a non-canonical locale.
 */
export interface TranslationRecord {
  readonly slug: string;
  readonly fdc_id?: number;
  readonly description: string;
  readonly result?: Record<string, unknown> & { brand?: string | null };
}

/** The slice of the locale table the emitter needs (pass LOCALES from scripts/translate/locales.ts). */
export interface EmitLocale {
  readonly tag: string;
  readonly canonical?: boolean;
}

interface LocaleStringsShape {
  readonly name?: string;
  readonly aliases?: readonly string[];
  /** null = non-retail food; shipped verbatim so consumers can filter on it. */
  readonly errand?: { store: string; section: string } | null;
  readonly notes?: readonly string[];
}

/**
 * The locale-wide label tables shipped in labels.js: errand `sections`/`stores`
 * (slug → signage) and `nutrients` (USDA nutrient id → localized name). For a
 * locale whose nutrient names are not yet sourced, `nutrients` is `{}`.
 */
export interface ErrandLabelTable {
  readonly sections: Record<string, string>;
  readonly stores: Record<string, string>;
  readonly nutrients: Record<string, string>;
  /** Core-nutrient slug → localized name; lets the /full view key core nutrients by local name. */
  readonly coreBySlug: Record<string, string>;
}

/** Options for {@link emitL10n} — controls cross-package specifiers and label tables. */
export interface EmitL10nOptions {
  /**
   * Bare package specifier for the core package (e.g. '@illeatmyhat/pantry').
   * When set, views import core leaves cross-package ('<core>/sr/<slug>',
   * extensionless — the exports map appends .js), making each
   * l10n/<tag>/ tree publishable as its own package. Default: relative
   * imports, the single-package layout.
   */
  readonly coreSpecifier?: string;
  /**
   * Per-locale errand display labels keyed by BCP-47 tag. When present for a
   * locale, that locale emits a top-level labels.js — the slug → label
   * table for rendering store/section slugs in the local language.
   */
  readonly labels?: Record<string, ErrandLabelTable>;
  /**
   * Per-locale nutrient artifacts keyed by BCP-47 tag — the typed `./nutrients`
   * index and the `/full` keyspace for the ambient `.d.ts`. Emitted only
   * alongside `coreSpecifier` (the publish/split build): the type files import
   * `Food`/`NutrientAmounts`/`NutrientIndex` from the core package, so they
   * need its bare specifier to resolve. `extraNames` is this locale's 149
   * localized names (or the USDA fallback for a pending locale).
   */
  readonly nutrients?: Record<string, { readonly extraNames: readonly string[]; readonly index: NutrientIndex }>;
}

/**
 * Entries for ONE locale's package tree, paths relative to the locale
 * package root ('sr/<slug>.strings.js' …). The validating source of
 * truth: emitL10n materializes these loose for dev/debug;
 * build-packages.ts streams them into locale tarballs without touching
 * disk — materializing tens of thousands of loose files is the slowest I/O
 * shape on Windows.
 */
export function* localeEntries(
  records: readonly TranslationRecord[],
  spec: EmitLocale,
  options: EmitL10nOptions = {},
): Generator<{ path: string; data: string }> {
  // Locale-wide leaf: the slug → label table, emitted once (independent of
  // foods) so a consumer can render errand slugs in the local language.
  const labels = options.labels?.[spec.tag];
  if (labels !== undefined) {
    yield { path: 'labels.js', data: `export default ${JSON.stringify(labels, null, 2)};\n` };
    // The `./labels` types: a single ambient .d.ts declaring the default export
    // as the toolkit's LocaleLabels (imported from the core peer). Emitted only
    // in the split build, where the core specifier resolves the toolkit types.
    if (options.coreSpecifier !== undefined) {
      yield {
        path: 'labels.d.ts',
        data:
          `import type { LocaleLabels } from '${options.coreSpecifier}';\n` +
          `declare const labels: LocaleLabels;\n` +
          `export default labels;\n`,
      };
    }
  }
  // Locale nutrient artifacts: the typed index + ambient .d.ts. Only in the
  // split build (coreSpecifier set) — the type files import the toolkit types
  // from the core peer package.
  const nutrients = options.nutrients?.[spec.tag];
  if (nutrients !== undefined && options.coreSpecifier !== undefined) {
    // A /full .d.ts declares every extra key `number | null`; the localized
    // view pads them to `null` from `labels.nutrients`. Without a complete
    // nutrient label table there is nothing to pad from, so the type would
    // over-promise presence — refuse to emit it (the padding tripwire). Launch
    // locales are complete (149 ids); a pending locale ships no /full types.
    if (labels === undefined || Object.keys(labels.nutrients).length === 0) {
      throw new Error(
        `${spec.tag}: refusing to emit /full types for a locale without a complete ` +
          'nutrient label table — the padded view could not cover the declared keys.',
      );
    }
    yield { path: 'nutrients.js', data: renderIndexJs(nutrients.index) };
    yield { path: 'nutrients.d.ts', data: renderIndexDts(options.coreSpecifier, nutrients.index) };
    yield { path: 'types/core.d.ts', data: renderCoreDts(options.coreSpecifier) };
    yield { path: 'types/full.d.ts', data: renderFullDts(options.coreSpecifier, nutrients.extraNames) };
  }
  // The shared merge runtime, imported by every /full view below — one per
  // locale package, same leaf the core package ships.
  yield { path: 'full-merge.js', data: FULL_MERGE_LEAF };

  // The locale's search index: every localized food's searchable text (name +
  // aliases) keyed to its slug. Pantry ships the index, not a search engine —
  // a consumer runs whatever matcher they like (substring, fuzzy, vector).
  // Missing means missing: only foods localized for this locale appear.
  const searchEntries: IndexEntry[] = [];

  for (const record of records) {
    if (record.result === undefined) continue;
    const value = record.result[spec.tag];
    if (value === undefined) continue; // missing means missing
    if (value === null || typeof value !== 'object') {
      throw new Error(`${record.slug}: ${spec.tag} surface is not an object.`);
    }
    const strings = value as LocaleStringsShape;

    let name: string;
    if (spec.canonical === true) {
      if (strings.name !== undefined) {
        throw new Error(
          `${record.slug}: generated name on canonical locale ${spec.tag} — ` +
            'the canonical name IS the description, copied mechanically.',
        );
      }
      name = record.description;
    } else {
      if (strings.name === undefined || strings.name === '') {
        throw new Error(
          `${record.slug}: ${spec.tag} surface has no name — missing means missing; ` +
            'refusing to leak the English description.',
        );
      }
      name = strings.name;
    }

    const leaf = {
      locale: spec.tag,
      name,
      aliases: strings.aliases ?? [],
      ...(strings.errand !== undefined ? { errand: strings.errand } : {}),
      notes: strings.notes ?? [],
    };
    searchEntries.push({
      slug: record.slug,
      ...(record.fdc_id !== undefined ? { fdc_id: record.fdc_id } : {}),
      name,
      aliases: strings.aliases ?? [],
    });
    const core =
      options.coreSpecifier !== undefined
        ? `${options.coreSpecifier}/sr/${record.slug}`
        : `../../../sr/${record.slug}.js`;
    const extra =
      options.coreSpecifier !== undefined
        ? `${options.coreSpecifier}/sr/${record.slug}.extra`
        : `../../../sr/${record.slug}.extra.js`;
    yield {
      path: `sr/${record.slug}.strings.js`,
      data: `export default ${JSON.stringify(leaf, null, 2)};\n`,
    };
    yield {
      path: `sr/${record.slug}.js`,
      data:
        `import core from '${core}';\n` +
        `import strings from './${record.slug}.strings.js';\n` +
        `export default { ...core, ...strings };\n`,
    };
    // The /full view exposes a name-keyed nutrients map via the shared mergeFull
    // helper: the 14 core-nutrient slugs, plus — when this locale ships a
    // labels.js — each core nutrient ALSO by its localized name
    // (labels.coreBySlug) and the 135 extras by localized name (labels.nutrients),
    // falling back to the USDA name. Without a labels.js the extras key by USDA
    // name, as core does. Verified end-to-end by tests/emit-l10n.test.ts.
    const hasLabels = options.labels?.[spec.tag] !== undefined;
    yield {
      path: `sr/${record.slug}.full.js`,
      data:
        `import core from '${core}';\n` +
        `import extra from '${extra}';\n` +
        `import strings from './${record.slug}.strings.js';\n` +
        (hasLabels ? `import labels from '../labels.js';\n` : '') +
        `import { mergeFull } from '../full-merge.js';\n` +
        `export default mergeFull(core, extra, ${
          hasLabels
            ? '{ strings, localeNames: labels.nutrients, coreBySlug: labels.coreBySlug }'
            : '{ strings }'
        });\n`,
    };
  }

  // The aggregate search index — one file the consumer searches without
  // importing 7,793 strings leaves. Shipped as a typed JS module (index.js),
  // not raw JSON: a plain `import idx from '<pkg>/search'` resolves with no
  // `with { type: 'json' }` attribute, consistent with ./nutrients and ./labels.
  // Always emitted (empty for a locale with no localized foods yet) so
  // `./search` always resolves.
  yield { path: 'index.js', data: `export default ${JSON.stringify(searchEntries, null, 1)};\n` };
  if (options.coreSpecifier !== undefined) {
    yield {
      path: 'index.d.ts',
      data:
        `import type { IndexEntry } from '${options.coreSpecifier}';\n` +
        `declare const index: readonly IndexEntry[];\n` +
        `export default index;\n`,
    };
  }
}

/** Materialize each locale's surface (strings leaf + core/full views) as loose files under `outDir`. */
export function emitL10n(
  records: readonly TranslationRecord[],
  outDir: string,
  locales: readonly EmitLocale[],
  options: EmitL10nOptions = {},
): void {
  const madeDirs = new Set<string>();
  for (const spec of locales) {
    for (const entry of localeEntries(records, spec, options)) {
      const filePath = join(outDir, 'l10n', spec.tag, entry.path);
      const dir = dirname(filePath);
      if (!madeDirs.has(dir)) {
        mkdirSync(dir, { recursive: true });
        madeDirs.add(dir);
      }
      writeFileSync(filePath, entry.data);
    }
  }
}

