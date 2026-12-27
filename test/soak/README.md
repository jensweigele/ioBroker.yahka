# HAP soak test

A long-running check that talks to the bridge the way the Home app does. It pairs, reads, subscribes, writes, flips availability and restarts the adapter, and then tells you whether anything unexpected showed up.

## Run it

```sh
npm run test:soak -- --duration 5m      # any time: 90s, 5m, 2h, 24h ...
```

Options (all optional):

| Option | Default | What it does |
| --- | --- | --- |
| `--duration` | `5m` | How long the soak phase runs (`ms`, `s`, `m`, `h`, `d`). |
| `--restarts` | 1 per 10 min, 1 to 6 | How many times the adapter instance is restarted, evenly spread. |
| `--work DIR` | new temp dir | Working folder (ioBroker test install, DB files, `summary.txt`). Kept after the run. |
| `--hap-port` | `51781` | HAP port of the bridge. |
| `--states-port`, `--objects-port` | `19781`, `19782` | Ports of the throw-away ioBroker databases. |

Each run installs a throw-away js-controller and hap-controller into its work dir (a minute or two, needs network). Pass `--work DIR` to reuse one. Without `--work`, the work dir is deleted after a PASS and kept after a FAIL. Nothing touches your real ioBroker or `.dev-server`.
Stopping the run with Ctrl+C or SIGTERM stops the adapter and the databases too.
The default ports differ from the ones the integration tests (19000/19001) and the dev server use, so you can run both side by side.

## What it does

- Starts the adapter through the `@iobroker/testing` harness with the `b-typical-bridge` fixture (5 accessories: light, thermostat, window covering, dimmer, garage door). The PIN is `031-45-154`, the advertiser is ciao, and the garage door is folded into the bridge so one pairing covers everything. The ioBroker states the fixture points at are created with placeholder values.
- Pairs with hap-controller over `127.0.0.1` and the fixed HAP port. No mDNS, so it works in WSL and CI.
- Then loops until the time is up:
  - every 10 s: reads all readable characteristics;
  - always: stays subscribed to all events;
  - every 20 s: writes a valid value to every writable characteristic (skips Identify, Name, Hue, Saturation and timed writes);
  - every 30 s: flips an ioBroker state and checks the HAP event arrives within 10 s;
  - every 25 s (short runs) or 2 min (long runs): flips the availability state of the garage door;
  - at the restart points: stops and starts the adapter instance, then reconnects with the stored pairing. It never re-pairs; if that does not work, it counts as a failure.
- Reads the adapter's log all the time. Every warn or error line counts as unexpected.

## Read the summary

At the end you get counts per characteristic and status, per kind (read, write, event). `0` means OK.

- `-70402` on the garage door while its availability state is `false` is expected and counted separately (the "expected" line). A grace window of 5 s around each flip is allowed.
- Anything else is **unexpected**: another HAP status, a missed event, a transport error, a failed reconnect, an adapter warn/error line, or an adapter crash. Each one is listed with a timestamp, and the log has the details.
- `RESULT: PASS` means 0 unexpected, exit code 0. `RESULT: FAIL` exits non-zero. The summary is also written to `<work dir>/summary.txt`.

While it runs you get a progress line every minute (minutes left, restarts, reconnects, events, unexpected so far).

## In CI

The job `soak-test` in `.github/workflows/test-and-release.yml` runs it for 3 minutes with 1 restart, on Linux with Node.js 24 and 26.

## About hap-controller

hap-controller is **not** a dependency of this repo. The script installs the pinned `hap-controller@0.10.2` into `<tmp>/yahka-soak-hapctl` the first time it runs and loads it from there (with `--ignore-scripts`, so no native build, and `--before=2026-12-01`, so its own dependencies do not drift between CI runs). Why on the fly:

- It was released on 2024-10-31 and has not been updated since, so we do not want it in the shipped dependency tree or the lockfile.
- It is MPL-2.0 licensed, which is fine for a dev-only tool but not something we want to carry in the package.
- Only the soak test needs it, and only when it runs.

For a real long-term test (days, not minutes) use your own ioBroker with a [test package](../../DEVELOPMENT.md#test-a-development-build-on-an-iobroker-host).
