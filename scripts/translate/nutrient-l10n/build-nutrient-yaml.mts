import { readFileSync, writeFileSync } from 'node:fs';
import { stringify } from 'yaml';
import { loadDataset } from '../../../src/generator/load.js';
import { buildNutrientDictionary } from '../../../src/generator/nutrient-dictionary.js';

interface Entry {
  id: number;
  tagname: string;
  ja: string;
  zh: string;
  ja_basis: string;
  zh_basis: string;
}

const outputPath = process.argv[2];
if (outputPath === undefined) throw new Error('usage: build-nutrient-yaml <workflow-result.json>');
const raw = JSON.parse(readFileSync(outputPath, 'utf8')) as { result: { entries: Entry[] } };
const entries = raw.result.entries;

// Coverage gate — must be exactly the dataset's id set, no gaps/extras/blanks.
const dictIds = buildNutrientDictionary(loadDataset()).map((e) => e.id);
const dictSet = new Set(dictIds);
const gotSet = new Set(entries.map((e) => e.id));
const missing = [...dictSet].filter((id) => !gotSet.has(id));
const extra = [...gotSet].filter((id) => !dictSet.has(id));
const blank = entries.filter((e) => !e.ja?.trim() || !e.zh?.trim() || !e.tagname?.trim());
if (missing.length || extra.length || blank.length) {
  throw new Error(
    `coverage fail — missing ${missing.join(',')} | extra ${extra.join(',')} | blank ${blank.map((b) => b.id).join(',')}`,
  );
}

const sorted = [...entries].sort((a, b) => a.id - b.id);

function write(tag: string, std: string, name: (e: Entry) => string, basis: (e: Entry) => string): void {
  const header =
    `# ${tag} nutrient names — id → localized display name for labels.nutrients.\n` +
    `#\n` +
    `# Sourced 2026-06-13 from ${std}, INFOODS tagname as the provenance anchor,\n` +
    `# via web-verified subagent research + an adversarial verify pass. Keyed by\n` +
    `# the stable USDA nutrient id; covers exactly the dataset's ${sorted.length} ids\n` +
    `# (tests/nutrient-labels.test.ts fails on any gap). \`basis\` is the decision log.\n`;
  const doc = {
    status: 'sourced',
    sourced: '2026-06-13',
    nutrients: sorted.map((e) => ({ id: e.id, name: name(e), tagname: e.tagname, basis: basis(e) })),
  };
  writeFileSync(new URL(`../../../l10n/nutrients/${tag}.yaml`, import.meta.url), header + stringify(doc));
}

write('ja-JP', 'Japan MEXT 日本食品標準成分表2020年版（八訂）', (e) => e.ja, (e) => e.ja_basis);
write('zh-CN', 'China GB 28050-2011 / 中国食物成分表 / WS-T 464', (e) => e.zh, (e) => e.zh_basis);
console.log(`wrote ja-JP + zh-CN nutrient YAML — ${sorted.length} ids each`);
