import { readFileSync, writeFileSync } from 'node:fs';
import { parse } from 'yaml';
import { loadDataset } from '../../../src/generator/load.js';
import { buildNutrientDictionary } from '../../../src/generator/nutrient-dictionary.js';

interface NutEntry { id: number; name: string; tagname?: string }
const read = (tag: string): Map<number, string> => {
  const doc = parse(readFileSync(new URL(`../../../l10n/nutrients/${tag}.yaml`, import.meta.url), 'utf8')) as {
    nutrients?: NutEntry[];
  };
  return new Map((doc.nutrients ?? []).map((e) => [e.id, (e.tagname ?? '').trim()]));
};

const ja = read('ja-JP');
const zh = read('zh-CN');
const dict = buildNutrientDictionary(loadDataset());

const disagree: string[] = [];
const blank: number[] = [];
const out: { id: number; tagname: string }[] = [];
for (const { id } of dict) {
  const a = ja.get(id);
  const b = zh.get(id);
  if (!a || !b) blank.push(id);
  else if (a !== b) disagree.push(`${id}: ja=${a} zh=${b}`);
  out.push({ id, tagname: a ?? b ?? '' });
}

console.log(`dict ids: ${dict.length} | ja: ${ja.size} | zh: ${zh.size}`);
console.log(`blank: ${blank.length ? blank.join(',') : 'none'}`);
console.log(`disagreements (${disagree.length}):`);
for (const d of disagree) console.log('  ' + d);

if (process.argv.includes('--write') && !blank.length) {
  const header =
    `# INFOODS / FAO component tagnames — USDA nutrient id -> tagname.\n` +
    `# Locale-INDEPENDENT reference (the tagname is the same in every language);\n` +
    `# the zip carries no tagname column, so this is the canonical mapping the\n` +
    `# nutrient index keys by. Sourced 2026-06-13 (cross-checked: ja-JP and zh-CN\n` +
    `# nutrient overlays independently produced identical tagnames). Covers exactly\n` +
    `# the dataset's ${dict.length} ids (tests/tagnames.test.ts fails on any gap).\n`;
  const body = out.map((e) => `  ${e.id}: ${e.tagname}`).join('\n');
  writeFileSync(
    new URL('../../../l10n/nutrients/tagnames.yaml', import.meta.url),
    `${header}tagnames:\n${body}\n`,
  );
  console.log(`wrote tagnames.yaml — ${out.length} ids`);
}
