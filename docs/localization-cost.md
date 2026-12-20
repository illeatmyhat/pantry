# Localizing the full dataset — cost and model choice

Reference for the eventual production run that translates all **7,793 SR foods**
into a locale on a frontier model. Day-to-day and bulk work runs on the local
GPU (`scripts/translate/run.ts`) and on in-harness research agents; this doc is
the paid-batch playbook — what we learned, so the full run spends correctly
without re-discovering it.

This is planning/reference, not settled architecture (which lives in
[`DESIGN.md`](../DESIGN.md)).

## The task contract is model- and runner-agnostic

One prompt, one JSON schema, one `validateShape` validator
(`scripts/translate/task.ts`). The model and the runner are interchangeable
behind it:

- **Local GPU** — `scripts/translate/run.ts` (Qwen via Ollama). Free; the
  default for bulk and iteration.
- **Frontier via the Anthropic Message Batches API** — paid; for a
  production-quality full run.

JSONL is the wire format (append-safe crash/resume, streamable collect);
results import into `l10n/baseline/<slug>.yaml` before review/emit.

## Tier the run — don't pick one model for everything

The central cost lesson: a full localization is **not** one model over 7,793
foods. Most foods are plain, unbranded staples where a cheap model is
indistinguishable from Opus; a minority carry the real translation difficulty.
`scripts/translate/router.ts` partitions the manifest into two tiers so Opus
money is spent only where it changes the answer. The partition is a flat
literal — auditable, and adjustable, *before* any spend.

A food goes to the **strong (Opus) tier** for one of two reasons; everything
else is cheap-tier:

1. **It's branded** (`looksBranded`: an ALL-CAPS token like `KEEBLER` / `HEINZ`,
   or a known mixed-case brand like `Pillsbury` / `Gerber`). A branded food
   carries market-specific retail judgment — whether it's sold in the market at
   all (`brand → null`), and whether it's a specialty-shop item — which a cheap
   model gets wrong.
2. **Its category is in `OPUS_CATEGORIES`:**
   - **Animal protein** — Beef, Pork, Lamb/Veal/Game, Poultry, Finfish &
     Shellfish, Sausages & Luncheon Meats. Cut and species naming diverges hard
     across markets (chuck → 肩ロース, top round → 牛もも肉; fish/shellfish
     nomenclature even more so).
   - **Prepared / non-retail-prone** — Fast Foods, Restaurant Foods,
     Meals/Entrees/Sides, Baby Foods, American Indian/Alaska Native Foods. The
     errand is often `null` and the value lives in judgment-heavy notes.

So the headline per-model figures below are the cost of running *everything* on
one model — an upper bound. The production run pays Opus rates only for the
branded + animal-protein + prepared slice and cheap rates (or the free local
GPU) for the long tail of staples.

## Why the cheap tier can't just be cheaper-then-reviewed

A head-to-head found a cheap model **matched Opus on errand routing** (store +
section) but **failed on aliases and notes** — and the failure mode is the
trap: literal-katakana cut names like チャック角切り ("chuck cubed") instead of
the real Japanese cut name. Critically, **that failure is invisible to
`strays.ts`**, which only checks store/section vocabulary. The obvious quality
gate passes a food whose everyday-name field is garbage. So for the foods whose
value is in naming and market guidance, you cannot cheap-out and catch the
misses afterward — they have to be generated right the first time, which is why
they route to Opus up front.

## Translation gotchas worth preserving

Encoded as per-locale `nameHints` in `scripts/translate/locales.ts`; these are
the kind of trap a cheap model falls into and a strong model needs steering on:

- **ja-JP — `"fresh"` on meat means UNCURED, not raw.** Never render it as 生
  when the item is cooked. (Paired with `"raw"` = 生, `"drained solids"` =
  固形分のみ, and keeping the taxonomic comma structure with 、/・.)

## Measured full-run cost (one locale, all 7,793 foods, one model)

Test batches via the Anthropic Message Batches API, at batch rates
(approximate — upper bounds, since the tiered run only sends a slice to Opus):

| Model | Full run (7,793 foods) |
|---|---|
| Haiku | ~$13 |
| Sonnet | ~$40 |
| Opus | ~$100 |

**Opus uniquely held terminology consistent across sibling foods** — the same
ingredient family rendered the same way across all its variants; Haiku and
Sonnet drifted, producing siblings that read as different ingredients. For the
strong-tier foods, that cross-sibling consistency is the deciding factor, not
the headline price.

## Validation evidence

The preferential-vocabulary contract was validated on **120 fresh foods**
(Opus 4.8, ~$1.50/run at batch rates). With the purchasable-form prompt rule
("a cooked steak gets the raw steak's errand; `null` only when no form is sold
at retail"), `errand: null` landed on exactly the non-retail classes (fast
food, subsistence), and only 3 off-vocabulary strays remained — all sensible
coinages, surfaced by `strays.ts`. This is the per-run cost and quality shape a
full run scales from.

## When a paid full run is worth it

- Shipping a new locale to production quality, where sibling-consistency and
  correct cut/brand naming matter more than the local model can guarantee.
- A correctness or vocabulary change that invalidates a whole locale's baseline
  and needs regenerating in one consistent pass.

Until then, the local GPU path plus targeted subagent research carry the load
at no API cost.
