# AGENTS.md

Instructions for AI coding agents working on **ioBroker.yahka**, an ioBroker adapter that makes ioBroker states available in Apple HomeKit (a HomeKit bridge, own devices and cameras).

Read this file before you change anything. ioBroker changes faster than your training data: when this file contradicts what you remember, this file wins, and when you are not sure, read the documentation instead of guessing. Keep this file up to date when the project structure changes. Setup, scripts, tests and release are described in [DEVELOPMENT.md](DEVELOPMENT.md).

## Project

- TypeScript, compiled by `build-adapter` from `src/` into `build/`. Node.js 24 or newer; do not use APIs that are newer.
- Build output (`build/`, `admin/index_m.html`, `admin/assets/`) is not in git and `common.nogit` is `true`. Never edit or commit it, and do not add a `prepare`, `install` or `postinstall` script that builds.
- Repository: https://github.com/jensweigele/ioBroker.yahka, main branch `master`.

| Path | Purpose |
| --- | --- |
| `io-package.json` | ioBroker metadata: titles, news, dependencies, default config (`native`), objects created on install |
| `src/main.ts` | Entry point |
| `src/adapter.ts`, `src/adapter/` | Adapter lifecycle (startup, states, unload); config preparation, bindings and subscriptions |
| `src/homekit/` | Bridge (`bridge/`), services and characteristics (`characteristic/`), cameras (`camera/`), HAP runtime, advertiser, vendored community types |
| `src/functions/` | InOut (`io/`) and conversion (`conversions/`) functions, registered in `register.ts` |
| `src/lib/` | Helpers: logger, shared interfaces, config backup, HAP data preflight, version lookup |
| `src/shared/` | Code shared with the settings page (migration, validation, detection): no Node, HAP or ioBroker imports in `config/` and `autoconfig/` |
| `src-admin/` | Settings page, its own `package.json`: standalone React app (React, MUI, Vite, `GenericApp` from `@iobroker/gui-components`), built by `tasks.ts` into `admin/`; texts in `src/i18n/<lang>.json` |
| `*.test.ts` in `src/`, `src-admin/src/`, `test/` | Unit tests (next to the code they test), settings page tests, package and integration tests, shared test helpers and fixtures |
| `.github/workflows/` | CI |
| `.claude/agents/` | Agents for lookups (`scout`), implementation (`builder`) and review (`reviewer`) |

## Code style

- One responsibility per file; as a guide about 300 lines per file and 80 per function.
- Kebab-case names for backend files, PascalCase for React components; use folders, not names with several dots (except `.test.ts`, `.d.ts` and tool configs).
- Tests live next to the code.
- No `any` or casts to silence type errors; check data from outside before you use it.
- Comments explain why, not what.
- No new helper or dependency if one exists.

## Commands and definition of done

While you work, run only what covers your change:

- one unit test file: `npx mocha --config test/mocharc.custom.json <file>`
- one settings page test file: `npm --prefix src-admin test -- <file>`, with the path relative to `src-admin/`
- `npm run check` and `npm run lint` (0 warnings); for the settings page `npm --prefix src-admin run check` and `npm run lint:react` (only the capped React hook warnings)

Do not run the whole suite after every step, and do not repeat a run that already passed on the same code.

A change is finished only when the whole suite has passed. Run it once at the end, before the change is merged or packaged: `npm run build`, `npm run check`, `npm run lint`, `npm run lint:react`, `npm test`, `npm run test:react` and `npm run test:integration`. CI repeats it: type check, lints and package tests once on Node.js 24 (Ubuntu), the build and all other tests on Node.js 24 and 26 (Ubuntu and Windows).

Report failures honestly, and say what you did not run.

For bigger changes, the ioBroker repository checker (needs network): `npx @iobroker/repochecker https://github.com/jensweigele/ioBroker.yahka --local`

## Rules of this adapter

- Device and service identities (`hapUuidSeed`, service subtype, bridge username) never change by accident. Pairing, rooms and automations in Apple Home depend on them.
- The stored config changes only through a migration in `src/shared/config/migrations/` with a backup.
- The settings page components' `onChange` always gets the full native object (`writeAttr`), never a part of it.
- `@homebridge/hap-nodejs` stays pinned to an exact version. Patch updates are merged automatically when CI passes: do a real pairing test before the next release. Merge other updates only after that test.
- `@iobroker/gui-components` stays pinned to an exact version: `src-admin/src/lib/genericAppOverrides.tsx` overrides parts of its `GenericApp`. Update it only with a look at the page in a real admin.
- `common.compact` stays `false`: the HAP storage is process-wide.
- UI texts exist in all 11 languages (en, de, ru, pt, nl, fr, it, es, pl, uk, zh-cn), in a friendly tone, German "du". Add them to `src-admin/src/i18n/en.json`, run `npm run translate` and check the result for leftover English.
- Commits are ONE short line `type(scope): <desc>`: no body, no AI attribution.

## Never without an explicit request of the user

- Create a release, change the version, edit `common.news`, publish to npm, create tags.
- Push, open or comment on issues and pull requests, or post anywhere.
- Rename the adapter or change `common.name`.
- Weaken checks to make them pass: no new `eslint-disable` or `@ts-ignore`, no skipped tests, no CI workarounds. Fix the cause.
- Rewrite or reformat code that is not part of the task.
- Rewrite git history (amend, rebase, force-push).
- Commit secrets or personal data, also not in tests and fixtures.

## ioBroker rules

- Code, comments, log messages, README and commit messages are in English.
- Describe every user-visible change in `README.md` under `### **WORK IN PROGRESS**`, one line per change. Developer documentation goes into `DEVELOPMENT.md`; keep `## Changelog` and `## License` last in the README. No installation instructions with git URLs or `.tgz` files in the README.
- Every config option needs a default in `native`. Secrets go into `encryptedNative` and `protectedNative`. Validate `io-package.json` against its [schema](https://raw.githubusercontent.com/ioBroker/ioBroker.js-controller/master/schemas/io-package.json).
- Keep the `js-controller` and `admin` dependencies as `>=` versions.
- `ack: false` is a command, `ack: true` a confirmed value. yahka writes HomeKit commands to other adapters' states with `ack: false`; keep it that way.
- `info.connection` is `true` only when bridge, devices and cameras are published, and `false` after unload.
- Talk to ioBroker only through the adapter object. Use the adapter's timers (`this.adapter.setTimeout()` and friends; plain timers only where a comment says why). Never call `process.exit()`.
- `onUnload` stops timers, child processes and servers quickly and always calls the callback.
- Handle every rejected promise. Log `info` only for important events; an error says what failed and what the user can do. Never log passwords or PINs, and don't repeat the same error on every read or write.
- One broken entry must not stop the others, but a published device must never disappear silently: skip only what HomeKit was never shown (and log it). If a bridged device cannot be built, do not publish the bridge.
- Keep dependencies few; prefer Node.js built-ins. Commit `package-lock.json` with `package.json`. No major upgrades of `@iobroker/*`, TypeScript or ESLint as a side effect.

## Tests

- Unit tests are `*.test.ts` files next to the code they test in `src/` (Mocha); shared helpers go to `test/helpers/`. Existing tests use chai; write new ones with `node:assert/strict`. Settings page tests are `*.test.ts(x)` files next to the code in `src-admin/src/` (Vitest); `src-admin/test/` holds setup, helpers and fixtures.
- Keep the script name `test:unit`, CI runs it.
- Tests never need a real ioBroker or real devices: mock the network and use made-up names and ids.

## References

- [Adapter development](https://github.com/ioBroker/ioBroker.docs/blob/master/docs/en/dev/adapterdev.md), [best practices](https://github.com/ioBroker/ioBroker.docs/blob/master/docs/en/dev/bestpractices.md)
- [Repository checker](https://github.com/ioBroker/ioBroker.repochecker), [testing](https://github.com/ioBroker/testing), [dev-server](https://github.com/ioBroker/dev-server), [release script](https://github.com/AlCalzone/release-script)
