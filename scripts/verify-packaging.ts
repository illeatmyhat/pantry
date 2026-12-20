import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createTarGz, readTarGz, type TarEntry } from '../src/generator/tarball.js';
import { root } from './translate/lib.js';

/**
 * Runs the real ecosystem validators — publint and arethetypeswrong (attw) —
 * which encode resolver knowledge no in-repo script can (how node10 / node16
 * cjs+esm / bundler each resolve the package). Both OOM on the full
 * ~7,800-entry exports map, so this re-packs each built tarball with the
 * ./sr/fdc/<id> aliases stripped: those are uniform string routes with no
 * types condition, so the typed static + wildcard entry points — the ones with
 * real resolution complexity — are exactly what's left, at a scale the tools
 * handle in seconds. verify-exports.ts separately covers the 7,793 aliases the
 * tools can't scale to.
 *
 * attw runs under the esm-only profile: the package is intentionally ESM-only
 * (type: module, engines node >=22, no require condition), so the node10 and
 * CJS-resolves-to-ESM findings are the contract, not defects.
 *
 *   npm run verify:packaging   # after build:packages
 */
/**
 * Resolve a devDependency's CLI entry from node_modules directly — not via
 * require.resolve, since some of these packages (publint) block ./package.json
 * in their exports map.
 */
function binOf(pkg: string): string {
  const pkgDir = join(root, 'node_modules', pkg);
  const manifest = JSON.parse(readFileSync(join(pkgDir, 'package.json'), 'utf8')) as {
    bin: string | Record<string, string>;
  };
  const bin = typeof manifest.bin === 'string' ? manifest.bin : Object.values(manifest.bin)[0];
  if (bin === undefined) throw new Error(`${pkg} declares no bin`);
  return join(pkgDir, bin);
}

/** Re-pack a tarball with the fdc aliases dropped and private cleared (publishable shape). */
function trim(tgzPath: string): TarEntry[] {
  return readTarGz(readFileSync(tgzPath)).map((entry) => {
    if (entry.path !== 'package/package.json') return entry;
    const pkg = JSON.parse(Buffer.from(entry.data).toString('utf8')) as Record<string, unknown> & {
      exports: Record<string, unknown>;
    };
    delete pkg['private'];
    pkg.exports = Object.fromEntries(
      Object.entries(pkg.exports).filter(([key]) => !key.startsWith('./sr/fdc/')),
    );
    return { path: entry.path, data: `${JSON.stringify(pkg, null, 2)}\n` };
  });
}

const publint = binOf('publint');
const attw = binOf('@arethetypeswrong/cli');
const dir = `${root}dist/packages`;
const tarballs = readdirSync(dir).filter((f) => f.endsWith('.tgz'));
if (tarballs.length === 0) {
  throw new Error('No tarballs in dist/packages — run `npm run build:packages` first.');
}
const tmp = mkdtempSync(join(tmpdir(), 'pantry-pkg-'));

function run(label: string, bin: string, args: string[]): boolean {
  try {
    execFileSync(process.execPath, [bin, ...args], { stdio: 'pipe', maxBuffer: 64 * 1024 * 1024 });
    console.log(`    ${label}: PASS`);
    return true;
  } catch (err) {
    const e = err as { stdout?: Buffer; stderr?: Buffer };
    console.error(`    ${label}: FAIL`);
    console.error(`${e.stdout?.toString() ?? ''}${e.stderr?.toString() ?? ''}`.replace(/^/gm, '      '));
    return false;
  }
}

let ok = true;
for (const file of tarballs) {
  const trimmed = join(tmp, file);
  writeFileSync(trimmed, createTarGz(trim(`${dir}/${file}`)));
  console.log(`  ${file} (aliases trimmed for tool scale):`);
  ok = run('publint', publint, [trimmed]) && ok;
  ok = run('attw', attw, [trimmed, '--profile', 'esm-only', '--format', 'ascii']) && ok;
}

if (!ok) {
  console.error('\nverify:packaging FAIL — publint/attw reported problems above.');
  process.exit(1);
}
console.log('\nverify:packaging PASS — publint + attw clean on every package (esm-only profile).');
