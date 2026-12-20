# Design

The authoritative design spec for `@illeatmyhat/pantry` — how it works and why
this shape is right. Each section states the rule, how it works, and why it
beats the alternative. The *argument* behind each decision — the alternatives
weighed, the order they were settled — lives in the grill
([illeatmyhat/recipes#14](https://github.com/illeatmyhat/recipes/issues/14))
and in git history; this file is the settled state, kept current.

## What pantry is

One package shipping exactly three things:

1. **`/sr/<slug>[/full]`** — the 7,793 SR Legacy foods as generated modules.
   Immutable forever: the dataset is retired (final release April 2018).
2. **`/l10n/<locale>/sr/<slug>[/full]`** — locale surfaces for the raw SR
   foods: faithful translated names + aliases (complete for every shipped
   locale), plus optional per-market store geography (`{store, section}`) and
   availability notes that grow over time.
3. **The toolkit at the root** — `derive`, `defineFood`, `localize`,
   `localizeErrand` / `localizeNutrients`, `measure`, `searchFoods`, and the
   `Food` interface every layer speaks.

**The root (`.`) is browser-safe and dependency-free.** The only
Node/`yaml`-backed piece, the YAML-overlay loader, ships at the `./overlay`
subpath rather than the barrel — so `import { derive }` never drags `yaml` +
`node:fs` into a web bundle. Bundling them through the barrel is 114 KB of
dead weight and breaks browser builds outright; the subpath keeps the cost on
the consumers who actually parse YAML.

**Pantry never ships curated entries.** Friendly names ("guanciale"), proxies,
hand densities, and their locale files live in consumer repos, authored
against the toolkit. Overlays are ordinary modules following the `Food`
interface, so anyone may publish their own — the capability needs no blessing
from pantry.

## Invariants

The load-bearing rules. Code that violates one is wrong by definition; each is
detailed in its section below.

> **The leaf/view law.** Every generated module is either a **leaf of unique
> data** or a **view that composes leaves by reference. No view ever inlines
> another's bytes.**

- **`/sr/**` content never changes within a major.** The data is retired and
  cannot move; a slug change is therefore a major version.
- **Slugs are mechanical and collision-checked.** The generator hard-fails on
  any drift from the one known collision (the pancake tripwire) — drift means
  a generator bug, because the data cannot change.
- **Generated output is never committed.** Everything rebuilds byte-identically
  from the checksum-pinned vendored zip.
- **Stating anything SR didn't requires a `basis`.** Pantry enforces *stated
  provenance*, never a sourcing policy.
- **`l10n/ground-truth/` is human-authored and wins over any machine output.**
  It is the durable overlay that survives every regeneration.

## Identity and module shape

**The primary key is a mechanical description-slug** (`pork-cured-salt-pork-raw`).
All 7,793 descriptions are unique as strings; slugification produces exactly
**one collision** — "Pancakes, whole wheat, dry mix, incomplete" (171853) vs
"Pancakes, whole-wheat, dry mix, incomplete" (172776).

- **The slugifier is a fixed pipeline**: lowercase → `&`→` and ` → `%`→
  ` percent ` → NFKD → strip `\p{M}` → non-alphanumeric runs → `-` → trim
  hyphens. Changing any step changes slugs, which is a major.
- **Collisions resolve by appending `-<fdcId>` to every collider.** The
  generator asserts the observed collision set equals the known pair exactly
  and hard-fails otherwise — a tripwire for generator bugs, since the frozen
  data can't introduce a new collision.
- **Pantry never invents names.** The USDA description is data; a chosen name
  is an overlay act, not a generated field.

**`fdc_id` routes are `exports`-map aliases, not physical files.** They resolve
to the same modules as the slug routes. Measured on the full 23,379-file
package: +7,793 physical re-export files cost ~15 s of extra `npm install`
(45 → 60 s) for the same logical surface, while +7,793 `exports` entries
(~550 KB `package.json`) cost ~1 s install and ~9 ms cold-import overhead, with
an identical tarball. The exports map wins on every axis.

**Leaves and views.** Each food's data splits into leaves that views compose by
reference, so any combination pays each leaf exactly once:

- `core` — the **14 core nutrients** + identity (description, fdc_id, category)
  + **mechanically derived density**.
- `extra` — the **135 extra nutrients** plus conversion factors and portion
  measures.
- `<locale>` strings — that locale's surface for the food.

```
sr/<slug>                       = core
sr/<slug>/full                  = core + extra        (full IMPORTS core)
l10n/<loc>/sr/<slug>            = core + strings
l10n/<loc>/sr/<slug>/full       = core + extra + strings
l10n/<loc>/sr/<slug>/strings    = strings leaf (compose-it-yourself)
```

**`full` is `{ ...core, ...extra }`.** The extra leaf names its rows
`remaining_nutrients` so the spread never clobbers `core.nutrients`; only
`fdc_id` overlaps, with the same value on both sides.

## Nutrients

**The 14 core nutrients are the US Nutrition Facts set** — an externally
defined subset, not pantry's taste. The set takes its name from the leaf that
carries it (`core`), which frees "label" for its one honest meaning: the FDA
display string (`CoreNutrientDef.label`, `"Total Fat"`).

The core-nutrient ↔ SR nutrient-id mapping (`src/toolkit/food.ts`,
`CORE_NUTRIENT_SET`), verified against the distribution: calories 1008 (kcal),
fat 1004, saturated_fat 1258, trans_fat 1257, cholesterol 1253 (mg), sodium
1093 (mg), carbohydrate 1005, fiber 1079, sugars **2000** ("Sugars, Total" —
the NLEA row 1063 never appears in SR), protein 1003, vitamin_d **1114 in mcg**
(the IU row 1110 covers 4 fewer foods, and IU is the legacy unit), calcium
1087, iron 1089, potassium 1092.

- **Cores are always structurally complete** (all 14 keys present). Only
  calories/protein/fat/carbohydrate cover all 7,793 foods; every other key is
  `null` where SR has no row — `null` means "no SR row," never zero.
- **The 135 extras are everything else.** The frozen dataset has 149 distinct
  nutrients (14 core + 135 extra), pinned by the invariant suite.
- **`/full` extra rows carry USDA quality**: `dataPoints` (analytical sample
  count, always present; `0` = not directly measured) and `derivation`
  (`'Analytical'` / `'Calculated'` / `'Assumed zero …'`, `null` where SR states
  none). In SR these are populated 100% and 72%; the other `food_nutrient`
  columns (`min` 15%, `median`/`footnote`/`min_year` 0%) are empty and stay
  dropped. Quality rides the existing `extra` leaf, so it costs nothing on a
  `core` import. The core nutrients stay a flat amount map (dot-access +
  autocomplete); quality is `/full`-only.

### One name-keyed map, and the names autocomplete

**A food's `nutrients` is a single name-keyed map.** The 14 core-nutrient slugs
are always present; a `/full` view additionally keys the 135 extras by name,
and a localized `/full` view keys core nutrients and extras by the locale's
names (`nutrients['たんぱく質']`). Chosen over a `nutrientAmount(food, ref)`
accessor: property access with editor autocomplete is what a consumer wants.

- **Every `/full` key is present, `null` when SR has no row.** The extra
  keyspace is padded to the package's full name set, uniform with the core
  nutrients, so the `number | null` `.d.ts` is honest — an absent nutrient
  reads `null`, never `undefined`. (`full.d.ts` lists the extras as literal
  members, which `noUncheckedIndexedAccess` does not widen; without padding the
  type would silently over-promise presence.) The pad is a runtime merge over a
  shared `nutrient-keys.js` leaf (core) or `labels.nutrients` (locale); the
  extra leaf still stores only present rows, so no bytes are duplicated.
- **The keyspace has one source.** `coreFullNutrientNames` /
  `localeFullNutrientNames` (`nutrient-dictionary.ts`) produce the names the
  `.d.ts` declares, and the emitted inline `/full` merge keys by those same
  names — type and runtime cannot drift. The localized core-nutrient keys reach
  the no-toolkit-import inline view through a `coreBySlug` map (core-nutrient
  slug → localized name) on the shipped `labels.js`. A locale's `/full` types
  emit only when its nutrient table is complete, so a pending locale never
  ships an over-promising type.
- **Key breadth on the food is the package's language plus the core-nutrient
  slugs.** Cross-language access (an English key on a ja food) and INFOODS-
  tagname lookup go through a separate shipped `./nutrients` INDEX (id → ref,
  keyed by en name + localized name + tagname + slug), never by widening every
  food — keying 7,793 modules with all languages would bloat them. The index is
  the cross-lingual lookup; the food is the local read.
- **Keys are case-sensitive** (lowercased Latin, CJK as-is): an object index
  cannot be both case-insensitive and autocomplete on its keys.

**Autocomplete is delivered by a per-package ambient `.d.ts` wired into the
exports map's `types` condition.** A single static `.d.ts` per view
(`core.d.ts`, `full.d.ts`, `nutrients.d.ts`) serves every slug; the `types`
condition on a wildcard subpath resolves in a real NodeNext consumer (pinned by
`npm run verify:types`). Chosen over ambient `declare module` globals, which
depend on the consumer's tsconfig pulling the file into its program. The
narrowed type is an INTERSECTION with the open base (`NutrientAmounts` /
`NutrientIndex`), never a closed object: the literal members make real keys
autocomplete while the base index signature keeps the value assignable to
`Food` (so `derive(saltPorkFull, …)` and every toolkit function still accept
it) and keeps dynamic string lookup legal. fdc alias routes stay plain string
targets (untyped); the slug and `/full` routes are the typed surface — typing
7,793 aliases as `{types, default}` objects would roughly double the manifest.

## Density

SR Legacy has no density column but carries the raw material in
`food_portion.csv` volume measures. **Core density = `gram_weight ÷
volume-in-ml`, by a fixed generator rule.** The rule is a one-time judgment
frozen in the generator; per food it is arithmetic.

- **Every portion row has `measure_unit_id` 9999**, so the measure is the
  free-text `modifier`. A row qualifies only when that modifier **exactly
  equals** a plain volume term (case-insensitive): ml, milliliter, liter, cubic
  centimeter, cubic inch, tsp, teaspoon, tbsp, tablespoon(s), fl oz, cup, pint,
  quart, gallon — converted at exact US-customary ml.
- **Qualified portions** ("cup, chopped", "cup (8 fl oz)") **are excluded by
  rule**: qualified text means bulk/derived measures, and exact match keeps the
  rule auditable.
- **Multiple qualifying portions reconcile by lower median** of per-row
  densities (ties broken by portion id), so the cited row always exists.
- **Known-bad rows are excluded by id, never by a plausibility band.** Real
  foods reach 0.0135 g/ml (freeze-dried chives), so any band tight enough to
  catch errors would eat real data. The frozen dataset has exactly one bad row:
  portion 92790 (Pregestimil, fdc 173527), which claims "100 ml = 1 g".
- **No qualifying portion ⇒ `density: null`**, and every derived value cites
  the portion row that produced it.

Frozen outcome, pinned by the invariant suite: **2,344 foods derive a
density**, all inside (0.013, 1.97) g/ml. Hand-estimated densities are consumer
overrides (`basis` required).

## Measure

**`measure(food)` is the measure→grams primitive — read a menu, never guess a
unit string.** SR's only universal axis is mass (every amount is per 100 g);
there is no universal serving unit (NLEA covers just 2.5% of foods and
degenerates — spray oil rounds to 0 kcal). So `measure(food)` exposes
`options()` — a uniform `{label, grams}[]` menu unifying the food's USDA
portion rows (`apricot` → 35) with canonical volume units synthesized from
`density` — plus `toGrams` / `toVolume`. It lives in the browser-safe barrel.

- **Two unit tiers, mirroring the nutrient split.** A small fixed `MeasureUnit`
  set (mass `g`/`oz`/`lb`, volume `ml`/`cup`/…) is a literal type that
  **autocompletes** and is universal. The ~1,867 free-text portion modifiers
  (1,073 of them singletons, mostly food-local) are **not** typed — they'd need
  7,793 per-food `.d.ts` files, the same manifest-doubling bloat rejected for
  fdc aliases — so they're read from `options()` at runtime.
- **Volume conversions need `density`** and return `null` without it.
- **The canonical "one whole banana" stays a consumer assertion** (overlay,
  `basis`). SR carries five size buckets plus an NLEA serving, not a canonical
  unit, so picking one is opinion, not data — the same provenance class as a
  hand density.

## Localization

**Launch coverage is complete**: faithful structured translations of all 7,793
USDA descriptions plus common aliases, per shipped locale (ja-JP, zh-CN first),
LLM-translated with a review pass and stated provenance. Friendly renames are
curation and stay consumer-side, exactly as in English.

- **Locale keys are BCP-47 everywhere** — a locale is a language *and* a market;
  `zh` alone names neither. The locale set is open: generation is driven by a
  locale table (`scripts/translate/locales.ts` — tag, language, market,
  translation hints, section vocabulary), so adding a locale is adding a row.
  `en-US` (canonical) + `ja-JP` + `zh-CN` is the launch instance, not a limit.
- **`errand` is the per-locale shopping router**:
  `{store: primary|specialty|online, section}` — which trip, then the shelf walk
  within that store. Section vocabularies are per-locale, discovered from the
  data (free-text open-coding over a stratified sample → human-reviewed
  canonical set) rather than one prescriptive global enum that forces wrong
  fits, and verified against real store signage.
- **The section vocabulary is preferential, not a closed enum.** The schema
  constrains `store` only; the prompt tells the model to prefer the per-locale
  slugs and to coin a short snake_case slug when nothing honestly fits — never
  to force a bad fit. Off-vocabulary answers surface post-generation
  (`strays.ts`); each stray is corrected (ground-truth) or adopted into the
  vocabulary.
- **Non-retail foods get `errand: null`** — no parking slugs. SR contains
  restaurant/fast-food items, industrial ingredients, and subsistence foods
  that no store section honestly fits. `errand` keeps exactly one meaning (the
  section you walk to), and `null` is the honest, filterable value ("no store
  sells this," not "unknown"). The model judges retail availability per market.
- **Pantry never generates brand recommendations.** Brand fit is cuisine
  context (Kikkoman for Japanese fried rice, Pearl River Bridge for Chinese) —
  consumer curation via the `brands` field. The only generated brand datum is
  the top-level `brand` extracted from the USDA description (identity, a fact).
- **No availability level** — it would be redundant with `errand.store`; market
  guidance lives in free-text `notes` per locale.
- **The en-US name is the USDA description, copied mechanically** — never
  round-tripped through a model, which risks silent copy-editing.
- **Missing means missing.** An l10n module that doesn't exist fails the
  consumer's build at import time; no English fallback ever leaks into another
  locale's surface.

### Localized strings live in data, keyed by stable identifiers

**Every localized display string lives in data, keyed by a stable identifier;
the toolkit resolves it.** A locale package ships one `labels.js` (`./labels` =
`{ sections, stores, nutrients, coreBySlug }`), and the toolkit gives two
one-call resolvers: `localizeErrand(food, labels)` (`{store, section}` slugs →
精肉 / スーパー, `null` for non-retail, slug fallback for a coined stray) and
`localizeNutrients(food, labels)` (nutrient → local name). No localized string
ever lives in a script.

- **Section signage and store-trip labels both live in the frozen vocabulary
  YAML** (`l10n/vocabulary/<tag>.yaml`: `sections` + `stores`), giving one
  signage review surface per locale.
- **Nutrient names are localized via an id-keyed table, not by localizing the
  keys.** `core.nutrients` keys and the extra rows' ids are the structural
  contract — identical in every locale — so they never translate;
  `labels.nutrients` maps the stable USDA nutrient id → localized name.
  - **en-US is generated** from the zip (`nutrient-dictionary.ts`): FDA
    Nutrition Facts wording for the 14 core ids ("Total Fat", not USDA's "Total
    lipid (fat)"), USDA names for the 135 extras. Never committed, same rule as
    cores.
  - **Other locales source names from the market's national food-composition
    standard** (Japan MEXT tables, China GB 28050 / CFCT, …), stored in a
    committed overlay `l10n/nutrients/<tag>.yaml` (id → name + `basis`), with
    the INFOODS tagname as the provenance anchor.
  - **Tripwire**: a locale's nutrient table is either empty (`pending`) or
    covers *exactly* the 149 dataset ids — a gap or a stale id fails the build.
  - Units (kcal/g/mg/mcg, USDA tokens) are international and do not localize.
- **Adding a locale is documented** in `docs/adding-a-locale.md`: a BCP-47 table
  row plus the vocabulary, nutrient, baseline, and ground-truth data files —
  never a code change to prose.

### Localized search ships as data, not an engine

**Each locale package ships a `./search` index — the data, not a ranking
algorithm.** The index is an `IndexEntry` array (`{slug, fdc_id, name,
aliases}`) for every localized food, emitted as a typed `index.js`, and the
consumer brings their own matcher (substring, fuzzy, or vector). `searchFoods`
plus the `pantry search` CLI stay the trivial English default over the
manifest.

- **`./search` and `./labels` ship typed, never `any` or raw JSON.** `./search`
  is `index.js` (`export default <JSON>`, typed `readonly IndexEntry[]`), not
  `search.json`, so a plain default import resolves with no
  `with { type: 'json' }` attribute. `./labels` carries a `types` condition (a
  one-line ambient `.d.ts` declaring the default as `LocaleLabels`, imported
  from the core peer). The row type is **`IndexEntry`** — the index serves
  enumeration and bulk iteration, not only search.
- **`CoreNutrientLabels` is internal**, not a public export: it is plumbing for
  the inline localized `/full` merge. The combined `LocaleLabels` is the type
  consumers name, and it carries the `coreBySlug` field that bridges
  core-nutrient slugs to localized names.

## Adding on top — the consumer contract

```ts
// consumer repo: foods/guanciale.ts
import saltPork from '@illeatmyhat/pantry/sr/pork-cured-salt-pork-raw';
import { derive } from '@illeatmyhat/pantry';

export default derive(saltPork, {
  name: 'guanciale',
  density_g_per_ml: 0.9,
  nutrients: { sodium: 1600 },   // field-level overrides ALLOWED
  basis: 'cured-jowl correction; producer labels cluster ~1400-1800mg',
});
```

- **`derive(source, patch)` is naming, aliasing, proxying, and patching as one
  act; `defineFood({...})` is standalone foods SR lacks.** Both return the same
  `Food` shape plus a provenance record (source, overrides, basis).
- **`basis` is schema-required** the moment an entry states anything SR didn't.
  Pantry enforces stated provenance, never a sourcing policy — field-level
  nutrient overrides are deliberately allowed; house rules like "SR only" belong
  to consumers.
- **Overlays stack; later layers win.** Localization decorates **named foods**:
  consumer-curated foods bring their own locale files (deriving guanciale from
  salt pork must not inherit salt pork's Japanese name).

**`l10n/ground-truth/` is the durable human overlay, and the only thing that
edits it is a human.** It survives every regeneration and wins over any machine
output, with `basis` doubling as the glossary-decision log. A frontier agent's
correction is the *same provenance class* as the machine baseline, so an agent
fixes machine output by editing the generated baseline directly (re-validated
through the same `validateShape` gate), never by writing ground-truth.
Corrections are invisible to consumers: the emitter merges them and strips all
internal markers, so the published surface shows no machine/human distinction.
Generation provenance stays repo-side.

## Generation and packaging

- **The USDA zip is vendored** in `data/` with a pinned SHA-256
  (`data/CHECKSUMS.sha256`) — the source artifact is hostage to nobody.
- **Only the generator is committed; generated output never is.** CI builds from
  the checksummed zip, runs the invariant suite (slug uniqueness incl. the
  pancake tripwire, core-nutrient completeness per food, portion-parse and
  density-rule sanity), and publishes. Anyone can rebuild byte-identical output.
- **Translation runs through a model-agnostic task contract** — one prompt, one
  JSON schema, one `validateShape` validator (`scripts/translate/task.ts`). The
  model and the runner are interchangeable (a local GPU via `run.ts`, or a
  frontier model); the contract is not. Stronger models earn their cost only
  where terminology must stay consistent across sibling foods.
- **The stored baseline is per-food YAML; JSONL is the wire format only.** JSONL
  earns its keep during generation (append-safe for crash/resume, streamable for
  collect and the progress watcher) and is hostile for stored data. Collect
  output is imported into `l10n/baseline/<slug>.yaml` (`baseline.ts import`) and
  committed: one readable file per food, so an agent fix is a one-file git diff.
  Failed rows are never stored (retry-queue material); transient wire metadata
  (tokens, ms) is dropped. The baseline tree is one file per food regardless of
  locale count — constant file count beats 30× files on every measured axis.
- **The package splits per locale up front, publishing per locale is a later
  choice.** Each `generated/l10n/<tag>/` tree is a publishable
  `@…/pantry-l10n-<tag>` package: emit writes its `package.json` (files, exports
  incl. fdc aliases, core peer pinned in version lockstep — safe precisely
  because `/sr/**` never changes within a major), locale views import core
  leaves via the bare specifier (`@…/pantry/sr/<slug>`, extensionless so the
  exports map appends `.js`), and emit syncs the root `package.json`. The choice
  between one fat package (subpath imports; unused locales are already free at
  runtime, the only cost is install time) and scoped companion packages declared
  as optional peers (the npm spelling of `pantry[ja]`) is made at `npm publish`
  time, not by a refactor. `tests/consumer.test.ts` proves the shape with a real
  child-node consumer resolving through `node_modules`.

## Versioning and licensing

- **Semver**: major = any existing import path or module shape breaks (a slug
  changing is a major); minor = new generated surfaces, toolkit features, or
  new/corrected locale coverage; patch = code-only fixes. Standing invariant
  regardless of version: **`/sr/**` content never changes within a major.**
- **Licensing**: code (generator + toolkit) is MIT. SR Legacy data is a work of
  the United States Government (USDA ARS), public domain; the vendored
  distribution is unmodified.

## First consumer

[illeatmyhat/recipes](https://github.com/illeatmyhat/recipes) is the first
consumer: its `db.ts` resolves through pantry plus an in-repo overlay, and
`data/ingredients/` is overlay entries + locale files. Its existing cores are
the overlay seed — every cited `fdc_id` becomes a `source`, every proxy comment
a `basis`, every hand density an override.

## Open questions

- **Transliteration** (kana/romaji/pinyin search — "anzu" → あんず) is deferred
  until a consumer needs it.
- **Whole-dataset/bulk nutrient access** stays deferred: `manifest.json` and the
  per-locale `./search` indexes already give cheap enumeration; a bulk *nutrient*
  table isn't worth the leaf until a consumer needs it.
- **LanguaL facets** as a further food-level translation-provenance anchor
  (beyond INFOODS tagnames for nutrient names) is open.
