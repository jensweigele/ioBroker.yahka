# Developing ioBroker.yahka

Everything you need to work on the adapter. How to use it is described in the [README](README.md).

## Requirements

- Node.js 24 or newer and npm.
- Git.
- Network access for `npm run test:package` and for the first run of some tests (see below).

## Install

```bash
git clone https://github.com/jensweigele/ioBroker.yahka.git
cd ioBroker.yahka
npm ci
npm run build
```

The main branch is `master`. The settings page has its own dependencies in `src-admin/`; `npm run build` installs them if they are missing.

## Project layout

| Path | What is in it |
|---|---|
| `src/` | The adapter (TypeScript). Unit tests are `*.test.ts` files next to the code they test. |
| `src/homekit/`, `src/functions/`, `src/lib/` | Bridge, services and cameras; InOut and conversion functions; helpers. `src/adapter.ts` and `src/adapter/` are the adapter itself. |
| `src/shared/` | Code used by the adapter and the settings page (config migration and validation, device detection). |
| `src-admin/` | The settings page: a React app on `GenericApp` from `@iobroker/gui-components`, built with Vite. It has its own `package.json`. Its tests sit next to the code; `src-admin/test/` holds only helpers, the harness and fixtures. |
| `src-admin/src/i18n/` | All texts of the settings page, one file per language. |
| `admin/` | The logo. `index_m.html` and `assets/` are the built page. |
| `tasks.ts` | Builds `src-admin/` into `admin/`. |
| `test/` | Package tests, integration tests, fixtures and the [HAP soak test](test/soak/README.md). |
| `scripts/` | Creates the list of HomeKit services and characteristics for the settings page. |

## Build output is not in git

`build/`, `admin/index_m.html` and `admin/assets/` are git-ignored, and `common.nogit` in `io-package.json` is `true`: users install the adapter from npm only, never from GitHub. After cloning, or after changing `src/` or `src-admin/`, run `npm run build`. Do not add a `prepare`, `install` or `postinstall` script that builds.

## Build and watch

| Script | What it does |
|---|---|
| `npm run build` | Cleans `build/`, compiles the adapter and builds the settings page. |
| `npm run build:ts` | Adapter only: compiles `src/` into `build/` and type-checks it. It cleans `build/` first, including `build/hap-meta.json`. |
| `npm run build:react` | Generates `build/hap-meta.json` (`build:meta`), removes the previous page from `admin/`, type-checks `src-admin/` and builds it into `admin/`. |
| `npm run watch` | Rebuilds the adapter on every change. |
| `npm run watch:react` | The same for the settings page, written straight into `admin/`. Run `npm run build` before you pack. |

## dev-server

[dev-server](https://github.com/ioBroker/dev-server) runs the adapter in a local ioBroker installation with admin. It keeps its data in `.dev-server/` (git-ignored).

```bash
npm run dev-server:setup   # once
npm run dev-server:watch   # ioBroker and admin, rebuilds on change; start the adapter from admin or a debugger
```

`npm run dev-server -- watch` starts the adapter as well.

## The settings page and GenericApp

Loading, saving and closing are done by `GenericApp`. Everything the page changes or relies on there is in `src-admin/src/lib/genericAppOverrides.tsx`, and `src-admin/src/lib/genericAppOverrides.test.tsx` checks it against the installed library. For that reason `@iobroker/gui-components` is pinned to an exact version: update it on purpose, run `npm run test:react` and try the page in a real admin (theme switch, saving, closing with unsaved changes).

## Checks and tests

| Script | What it does |
|---|---|
| `npm run check` | Type check of the adapter, the shared code and the tests. |
| `npm run lint` | ESLint for the adapter. |
| `npm run lint:react` | ESLint for the settings page. |
| `npm run test:unit` | Unit tests in `src/`. |
| `npm run test:package` | The official ioBroker package tests. They download the current schemas, so they fail offline. |
| `npm test` | `test:unit` and `test:package`. |
| `npm run test:react` | Tests of the settings page. `npm --prefix src-admin run check` type-checks it. |
| `npm run test:integration` | Starts the adapter in a real js-controller. Run `npm run build` first. |
| `npm run test:soak -- --duration <time>` | HAP soak test: pairs with the bridge and runs reads, writes, events, availability changes and adapter restarts for the given time (`90s`, `5m`, `24h`). CI runs it for 3 minutes in its own job (Linux, Node.js 24 and 26). See [test/soak/README.md](test/soak/README.md). |

While you work, run the tests that cover your change. Before a release or a test package, run everything once.

CI first runs the type check, both lints and the package tests once on Node.js 24 (Ubuntu), then on Node.js 24 and 26 (Ubuntu and Windows) the build, unit, admin and integration tests and the package content check.

Dependabot suggests updates as pull requests. Patch updates, and minor updates of development dependencies, are merged automatically when CI passes (see `.github/auto-merge.yml`). After an update of `@homebridge/hap-nodejs`, do a real pairing test before the next release; after one of `@iobroker/gui-components`, look at the settings page in a real admin.

## Test a development build on an ioBroker host

A GitHub URL does not work, because the repository has no build output. Build and pack on your machine:

```bash
npm run build && npm pack
```

Copy the `.tgz` to the host and install it there:

```bash
iobroker url /path/iobroker.yahka-<version>.tgz
```

## Translations

The adapter supports 11 languages: en, de, ru, pt, nl, fr, it, es, pl, uk and zh-cn. Texts are friendly and informal (German "du").

All texts of the settings page are in `src-admin/src/i18n/<lang>.json`, sorted by key. Add new texts to `en.json`, then run `npm run translate`. It fills in only what is missing, in this and in `io-package.json`, and never changes an existing text. It calls an external translation service, so check the result.

The keys `yahka.hap.svc.*` and `yahka.hap.chr.*` are the names of HomeKit services and characteristics. After an update of HAP-NodeJS, a test names the ones that are missing in `en.json`.

`src-admin/src/i18n/keys.test.ts` checks that every used text exists in all languages and that none is left over. A key the code builds at runtime must be listed in `dynamicKeys()` there.

## Changelog

Describe every user-visible change in [README.md](README.md#changelog) under `### **WORK IN PROGRESS**`, one line per change. Commit messages follow [Conventional Commits](https://www.conventionalcommits.org/), one short line.

## Release

`npm run release` is the only way to change the version, `common.news` and the changelog heading. It asks for the new version; you can also name the step right away, e.g. `npm run release minor`. The `manual-review` plugin asks for confirmation before each release. It builds the adapter (see `.releaseconfig.json`), then commits, tags and pushes.

## Third-party code

The repository has no submodules. The HAP community service and characteristic types are vendored in `src/homekit/community-types.ts`; credit and license notice (originally by SphtKr, ISC) are in the [NOTICE](NOTICE) file.
