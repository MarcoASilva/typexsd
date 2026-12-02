# Contributing

## Running the checks

```sh
npm ci
npm test            # unit tests (tests/)
npm run test:e2e    # end-to-end contract (e2e/), needs a JDK
npm run typecheck
npm run check       # biome lint + format
```

The e2e suite validates XML with
[`xsd-schema-validator`](https://www.npmjs.com/package/xsd-schema-validator),
which compiles and runs a small Java helper, so it needs a JDK (`javac` and
`java`) on the `PATH` or at `JAVA_HOME`.

Developing needs Node 22.12 or newer (vitest's minimum), while the published
package supports Node 18 and newer.

## CI checks

Changes land on `main` only through a pull request, and only once every check
below has passed on a branch that is up to date with `main`. A repository
ruleset enforces this for everyone, admins included; force pushes to and
deletion of `main` are blocked too.

| check                                | workflow             | what it runs                                       |
| ------------------------------------ | -------------------- | -------------------------------------------------- |
| `lint and format`                    | `ci.yml`             | `npm run check:ci` (biome, read-only)              |
| `typecheck`                          | `ci.yml`             | `npm run typecheck`                                |
| `unit tests (node N)`, N = 22, 24    | `ci.yml`             | `npm test`                                         |
| `build and pack`                     | `ci.yml`             | `npm run build`, `npm pack`                        |
| `package smoke test (node N)`, 18-24 | `ci.yml`             | `.github/scripts/smoke-package.mjs` on the tarball |
| `e2e`                                | `ci.yml`             | `npm run test:e2e` with a JDK                      |
| `contract-guard`                     | `contract-guard.yml` | `.github/scripts/check-e2e-justification.mjs`      |

The ruleset requires these checks by job name. When you rename, add or remove a
job (or change a Node matrix), update the required checks in the repository
settings (Settings, Rules, Rulesets) in step; a required check that no longer
exists stays pending and blocks every pull request.

The smoke test installs the tarball into an empty project and uses it like a
user would: it runs the `typexsd` CLI, compiles a TypeScript consumer against
the published declarations, and round-trips an object through the builder and
the parser. It catches files missing from the package and code that does not run
on older Node versions. Run it locally with:

```sh
npm run build && npm pack --pack-destination /tmp
node .github/scripts/smoke-package.mjs /tmp/typexsd-*.tgz
```

Before committing, review your diff and update any doc it makes outdated, in the
same commit: `README.md` (and its "upgrading" section for breaking changes),
`known_issues.md`, this file, and `AGENTS.md`.

## The e2e suite is the behaviour contract

`e2e/` tests the library as a black box through its public API, against golden
fixtures:

| fixture         | what it is                                               |
| --------------- | -------------------------------------------------------- |
| `schema.xsd`    | the input XSD                                            |
| `interfaces.ts` | exactly what `generateTypes(schema.xsd)` emits           |
| `document.ts`   | an object typed by `interfaces.ts`                       |
| `document.xml`  | exactly what building `document.ts` emits, valid per XSD |

These files define what typexsd does for its users. If your change makes an e2e
check fail, the library's observable behaviour has changed, and that may break
users who upgrade. Fix the library, not the test.

### Changing the contract on purpose

Sometimes a behaviour change is the point of the PR. Then, and only then, update
the e2e suite, and fill in the `## Why the e2e contract changes` section of the
pull request template:

- **What changes:** the observable behaviour that differs, with a before/after
  example if possible.
- **Why:** why the library needs this change, and why the old behaviour is wrong
  or insufficient. Be very clear; this is what reviewers and future readers rely
  on.
- **Compatibility:** tick exactly one box, "breaking change" (semver major) or
  "backward compatible".
- For a breaking change, add a migration note to the "upgrading" section of the
  README.

The guarded paths are `e2e/**` and `vitest.e2e.config.mts`. The
`contract-guard` CI check fails any PR that touches them without that section,
and they need a review from a code owner.

### Regenerating fixtures

Keep the four fixtures consistent with each other; the suite checks that they
are. After an intended codegen change, regenerate the interfaces with the CLI:

```sh
npm run build
node build/cli.js generate e2e/fixtures/openimmo-1.2.7b/schema.xsd \
    --out e2e/fixtures/openimmo-1.2.7b/interfaces.ts
```

Then update `document.ts` and `document.xml` so that building the object still
produces the XML byte for byte, and parsing the XML still produces the object.

## Releasing

Feature PRs do not change the version; a release does.

1. In a PR, set the version with
   `npm version <x.y.z> --no-git-tag-version`, which updates `package.json` and
   `package-lock.json`. A major version needs its migration notes in the
   README "upgrading" section.
2. Once it is merged, publish a GitHub release from `main` with the tag
   `v<x.y.z>`.

Publishing the release runs `.github/workflows/release.yml`. It checks that the
tag matches the `package.json` version and points to a commit on `main`, builds
and packs the package, runs the smoke test on the tarball, and publishes that
same tarball to npm with provenance. A pre-release version such as
`1.1.0-rc.0` goes to the `next` dist-tag; any other version goes to `latest`.

The workflow authenticates with npm
[trusted publishing](https://docs.npmjs.com/trusted-publishers), so the
repository holds no npm token. The trusted publisher is configured on npmjs.com
(package settings) for this repository and the `release.yml` workflow; renaming
the workflow file breaks publishing until that setting is updated.
