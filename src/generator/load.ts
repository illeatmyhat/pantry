import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { unzipSync, type Unzipped } from 'fflate';
import { parseCsv, type CsvRecord } from './csv.js';
import type { CalorieConversionFactor } from '../toolkit/food.js';

// The Atwater-factor shape is the published `Food` contract — one definition in
// the toolkit; the generator reads and re-exports it for its own importers.
export type { CalorieConversionFactor };

/**
 * Loads the vendored USDA distribution into one joined in-memory model.
 * Everything downstream (slugs, cores, extras, invariants) works off this.
 */

/** One nutrient measurement for a food, joined from food_nutrient + nutrient. */
export interface NutrientRow {
  readonly nutrientId: number;
  readonly name: string;
  readonly unit: string;
  readonly amount: number;
  /** Analytical sample count behind the value — 0 means not directly measured (always present in SR). */
  readonly dataPoints: number;
  /** How the value was obtained ('Analytical', 'Calculated', …); `null` where SR states none (~28%). */
  readonly derivation: string | null;
}

/** One USDA household-measure row for a food (the source of portions and density). */
export interface PortionRow {
  readonly id: number;
  readonly amount: number;
  readonly unitName: string;
  readonly portionDescription: string;
  readonly modifier: string;
  readonly gramWeight: number;
}

/** One SR Legacy food with its nutrients, portions, and conversion factors joined in. */
export interface SrFood {
  readonly fdcId: number;
  readonly ndbNumber: string;
  readonly description: string;
  readonly category: string;
  readonly nutrients: readonly NutrientRow[];
  readonly portions: readonly PortionRow[];
  readonly calorieConversionFactor: CalorieConversionFactor | null;
  readonly proteinConversionFactor: number | null;
}

/** The whole distribution as one joined model — every SR food. */
export interface Dataset {
  readonly foods: readonly SrFood[];
}

const DEFAULT_ZIP = fileURLToPath(
  new URL('../../data/FoodData_Central_sr_legacy_food_csv_2018-04.zip', import.meta.url),
);

/** Read and join the vendored USDA zip into a {@link Dataset}; defaults to the pinned distribution. */
export function loadDataset(zipPath: string = DEFAULT_ZIP): Dataset {
  const zip = unzipSync(readFileSync(zipPath));
  const table = (name: string): CsvRecord[] => parseCsv(readZipText(zip, name));

  const nutrientDefs = new Map<number, { name: string; unit: string }>();
  for (const row of table('nutrient.csv')) {
    nutrientDefs.set(numberField(row, 'id'), {
      name: textField(row, 'name'),
      unit: textField(row, 'unit_name'),
    });
  }

  const categories = new Map<string, string>();
  for (const row of table('food_category.csv')) {
    categories.set(textField(row, 'id'), textField(row, 'description'));
  }

  const measureUnits = new Map<string, string>();
  for (const row of table('measure_unit.csv')) {
    measureUnits.set(textField(row, 'id'), textField(row, 'name'));
  }

  const ndbNumbers = new Map<number, string>();
  for (const row of table('sr_legacy_food.csv')) {
    ndbNumbers.set(numberField(row, 'fdc_id'), textField(row, 'NDB_number'));
  }

  // Derivation decode: food_nutrient.derivation_id → human-readable method.
  const derivations = new Map<string, string>();
  for (const row of table('food_nutrient_derivation.csv')) {
    derivations.set(textField(row, 'id'), textField(row, 'description'));
  }

  const nutrientsByFood = new Map<number, NutrientRow[]>();
  for (const row of table('food_nutrient.csv')) {
    const nutrientId = numberField(row, 'nutrient_id');
    const nutrientDef = nutrientDefs.get(nutrientId);
    if (nutrientDef === undefined) {
      throw new Error(
        `food_nutrient row ${textField(row, 'id')} references unknown nutrient ${nutrientId}`,
      );
    }
    // derivation_id is blank for ~28% of rows (no method stated → null); a
    // non-blank id that the decode table doesn't know is data drift — hard-fail,
    // same as an unknown nutrient_id above (the generator's tripwire ethos).
    const derivationId = textField(row, 'derivation_id');
    let derivation: string | null = null;
    if (derivationId !== '') {
      derivation = derivations.get(derivationId) ?? null;
      if (derivation === null) {
        throw new Error(
          `food_nutrient row ${textField(row, 'id')} references unknown derivation ${derivationId}`,
        );
      }
    }
    appendTo(nutrientsByFood, numberField(row, 'fdc_id'), {
      nutrientId,
      name: nutrientDef.name,
      unit: nutrientDef.unit,
      amount: numberField(row, 'amount'),
      dataPoints: numberField(row, 'data_points'),
      derivation,
    });
  }

  const portionsByFood = new Map<number, PortionRow[]>();
  for (const row of table('food_portion.csv')) {
    appendTo(portionsByFood, numberField(row, 'fdc_id'), {
      id: numberField(row, 'id'),
      amount: numberField(row, 'amount'),
      unitName: measureUnits.get(textField(row, 'measure_unit_id')) ?? 'undetermined',
      portionDescription: textField(row, 'portion_description'),
      modifier: textField(row, 'modifier'),
      gramWeight: numberField(row, 'gram_weight'),
    });
  }

  // Conversion factors hang off an intermediate per-food id.
  const fdcIdByFactorId = new Map<string, number>();
  for (const row of table('food_nutrient_conversion_factor.csv')) {
    fdcIdByFactorId.set(textField(row, 'id'), numberField(row, 'fdc_id'));
  }
  const calorieFactors = new Map<number, CalorieConversionFactor>();
  for (const row of table('food_calorie_conversion_factor.csv')) {
    const fdcId = fdcIdByFactorId.get(textField(row, 'food_nutrient_conversion_factor_id'));
    if (fdcId === undefined) continue;
    calorieFactors.set(fdcId, {
      protein: optionalNumberField(row, 'protein_value'),
      fat: optionalNumberField(row, 'fat_value'),
      carbohydrate: optionalNumberField(row, 'carbohydrate_value'),
    });
  }
  const proteinFactors = new Map<number, number>();
  for (const row of table('food_protein_conversion_factor.csv')) {
    const fdcId = fdcIdByFactorId.get(textField(row, 'food_nutrient_conversion_factor_id'));
    if (fdcId === undefined) continue;
    proteinFactors.set(fdcId, numberField(row, 'value'));
  }

  const foods: SrFood[] = [];
  for (const row of table('food.csv')) {
    if (textField(row, 'data_type') !== 'sr_legacy_food') continue;
    const fdcId = numberField(row, 'fdc_id');
    foods.push({
      fdcId,
      ndbNumber: ndbNumbers.get(fdcId) ?? '',
      description: textField(row, 'description'),
      category: categories.get(textField(row, 'food_category_id')) ?? '',
      nutrients: nutrientsByFood.get(fdcId) ?? [],
      portions: portionsByFood.get(fdcId) ?? [],
      calorieConversionFactor: calorieFactors.get(fdcId) ?? null,
      proteinConversionFactor: proteinFactors.get(fdcId) ?? null,
    });
  }
  return { foods };
}

function readZipText(zip: Unzipped, name: string): string {
  // Entries sit under the distribution's top-level folder.
  const entry = zip[`FoodData_Central_sr_legacy_food_csv_2018-04/${name}`] ?? zip[name];
  if (entry === undefined) {
    throw new Error(`Missing ${name} in the vendored zip — the artifact is corrupt or wrong.`);
  }
  return new TextDecoder('utf-8').decode(entry);
}

function textField(record: CsvRecord, field: string): string {
  const value = record[field];
  if (value === undefined) throw new Error(`Missing CSV field "${field}"`);
  return value;
}

function numberField(record: CsvRecord, field: string): number {
  const raw = textField(record, field);
  // Number('') is 0 and finite — an empty cell must be an error, not a zero.
  if (raw.trim() === '') throw new Error(`Field "${field}" is empty — expected a number`);
  const value = Number(raw);
  if (!Number.isFinite(value)) {
    throw new Error(`Field "${field}" is not numeric: "${raw}"`);
  }
  return value;
}

function optionalNumberField(record: CsvRecord, field: string): number | null {
  const raw = textField(record, field);
  if (raw === '') return null;
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
}

function appendTo<K, V>(map: Map<K, V[]>, key: K, value: V): void {
  const list = map.get(key);
  if (list === undefined) map.set(key, [value]);
  else list.push(value);
}
