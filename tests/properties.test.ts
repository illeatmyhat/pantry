import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { CORE_NUTRIENT_KEYS, measure } from '../src/toolkit/index.js';
import type { CoreNutrients, Food } from '../src/toolkit/index.js';
import { slugify } from '../src/generator/slug.js';
import { parseCsv } from '../src/generator/csv.js';
import { mergeFull } from '../src/generator/full-merge.js';

/**
 * Property tests for the pure transforms. Example-based tests prove the cases
 * the author thought of; these prove invariants hold across input classes the
 * frozen dataset happens not to contain — which matters most for slugify, the
 * pinned identity algorithm.
 */

const NUTRIENTS = Object.fromEntries(CORE_NUTRIENT_KEYS.map((k) => [k, 0])) as CoreNutrients;

describe('measure: properties', () => {
  it('grams ↔ volume round-trips through any positive density', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 0.01, max: 20, noNaN: true, noDefaultInfinity: true }),
        fc.double({ min: 0, max: 1e6, noNaN: true, noDefaultInfinity: true }),
        (density, grams) => {
          const m = measure({ nutrients: NUTRIENTS, density: { density_g_per_ml: density } });
          const ml = m.toVolume(grams, 'g', 'ml');
          expect(ml).not.toBeNull();
          const back = m.toGrams(ml as number, 'ml');
          expect(back).not.toBeNull();
          expect(Math.abs((back as number) - grams)).toBeLessThanOrEqual(1e-6 * Math.max(1, grams));
        },
      ),
    );
  });

  it('mass converts exactly and volume is null exactly when density is absent', () => {
    fc.assert(
      fc.property(fc.double({ min: 0, max: 1e6, noNaN: true, noDefaultInfinity: true }), (amount) => {
        const m = measure({ nutrients: NUTRIENTS, density: null });
        expect(m.toGrams(amount, 'g')).toBe(amount); // mass never needs density
        expect(m.toGrams(amount, 'cup')).toBeNull(); // volume can't resolve without density
        expect(m.toVolume(amount, 'g')).toBeNull();
      }),
    );
  });
});

describe('slugify: properties', () => {
  // Empty allowed: input with no alphanumerics ("!!!") slugs to "".
  const SLUG = /^([a-z0-9]+(-[a-z0-9]+)*)?$/;

  it('always emits a clean slug — lowercase, no leading/trailing/double hyphen', () => {
    fc.assert(
      fc.property(fc.string(), (s) => {
        expect(slugify(s)).toMatch(SLUG);
      }),
    );
  });

  it('is idempotent — slugging a slug changes nothing', () => {
    fc.assert(
      fc.property(fc.string(), (s) => {
        expect(slugify(slugify(s))).toBe(slugify(s));
      }),
    );
  });
});

describe('parseCsv: properties', () => {
  const quote = (field: string): string => `"${field.replaceAll('"', '""')}"`;
  const toCsv = (header: string[], rows: string[][]): string =>
    [header, ...rows].map((cells) => `${cells.map(quote).join(',')}\n`).join('');

  // Cells biased toward the metacharacters that defeat naive splitting.
  const cell = fc.string({
    unit: fc.constantFrom('a', 'b', ',', '"', '\n', '\r', ' ', 'é'),
    maxLength: 8,
  });

  it('round-trips fully-quoted records through embedded commas, quotes, and newlines', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: 4 }).chain((cols) =>
          fc.record({
            header: fc.constant(Array.from({ length: cols }, (_, i) => `col${i}`)),
            rows: fc.array(fc.array(cell, { minLength: cols, maxLength: cols }), { maxLength: 6 }),
          }),
        ),
        ({ header, rows }) => {
          const parsed = parseCsv(toCsv(header, rows));
          const expected = rows.map((r) => Object.fromEntries(header.map((h, i) => [h, r[i]])));
          expect(parsed).toEqual(expected);
        },
      ),
    );
  });
});

describe('mergeFull: properties', () => {
  it('never drops or clobbers a core nutrient key', () => {
    const coreNutrients = fc.dictionary(
      fc.constantFrom(...CORE_NUTRIENT_KEYS),
      fc.option(fc.double({ noNaN: true, noDefaultInfinity: true }), { nil: null }),
    );
    // Extra names are prefixed so they cannot collide with a core key.
    const extras = fc.array(
      fc.record({
        nutrientId: fc.integer({ min: 2000, max: 9999 }),
        name: fc.string().map((s) => `extra_${s}`),
        amount: fc.double({ noNaN: true, noDefaultInfinity: true }),
      }),
      { maxLength: 8 },
    );

    fc.assert(
      fc.property(coreNutrients, extras, (nutrients, remaining_nutrients) => {
        const merged = mergeFull({ nutrients }, { remaining_nutrients });
        const out = merged['nutrients'] as Record<string, number | null>;
        for (const key of Object.keys(nutrients)) {
          expect(out[key]).toBe(nutrients[key]); // core value survives every extra
        }
      }),
    );
  });
});
