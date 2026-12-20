# @illeatmyhat/pantry

**The USDA SR Legacy dataset, made to be more useful to programmers** — every
food a pay-per-import module, localized, with a toolkit for building your own
ingredient layers on top.

SR Legacy is the USDA's retired-and-frozen reference nutrition database:
7,793 foods, final release April 2018, public domain, never changing again.
That frozenness is a feature — this package turns it into a stable, typed,
tree-shakeable foundation:

```ts
// the frozen facts — the Nutrition Facts core nutrients + identity + derived density
import saltPork from '@illeatmyhat/pantry/sr/pork-cured-salt-pork-raw';

// everything SR knows about it (full nutrient vector, portions, factors)
import saltPorkFull from '@illeatmyhat/pantry/sr/pork-cured-salt-pork-raw/full';

// a localized food — names arrive with the nutrition inside. JS allows Unicode
// identifiers, so you can bind it in the local language — or plain English:
import あんず from '@illeatmyhat/pantry-l10n-ja-jp/sr/apricots-raw';
import apricot from '@illeatmyhat/pantry-l10n-ja-jp/sr/apricots-raw'; // same module
あんず.name; // 'アプリコット、生'  (=== apricot.name)

// your own opinions, built on the facts
import { derive } from '@illeatmyhat/pantry';
export default derive(saltPork, {
  name: 'guanciale',
  density_g_per_ml: 0.9,
  basis: 'no guanciale in SR; salty-side proxy (sodium 2684 vs ~1600 typical)',
});
```

Pantry ships **facts and tools, never opinions**: the `/sr/` modules are
mechanical transformations of the USDA distribution, the locale packages are
faithful translations of the USDA descriptions, and everything curated —
friendly names, proxies, hand-estimated densities, market guidance — lives in
*your* repo, authored with `derive` / `defineFood` against the same `Food`
interface the base modules speak. An overlay is just modules; publish yours
if you like.

## Packages & install

Pantry ships as a **core package plus one package per locale**, so you pay for
only the languages you use:

```sh
npm install @illeatmyhat/pantry                 # the dataset + toolkit
npm install @illeatmyhat/pantry-l10n-en-us      # add a locale (optional peer of core)
npm install @illeatmyhat/pantry-l10n-ja-jp      # …another
npm install @illeatmyhat/pantry-l10n-zh-cn      # …another
```

Locale packages are declared as **optional peers** of the core (npm's spelling
of pip extras), pinned in version lockstep — safe because `/sr/**` content
never changes within a major. The core alone is fully usable; a locale package
decorates it.

**ESM-only.** Pantry ships ECMAScript modules (`"type": "module"`) and requires
**Node ≥ 22.12**. There is no CommonJS build — shipping every data leaf a second
time would double install size against the leaf/view design. CommonJS consumers
don't need one: the modules are side-effect-free data with no top-level await,
so Node's `require(ESM)` loads them directly (`const food = require('@illeatmyhat/pantry/sr/apricots-raw')`),
and dynamic `import()` works everywhere.

| import | from |
|---|---|
| `derive`, `defineFood`, `localize`, `measure`, `searchFoods`, … | `@illeatmyhat/pantry` |
| YAML overlay loader (`loadOverlay`) | `@illeatmyhat/pantry/overlay` |
| a core food / its full view | `@illeatmyhat/pantry/sr/<slug>` · `…/full` |
| the manifest (all 7,793) · en nutrient index | `@illeatmyhat/pantry/manifest.json` · `…/nutrients` |
| a localized food / full view | `@illeatmyhat/pantry-l10n-<tag>/sr/<slug>` · `…/full` |
| a locale's labels · index · nutrient names | `@illeatmyhat/pantry-l10n-<tag>/labels` · `…/search` · `…/nutrients` |

## Design

The full decision set lives in [DESIGN.md](DESIGN.md) (grilled into shape in
[illeatmyhat/recipes#14](https://github.com/illeatmyhat/recipes/issues/14)).
The short version:

- **Identity**: mechanical description-slugs (`pork-cured-salt-pork-raw`),
  fdc_id routes as aliases. Import by **slug** — that's the typed path. The
  `fdc_id` routes resolve at runtime but ship no types: under `noImplicitAny`
  (the house default) importing one is a hard `ts7016` error, *not* a silent
  `any`, so a strict consumer keys by slug — or adds a one-line
  `declare module '@illeatmyhat/pantry/sr/fdc/<id>'` shim if it must key by
  fdc_id. They stay lean string aliases: typing all 7,793 would double the
  package manifest for a rarely-used entry point. Exactly one slug collision
  exists in the frozen dataset (a pancake mix differing by a hyphen); colliders
  get `-<fdcId>` appended, and the generator hard-fails if that count ever drifts.
- **The leaf/view law**: every module is a leaf of unique data (`core`,
  `extra`, locale strings) or a view composing leaves by reference — no view
  ever inlines another's bytes, so any combination pays each byte once.
- **`core`** = the US Nutrition Facts core nutrients + identity + density derived
  mechanically from USDA portion data; **`/full`** imports core and adds the
  rest.
- **Adding on top**: `derive(source, patch)` unifies naming, aliasing,
  proxying, and patching; `defineFood` covers foods SR lacks; `basis` is
  required the moment you state anything SR didn't. Field-level nutrient
  overrides are allowed — provenance is enforced, sourcing policy is yours.
- **Localization**: complete at launch for shipped locales (faithful
  translations of all 7,793 descriptions); missing coverage fails your build
  rather than leaking English.
- **Reproducible**: generated output is never committed. Everything builds in
  CI from the vendored, checksum-pinned USDA zip in [`data/`](data/).

## Nutrients by name

A food's `nutrients` is one name-keyed map. The 14 Nutrition Facts core-nutrient slugs
are always present; a `/full` view adds the other 135 SR nutrients keyed by
name — and every name autocompletes in your editor, because each package ships
an ambient `.d.ts` wired into its export's `types` condition:

```ts
import saltPork from '@illeatmyhat/pantry/sr/pork-cured-salt-pork-raw';
import saltPorkFull from '@illeatmyhat/pantry/sr/pork-cured-salt-pork-raw/full';

saltPork.nutrients.protein;            // 5.05   — core-nutrient slug, on every view
saltPorkFull.nutrients['tryptophan'];  // 0.017  — any of the 149 nutrients, by name
```

**Bracket access is the universal form.** `nutrients['name']` reads — and
autocompletes — any of the 149 nutrients, including names with spaces or
punctuation (`nutrients['fatty acids, total monounsaturated']`) and localized
names (`nutrients['たんぱく質']`). Dot access is a convenience for keys that are
valid identifiers — the core-nutrient slugs (`nutrients.protein`) and simple names
(`nutrients.tryptophan`); for everything else, use brackets. Both autocomplete,
so let the editor complete the key and it picks the right form.

Under `noUncheckedIndexedAccess`, a *known* key (anything the editor
autocompletes) reads `number | null`, but a *dynamic* key built at runtime
(`nutrients[someVar]`) widens to `number | null | undefined` — the type can't
prove an arbitrary string is one of the food's nutrients. Prefer the
autocompleted key; for genuinely dynamic lookup, narrow the `undefined` (or use
the `./nutrients` index, whose `NutrientRef | undefined` says the same thing).

On a localized `/full` view the keys are the local-language names — core
nutrients and extras alike — so the same map reads in the package's language:

```ts
// bind it however you like — あんず or apricot, same module:
import あんず from '@illeatmyhat/pantry-l10n-ja-jp/sr/apricots-raw/full';

あんず.nutrients['たんぱく質'];      // 1.4    — core nutrient, localized
あんず.nutrients['トリプトファン'];  // 0.015  — extra nutrient, localized
あんず.nutrients.protein;           // 1.4    — the stable slug still works
```

A food's keys are its own language plus the core-nutrient slugs. For cross-lingual or
tagname lookup — a nutrient by its English name in a Japanese package, or by its
INFOODS tagname — each package also ships a `./nutrients` index:

```ts
import nutrients from '@illeatmyhat/pantry-l10n-ja-jp/nutrients';

nutrients['tryptophan'];      // { id: 1210, tagname: 'TRP_G', unit: 'G', name: 'トリプトファン' }
nutrients['トリプトファン'];   // the same ref, by Japanese name
nutrients['trp_g'];           // the same ref, by INFOODS tagname
```

Keys are case-sensitive (lowercased Latin, CJK as-is) — the one constraint of
making an object index also autocomplete on its keys.

### Nutrient quality (on `/full`)

Each extra nutrient row on a `/full` view carries how USDA arrived at the
number, so a quality-conscious consumer can tell a measured value from an
imputed one:

```ts
const trp = saltPorkFull.remaining_nutrients?.find((n) => n.name === 'Tryptophan');
trp?.amount;       // 0.017
trp?.dataPoints;   // 0    — analytical sample count; 0 means NOT directly measured
trp?.derivation;   // null — SR states no method here

const folate = saltPorkFull.remaining_nutrients?.find((n) => n.name === 'Folic acid');
folate?.amount;     // 0
folate?.derivation; // 'Assumed zero (Insignificant amount or not naturally occurring …)'
```

`dataPoints` is always present (`0` = calculated/imputed/assumed); `derivation`
is one of USDA's methods (`'Analytical'`, `'Calculated'`, `'Assumed zero …'`, …)
or `null` where SR states none. These ride the existing `extra` leaf, so they
cost nothing on a plain `core` import.

## Measuring — units → grams

SR's one universal axis is **mass**: every nutrient amount is per 100 g. To turn
"1 cup" or "2 apricots" into grams, `measure(food)` reads what the food actually
offers — it never guesses a unit string:

```ts
import { measure } from '@illeatmyhat/pantry';
import apricots from '@illeatmyhat/pantry/sr/apricots-raw/full';

const m = measure(apricots);
m.options();              // [{label:'cup, halves',grams:155}, {label:'apricot',grams:35}, …]
m.toGrams(2, 'apricot');  // 70   — a food-specific handle from options()
m.toGrams(1, 'oz');       // 28.35 — a canonical unit (autocompletes)
m.toGrams(1, 'cup');      // null  — apricots have no density, honestly nothing to derive
```

Two kinds of unit bridge onto grams:

- **Canonical units** — a small fixed set of mass (`g`/`oz`/`lb`) and volume
  (`ml`/`tsp`/`tbsp`/`fl oz`/`cup`/…). They're the same for every food, so
  they're a literal `MeasureUnit` type and **autocomplete**. Volume needs the
  food's `density` (`null` ⇒ those conversions return `null`); mass is direct.
- **Food-specific handles** — the USDA portion rows (`apricot`, `cup, sliced`,
  `medium (7" to 7-7/8" long)`). There are ~1,867 of these across the dataset,
  mostly food-local, so they are **not** typed — you read them from
  `options()` at runtime (a UI picker, a loop) and pass a label back.

When a food has a density, volume conversions work and you can go back the other
way with `toVolume`:

```ts
import butter from '@illeatmyhat/pantry/sr/butter-salted/full';
const bm = measure(butter);
bm.toGrams(1, 'cup');           // 227   (via density)
bm.toVolume(100, 'g', 'cup');   // 0.44  (grams → cups, via density)
```

What pantry can't invent is which size is "one banana" — SR carries five size
buckets and an NLEA serving, not a canonical unit. That choice, where the data
is ambiguous, stays a consumer assertion (an overlay with a `basis`), the same
way a hand density is. Pantry reports the handles SR actually carries; the
verdict is yours.

## Density

`core.density` is derived mechanically wherever SR Legacy carries a usable
volume portion — a `{ density_g_per_ml, citation }` you can trust back to a
USDA cup/tablespoon row:

```ts
import butter from '@illeatmyhat/pantry/sr/butter-salted';
butter.density;  // { density_g_per_ml: 0.959…, citation: { unitName: 'cup', gramWeight: 227, … } }
```

The `citation` is the provenance signal: a USDA-derived density always carries
one, a density you state via `derive`/`defineFood` never does — so
`density.citation === undefined` is exactly "author-asserted, see `provenance.basis`".

But SR has no volume row for most foods, so **density is `Density | null`, and
`null` for ~70% of the dataset** (2,344 of 7,793 have it). `null` means "SR has
nothing to derive from" — not zero, and not a bug:

```ts
import apricots from '@illeatmyhat/pantry/sr/apricots-raw';
apricots.density;  // null
```

But before you reach for your own number, check the `/full` view — SR often has
**direct measures** even when a density can't be derived. apricots has no
density, yet its portions turn household amounts straight into grams (which is
exactly what `measure()` reads):

```ts
import apricotsFull from '@illeatmyhat/pantry/sr/apricots-raw/full';

apricotsFull.portions;
// [ { modifier: 'cup, halves', gramWeight: 155 },
//   { modifier: 'apricot',     gramWeight: 35  }, … ]
```

`portions` (USDA household measures → gram weights) ride on every `/full` view
and exist for 97% of foods — often a better answer for "2 apricots" or "1 cup,
sliced" than a density anyway. Only when neither density nor a fitting portion
exists do you state your own, in your overlay like any other fact — `derive`
requires a `basis`, so the number stays traceable:

```ts
import { derive } from '@illeatmyhat/pantry';

export default derive(apricots, {
  density_g_per_ml: 0.55,
  basis: 'measured 1 cup chopped ≈ 130 g',
});
```

Pantry won't invent densities for you (that's an opinion, not a fact) — but the
overlay path is one call, and a defined food's density is just as typed as a
derived one.

## Localization

A localized module arrives with the nutrition inside — importing it gives you
a `Food` whose name, aliases, errand, and notes are in the target language and
whose nutrient facts ride along unchanged:

```ts
import あんず from '@illeatmyhat/pantry-l10n-ja-jp/sr/apricots-raw'; // or: import apricot from …

あんず.name;     // 'アプリコット、生' — the USDA description, faithfully translated
あんず.aliases;  // ['あんず', 'アプリコット', '杏'] — common Japanese names for the same food
あんず.errand;   // { store: 'primary', section: 'produce' } — which trip, and the shelf within it
あんず.notes;    // market availability, written in Japanese
```

> The launch locales (en-US, ja-JP, zh-CN) are **complete**: every one of the
> 7,793 foods is translated in each. A future locale may ship incrementally —
> when in doubt, feature-detect with the locale's `./search` index (below)
> rather than assuming a food is present.

The `errand` and the nutrient facts are keyed by **stable English identifiers**
(`{ store: 'primary', section: 'meat' }`, `nutrients.protein`) so the data
shape is identical in every locale. To render those identifiers in the local
language, each locale package ships a `./labels` table and the toolkit gives
you two one-call resolvers:

```ts
import labels from '@illeatmyhat/pantry-l10n-ja-jp/labels'; // { sections, stores, nutrients, coreBySlug }
import { localizeErrand, localizeNutrients } from '@illeatmyhat/pantry';

localizeErrand(あんず, labels);    // { store: 'スーパー', section: '青果' }
localizeNutrients(あんず, labels); // [{ id: 1008, name: 'エネルギー（kcal）', amount: 48, unit: 'kcal' }, …]
                                  // the 14 core nutrients always; + the ~135 extras on a /full view
```

`localizeErrand` returns `null` for a non-retail food (`errand: null` — fast
food, subsistence) and falls back to the raw slug for a coined section a
locale hasn't labeled, so a render never leaves a blank. `localizeNutrients`
returns the 14 core nutrients in label order (amount `null` where SR has no
row) and appends the long tail when the food is a `/full` view.

Nutrient names cover all 149 SR nutrients (14 core + 135 extra), keyed by
USDA nutrient id; en-US uses the FDA Nutrition Facts wording, and other locales source
their names from the market's national food-composition standard. Adding a
locale is documented in [docs/adding-a-locale.md](docs/adding-a-locale.md) —
it is a table row plus data files, never a code change.

Localization can be incremental by design: a food not translated for a locale
simply has no module there, so importing it is a plain `ERR_MODULE_NOT_FOUND`
(missing means missing). The launch locales carry all 7,793 foods, so nothing is
missing today — but if you target a partial future locale, feature-detect before
importing to tell "not localized yet" from a typo. The locale's `./search` index
lists exactly what it covers, and the core `manifest.json` lists all 7,793:

```ts
import jaIndex from '@illeatmyhat/pantry-l10n-ja-jp/search';
const localized = jaIndex.some((e) => e.slug === slug); // in the locale? safe to import
```

## Search & the package index

`searchFoods` (and the `pantry search` CLI) do a basic English substring match
over the manifest — enough to find a slug to import, with no extra import. For
real search, pantry ships the **data** and lets you bring your own matcher: each
locale package exposes a `./search` index — an array of `IndexEntry`
(`{ slug, fdc_id, name, aliases }`) for every localized food, in the package's
language. It ships as a plain JS module (no `with { type: 'json' }`) and is
typed, so one import gives you searchable — or enumerable — data:

```ts
import jaIndex from '@illeatmyhat/pantry-l10n-ja-jp/search'; // readonly IndexEntry[]

// any matcher you like — substring, Fuse.js, a vector store:
const hits = jaIndex.filter((e) =>
  [e.name, ...e.aliases].some((s) => s.includes('あんず')),
);
hits[0].slug; // 'apricots-raw' → import '@illeatmyhat/pantry-l10n-ja-jp/sr/apricots-raw'
```

The index is also the locale's coverage list — iterate it to enumerate or batch
over exactly the foods a locale carries. Pantry stays out of the ranking
business: the index is the contract, the algorithm is yours.

## Building (contributors)

Generated output is never committed — it builds from the vendored, checksum-pinned
USDA zip in [`data/`](data/):

- `npm run build` — emit the full core tree (all 7,793 foods) to `generated/`.
  The repo root then resolves as a working package.
- `npm run build:packages` — stream the four publish tarballs (core + the three
  locale packages) into `dist/packages/`.
- `npm run build:dev` — emit a small **aligned slice** loose to `generated/`:
  the ~40 foods that have a localization baseline, as the core tree *and* every
  locale tree (`generated/l10n/<tag>/`), so each food sits side by side in core,
  en-US, ja-JP, and zh-CN. Also compiles the toolkit (`dist/toolkit`), so the
  tree is complete. Use it to read localized output on disk instead of unpacking
  tarballs. It clobbers `generated/` with the slice — re-run `npm run build` to
  restore the full tree.

`npm test` runs the invariant suite; `npm run typecheck` and `npm run verify:types`
guard the types (the latter against a real installed consumer).

## Status

Generator, toolkit, and localization are built and tested: the full module tree
generates reproducibly from the vendored zip (invariant suite included), and
`derive` / `defineFood` / `localize` / `measure`, the YAML overlay loader, and
`pantry search` all work against it. The launch locales (en-US, ja-JP, zh-CN)
are complete — all 7,793 foods translated and curated in each.

## License

Code: [MIT + NO CLAUDE (MITNC-1.0)](LICENSE). The SR Legacy data is a work of the United States
Government (USDA Agricultural Research Service) and is in the **public
domain**; the vendored distribution in `data/` is unmodified and
checksum-pinned.
