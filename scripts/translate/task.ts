import { LOCALES, type LocaleSpec } from './locales.js';
import type { ManifestEntry } from '../../src/toolkit/search.js';

/**
 * The translation task contract, shared by every generator (local Qwen via
 * run.ts, Claude via batch-claude.ts): same prompt, same JSON shape, same
 * validator. The model is interchangeable; the contract is not. The locale
 * set is interchangeable too — prompt, schema, and validator are all
 * derived from the locale table (locales.ts), never written by hand.
 *
 * Per locale:
 *   name      — faithful translation of the description (absent for the
 *               canonical locale: its name IS the description, copied
 *               mechanically — never round-tripped through a model)
 *   aliases   — everyday shopper names
 *   errand    — the errand router: store (which trip: primary supermarket /
 *               specialty shop / order online) + section (the shelf walk
 *               within THAT store; an online listing still has a section),
 *               or null when no store honestly sells the food in that market
 *               (restaurant menu items, industrial ingredients, subsistence
 *               foods); these get null, never a parking slug
 *   notes     — 0-2 short market-guidance sentences in that market's language
 *
 * Deliberately NOT generated: per-market brand recommendations (brand fit
 * is cuisine/recipe context — consumer curation, not a fact about the
 * food) and availability levels (redundant with errand.store).
 */
export const STORES = ['primary', 'specialty', 'online'] as const;

function localeSchema(spec: LocaleSpec): object {
  const withName = spec.canonical !== true;
  return {
    type: 'object',
    properties: {
      ...(withName ? { name: { type: 'string' } } : {}),
      aliases: { type: 'array', items: { type: 'string' } },
      // Nullable: non-retail foods (restaurant menu items, industrial
      // ingredients, subsistence foods) honestly fit no store section.
      // section is an open string: the vocabulary is PREFERRED via the
      // prompt, never enforced — the model may coin a slug when nothing
      // fits. Strays surface via strays.ts.
      errand: {
        anyOf: [
          { type: 'null' },
          {
            type: 'object',
            properties: {
              store: { enum: STORES },
              section: { type: 'string' },
            },
            required: ['store', 'section'],
            additionalProperties: false,
          },
        ],
      },
      notes: { type: 'array', items: { type: 'string' } },
    },
    required: [...(withName ? ['name'] : []), 'aliases', 'errand', 'notes'],
    additionalProperties: false,
  };
}

/** The JSON Schema for one food's translation result — brand plus a per-locale object. Enforced server-side where supported. */
export const SCHEMA = {
  type: 'object',
  properties: {
    brand: { type: ['string', 'null'] },
    ...Object.fromEntries(LOCALES.map((spec) => [spec.tag, localeSchema(spec)])),
  },
  required: ['brand', ...LOCALES.map((spec) => spec.tag)],
  additionalProperties: false,
} as const;

function localePromptSection(spec: LocaleSpec): string {
  const tag = spec.tag;
  const lines: string[] = [];
  if (spec.canonical !== true) {
    lines.push(
      `- ${tag}.name: a faithful ${spec.language} translation of the FULL structured description. ` +
        `${spec.nameHints ?? ''} Do NOT invent a friendly product name; this is a translation of the description.`.trim(),
    );
  }
  lines.push(
    `- ${tag}.aliases: 0-3 everyday names a shopper in ${spec.market} would actually use for this exact food, in ${spec.language}. Empty array if none.`,
  );
  lines.push(
    `- ${tag}.errand: the shopping errand for this food in ${spec.market}. store: "primary" if an ordinary supermarket carries it, "specialty" if it realistically requires a specialty shop${spec.specialtyExamples !== undefined ? ` (${spec.specialtyExamples})` : ''}, "online" if it realistically must be ordered. section: the shelf area within THAT store — even online listings have a section. Prefer one of these ${spec.market} section slugs: ${spec.sections.join(', ')}. Only if none honestly fits, coin a new short snake_case slug for the aisle a shopper would actually find it in — never force a bad fit. Judge store honestly: a wrong "primary" sends a shopper on a futile trip.`,
  );
  lines.push(
    `- ${tag}.notes: 0-2 short market-guidance sentences in ${spec.language} (where to find it, common substitutes). Empty array if you have nothing useful to say. Do not recommend brands — brand fit depends on the dish, not the market.`,
  );
  return lines.join('\n');
}

function shapeExample(): string {
  const locale = (spec: LocaleSpec): string => {
    const name = spec.canonical === true ? '' : '"name": string, ';
    return ` "${spec.tag}": {${name}"aliases": string[], "errand": {"store": "primary"|"specialty"|"online", "section": string}|null, "notes": string[]}`;
  };
  return `{"brand": string|null,\n${LOCALES.map(locale).join(',\n')}}`;
}

/** The system prompt for the translation task — the per-locale instructions and the exact output shape. */
export const SYSTEM_PROMPT = `You translate USDA food database descriptions and judge food retail availability across markets. Each description is a comma-structured taxonomy string (most general term first, qualifiers after), e.g. "Pork, cured, salt pork, raw".

For the given food, produce:
- brand: if the description names a commercial brand or restaurant (e.g. PILLSBURY, KEEBLER, McDONALD'S), the brand name as commonly written; otherwise null.
${LOCALES.map(localePromptSection).join('\n')}

USDA describes foods in as-consumed states ("cooked, broiled", "drained solids"). The errand is for the food's PURCHASABLE form in that market: a cooked steak gets the raw steak's errand (meat section), cooked rice gets dry rice's errand, prepared infant cereal gets the dry cereal's errand. Only if NO form of the food is honestly purchasable at retail in a market — restaurant and fast-food menu items, industrial/food-service ingredients, subsistence or foraged foods — set that locale's errand to null rather than forcing a store section. Judge per market; null means "no store sells this in any form", not "I don't know" and not "you must cook it yourself".

Translate faithfully; output ONLY a JSON object with exactly this shape:
${shapeExample()}`;

/** The per-food user message: the USDA description and category to translate. */
export function userContent(entry: ManifestEntry): string {
  return `Description: ${entry.description}\nCategory: ${entry.category}`;
}

const STORE_SET = new Set<string>(STORES);

/** Throw unless `raw` matches the result shape. The only shape gate on the local Ollama path, which has no server-side schema. */
export function validateShape(raw: unknown): void {
  const fail = (msg: string): never => {
    throw new Error(`shape: ${msg}`);
  };
  if (raw === null || typeof raw !== 'object') fail('not an object');
  const top = raw as Record<string, unknown>;
  if (typeof top['brand'] !== 'string' && top['brand'] !== null) fail('brand');
  // The server-side schema enforces additionalProperties: false, but the
  // local Ollama path has no schema — validateShape is the only gate there,
  // so unknown keys must be rejected here too (else a stray locale or a
  // round-tripped canonical name flows downstream).
  const knownTopKeys = new Set(['brand', ...LOCALES.map((spec) => spec.tag)]);
  for (const key of Object.keys(top)) {
    if (!knownTopKeys.has(key)) fail(`unknown root key "${key}"`);
  }
  for (const spec of LOCALES) {
    const localeValue = top[spec.tag];
    if (localeValue === null || typeof localeValue !== 'object') fail(spec.tag);
    const locale = localeValue as Record<string, unknown>;
    for (const key of Object.keys(locale)) {
      const known =
        key === 'aliases' ||
        key === 'errand' ||
        key === 'notes' ||
        (key === 'name' && spec.canonical !== true);
      // A `name` on the canonical locale is model output where the USDA
      // description must be copied mechanically — never accept it.
      if (!known) fail(`${spec.tag}: unknown key "${key}"`);
    }
    if (spec.canonical !== true && (typeof locale['name'] !== 'string' || locale['name'] === '')) {
      fail(`${spec.tag}.name`);
    }
    if (!Array.isArray(locale['aliases'])) fail(`${spec.tag}.aliases`);
    // errand: null is a value (non-retail food); absence is a contract breach.
    const errand = locale['errand'] as Record<string, unknown> | null | undefined;
    if (errand === undefined || (errand !== null && typeof errand !== 'object')) {
      fail(`${spec.tag}.errand`);
    } else if (errand !== null) {
      if (!STORE_SET.has(String(errand['store']))) fail(`${spec.tag}.errand.store`);
      // Vocabulary is preferred, never enforced — any non-empty section
      // passes; off-vocabulary answers are surfaced later by strays.ts.
      const section = errand['section'];
      if (typeof section !== 'string' || section.trim() === '') {
        fail(`${spec.tag}.errand.section`);
      }
    }
    if (!Array.isArray(locale['notes'])) fail(`${spec.tag}.notes`);
  }
}

/** Models may wrap the JSON in ```json fences — unwrap before parsing. */
export function extractJson(content: string): string {
  const trimmed = content.trim();
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/.exec(trimmed);
  const body = fenced?.[1] ?? trimmed;
  const start = body.indexOf('{');
  const end = body.lastIndexOf('}');
  return start >= 0 && end > start ? body.slice(start, end + 1) : body;
}
