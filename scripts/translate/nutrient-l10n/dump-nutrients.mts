import { writeFileSync } from 'node:fs';
import { loadDataset } from '../../../src/generator/load.js';
import { buildNutrientDictionary } from '../../../src/generator/nutrient-dictionary.js';
import { CORE_NUTRIENT_SET } from '../../../src/toolkit/food.js';

const labelById = new Map(CORE_NUTRIENT_SET.map((e) => [e.nutrientId, e.label]));
const dict = buildNutrientDictionary(loadDataset()).map((e) => ({
  id: e.id,
  usda: e.name,
  en: labelById.get(e.id) ?? e.name, // FDA wording for core nutrients, USDA for extras
  unit: e.unit,
  core: e.core,
}));
writeFileSync(
  new URL('../out/nutrients-dict.json', import.meta.url),
  JSON.stringify(dict, null, 2),
);
console.log(`wrote ${dict.length} nutrients`);
