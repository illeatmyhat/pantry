import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import * as barrel from '../src/toolkit/index.js';
import * as overlayModule from '../src/toolkit/overlay.js';

/**
 * Every published runtime export must be referenced by some test. A symbol that
 * ships but has no test is a coverage gap we want to fail the build, not
 * discover in an audit later (loadOverlayFiles was exactly such a gap). This
 * checks value exports — functions and consts — from both public entry points:
 * the browser-safe barrel (`.`) and the node-only overlay loader (`./overlay`).
 */
const testsDir = fileURLToPath(new URL('.', import.meta.url));
const SELF = 'public-api-coverage.test.ts';

// The haystack: the source of every OTHER test file. A bare Object.keys mention
// in this file must not count as coverage, so it is excluded.
const haystack = readdirSync(testsDir)
  .filter((name) => name.endsWith('.test.ts') && name !== SELF)
  .map((name) => readFileSync(`${testsDir}${name}`, 'utf8'))
  .join('\n');

const publicValueExports = [...Object.keys(barrel), ...Object.keys(overlayModule)].sort();

describe('public API coverage', () => {
  it.each(publicValueExports)('%s is referenced by a test', (name) => {
    expect(new RegExp(`\\b${name}\\b`).test(haystack), `${name} is exported but no test references it`).toBe(
      true,
    );
  });
});
