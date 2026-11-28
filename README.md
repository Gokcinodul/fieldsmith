# Fieldsmith

[![CI](https://github.com/Gokcinodul/fieldsmith/actions/workflows/ci.yml/badge.svg)](https://github.com/Gokcinodul/fieldsmith/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/fieldsmith.svg)](https://www.npmjs.com/package/fieldsmith)
[![gzip size](https://img.shields.io/badge/gzip-21%20KB-blue.svg)](dist/fieldsmith.js)
[![license](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)
[![Sponsor](https://img.shields.io/badge/sponsor-%E2%9D%A4-db61a2.svg?logo=githubsponsors&logoColor=white)](https://github.com/sponsors/Gokcinodul)

**Format input fields as users type, for every locale.** · [Live demo](https://Gokcinodul.github.io/fieldsmith/) · Developed by **Ruubiko**

Credit cards, phone numbers for every country (with a searchable country picker), locale-aware numbers, currency and dates, IBAN, national IDs and your own patterns. One file, zero dependencies, about 21 KB gzipped, TypeScript types included.

```js
new Fieldsmith('#amount', { currency: 'EUR', locale: 'de-DE' });   // 1.234.567,50 €
new Fieldsmith('#phone',  { phone: { country: 'GB' } });           // 07700 900123
new Fieldsmith('#card',   { creditCard: true });                   // 4111 1111 1111 1111
```

- **Locale-aware by default.** Separators, digit grouping (including Indian lakh), date order, currency symbol, symbol position and decimals all come from `Intl`, so `de-DE`, `en-IN`, `ja-JP` and `fr-CH` behave correctly with no configuration.
- **Caret that stays put.** Typing, pasting or deleting in the middle of a value keeps the cursor where the user expects. Backspace over a delimiter deletes the character before it.
- **Any digits in, Latin digits out.** Arabic-Indic, Persian, Devanagari, Bengali and full-width digits are accepted.
- **Validation built in.** Luhn, IBAN mod-97, Verhoeff, and check digits for six national ID systems.
- **Works without a DOM.** `Fieldsmith.format()` runs in Node, workers and on the server.

## Install

```bash
npm install fieldsmith
```

```js
import Fieldsmith from 'fieldsmith';          // ES module
const Fieldsmith = require('fieldsmith');     // CommonJS
```

```html
<!-- from a CDN once published to npm -->
<script src="https://cdn.jsdelivr.net/npm/fieldsmith@1/dist/fieldsmith.js"></script>
<!-- or straight from this repository -->
<script src="dist/fieldsmith.js"></script>  <!-- global: window.Fieldsmith -->
```

## Modes

| Mode | Option | Example output |
|---|---|---|
| Credit card | `creditCard: true` | `3782 822463 10005` |
| Card expiry | preset `'expiry'` | `12/28` |
| Phone | `phone: true` or `phone: { country, display }` | `(212) 555-0123`, `+44 7700 900123` |
| Phone with picker | `new Fieldsmith.PhoneInput(el)` | 🇬🇧 +44 `7700 900123` |
| Number | `number: true` | `1,234,567.89` / `1.234.567,89` / `12,34,567` |
| Currency | `currency: 'JPY'` | `¥123,456`, `1.234,50 €` |
| Date | `date: true` | `11/28/2026`, `28.11.2026`, `2026/11/28` |
| Time | `time: true` | `23:59`, `23:59:59` |
| IBAN | `iban: true` | `DE89 3704 0044 0532 0130 00` |
| National ID | `nationalId: 'BR'` | `529.982.247-25` |
| Pattern | `pattern: 'AA-####'` | `AB-1234` |
| Blocks | `blocks: [3,3,3], delimiter: '-'` | `123-456-789` |

### Credit cards
Detects Visa, Mastercard (including 2-series), American Express, Discover, Diners Club, JCB, UnionPay, Maestro, Mir, RuPay, Troy, Elo and Hipercard. Grouping and maximum length follow the network.

```js
new Fieldsmith('#card', { creditCard: true, onCardType: type => icon.dataset.brand = type });
```

### Phone numbers

Every country and territory with a calling code (244 of them) is built in. Three displays:

| `display` | Field shows | Country comes from |
|---|---|---|
| `'national'` (default) | `07700 900123` | `country`, or the region of `locale` |
| `'international'` | `+44 7700 900123` | Whatever code the user types |
| `'separate'` | `7700 900123` | A country picker next to the field |

In every display, typing or pasting `+<code>…` switches to that country (turn off with `lockCountry: true`). Shared codes are told apart by the digits that follow: `+1 416` is Canada, `+1 242` the Bahamas, `+7 701` Kazakhstan, `+44 1534` Jersey. `getNumber()` always returns E.164 (`+447700900123`).

```js
new Fieldsmith('#tel', { phone: { display: 'international' } });
new Fieldsmith('#tel', { phone: { country: 'GB', onlyCountries: ['GB', 'IE'] } });
```

#### Country picker

`Fieldsmith.PhoneInput` adds a flag button with a searchable list: type a name in the visitor's language, an ISO code or `+90`. It is keyboard accessible (arrow keys, Page Up/Down, Enter, Escape) and uses the ARIA combobox/listbox pattern.

```js
const tel = new Fieldsmith.PhoneInput('#tel', {
  country: 'DE',                         // default: region of the locale
  preferredCountries: ['DE', 'AT', 'CH'],
  onChange: ({ number, country, valid }) => {}
});
tel.getNumber();      // "+4915123456789"
tel.setNumber('+1 242 555 0123');        // switches to the Bahamas
```

Theme it with CSS custom properties: `--fs-tel-border`, `--fs-tel-radius`, `--fs-tel-btn-bg`, `--fs-tel-panel-bg`, `--fs-tel-panel-fg`, `--fs-tel-active`, `--fs-tel-accent`, `--fs-tel-list-height`. Flags are emoji by default. Windows shows emoji flags as letters, so pass `flag: iso => imgElement` to use your own images.

#### Accuracy, and exact mode

The built-in tables give each country's calling code, trunk prefix, number length and a typical grouping. That covers the common cases. Countries with area codes of varying length (for example Germany, Austria, Finland) are grouped in their usual mobile layout, and validation checks length only.

For carrier-exact formatting and validation, plug in [libphonenumber-js](https://www.npmjs.com/package/libphonenumber-js). Fieldsmith keeps the caret handling, country detection and picker, and hands formatting and validation to the library:

```js
import * as libphonenumber from 'libphonenumber-js';
Fieldsmith.usePhoneLibrary(libphonenumber);
```

You can also override the layout per field with `pattern`:

```js
new Fieldsmith('#tel', { phone: { country: 'US', pattern: '###.###.####' } });
```

### Numbers and currency
| Option | Default | |
|---|---|---|
| `locale` | `navigator.language` | Picks separators and grouping |
| `currency` | — | ISO 4217 code. Sets the symbol, its position and the decimals |
| `currencyDisplay` | `'symbol'` | `'code'`, `'name'`, `'narrowSymbol'` |
| `decimalScale` | 2 (or the currency's) | `0` for integers |
| `integerScale` | unlimited | Maximum integer digits |
| `thousandsSeparator`, `decimalMark` | from locale | Override |
| `groupStyle` | from locale | `'thousand'`, `'lakh'`, `'wan'`, `'none'` |
| `positiveOnly` | `false` | |
| `min`, `max` | — | Used by `isValid()` |

`getRawValue()` returns a JavaScript-style string: `"-1234.5"`. Both `.` and `,` are accepted as the decimal key when the key is not the locale's group separator, so the numeric keypad works everywhere.

### Dates and times
| Option | Default | |
|---|---|---|
| `datePattern` | from locale | Any order of `'d'`, `'m'`, `'Y'` (4-digit), `'y'` (2-digit) |
| `delimiter` | from locale | |
| `dateMin`, `dateMax` | — | ISO strings, used by `isValid()` |
| `timePattern` | `['h','m']` | Add `'s'` for seconds |
| `hour12` | `false` | Limits hours to 12 |

Typing `4` in a day field becomes `04`. Days are capped by the real calendar (`31.02.2023` → `28.02.2023`, leap years included). `getDate()` returns a `Date`, `getISOString()` returns `YYYY-MM-DD`.

### National IDs
| Country | Format | Check |
|---|---|---|
| `US` SSN | `123-45-6789` | Structural rules |
| `BR` CPF | `529.982.247-25` | Check digits |
| `IN` Aadhaar | `2341 2341 2346` | Verhoeff |
| `ES` DNI | `12345678Z` | Control letter |
| `CN` Resident ID | `110105 19491231 002X` | ISO 7064 MOD 11-2 |
| `TR` T.C. Kimlik | `10000000146` | Check digits |

### Patterns
`#` digit · `A` letter (any script) · `*` letter or digit · `\` escapes the next character. Literals appear only once the next slot is reached, so deleting never gets stuck.

```js
new Fieldsmith('#plate', { pattern: 'AA ### AA', uppercase: true });
new Fieldsmith('#sku',   { pattern: 'SKU-\\A###' });   // literal "A"
```

## Shared options

| Option | |
|---|---|
| `prefix`, `suffix` | Fixed text; the prefix cannot be deleted |
| `prefixOnFocus` | Show the prefix as soon as the field is focused (default `true`) |
| `rawTarget` | Element or selector that receives the raw value (e.g. a hidden input for form posts) |
| `onChange({ value, raw, valid })` | Called on every change |
| `onMeta(meta)` | Card type, phone country, IBAN country or ID country when it changes |

## Instance methods

`getValue()` · `getRawValue()` · `setValue(v)` · `isValid()` · `getCardType()` · `getDate()` · `getISOString()` · `getCountry()` · `setCountry(iso)` · `getNumber()` · `setOptions(o)` · `destroy()`

`setOptions({ locale: 'de-DE' })` reformats the current value and keeps the amount, so a locale switcher is one line.

## Static API

```js
Fieldsmith.format('2125550123', { phone: { country: 'US' } });   // "(212) 555-0123"
Fieldsmith.raw('1.234,56', { number: true, locale: 'de-DE' });   // "1234.56"
Fieldsmith.isValid('DE89 3704 0044 0532 0130 00', 'iban');      // true
Fieldsmith.detectCard('9792 03');                               // "troy"
Fieldsmith.detectCountry('+1 242 555 0123');                    // "BS"
Fieldsmith.countries('GB');                                     // { iso: 'GB', dial: '44', trunk: '0', min: 10, max: 10 }
Fieldsmith.validate.luhn('4111111111111111');                   // true
Fieldsmith.localeInfo('en-IN');                                 // { group: ',', grouping: 'lakh', ... }
Fieldsmith.setDefaults({ locale: 'fr-FR' });
Fieldsmith.attach('.money', { currency: 'USD' });
```

### HTML-only setup

```html
<input data-fieldsmith="card">
<input data-fieldsmith="phone" data-locale="en-GB">
<input data-fieldsmith='{"currency":"EUR"}' data-locale="de-DE">
<script>Fieldsmith.auto();</script>
```

Presets: `card`, `expiry`, `phone`, `phone-intl`, `date`, `date-iso`, `time`, `time-seconds`, `number`, `integer`, `iban`, `national-id`.

### Custom modes

```js
Fieldsmith.register('hexColor', () => ({
  raw:    s => s.replace(/[^0-9a-f]/gi, '').slice(0, 6).toUpperCase(),
  format: r => r,
  value:  r => '#' + r,
  valid:  r => r.length === 6
}));
new Fieldsmith('#color', { hexColor: true });
```

`raw` must be idempotent (`raw(format(raw(x))) === raw(x)`). The caret logic depends on it.

## Browser support

All evergreen browsers. Locale features use `Intl.NumberFormat#formatToParts` and `Intl.DateTimeFormat#formatToParts` (available since 2018). Without `Intl`, Fieldsmith falls back to `en-US` conventions.

## Development

```bash
npm test            # builds dist/ and runs the test suite (node:test, no dependencies)
npm run build:demo  # rebuilds demo/index.html
```

Source lives in `src/core.js`; `scripts/build.js` wraps it as UMD (`dist/fieldsmith.js`) and ES module (`dist/fieldsmith.mjs`). See [CONTRIBUTING.md](CONTRIBUTING.md) for how to add a country, and [CHANGELOG.md](CHANGELOG.md) for releases.

> Formatting helps people read what they type. It does not replace server-side validation.

## Developer

Fieldsmith is developed and maintained by **Ruubiko**.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/Gokcinodul/fieldsmith/main/assets/ruubiko-logo-light.png">
  <img src="https://raw.githubusercontent.com/Gokcinodul/fieldsmith/main/assets/ruubiko-logo-dark.png" alt="Ruubiko" width="180">
</picture>

## Sponsor

If Fieldsmith saves you time, you can support its development on [GitHub Sponsors](https://github.com/sponsors/Gokcinodul).

## License

MIT © Ruubiko
