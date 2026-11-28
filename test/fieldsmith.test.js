'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const F = require('../dist/fieldsmith.js');

const fmt = (v, o) => F.format(v, o);

test('credit cards: networks and grouping', () => {
  const cases = [
    ['4111111111111111', 'visa', '4111 1111 1111 1111'],
    ['5555555555554444', 'mastercard', '5555 5555 5555 4444'],
    ['2221000000000009', 'mastercard', '2221 0000 0000 0009'],
    ['378282246310005', 'amex', '3782 822463 10005'],
    ['30569309025904', 'diners', '3056 930902 5904'],
    ['6011111111111117', 'discover', '6011 1111 1111 1117'],
    ['3530111333300000', 'jcb', '3530 1113 3330 0000'],
    ['6200000000000005', 'unionpay', '6200 0000 0000 0005'],
    ['9792030000000000', 'troy', '9792 0300 0000 0000'],
    ['2200000000000004', 'mir', '2200 0000 0000 0004'],
    ['6521000000000000', 'rupay', '6521 0000 0000 0000'],
    ['6362970000457013', 'elo', '6362 9700 0045 7013'],
    ['6062826786276634', 'hipercard', '6062 8267 8627 6634']
  ];
  for (const [num, type, out] of cases) {
    assert.equal(F.detectCard(num), type, num);
    assert.equal(fmt(num, 'card'), out, num);
  }
  assert.equal(F.isValid('4111111111111111', 'card'), true);
  assert.equal(F.isValid('4111111111111112', 'card'), false);
  assert.equal(F.isValid('411111111111', 'card'), false);
});

test('phone: national and international, many countries', () => {
  const P = (country, style) => ({ phone: { country, style } });
  assert.equal(fmt('2125550123', P('US')), '(212) 555-0123');
  assert.equal(fmt('12125550123', P('US')), '(212) 555-0123');
  assert.equal(fmt('2125550123', P('US', 'international')), '+1 212-555-0123');
  assert.equal(fmt('07700900123', P('GB')), '07700 900123');
  assert.equal(fmt('+44 7700 900123', P('GB')), '07700 900123');
  assert.equal(fmt('0612345678', P('FR')), '06 12 34 56 78');
  assert.equal(fmt('612345678', P('FR', 'international')), '+33 6 12 34 56 78');
  assert.equal(fmt('5321234567', P('TR')), '0532 123 45 67');
  assert.equal(fmt('9123456789', P('RU')), '8 (912) 345-67-89');
  assert.equal(fmt('09012345678', P('JP')), '090-1234-5678');
  assert.equal(fmt('11987654321', P('BR')), '(11) 98765-4321');
  assert.equal(fmt('9876543210', P('IN')), '98765 43210');
  assert.equal(fmt('0049 151 23456789', P('DE')), '0151 23456789');
  assert.equal(F.raw('(212) 555-0123', P('US')), '+12125550123');
  assert.equal(F.raw('0532 123 45 67', P('TR')), '+905321234567');
  assert.equal(F.isValid('212555012', P('US')), false);
  // country from locale
  assert.equal(fmt('0612345678', { phone: true, locale: 'fr-FR' }), '06 12 34 56 78');
  // custom pattern
  assert.equal(fmt('2125550123', { phone: { country: 'US', pattern: '###.###.####' } }), '212.555.0123');
});

test('numbers follow the locale', () => {
  const N = locale => ({ number: true, locale });
  assert.equal(fmt('1234567,891', N('de-DE')), '1.234.567,89');
  assert.equal(fmt('1234567.891', N('en-US')), '1,234,567.89');
  assert.equal(fmt('1234567,5', N('fr-FR')).replace(/\s/g, ' '), '1 234 567,5');
  const ch = F.localeInfo('de-CH').group;
  assert.equal(fmt('1234567.5', N('de-CH')), ['1', '234', '567.5'].join(ch));
  assert.equal(fmt('12345678', N('en-IN')), '1,23,45,678');
  assert.equal(fmt(1234.5, N('de-DE')), '1.234,5');
  assert.equal(F.raw('1.234,56', N('de-DE')), '1234.56');
  assert.equal(fmt('-0012.5', N('en-US')), '-12.5');
  assert.equal(fmt('.5', N('en-US')), '0.5');
  // '.' typed as the decimal key in a comma locale whose group is a space
  assert.equal(fmt('1234.5', N('fr-FR')).replace(/\s/g, ' '), '1 234,5');
  assert.equal(fmt('12345678', { number: true, groupStyle: 'wan', locale: 'en-US' }), '1234,5678');
  assert.equal(F.isValid('5', { number: true, min: 10 }), false);
});

test('currency takes symbol, position and decimals from Intl', () => {
  assert.equal(fmt('1234.5', { currency: 'USD', locale: 'en-US' }), '$1,234.5');
  assert.equal(fmt('1234,5', { currency: 'EUR', locale: 'de-DE' }).replace(/\s/g, ' '), '1.234,5 €');
  assert.match(fmt('123456', { currency: 'JPY', locale: 'ja-JP' }), /^[￥¥]123,456$/);
  assert.equal(F.raw('1234.56', { currency: 'JPY', locale: 'ja-JP' }), '1234');
  assert.equal(F.raw('99,9', { number: true, decimalScale: 0, locale: 'de-DE' }), '99');
  assert.equal(F.raw('€ 1.234,56', { currency: 'EUR', locale: 'de-DE' }), '1234.56');
});

test('dates follow the locale and the calendar', () => {
  assert.equal(fmt('11282026', { date: true, locale: 'en-US' }), '11/28/2026');
  assert.equal(fmt('28112026', { date: true, locale: 'de-DE' }), '28.11.2026');
  assert.equal(fmt('28112026', { date: true, locale: 'en-GB' }), '28/11/2026');
  assert.equal(fmt('20261128', { date: true, locale: 'ja-JP' }), '2026/11/28');
  assert.equal(fmt('4', { date: true, locale: 'de-DE' }), '04');
  assert.equal(fmt('31022023', { date: true, locale: 'de-DE' }), '28.02.2023');
  assert.equal(fmt('31022024', { date: true, locale: 'de-DE' }), '29.02.2024');
  assert.equal(fmt('1228', 'expiry'), '12/28');
  assert.equal(fmt('228', 'expiry'), '02/28');
  assert.equal(F.isValid('15.01.2020', { date: true, locale: 'de-DE', dateMin: '2021-01-01' }), false);
});

test('time', () => {
  assert.equal(fmt('9', 'time'), '09');
  assert.equal(fmt('2359', 'time'), '23:59');
  assert.equal(fmt('235959', 'time-seconds'), '23:59:59');
  assert.equal(fmt('1530', { time: true, hour12: true }), '12:30');
});

test('IBAN', () => {
  assert.equal(fmt('de89370400440532013000', 'iban'), 'DE89 3704 0044 0532 0130 00');
  assert.equal(F.isValid('DE89 3704 0044 0532 0130 00', 'iban'), true);
  assert.equal(F.isValid('GB82 WEST 1234 5698 7654 32', 'iban'), true);
  assert.equal(F.isValid('TR33 0006 1005 1978 6457 8413 26', 'iban'), true);
  assert.equal(F.isValid('DE89 3704 0044 0532 0130 01', 'iban'), false);
});

test('national IDs', () => {
  const aadhaarBase = '23412341234';
  let check = '0';
  for (let c = 0; c < 10; c++) if (F.validate.verhoeff(aadhaarBase + c)) { check = String(c); break; }
  const cases = [
    ['US', '123456789', '123-45-6789', true],
    ['BR', '52998224725', '529.982.247-25', true],
    ['BR', '52998224726', '529.982.247-26', false],
    ['TR', '10000000146', '10000000146', true],
    ['ES', '12345678z', '12345678Z', true],
    ['CN', '11010519491231002x', '110105 19491231 002X', true],
    ['IN', aadhaarBase + check, '2341 2341 234' + check, true]
  ];
  for (const [country, input, out, ok] of cases) {
    assert.equal(fmt(input, { nationalId: country }), out, country);
    assert.equal(F.isValid(input, { nationalId: country }), ok, country);
  }
});

test('patterns, blocks, prefixes, non-Latin digits', () => {
  assert.equal(fmt('ab1234', { pattern: 'AA-####', uppercase: true }), 'AB-1234');
  assert.equal(fmt('1a2b3c', { pattern: '#A #A #A', uppercase: true }), '1A 2B 3C');
  assert.equal(fmt('123456789', { blocks: [3, 3, 3], delimiter: '-', numericOnly: true }), '123-456-789');
  assert.equal(fmt('42', { blocks: [4], prefix: 'INV-', numericOnly: true }), 'INV-42');
  assert.equal(fmt('٤١١١١١١١١١١١١١١١', 'card'), '4111 1111 1111 1111');      // Arabic-Indic
  assert.equal(fmt('１２３４', { number: true, locale: 'en-US' }), '1,234');        // full-width
});

test('register a custom mode', () => {
  F.register('hexColor', () => ({
    raw: s => String(s).replace(/[^0-9a-f]/gi, '').slice(0, 6).toUpperCase(),
    format: r => r,
    value: r => '#' + r,
    valid: r => r.length === 6
  }));
  assert.equal(F.format('#ff00aa', { hexColor: true }), 'FF00AA');
  assert.equal(F.raw('ff00aa', { hexColor: true }), '#FF00AA');
});

test('presets reject unknown names', () => {
  assert.throws(() => F.format('1', 'nope'), /unknown preset/);
});

/* ---- Typing simulation: caret, delimiter deletion, prefix protection ---- */
function fakeInput() {
  const el = {
    value: '', selectionStart: 0, attrs: {}, style: {}, L: {},
    hasAttribute(k) { return k in this.attrs; }, setAttribute(k, v) { this.attrs[k] = v; },
    getAttribute(k) { return this.attrs[k]; },
    addEventListener(t, f) { this.L[t] = f; }, removeEventListener() {},
    setSelectionRange(a) { this.selectionStart = a; }
  };
  global.document = { activeElement: el, querySelector: () => el };
  return el;
}
const typeIn = (el, s) => { for (const ch of s) { const c = el.selectionStart; el.value = el.value.slice(0, c) + ch + el.value.slice(c); el.selectionStart = c + 1; el.L.input({ inputType: 'insertText' }); } };
const backspace = el => { const c = el.selectionStart; el.value = el.value.slice(0, c - 1) + el.value.slice(c); el.selectionStart = c - 1; el.L.input({ inputType: 'deleteContentBackward' }); };
const view = el => el.value.slice(0, el.selectionStart) + '|' + el.value.slice(el.selectionStart);

test('typing keeps the caret where the user expects', () => {
  const el = fakeInput();
  const types = [];
  const fs = new F(el, { creditCard: true, onCardType: t => types.push(t) });
  typeIn(el, '41111111');
  assert.equal(view(el), '4111 1111|');
  assert.deepEqual(types, ['unknown', 'visa']);
  el.selectionStart = 5; backspace(el);                       // backspace over the space
  assert.equal(view(el), '411|1 111');
  el.selectionStart = 2; typeIn(el, '9');                     // insert in the middle
  assert.equal(view(el), '419|1 1111');
  assert.equal(fs.getRawValue(), '41911111');
  assert.equal(el.attrs.inputmode, 'numeric');
});

test('prefix cannot be deleted; suffix keeps the caret before it', () => {
  let el = fakeInput();
  new F(el, { blocks: [6], numericOnly: true, prefix: 'INV-' });
  el.L.focus();
  assert.equal(el.value, 'INV-');
  el.selectionStart = 4; typeIn(el, '42');
  assert.equal(view(el), 'INV-42|');
  el.selectionStart = 3; backspace(el);                         // inside the prefix
  assert.equal(el.value, 'INV-42');
  el.value = '5'; el.selectionStart = 1; el.L.input({ inputType: 'insertText' });  // select all + type
  assert.equal(el.value, 'INV-5');
  el.value = ''; el.selectionStart = 0; el.L.input({ inputType: 'deleteContentBackward' }); // select all + delete
  assert.equal(el.value, 'INV-');

  el = fakeInput();
  new F(el, { currency: 'EUR', locale: 'de-DE' });
  typeIn(el, '1234');
  assert.equal(view(el).replace(/\s/g, ' '), '1.234| €');
});

test('phone: country detection across shared calling codes', () => {
  const cases = {
    '+44 7700 900123': 'GB', '+44 1534 123456': 'JE', '+1 212 555 0123': 'US', '+1 416 555 0123': 'CA',
    '+1 242 555 0123': 'BS', '+1 787 555 0123': 'PR', '+7 912 345 6789': 'RU', '+7 701 123 4567': 'KZ',
    '+971 50 123 4567': 'AE', '+880 1712 345678': 'BD', '+234 803 123 4567': 'NG', '+351 912 345 678': 'PT',
    '+353 85 123 4567': 'IE', '+358 18 12345': 'AX', '+358 40 1234567': 'FI', '+590 690 123456': 'GP',
    '0090 532 123 45 67': 'TR', '+212 612 345678': 'MA', '+51 912 345 678': 'PE', '+82 10 1234 5678': 'KR'
  };
  for (const [n, iso] of Object.entries(cases)) assert.equal(F.detectCountry(n), iso, n);
  assert.equal(F.detectCountry('+3'), null);
  assert.ok(F.phoneCountries.length > 240);
  assert.deepEqual(F.countries('GB'), { iso: 'GB', dial: '44', trunk: '0', min: 10, max: 10 });
});

test('phone: international display follows the typed code', () => {
  const I = { phone: { display: 'international', country: 'GB' } };
  assert.equal(fmt('+12425550123', I), '+1 242-555-0123');
  assert.equal(fmt('+905321234567', I), '+90 532 123 45 67');
  assert.equal(fmt('07700900123', I), '+44 7700 900123');        // national input of the default country
  assert.equal(F.raw('+33 6 12 34 56 78', I), '+33612345678');
  assert.equal(F.isValid('+33 6 12 34 56 78', I), true);
  assert.equal(F.isValid('+33 6 12 34', I), false);

  const el = fakeInput();
  const changes = [];
  const fs = new F(el, { phone: { display: 'international', country: 'GB' }, onCountryChange: c => changes.push(c) });
  el.L.focus();
  assert.equal(el.value, '+44');
  el.selectionStart = 3; backspace(el); backspace(el); backspace(el);
  typeIn(el, '+905321234567');
  assert.equal(view(el), '+90 532 123 45 67|');
  assert.equal(fs.getCountry(), 'TR');
  assert.equal(fs.getNumber(), '+905321234567');
  fs.setCountry('DE');                                            // keeps the national number
  assert.equal(fs.getNumber(), '+495321234567');
  assert.ok(changes.includes('TR') && changes.includes('DE'));
  el.value = '+44'; el.L.input({ inputType: 'insertText' }); el.L.blur();
  assert.equal(el.value, '');                                     // a lone dial code is cleared on blur
});

test('phone: typing "+code" in a national field switches country', () => {
  const el = fakeInput();
  const fs = new F(el, { phone: { country: 'GB' } });
  typeIn(el, '+124');
  assert.equal(el.value, '+124');                                 // still a code in progress
  typeIn(el, '2');
  assert.equal(fs.getCountry(), 'BS');
  typeIn(el, '5550123');
  assert.equal(view(el), '(242) 555-0123|');
  assert.equal(fs.getNumber(), '+12425550123');

  // own code is simply dropped
  const el2 = fakeInput();
  const fs2 = new F(el2, { phone: { country: 'GB' } });
  typeIn(el2, '+447700900123');
  assert.equal(el2.value, '07700 900123');
  assert.equal(fs2.getCountry(), 'GB');

  // lockCountry keeps the country
  const el3 = fakeInput();
  const fs3 = new F(el3, { phone: { country: 'GB', lockCountry: true } });
  typeIn(el3, '+33612345678');
  assert.equal(fs3.getCountry(), 'GB');
});

test('phone: separate display and libphonenumber adapter hook', () => {
  assert.equal(fmt('7700900123', { phone: { country: 'GB', display: 'separate' } }), '7700 900123');
  // a fake library proves the adapter is used for formatting and validation
  F.usePhoneLibrary({
    AsYouType: function () { return { input: s => 'LIB:' + s, getCountry: () => 'GB' }; },
    isValidPhoneNumber: () => true
  });
  try {
    assert.equal(fmt('+447700900123', { phone: { display: 'international' } }), 'LIB:+447700900123');
    assert.equal(F.isValid('+4477', { phone: { display: 'international' } }), true);
  } finally { F.usePhoneLibrary(null); }
});

test('setOptions switches locale and keeps the amount', () => {
  const el = fakeInput();
  global.document.activeElement = null;
  const fs = new F(el, { number: true, locale: 'en-US' });
  fs.setValue('1234567.5');
  assert.equal(el.value, '1,234,567.5');
  fs.setOptions({ locale: 'de-DE' });
  assert.equal(el.value, '1.234.567,5');
  assert.equal(fs.getRawValue(), '1234567.5');
});
