import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Emits the per-locale package manifests and patches the core package.json
 * — the locale-splitting setup that lets each locale ship and version
 * independently:
 *
 *   <root>/package.json                      core: fdc alias exports
 *                                            (measured: exports-map entries
 *                                            beat physical files) + every
 *                                            locale package as an OPTIONAL
 *                                            peer — npm's spelling of pip
 *                                            extras.
 *   generated/l10n/<tag>/package.json        @…/pantry-l10n-<tag>: ships
 *                                            only its sr/ tree, core peer
 *                                            pinned in version lockstep.
 *
 * Locale views import core leaves via the bare specifier
 * (`@…/pantry/sr/<slug>`), so each generated/l10n/<tag>/ directory is
 * publishable as-is.
 */
export interface PackageManifestEntry {
  readonly slug: string;
  readonly fdc_id: number;
}

/** The inputs that fully determine the core and per-locale package manifests. */
export interface PackagePlan {
  readonly coreName: string;
  readonly version: string;
  readonly manifest: readonly PackageManifestEntry[];
  readonly locales: readonly { readonly tag: string }[];
}

/** npm names are lowercase: ja-JP → @…/pantry-l10n-ja-jp. */
export function localePackageName(coreName: string, tag: string): string {
  return `${coreName}-l10n-${tag.toLowerCase()}`;
}

/** The human-facing language/market a locale README needs to introduce itself. */
export interface LocaleReadmeSpec {
  readonly tag: string;
  readonly language: string;
  readonly market: string;
}

/**
 * A short README for a locale package — an npm page is blank without one, and
 * the deep docs all live in the core README, so this orients and links rather
 * than duplicates.
 */
export function localeReadme(coreName: string, spec: LocaleReadmeSpec): string {
  const name = localePackageName(coreName, spec.tag);
  const coreUrl = `https://www.npmjs.com/package/${coreName}`;
  return `# ${name}

${spec.language} (${spec.market}) locale surfaces for [\`${coreName}\`](${coreUrl}) —
every USDA SR Legacy food's name, aliases, errand, and notes translated, with
the nutrition facts riding along unchanged. Complete coverage: all 7,793 foods.

\`\`\`sh
npm install ${coreName} ${name}
\`\`\`

This package is an **optional peer** of the core, pinned in version lockstep —
install the core alongside it. A localized food is a drop-in \`Food\`:

\`\`\`ts
import food from '${name}/sr/apricots-raw'; // a Food, named in ${spec.language}
food.name;      // the USDA description, faithfully translated
food.nutrients; // the same facts as the core module, unchanged
\`\`\`

The package also ships \`./labels\`, \`./search\`, and \`./nutrients\` for rendering
errands, searching, and cross-lingual nutrient lookup in ${spec.language}.

See the [\`${coreName}\`](${coreUrl}) README for the full toolkit, nutrient,
measurement, and search documentation.

## License

Code: MIT. The SR Legacy data is a work of the United States Government (USDA
Agricultural Research Service) and is in the public domain.
`;
}

function aliasExports(manifest: readonly PackageManifestEntry[], prefix: string): Record<string, string> {
  return Object.fromEntries(
    [...manifest]
      .sort((a, b) => a.fdc_id - b.fdc_id)
      .map((entry) => [`./sr/fdc/${entry.fdc_id}`, `${prefix}/${entry.slug}.js`]),
  );
}

/** Build one locale package's package.json — its own name, version lockstep, and sr/ exports. */
export function localePackageJson(plan: PackagePlan, tag: string): object {
  return {
    name: localePackageName(plan.coreName, tag),
    version: plan.version,
    description: `${tag} locale surfaces for ${plan.coreName} — strings leaves and composed views per food.`,
    license: 'MIT',
    author: 'Punleuk Oum <punleuk.oum@gmail.com>',
    homepage: 'https://github.com/illeatmyhat/pantry#readme',
    bugs: 'https://github.com/illeatmyhat/pantry/issues',
    repository: { type: 'git', url: 'git+https://github.com/illeatmyhat/pantry.git' },
    keywords: ['usda', 'sr-legacy', 'nutrition', 'food', 'i18n', 'l10n', tag.toLowerCase()],
    type: 'module',
    sideEffects: false,
    // ESM-only, floored where flagless require(ESM) lands — matches core.
    engines: { node: '>=22.12' },
    publishConfig: { access: 'public' },
    files: [
      'README.md',
      'LICENSE',
      'sr',
      'labels.js',
      'labels.d.ts',
      'nutrients.js',
      'nutrients.d.ts',
      'types',
      'index.js',
      'index.d.ts',
    ],
    exports: {
      './labels': { types: './labels.d.ts', default: './labels.js' },
      './search': { types: './index.d.ts', default: './index.js' },
      './nutrients': { types: './nutrients.d.ts', default: './nutrients.js' },
      // The `types` condition narrows nutrient keys for autocomplete; a single
      // static .d.ts per view serves every slug.
      // fdc alias routes stay plain string targets — the slug routes are the
      // typed surface; typing 7,793 aliases would double the manifest.
      './sr/*/full': { types: './types/full.d.ts', default: './sr/*.full.js' },
      './sr/*': { types: './types/core.d.ts', default: './sr/*.js' },
      ...aliasExports(plan.manifest, './sr'),
    },
    // Lockstep pin: locale strings reference core slugs, which are frozen
    // within a major (/sr/** never changes within a major).
    peerDependencies: { [plan.coreName]: plan.version },
  };
}

/** Add the fdc alias exports and optional-peer locale declarations to the core package.json. */
export function patchCorePackage(pkg: Record<string, unknown>, plan: PackagePlan): object {
  const existingExports = (pkg['exports'] ?? {}) as Record<string, unknown>;
  const staticExports = Object.fromEntries(
    Object.entries(existingExports).filter(([key]) => !key.startsWith('./sr/fdc/')),
  );
  const localeNames = plan.locales.map((l) => localePackageName(plan.coreName, l.tag));
  return {
    ...pkg,
    files: [
      'README.md',
      'LICENSE',
      'dist',
      'generated/sr',
      'generated/manifest.json',
      'generated/nutrients.js',
      'generated/nutrients.d.ts',
      'generated/nutrient-keys.js',
      'generated/types',
    ],
    exports: { ...staticExports, ...aliasExports(plan.manifest, './generated/sr') },
    peerDependencies: {
      ...((pkg['peerDependencies'] ?? {}) as Record<string, string>),
      ...Object.fromEntries(localeNames.map((name) => [name, plan.version])),
    },
    peerDependenciesMeta: {
      ...((pkg['peerDependenciesMeta'] ?? {}) as Record<string, unknown>),
      ...Object.fromEntries(localeNames.map((name) => [name, { optional: true }])),
    },
  };
}

/**
 * Rewrites the core package.json and, when outDir is given (loose-tree
 * mode), writes locale package.jsons into outDir/l10n/<tag>/. Tarball
 * mode (build-packages.ts) skips the loose writes — the manifests go
 * straight into the tarballs.
 */
export function emitPackages(plan: PackagePlan, rootPkgPath: string, outDir?: string): void {
  if (outDir !== undefined) {
    for (const locale of plan.locales) {
      writeFileSync(
        join(outDir, 'l10n', locale.tag, 'package.json'),
        `${JSON.stringify(localePackageJson(plan, locale.tag), null, 2)}\n`,
      );
    }
  }
  const core = JSON.parse(readFileSync(rootPkgPath, 'utf8')) as Record<string, unknown>;
  writeFileSync(rootPkgPath, `${JSON.stringify(patchCorePackage(core, plan), null, 2)}\n`);
}
