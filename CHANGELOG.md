# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

## Unreleased

## 1.0.0

First release.

- Credit cards: Visa, Mastercard, American Express, Discover, Diners Club, JCB, UnionPay, Maestro, Mir, RuPay, Troy, Elo and Hipercard, with Luhn validation.
- Phone numbers for 244 countries and territories in national, international and separate-dial-code displays. Shared calling codes (+1, +7, +44, +61 and others) are resolved from the digits that follow. Values are returned as E.164.
- `Fieldsmith.PhoneInput`: a country picker with flags, search, names in the visitor's language, preferred countries, and keyboard and ARIA support.
- Optional `Fieldsmith.usePhoneLibrary()` adapter for libphonenumber-js.
- Locale-aware numbers and currency from `Intl`, including lakh and wan grouping and per-currency decimals.
- Locale-aware dates with calendar-correct day limits, card expiry, and 24- or 12-hour times.
- IBAN for 70 countries with mod-97 validation.
- National IDs: US SSN, Brazil CPF, India Aadhaar, Spain DNI, China resident ID, Türkiye T.C. Kimlik No.
- `pattern` and `blocks` modes, prefixes and suffixes, `Fieldsmith.register()` for custom modes.
- Non-Latin digit input (Arabic-Indic, Persian, Devanagari, Bengali, full-width).
- UMD and ES module builds, TypeScript definitions, zero dependencies.
