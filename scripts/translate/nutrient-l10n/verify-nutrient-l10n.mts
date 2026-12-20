import { loadDataset } from '../../../src/generator/load.js';
import { canonicalNutrientNames } from '../../../src/generator/nutrient-dictionary.js';
import { loadAllErrandLabels } from '../vocabulary.js';
import { LOCALES } from '../locales.js';
import { localizeNutrients } from '../../../src/toolkit/labels.js';
import type { Food } from '../../../src/toolkit/food.js';

const labels = loadAllErrandLabels(LOCALES, canonicalNutrientNames(loadDataset()));
for (const tag of ['en-US', 'ja-JP', 'zh-CN']) {
  const n = labels[tag]?.nutrients ?? {};
  console.log(`${tag}: ${Object.keys(n).length} names | 1003=${n['1003']} 1210=${n['1210']} 1265=${n['1265']} 1272=${n['1272']}`);
}

// Resolver end-to-end on a /full-shaped food.
const food: Food = {
  nutrients: { calories: 212, fat: 80.5, saturated_fat: 27, trans_fat: null, cholesterol: 97,
    sodium: 2684, carbohydrate: 0, fiber: null, sugars: null, protein: 5.05,
    vitamin_d: null, calcium: 8, iron: 0.7, potassium: 90 },
  density: null,
  remaining_nutrients: [{ nutrientId: 1265, name: 'SFA 16:0', unit: 'G', amount: 22, dataPoints: 0, derivation: null }],
};
const jaLabels = labels['ja-JP'];
if (jaLabels === undefined) throw new Error('ja-JP labels missing');
const ja = localizeNutrients(food, jaLabels);
console.log('ja resolver:', ja.slice(0, 3).map((r) => `${r.name}=${r.amount}${r.unit}`).join(', '), '… +extra', ja.at(-1)?.name);
