# Releasing

Pantry publishes **four packages in version lockstep**: the core
`@illeatmyhat/pantry` and the three locale packages
(`-l10n-en-us`, `-l10n-ja-jp`, `-l10n-zh-cn`). The locale packages pin the core
as an exact-version peer and the core lists them as exact-version optional peers
(`src/generator/emit-packages.ts`), so **all four must publish at the same
version, together**. A locale at a version with no matching core is a broken
install.

Publishing is done from the built **tarballs** in `dist/packages/`, not from the
repo tree — `generated/` and `dist/` are gitignored and rebuild from the
vendored, checksum-pinned USDA zip. A repo `prepublishOnly` would not fire on a
tarball publish, so this runbook is the gate.

## How a release runs

Releases are driven by **`.github/workflows/release.yml`** — a manual
`workflow_dispatch` where you pick the semver bump and the workflow does the
rest. There is no per-step manual procedure; the work-list below is what it does
so you can audit it.

On dispatch (Actions tab → **Release** → *Run workflow* → choose **bump**), the
workflow runs two jobs on Node 24. The split is a security boundary — see
[Supply-chain hardening](#supply-chain-hardening) below.

**`build`** (no publish credential, no `id-token`):

1. `npm ci --ignore-scripts`, then the full gate: `typecheck`, `test`, `verify:types`.
2. `npm version <bump> --no-git-tag-version` — bumps the root `version`.
3. `npm run build:packages` — re-syncs the lockstep peer pins and streams the
   four tarballs at the new version. The published core tarball has `private`
   stripped (the repo root keeps `private: true` as the local latch).
4. `verify:exports` + `verify:packaging` — breadth + depth checks (see below).
5. Uploads the tarballs + bumped `package.json`/`package-lock.json` as an artifact.

**`publish`** (gated by the `release` environment → **manual approval**;
`id-token: write`):

6. Downloads the artifact and **publishes** core first, then the three locales,
   via OIDC trusted publishing (no token; provenance is automatic).
7. Only after a successful publish: commits the version bump, tags `vX.Y.Z`,
   pushes to the branch, and creates a GitHub Release with the tarballs attached.

If publish fails, no commit or tag is made — re-run cleanly.

### Choosing the bump

The dropdown maps to pantry's semver contract:

- **patch** — fixes to existing translations or metadata; no new identities.
- **minor** — a new locale, or new foods.
- **major** — a breaking `/sr/**` restructure (a slug change, an interface
  change). `/sr/**` content is immutable within a major.

You can't *accidentally* ship a forbidden change under the wrong bump: the
generator hard-fails on any slug/identity drift (the pancake tripwire), and the
frozen dataset can't change, so within a major the realistic bumps are patch and
minor.

## Arming the workflow (one-time)

No long-lived npm token is stored anywhere. Authentication is **OIDC trusted
publishing**: npm mints a short-lived, package-scoped credential during the run,
only if the run matches a publisher you register. Set up, once:

1. **npm org**: `@illeatmyhat` exists and you can publish to it.
2. **Trusted publisher** on each of the four packages (npmjs.com → package →
   Settings → Trusted Publisher → GitHub Actions):
   - organization/user: `illeatmyhat`, repository: `pantry`
   - workflow filename: `release.yml`
   - environment: `release`
   
   For a brand-new package name, register the publisher first; the first
   dispatch then both creates and publishes it.
3. **`release` environment** (repo → Settings → Environments → `release`) with a
   **required reviewer**. This is the human gate: a publish credential is only
   ever minted after approval.
4. **Branch push**: the branch must allow `github-actions[bot]` to push the
   version-bump commit (no protection rule blocking it, or an allowance).

The **first successful dispatch is the package's first publish** — there is no
separate manual first release.

## Supply-chain hardening

CI-borne npm worms (Shai-Hulud, **IronWorm**) self-propagate by running inside a
victim's pipeline and abusing whatever can publish: they request an OIDC token
with the trusted-publishing audience, exchange it at npm's OIDC endpoint for a
short-lived package-scoped token, and republish themselves. The lesson isn't
"avoid trusted publishing" — a stored `NPM_TOKEN` is *worse* (it can be
exfiltrated and reused off-CI; these worms harvest them). The lesson is: never
let untrusted code run in a context that can mint a publish credential. This
workflow is built to that:

- **Job isolation** — the `build` job runs all third-party code (deps, tests)
  but has no `id-token` and no registry auth, so nothing it runs can mint a
  publish token. The `publish` job has `id-token: write` but runs no
  project/third-party code while it's live — only `npm` itself and the prebuilt
  tarballs.
- **Environment approval** — `publish` is gated by the `release` environment, so
  a credential is minted only after a human approves. Fully-automated worm
  propagation can't clear that gate. Scope the npm trusted publisher to the
  `release` environment so tokens minted outside it are rejected.
- **`npm ci --ignore-scripts`** — dependency install hooks (the usual entry
  point onto the runner) never execute.
- **SHA-pinned actions** — `checkout`/`setup-node`/`*-artifact` are pinned to
  commit SHAs, so a compromised action tag can't be pulled into the run.

Keep dependencies on the committed lockfile (`npm ci`, never an unpinned
install), and approve a release promptly so the build it gates is the one you
intend.

### Manual fallback

To publish by hand (an outage, a one-off): `npm version <bump>
--no-git-tag-version` → `npm run build:packages` → `npm run verify:exports &&
npm run verify:packaging` → `npm publish` each tgz in `dist/packages/` (core
first) with `--access public` → commit, tag `vX.Y.Z`, push. The tarballs already
have `private` stripped, so no manual flip is needed. A local publish uses your
own npm auth (2FA), not trusted publishing.

## publint / attw, and why `verify:exports` exists alongside them

We run the real validators — but they don't scale to this package head-on, so
the two checks split the work:

- **`verify:packaging`** runs the genuine `publint` + `attw`. Both OOM on the
  full ~7,800-entry exports map (publint's glob-vs-files matching blows past an
  8 GB heap; attw resolves every entry point under four module modes and takes
  ~30 min on a full locale). So the check re-packs each tarball with the
  `./sr/fdc/<id>` aliases stripped: those are mechanically identical string
  routes with no `types` condition — if one resolves they all do — leaving the
  typed static + wildcard entry points, which the tools validate in seconds.
  attw runs under `--profile esm-only` because the package is intentionally
  ESM-only (see below), so its node10 / CJS-resolves-to-ESM findings are the
  contract, not defects.

- **`verify:exports`** covers what the trim removes: it opens the real
  (untrimmed) tarballs and confirms all ~7,800 targets — every fdc alias
  included — resolve to a shipped file, and that conditional exports list
  `types` first. It's the breadth check the scaled-down tool run can't make.

- **`verify:types`** additionally compiles a real installed consumer importing
  the core (self-ref) and a locale (peer), proving the primary entry points'
  types resolve under real TypeScript resolution.

### ESM-only

The packages ship ESM only (`"type": "module"`, `engines.node >=22`, no
`require` condition). A CJS consumer on Node 22+ can `require()` the
side-effect-free data modules via Node's `require(ESM)` support, or use dynamic
`import()`. This is why `attw` runs under the `esm-only` profile.
