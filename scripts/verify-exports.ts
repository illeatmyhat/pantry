import { readdirSync, readFileSync } from 'node:fs';
import { readTarGz } from '../src/generator/tarball.js';
import { root } from './translate/lib.js';

/**
 * The scale-proof stand-in for publint/attw, which OOM on this package's
 * ~7,800-entry exports map (see docs/releasing.md). It opens the real shipped
 * tarballs in dist/packages and checks the two things that map's size makes
 * easy to get wrong:
 *
 *   1. every export target resolves to a file actually in the tarball
 *      (the 7,793 ./sr/fdc/<id> aliases included — a dangling one is a
 *      runtime ERR_MODULE_NOT_FOUND for a consumer), and
 *   2. every conditional export lists "types" before "default", so a typed
 *      consumer never silently falls through to the runtime file.
 *
 * Plus README.md + LICENSE presence. The typed entrypoints' actual type
 * resolution is separately proven against a real installed consumer by
 * verify-types.ts.
 *
 *   npm run verify:exports   # after build:packages
 */
type Conditions = Record<string, unknown>;
type ExportTarget = string | Conditions;

const dir = `${root}dist/packages`;
const tarballs = readdirSync(dir).filter((f) => f.endsWith('.tgz'));
if (tarballs.length === 0) {
  throw new Error('No tarballs in dist/packages — run `npm run build:packages` first.');
}

let problems = 0;
const fail = (msg: string): void => {
  console.error(`  ✗ ${msg}`);
  problems += 1;
};

for (const file of tarballs) {
  const entries = readTarGz(readFileSync(`${dir}/${file}`));
  // npm tarballs root every path under "package/"; strip it to match exports.
  const paths = new Set(entries.map((e) => e.path.replace(/^package\//, '')));

  const pkgRaw = entries.find((e) => e.path === 'package/package.json');
  if (pkgRaw === undefined) {
    fail(`${file}: no package.json`);
    continue;
  }
  const pkg = JSON.parse(Buffer.from(pkgRaw.data).toString('utf8')) as {
    exports?: Record<string, ExportTarget>;
    private?: boolean;
  };
  // A published tarball must never carry private: true, or `npm publish` refuses it.
  if (pkg.private === true) fail(`${file}: package.json has "private": true`);
  const exportsMap = pkg.exports ?? {};

  let targetsChecked = 0;
  const resolves = (target: string): boolean => {
    const rel = target.replace(/^\.\//, '');
    if (!rel.includes('*')) return paths.has(rel);
    const [pre, post] = rel.split('*');
    return [...paths].some((p) => p.startsWith(pre ?? '') && p.endsWith(post ?? ''));
  };

  for (const [subpath, target] of Object.entries(exportsMap)) {
    const conditions: [string, unknown][] =
      typeof target === 'string' ? [['default', target]] : Object.entries(target);

    const order = conditions.map(([cond]) => cond);
    if (order.includes('types') && order[0] !== 'types') {
      fail(`${file} ${subpath}: "types" must be the first condition, got [${order.join(', ')}]`);
    }

    for (const [cond, value] of conditions) {
      if (typeof value !== 'string') continue;
      targetsChecked += 1;
      if (!resolves(value)) fail(`${file} ${subpath} (${cond}): ${value} not in tarball`);
    }
  }

  for (const required of ['README.md', 'LICENSE']) {
    if (!paths.has(required)) fail(`${file}: ${required} missing from tarball`);
  }

  console.log(
    `  ${file}: ${Object.keys(exportsMap).length} subpaths, ` +
      `${targetsChecked} targets verified against ${paths.size} files`,
  );
}

if (problems > 0) {
  console.error(`\nverify:exports FAIL — ${problems} problem(s).`);
  process.exit(1);
}
console.log('\nverify:exports PASS — every export target ships; types-first ordering holds.');
