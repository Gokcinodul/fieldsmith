# Contributing to Fieldsmith

Thanks for helping. Most useful contributions are corrections to country data: a phone layout, a national ID rule, a card range. They need a source and a test, and nothing else.

## Setup

```bash
git clone https://github.com/Gokcinodul/fieldsmith.git
cd fieldsmith
npm test            # builds dist/ and runs the suite; no dependencies to install
npm run build:demo  # rebuilds demo/index.html; open it in a browser
```

Node 18 or newer. There is no `npm install` step: the library, build and tests use only Node built-ins.

## Where things live

| Path | What |
|---|---|
| `src/core.js` | The whole library. Edit this file only. |
| `scripts/build.js` | Wraps `src/core.js` as UMD (`dist/fieldsmith.js`) and ESM (`dist/fieldsmith.mjs`). |
| `demo/template.html` | Demo page; `scripts/build-demo.js` inlines the library into `demo/index.html`. |
| `types/fieldsmith.d.ts` | TypeScript definitions. Keep in step with the API. |
| `test/fieldsmith.test.js` | `node:test` suite, including a typing simulator for caret behaviour. |

`dist/` and `demo/index.html` are committed so the library works from a CDN or a plain download. CI fails if they are out of date, so run `npm run build:demo` before committing.

## Adding or fixing a phone country

Each country is one entry in the `WORLD` string in `src/core.js`:

```
ISO[*]dial,trunk,min-max[,pattern][,leading digits]
```

- `*` marks the main country of a shared calling code (`US*1`, `GB*44`).
- `pattern` is the international grouping, with `#` for each digit. Leave it empty to use the generic grouping.
- `leading digits` (separated by `/`) tell a territory apart inside a shared code, like `JE44,0,10,,1534`.

Hand-tuned national layouts go in `PHONE_FORMATS`. Please cite the national numbering plan (regulator or ITU-T E.164 assignment) in your pull request.

## Rules for tests and examples

- Use public example or test numbers: test card numbers, Ofcom drama ranges, documented sample IDs. Never use a real person's data.
- Every behaviour change needs a test. Caret behaviour is tested with the `fakeInput` helper at the bottom of the test file.
- A mode's `raw()` must be idempotent: `raw(format(raw(x))) === raw(x)`. The caret logic depends on it.

## Pull requests

Keep them focused. Add a line to `CHANGELOG.md` under **Unreleased**. Maintainers publish releases: bump `version` in `package.json`, update the changelog, then create a GitHub release tagged `vX.Y.Z`. The release workflow publishes to npm.

By contributing you agree that your work is released under the MIT License and that you follow the [Code of Conduct](CODE_OF_CONDUCT.md).
