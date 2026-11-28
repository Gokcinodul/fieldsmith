/*!
 * Fieldsmith v1.0.0 — format input fields as users type, for every locale.
 * (c) 2026 Fieldsmith contributors · MIT License
 */
const Fieldsmith = (function () {
  'use strict';

  /* ==================================================================== *
   * Utilities
   * ==================================================================== */

  // Map non-Latin digits (Arabic-Indic, Persian, Devanagari, Bengali, full-width) to 0-9.
  var DIGIT_BLOCKS = [0x0660, 0x06F0, 0x0966, 0x09E6, 0xFF10];
  function normalizeDigits(s) {
    return String(s).replace(/[٠-٩۰-۹०-९০-৯０-９]/g, function (ch) {
      var c = ch.charCodeAt(0);
      for (var i = 0; i < DIGIT_BLOCKS.length; i++) {
        if (c >= DIGIT_BLOCKS[i] && c <= DIGIT_BLOCKS[i] + 9) return String(c - DIGIT_BLOCKS[i]);
      }
      return ch;
    });
  }

  function digits(s) { return String(s).replace(/\D/g, ''); }
  function sum(arr) { var t = 0; for (var i = 0; i < arr.length; i++) t += arr[i]; return t; }
  function assign(target) {
    for (var i = 1; i < arguments.length; i++) {
      var src = arguments[i];
      if (src) for (var k in src) if (Object.prototype.hasOwnProperty.call(src, k)) target[k] = src[k];
    }
    return target;
  }

  // raw "12345678", blocks [4,4], delimiters [' '] -> "1234 5678".
  // Delimiters are lazy: they appear only once the next block has started.
  function chunk(raw, blocks, delims) {
    if (!blocks || !blocks.length) return raw;
    var out = '', pos = 0;
    for (var i = 0; i < blocks.length && pos < raw.length; i++) {
      if (i > 0) out += delims[Math.min(i - 1, delims.length - 1)] || '';
      out += raw.slice(pos, pos + blocks[i]);
      pos += blocks[i];
    }
    return out;
  }

  /* ---- pattern strings: '#' digit, 'A' letter, '*' letter or digit, '\' escapes ---- */
  var LETTER = (function () { try { return new RegExp('\\p{L}', 'u'); } catch (e) { return /[A-Za-zÀ-ɏ]/; } })();
  var SLOTS = {
    '#': function (c) { return c >= '0' && c <= '9'; },
    'A': function (c) { return LETTER.test(c); },
    '*': function (c) { return (c >= '0' && c <= '9') || LETTER.test(c); }
  };

  function parsePattern(p) {
    var tokens = [];
    for (var i = 0; i < p.length; i++) {
      var ch = p[i];
      if (ch === '\\' && i + 1 < p.length) { tokens.push({ lit: p[++i] }); continue; }
      tokens.push(SLOTS[ch] ? { slot: SLOTS[ch] } : { lit: ch });
    }
    tokens.slots = tokens.filter(function (t) { return t.slot; }).length;
    return tokens;
  }

  function patternExtract(s, tokens) {
    var slots = tokens.filter(function (t) { return t.slot; });
    var out = '', si = 0, chars = Array.from ? Array.from(s) : s.split('');
    for (var i = 0; i < chars.length && si < slots.length; i++) {
      if (slots[si].slot(chars[i])) { out += chars[i]; si++; }
    }
    return out;
  }

  function patternApply(raw, tokens) {
    var out = '', ri = 0, pending = '', chars = Array.from ? Array.from(raw) : raw.split('');
    for (var i = 0; i < tokens.length && ri < chars.length; i++) {
      if (tokens[i].slot) { out += pending + chars[ri++]; pending = ''; }
      else pending += tokens[i].lit;
    }
    return out;
  }

  /* ==================================================================== *
   * Locale information (via Intl, cached)
   * ==================================================================== */
  var localeCache = {};

  function regionOf(locale) {
    try {
      if (typeof Intl !== 'undefined' && Intl.Locale) {
        var L = new Intl.Locale(locale);
        if (L.region) return L.region;
        if (L.maximize) return L.maximize().region || '';
      }
    } catch (e) { /* fall through */ }
    var m = String(locale || '').split(/[-_]/);
    return m.length > 1 && /^[A-Za-z]{2}$/.test(m[m.length - 1]) ? m[m.length - 1].toUpperCase() : '';
  }

  function localeInfo(locale) {
    var key = locale || '';
    if (localeCache[key]) return localeCache[key];
    var info = { locale: locale, group: ',', decimal: '.', grouping: 'thousand', dateOrder: ['m', 'd', 'Y'], dateSep: '/', hour12: false, region: regionOf(locale) };

    try {
      var parts = new Intl.NumberFormat(locale || undefined, { numberingSystem: 'latn' }).formatToParts(12345678.9);
      var g = parts.filter(function (p) { return p.type === 'group'; });
      var d = parts.filter(function (p) { return p.type === 'decimal'; });
      var ints = parts.filter(function (p) { return p.type === 'integer'; }).map(function (p) { return p.value.length; });
      info.group = g.length ? g[0].value : '';
      if (d.length) info.decimal = d[0].value;
      if (!info.group) info.grouping = 'none';
      else if (ints.length > 2 && ints[ints.length - 2] === 2) info.grouping = 'lakh';   // 1,23,45,678
      else if (ints.length === 2 && ints[1] === 4) info.grouping = 'wan';                 // 1234,5678
    } catch (e) { /* keep defaults */ }

    try {
      var map = { day: 'd', month: 'm', year: 'Y' };
      var dp = new Intl.DateTimeFormat(locale || undefined, { year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(2033, 10, 22));
      var order = dp.filter(function (p) { return map[p.type]; }).map(function (p) { return map[p.type]; });
      if (order.length === 3) info.dateOrder = order;
      for (var i = 1; i < dp.length - 1; i++) if (dp[i].type === 'literal') { info.dateSep = dp[i].value; break; }
      info.hour12 = !!new Intl.DateTimeFormat(locale || undefined, { hour: 'numeric' }).resolvedOptions().hour12;
    } catch (e) { /* keep defaults */ }

    return (localeCache[key] = info);
  }

  function currencyInfo(locale, currency, display) {
    var res = { prefix: '', suffix: '', scale: 2 };
    try {
      var nf = new Intl.NumberFormat(locale || undefined, { style: 'currency', currency: currency, currencyDisplay: display || 'symbol', numberingSystem: 'latn' });
      var parts = nf.formatToParts(1234.5);
      var first = -1, last = -1;
      parts.forEach(function (p, i) {
        if (p.type === 'integer' || p.type === 'group' || p.type === 'decimal' || p.type === 'fraction') { if (first < 0) first = i; last = i; }
      });
      res.prefix = parts.slice(0, first).map(function (p) { return p.value; }).join('');
      res.suffix = parts.slice(last + 1).map(function (p) { return p.value; }).join('');
      res.scale = nf.resolvedOptions().maximumFractionDigits;
    } catch (e) { res.prefix = currency + ' '; }
    return res;
  }

  /* ==================================================================== *
   * Validators
   * ==================================================================== */
  var IBAN_LENGTHS = {
    AD: 24, AE: 23, AL: 28, AT: 20, AZ: 28, BA: 20, BE: 16, BG: 22, BH: 22, BR: 29, CH: 21, CR: 22, CY: 28,
    CZ: 24, DE: 22, DK: 18, DO: 28, EE: 20, EG: 29, ES: 24, FI: 18, FO: 18, FR: 27, GB: 22, GE: 22, GI: 23,
    GL: 18, GR: 27, GT: 28, HR: 21, HU: 28, IE: 22, IL: 23, IQ: 23, IS: 26, IT: 27, JO: 30, KW: 30, KZ: 20,
    LB: 28, LI: 21, LT: 20, LU: 20, LV: 21, MC: 27, MD: 24, ME: 22, MK: 19, MR: 27, MT: 31, MU: 30, NL: 18,
    NO: 15, PK: 24, PL: 28, PS: 29, PT: 25, QA: 29, RO: 24, RS: 22, SA: 24, SE: 24, SI: 19, SK: 24, SM: 27,
    TN: 24, TR: 26, UA: 29, VG: 24, XK: 20
  };

  var VERHOEFF_D = [[0,1,2,3,4,5,6,7,8,9],[1,2,3,4,0,6,7,8,9,5],[2,3,4,0,1,7,8,9,5,6],[3,4,0,1,2,8,9,5,6,7],[4,0,1,2,3,9,5,6,7,8],[5,9,8,7,6,0,4,3,2,1],[6,5,9,8,7,1,0,4,3,2],[7,6,5,9,8,2,1,0,4,3],[8,7,6,5,9,3,2,1,0,4],[9,8,7,6,5,4,3,2,1,0]];
  var VERHOEFF_P = [[0,1,2,3,4,5,6,7,8,9],[1,5,7,6,2,8,3,0,9,4],[5,8,0,3,7,9,6,1,4,2],[8,9,1,6,0,4,3,5,2,7],[9,4,5,3,1,2,6,8,7,0],[4,2,8,6,5,7,3,9,0,1],[2,7,9,3,8,0,6,4,1,5],[7,0,4,6,9,1,3,2,5,8]];

  var validate = {
    luhn: function (num) {
      var d = digits(num), total = 0, dbl = false;
      if (d.length < 12) return false;
      for (var i = d.length - 1; i >= 0; i--) {
        var n = +d[i];
        if (dbl) { n *= 2; if (n > 9) n -= 9; }
        total += n; dbl = !dbl;
      }
      return total % 10 === 0;
    },

    iban: function (s) {
      var v = String(s).replace(/\s+/g, '').toUpperCase();
      if (!/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(v)) return false;
      var len = IBAN_LENGTHS[v.slice(0, 2)];
      if (len && v.length !== len) return false;
      var r = v.slice(4) + v.slice(0, 4), rem = 0;
      for (var i = 0; i < r.length; i++) {
        var c = r.charCodeAt(i), part = c >= 65 ? String(c - 55) : r[i];
        for (var j = 0; j < part.length; j++) rem = (rem * 10 + (+part[j])) % 97;
      }
      return rem === 1;
    },

    verhoeff: function (s) {
      var d = digits(s), c = 0;
      if (!d) return false;
      for (var i = 0; i < d.length; i++) c = VERHOEFF_D[c][VERHOEFF_P[i % 8][+d[d.length - 1 - i]]];
      return c === 0;
    },

    // National identifiers
    nationalId: {
      // Türkiye — T.C. Kimlik No
      TR: function (s) {
        var d = digits(s);
        if (!/^[1-9]\d{10}$/.test(d)) return false;
        var n = d.split('').map(Number);
        var c10 = (((n[0] + n[2] + n[4] + n[6] + n[8]) * 7 - (n[1] + n[3] + n[5] + n[7])) % 10 + 10) % 10;
        return n[9] === c10 && n[10] === sum(n.slice(0, 10)) % 10;
      },
      // United States — Social Security Number (structural rules)
      US: function (s) { return /^(?!000|666|9)\d{3}(?!00)\d{2}(?!0000)\d{4}$/.test(digits(s)); },
      // Brazil — CPF
      BR: function (s) {
        var d = digits(s);
        if (!/^\d{11}$/.test(d) || /^(\d)\1{10}$/.test(d)) return false;
        var n = d.split('').map(Number);
        var check = function (len) {
          var t = 0;
          for (var i = 0; i < len; i++) t += n[i] * (len + 1 - i);
          return ((t * 10) % 11) % 10;
        };
        return check(9) === n[9] && check(10) === n[10];
      },
      // India — Aadhaar (Verhoeff)
      IN: function (s) { var d = digits(s); return /^[2-9]\d{11}$/.test(d) && validate.verhoeff(d); },
      // Spain — DNI
      ES: function (s) {
        var v = String(s).replace(/[\s-]/g, '').toUpperCase();
        return /^\d{8}[A-Z]$/.test(v) && 'TRWAGMYFPDXBNJZSQVHLCKE'[+v.slice(0, 8) % 23] === v[8];
      },
      // China — Resident Identity Card (ISO 7064 MOD 11-2)
      CN: function (s) {
        var v = String(s).replace(/\s/g, '').toUpperCase();
        if (!/^\d{17}[\dX]$/.test(v)) return false;
        var w = [7, 9, 10, 5, 8, 4, 2, 1, 6, 3, 7, 9, 10, 5, 8, 4, 2], t = 0;
        for (var i = 0; i < 17; i++) t += +v[i] * w[i];
        return '10X98765432'[t % 11] === v[17];
      }
    }
  };

  /* ==================================================================== *
   * Modes — each mode returns:
   *   raw(str)    meaningful characters only; MUST be idempotent: raw(format(raw(x))) === raw(x)
   *   format(raw) display string (without prefix/suffix)
   *   value(raw)  value exposed by getRawValue()
   *   valid(raw)  boolean
   * optional: prefix, suffix, numeric, decimal, upper, meta(raw), input(v), toDate(raw)
   * ==================================================================== */

  /* ---- Credit cards ---- */
  var CARD_TYPES = [
    { type: 'elo',        re: /^(4011(78|79)|43(1274|8935)|45(1416|7393|763[12])|504175|506(699|7[0-7]\d)|509\d|627780|636(297|368)|650(0[3-5]|4\d|5[0-3])|6516[5-7]|6550)/, blocks: [4, 4, 4, 4], lengths: [16] },
    { type: 'hipercard',  re: /^(606282|3841)/,                 blocks: [4, 4, 4, 4, 3], lengths: [16, 19] },
    { type: 'troy',       re: /^9792/,                          blocks: [4, 4, 4, 4], lengths: [16] },
    { type: 'mir',        re: /^220[0-4]/,                      blocks: [4, 4, 4, 4, 3], lengths: [16, 17, 18, 19] },
    { type: 'amex',       re: /^3[47]/,                         blocks: [4, 6, 5], lengths: [15] },
    { type: 'diners',     re: /^3(0[0-5]|[689])/,               blocks: [4, 6, 4], lengths: [14] },
    { type: 'unionpay',   re: /^62/,                            blocks: [4, 4, 4, 4, 3], lengths: [16, 17, 18, 19] },
    { type: 'rupay',      re: /^(508[5-9]|60[6-8]|652[1-9]|8[12])/, blocks: [4, 4, 4, 4], lengths: [16] },
    { type: 'mastercard', re: /^(5[1-5]|222[1-9]|22[3-9]|2[3-6]|27[01]|2720)/, blocks: [4, 4, 4, 4], lengths: [16] },
    { type: 'maestro',    re: /^(50|5[6-9]|6304|67)/,           blocks: [4, 4, 4, 4, 3], lengths: [12, 13, 14, 15, 16, 17, 18, 19] },
    { type: 'discover',   re: /^(6011|64[4-9]|65)/,             blocks: [4, 4, 4, 4, 3], lengths: [16, 19] },
    { type: 'jcb',        re: /^35/,                            blocks: [4, 4, 4, 4, 3], lengths: [16, 17, 18, 19] },
    { type: 'visa',       re: /^4/,                             blocks: [4, 4, 4, 4, 3], lengths: [13, 16, 19] }
  ];
  var CARD_UNKNOWN = { type: 'unknown', blocks: [4, 4, 4, 4, 3], lengths: [] };

  function detectCard(raw) {
    for (var i = 0; i < CARD_TYPES.length; i++) if (CARD_TYPES[i].re.test(raw)) return CARD_TYPES[i];
    return CARD_UNKNOWN;
  }

  function cardMode(o) {
    var delim = o.delimiter != null ? o.delimiter : ' ';
    var maxOf = function (c) { return o.cardMaxLength ? Math.min(o.cardMaxLength, sum(c.blocks)) : sum(c.blocks); };
    return {
      numeric: true,
      raw: function (s) { var d = digits(s); return d.slice(0, maxOf(detectCard(d))); },
      format: function (raw) { return chunk(raw, detectCard(raw).blocks, [delim]); },
      value: function (raw) { return raw; },
      meta: function (raw) { return raw ? detectCard(raw).type : 'unknown'; },
      valid: function (raw) {
        var c = detectCard(raw);
        return (c.lengths.length ? c.lengths.indexOf(raw.length) >= 0 : raw.length >= 12) && validate.luhn(raw);
      }
    };
  }

  /* ---- Phone numbers: every country ----------------------------------
   * WORLD: "ISO[*]dial,trunk,length[,pattern][,leading digits]" separated by ';'
   *   *        main country of a shared calling code (+1 → US, +7 → RU, +44 → GB…)
   *   trunk    national prefix dialled inside the country ('0', '8', '06'…)
   *   length   national significant number length, "min-max"
   *   pattern  international grouping ('#' = digit); a generic grouping is used when absent
   *   leading  '/'-separated prefixes of the national number that identify the country
   *            inside a shared code (Canadian area codes, Jersey 1534, Kazakhstan 6/7…)
   * Formats are a compact, hand-maintained approximation of each country's conventions.
   * For carrier-exact formatting and validation, plug in libphonenumber-js with
   * Fieldsmith.usePhoneLibrary(libphonenumber).                                       */
  var WORLD = 'AC247,,5-6;AD376,,6-9;AE971,0,8-9;AF93,0,9;AG1,1,10,,268;AI1,1,10,,264;AL355,0,8-9;AM374,0,8;' +
    'AO244,,9;AR54,0,10-11;AS1,1,10,,684;AT43,0,4-13;AU*61,0,9;AW297,,7;AX358,0,6-12,,18;AZ994,0,9;' +
    'BA387,0,8-9;BB1,1,10,,246;BD880,0,10,#### ######;BE32,0,8-9;BF226,,8,## ## ## ##;BG359,0,8-9;' +
    'BH973,,8,#### ####;BI257,,8,## ## ## ##;BJ229,,10,## ## ## ## ##;BL590,0,9,### ## ## ##;BM1,1,10,,441;' +
    'BN673,,7,### ####;BO591,0,8;BQ599,,7,### ####,3/4/7;BR55,0,10-11;BS1,1,10,,242;BT975,,7-8;BW267,,7-8;' +
    'BY375,,9,## ###-##-##;BZ501,,7,###-####;' +
    'CA1,1,10,,204/226/236/249/250/263/289/306/343/354/365/367/368/382/403/416/418/428/431/437/438/450/468/474/' +
    '506/514/519/548/579/581/584/587/600/604/613/639/647/672/683/705/709/742/753/778/780/782/807/819/825/867/873/879/902/905;' +
    'CC61,0,9,,89162;CD243,0,9,### ### ###;CF236,,8,## ## ## ##;CG242,,9,## ### ####;CH41,0,9;' +
    'CI225,,10,## ## ## ## ##;CK682,,5;CL56,,9,# #### ####;CM237,,9,# ## ## ## ##;CN86,0,11;CO57,,10,### #######;' +
    'CR506,,8,#### ####;CU53,0,8,# #######;CV238,,7,### ## ##;CW*599,,7-8,# ### ####;CX61,0,9,,89164;' +
    'CY357,,8,## ######;CZ420,,9,### ### ###;DE49,0,6-13;DJ253,,8,## ## ## ##;DK45,,8;DM1,1,10,,767;' +
    'DO1,1,10,,809/829/849;DZ213,0,8-9,### ## ## ##;EC593,0,8-9,## ### ####;EE372,,7-8,#### ####;EG20,0,9-10;' +
    'EH212,0,9,###-######,5288/5289;ER291,0,7,# ### ###;ES34,,9;ET251,0,9,## ### ####;FI*358,0,5-10;FJ679,,7,### ####;' +
    'FK500,,5;FM691,,7,### ####;FO298,,6,### ###;FR33,0,9;GA241,,8,## ## ## ##;GB*44,0,10;GD1,1,10,,473;' +
    'GE995,0,9,### ## ## ##;GF594,0,9,### ## ## ##;GG44,0,10,,1481;GH233,0,9,## ### ####;GI350,,8,#### ####;' +
    'GL299,,6,## ## ##;GM220,,7,### ####;GN224,,9,### ## ## ##;GP*590,0,9,### ## ## ##;GQ240,,9,### ### ###;GR30,,10;' +
    'GT502,,8,#### ####;GU1,1,10,,671;GW245,,9,### ######;GY592,,7,### ####;HK852,,8,#### ####;HN504,,8,####-####;' +
    'HR385,0,8-9,## ### ####;HT509,,8,## ## ####;HU36,06,8-9,## ### ####;ID62,0,9-12;IE353,0,7-9;IL972,0,8-9;' +
    'IM44,0,10,,1624;IN91,0,10;IO246,,7,### ####;IQ964,0,10,### ### ####;IR98,0,10,### ### ####;IS354,,7-9;' +
    'IT*39,,6-11;JE44,0,10,,1534;JM1,1,10,,876/658;JO962,0,8-9,# #### ####;JP81,0,9-10;KE254,0,9,### ######;' +
    'KG996,0,9,### ### ###;KH855,0,8-9,## ### ####;KI686,,5-8;KM269,,7,### ## ##;KN1,1,10,,869;KP850,0,8-10;' +
    'KR82,0,9-10;KW965,,8,#### ####;KY1,1,10,,345;KZ7,8,10,,6/7;LA856,0,8-10;LB961,0,7-8;LC1,1,10,,758;' +
    'LI423,,7-9;LK94,0,9,## # ######;LR231,0,7-9;LS266,,8,#### ####;LT370,8,8,### #####;LU352,,4-11;' +
    'LV371,,8,## ### ###;LY218,0,9,##-#######;MA*212,0,9,###-######;MC377,0,8-9;MD373,0,8,### ## ###;' +
    'ME382,0,8,## ### ###;MF590,0,9,### ## ## ##;MG261,0,9,## ## ### ##;MH692,,7,###-####;MK389,0,8,## ### ###;' +
    'ML223,,8,## ## ## ##;MM95,0,7-10;MN976,0,8,#### ####;MO853,,8,#### ####;MP1,1,10,,670;MQ596,0,9,### ## ## ##;' +
    'MR222,,8,## ## ## ##;MS1,1,10,,664;MT356,,8,#### ####;MU230,,7-8,#### ####;MV960,,7,###-####;MW265,0,7-9;' +
    'MX52,,10;MY60,0,8-10;MZ258,,8-9,## ### ####;NA264,0,7-9;NC687,,6,## ## ##;NE227,,8,## ## ## ##;' +
    'NF672,,6,## ####;NG234,0,8-10;NI505,,8,#### ####;NL31,0,9;NO*47,,8;NP977,0,8-10;NR674,,7,### ####;NU683,,4;' +
    'NZ64,0,8-10;OM968,,8,#### ####;PA507,,7-8,####-####;PE51,0,8-9,### ### ###;PF689,,8,## ## ## ##;PG675,,7-8;' +
    'PH63,0,10,### ### ####;PK92,0,10;PL48,,9;PM508,0,6,## ## ##;PR1,1,10,,787/939;PS970,0,9,### ### ###;PT351,,9;' +
    'PW680,,7,### ####;PY595,0,9,### ######;QA974,,8,#### ####;RE*262,0,9,### ## ## ##;RO40,0,9,### ### ###;' +
    'RS381,0,8-9,## #######;RU*7,8,10;RW250,0,9,### ### ###;SA966,0,9;SB677,,5-7;SC248,,7,# ## ## ##;' +
    'SD249,0,9,## ### ####;SE46,0,7-9;SG65,,8;SH*290,,4-5;SI386,0,8,## ### ###;SJ47,,8,,79;SK421,0,9,### ### ###;' +
    'SL232,0,8,## ######;SM378,,6-10;SN221,,9,## ### ## ##;SO252,0,7-9;SR597,,6-7,###-####;SS211,0,9,### ### ###;' +
    'ST239,,7,### ####;SV503,,8,#### ####;SX1,1,10,,721;SY963,0,9,### ### ###;SZ268,,8,#### ####;TC1,1,10,,649;' +
    'TD235,,8,## ## ## ##;TG228,,8,## ## ## ##;TH66,0,8-9,## ### ####;TJ992,,9,## ### ####;TK690,,4-7;' +
    'TL670,,7-8,#### ####;TM993,8,8,## ######;TN216,,8,## ### ###;TO676,,5-7;TR90,0,10;TT1,1,10,,868;TV688,,5-6;' +
    'TW886,0,8-9,### ### ###;TZ255,0,9,### ### ###;UA380,0,9;UG256,0,9,### ######;US*1,1,10;UY598,0,8,#### ####;' +
    'UZ998,,9,## ### ## ##;VA39,,6-11,,06698;VC1,1,10,,784;VE58,0,10,###-#######;VG1,1,10,,284;VI1,1,10,,340;' +
    'VN84,0,9-10;VU678,,5-7;WF681,,6,## ## ##;WS685,,5-7;XK383,0,8-9;YE967,0,9,### ### ###;YT262,0,9,,269/639;' +
    'ZA27,0,9;ZM260,0,9,## #######;ZW263,0,9,## ### ####';

  // Hand-tuned national and international layouts for the most common countries.
  var PHONE_FORMATS = {
    US: { nat: '(###) ###-####', intl: '###-###-####' },
    GB: { nat: '0#### ######', intl: '#### ######' },
    IE: { nat: '0## ### ####', intl: '## ### ####', min: 7 },
    DE: { nat: '0### ########', intl: '### ########', min: 9 },
    AT: { nat: '0### #######', intl: '### #######', min: 8 },
    CH: { nat: '0## ### ## ##', intl: '## ### ## ##' },
    FR: { nat: '0# ## ## ## ##', intl: '# ## ## ## ##' },
    BE: { nat: '0### ## ## ##', intl: '### ## ## ##', min: 8 },
    NL: { nat: '0# ########', intl: '# ########' },
    ES: { nat: '### ## ## ##', intl: '### ## ## ##' },
    PT: { nat: '### ### ###', intl: '### ### ###' },
    IT: { nat: '### ### ####', intl: '### ### ####', min: 6 },
    SE: { nat: '0##-### ## ##', intl: '## ### ## ##', min: 7 },
    NO: { nat: '### ## ###', intl: '### ## ###' },
    DK: { nat: '## ## ## ##', intl: '## ## ## ##' },
    PL: { nat: '### ### ###', intl: '### ### ###' },
    GR: { nat: '### ### ####', intl: '### ### ####' },
    TR: { nat: '0### ### ## ##', intl: '### ### ## ##' },
    RU: { nat: '8 (###) ###-##-##', intl: '### ###-##-##' },
    KZ: { nat: '8 (###) ###-##-##', intl: '### ###-##-##' },
    UA: { nat: '0## ### ## ##', intl: '## ### ## ##' },
    IL: { nat: '0##-###-####', intl: '##-###-####', min: 8 },
    AE: { nat: '0## ### ####', intl: '## ### ####', min: 8 },
    SA: { nat: '0## ### ####', intl: '## ### ####' },
    EG: { nat: '0### ### ####', intl: '### ### ####', min: 9 },
    ZA: { nat: '0## ### ####', intl: '## ### ####' },
    NG: { nat: '0### ### ####', intl: '### ### ####', min: 8 },
    IN: { nat: '##### #####', intl: '##### #####' },
    PK: { nat: '0### #######', intl: '### #######' },
    CN: { nat: '### #### ####', intl: '### #### ####' },
    JP: { nat: '0##-####-####', intl: '##-####-####', min: 9 },
    KR: { nat: '0##-####-####', intl: '##-####-####', min: 9 },
    SG: { nat: '#### ####', intl: '#### ####' },
    ID: { nat: '0###-####-####', intl: '###-####-####', min: 9 },
    AU: { nat: '0### ### ###', intl: '### ### ###' },
    NZ: { nat: '0## ### ####', intl: '## ### ####', min: 8 },
    BR: { nat: '(##) #####-####', intl: '## #####-####', min: 10 },
    MX: { nat: '## #### ####', intl: '## #### ####' }
  };

  // Territories that share another country's numbering plan and layout.
  var FORMAT_ALIAS = { JE: 'GB', GG: 'GB', IM: 'GB', VA: 'IT', SJ: 'NO', CX: 'AU', CC: 'AU' };

  var GENERIC_GROUPS = { 4: '####', 5: '## ###', 6: '### ###', 7: '### ####', 8: '#### ####', 9: '### ### ###', 10: '### ### ####', 11: '### #### ####', 12: '### ### ### ###', 13: '### ### ### ####' };
  function genericPattern(n) {
    if (GENERIC_GROUPS[n]) return GENERIC_GROUPS[n];
    return GENERIC_GROUPS[13] + new Array(n - 12).join('#');
  }

  var COUNTRIES = {}, BY_DIAL = {};
  WORLD.split(';').forEach(function (entry) {
    var f = entry.split(',');
    var m = /^([A-Z]{2})(\*?)(\d+)$/.exec(f[0]);
    var len = f[2].split('-');
    var c = {
      iso: m[1], dial: m[3], main: !!m[2], trunk: f[1] || '',
      min: +len[0], max: +(len[1] || len[0]),
      leads: f[4] ? f[4].split('/') : null
    };
    var fmt = PHONE_FORMATS[c.dial === '1' ? 'US' : (FORMAT_ALIAS[c.iso] || c.iso)];
    var intl = (fmt && fmt.intl) || f[3] || genericPattern(c.max);
    var nat = fmt && fmt.nat;
    if (!nat) nat = c.dial === '1' ? PHONE_FORMATS.US.nat : (c.trunk ? c.trunk + (c.trunk === '0' ? '' : ' ') : '') + intl;
    c.intlTokens = parsePattern(intl);
    c.natTokens = parsePattern(nat);
    if (fmt || f[3]) c.max = c.intlTokens.slots;
    if (fmt && fmt.min) c.min = fmt.min;
    c.min = Math.min(c.min, c.max);
    COUNTRIES[c.iso] = c;
    (BY_DIAL[c.dial] = BY_DIAL[c.dial] || []).push(c);
  });
  Object.keys(BY_DIAL).forEach(function (dial) {
    var g = BY_DIAL[dial];
    g.main = g.filter(function (c) { return c.main; })[0] || g.filter(function (c) { return !c.leads; })[0] || g[0];
  });

  /** Find the country of an international number given as digits without '+'. */
  function detectCountry(d) {
    for (var len = Math.min(3, d.length); len >= 1; len--) {
      var group = BY_DIAL[d.slice(0, len)];
      if (!group) continue;
      var nsn = d.slice(len);
      for (var i = 0; i < group.length; i++) {
        var c = group[i];
        if (c.leads) for (var j = 0; j < c.leads.length; j++) if (nsn.indexOf(c.leads[j]) === 0) return { country: c, nsn: nsn };
      }
      return { country: group.main, nsn: nsn };
    }
    return null;
  }

  // Optional: libphonenumber-js (or any object with the same API) for exact formatting.
  var phoneLib = null;
  function libValid(e164) {
    try {
      if (phoneLib.isValidPhoneNumber) return phoneLib.isValidPhoneNumber(e164);
      var n = phoneLib.parsePhoneNumberFromString && phoneLib.parsePhoneNumberFromString(e164);
      return !!(n && n.isValid());
    } catch (e) { return false; }
  }
  function libFormat(text, country) {
    try { return new phoneLib.AsYouType(country).input(text); } catch (e) { return null; }
  }

  function phoneOptions(o) { return o.phone === true || !o.phone ? {} : o.phone; }

  function phoneMode(o) {
    var p = phoneOptions(o);
    var seedIso = String(p.country || localeInfo(o.locale).region || 'US').toUpperCase();
    var seed = COUNTRIES[seedIso] || COUNTRIES.US;
    var display = p.display || (p.style === 'international' ? 'international' : 'national');
    var custom = p.pattern ? parsePattern(p.pattern) : null;
    var allowed = function (iso) {
      if (p.onlyCountries && p.onlyCountries.indexOf(iso) < 0) return false;
      if (p.excludeCountries && p.excludeCountries.indexOf(iso) >= 0) return false;
      return true;
    };
    var leadIn = function (s) { var m = /^\s*(\+|00)/.exec(s); return m ? m[1] : ''; };

    var base = { numeric: true, phone: true, display: display };

    if (display === 'international') {
      // "+44 7700 900123": the country follows whatever code is typed.
      // E.164 allows 15 digits. Longer-than-usual numbers are kept (and reported invalid)
      // so that editing the country code never throws digits away.
      var clip = function (d) { return d.slice(0, 15); };
      return assign(base, {
        raw: function (s) {
          s = String(s);
          var lead = leadIn(s), d = digits(s);
          if (lead === '00') d = d.slice(2);
          if (lead) return d ? clip(d) : '+';
          if (!d) return '';
          // typed as a national number of the default country
          if (d.length > seed.max && d.indexOf(seed.dial) === 0) d = d.slice(seed.dial.length);
          if (seed.trunk && d.indexOf(seed.trunk) === 0) d = d.slice(seed.trunk.length);
          return clip(seed.dial + d);
        },
        format: function (raw) {
          if (raw === '+') return '+';
          if (phoneLib) { var f = libFormat('+' + raw); if (f) return f; }
          var det = detectCountry(raw);
          if (!det) return '+' + raw;
          var slots = det.country.intlTokens.slots, nsn = det.nsn;
          var out = '+' + det.country.dial + (nsn ? ' ' + patternApply(nsn.slice(0, slots), det.country.intlTokens) : '');
          return nsn.length > slots ? out + ' ' + nsn.slice(slots) : out;
        },
        value: function (raw) { return raw && raw !== '+' ? '+' + raw : ''; },
        valid: function (raw) {
          var det = raw !== '+' && detectCountry(raw);
          if (!det || !allowed(det.country.iso)) return false;
          if (phoneLib) return libValid('+' + raw);
          return det.nsn.length >= det.country.min && det.nsn.length <= det.country.max;
        },
        meta: function (raw) {
          if (phoneLib && raw && raw !== '+') {
            try { var a = new phoneLib.AsYouType(); a.input('+' + raw); if (a.getCountry()) return a.getCountry(); } catch (e) {}
          }
          var det = raw && raw !== '+' && detectCountry(raw);
          return det ? det.country.iso : seed.iso;
        },
        nsn: function (raw) { var det = raw && raw !== '+' && detectCountry(raw); return det ? det.nsn : ''; },
        focusValue: '+' + seed.dial,
        isBlank: function (raw) {
          if (raw === '+') return true;
          var det = raw && detectCountry(raw);
          return !!det && !det.nsn;
        }
      });
    }

    // 'national' ("07700 900123") or 'separate' ("7700 900123", dial code shown outside the field)
    var c = seed;
    var tokens = custom || (display === 'separate' ? c.intlTokens : c.natTokens);
    var max = custom ? custom.slots : c.max;
    var min = Math.min(p.minLength || c.min, max);
    var shared = BY_DIAL[c.dial].length > 1;

    return assign(base, {
      country: c.iso,
      raw: function (s) {
        s = String(s);
        var lead = leadIn(s), d = digits(s);
        if (lead === '00') d = d.slice(2);
        if (lead) {
          // Our own code is dropped; any other code stays visible until it can be recognised.
          if (d.indexOf(c.dial) === 0 && d.length >= c.dial.length + (shared ? 3 : 1)) d = d.slice(c.dial.length);
          else return ('+' + d).slice(0, 16);
        } else if (d.length > max && d.indexOf(c.dial) === 0) {
          d = d.slice(c.dial.length);
        }
        if (c.trunk && d.indexOf(c.trunk) === 0) d = d.slice(c.trunk.length);
        return d.slice(0, max);
      },
      format: function (raw) {
        if (raw.charAt(0) === '+') return raw;
        if (phoneLib && !custom) {
          if (display === 'separate') {
            var f = libFormat('+' + c.dial + raw);
            if (f && f.indexOf('+' + c.dial) === 0) return f.slice(c.dial.length + 1).replace(/^\s+/, '');
          } else {
            var n = libFormat((c.trunk && c.dial !== '1' ? c.trunk : '') + raw, c.iso);
            if (n) return n;
          }
        }
        return patternApply(raw, tokens);
      },
      value: function (raw) { return !raw || raw.charAt(0) === '+' ? raw : '+' + c.dial + raw; },
      valid: function (raw) {
        if (!raw || raw.charAt(0) === '+') return false;
        if (phoneLib && !custom) return libValid('+' + c.dial + raw);
        return raw.length >= min && raw.length <= max;
      },
      meta: function () { return c.iso; },
      nsn: function (raw) { return raw.charAt(0) === '+' ? '' : raw; },
      // When the user types or pastes "+<another code>…", switch country.
      redirect: function (v) {
        if (p.lockCountry) return null;
        var s = String(v), lead = leadIn(s);
        if (!lead) return null;
        var d = digits(s);
        if (lead === '00') d = d.slice(2);
        var det = detectCountry(d);
        if (!det || det.country === c || !allowed(det.country.iso)) return null;
        if (det.nsn.length < (BY_DIAL[det.country.dial].length > 1 ? 3 : 1)) return null;
        return { country: det.country.iso, rest: det.nsn };
      }
    });
  }

  /* ---- Two-digit fields with smart padding (date & time) ---- */
  function fieldsRaw(d, fields) {
    var out = '', i = 0;
    for (var k = 0; k < fields.length && i < d.length; k++) {
      var f = fields[k];
      if (f.max == null) {
        var part = d.slice(i, i + f.size);
        out += part; i += part.length;
        continue;
      }
      if (+d[i] > Math.floor(f.max / 10)) { out += '0' + d[i]; i += 1; continue; }
      if (i + 1 >= d.length) { out += d[i]; i += 1; break; }
      var v = Math.min(+(d[i] + d[i + 1]), f.max);
      out += (v < 10 ? '0' : '') + v; i += 2;
    }
    return out;
  }

  function daysInMonth(m, y) { return new Date(y, m, 0).getDate(); }

  function dateMode(o) {
    var info = localeInfo(o.locale);
    var pattern = o.datePattern || info.dateOrder;
    var delim = o.delimiter != null ? o.delimiter : info.dateSep;
    var def = { d: { size: 2, max: 31 }, m: { size: 2, max: 12 }, Y: { size: 4 }, y: { size: 2 } };
    var fields = pattern.map(function (p) { return def[p]; });
    var sizes = fields.map(function (f) { return f.size; });
    var total = sum(sizes);

    function split(raw) {
      var res = {}, pos = 0;
      pattern.forEach(function (p, i) { res[p] = raw.slice(pos, pos + sizes[i]); pos += sizes[i]; });
      return res;
    }
    function yearOf(p) {
      if (p.Y && p.Y.length === 4) return +p.Y;
      if (p.y && p.y.length === 2) return 2000 + +p.y;
      return null;
    }

    return {
      numeric: true,
      raw: function (s) {
        var raw = fieldsRaw(digits(s), fields);
        var p = split(raw);
        if (p.d && p.d.length === 2 && p.m && p.m.length === 2) {
          var maxD = daysInMonth(+p.m || 1, yearOf(p) || 2000);   // leap year until the year is known
          if (+p.d > maxD) {
            p.d = String(maxD);
            raw = pattern.map(function (k) { return p[k] || ''; }).join('').slice(0, raw.length);
          }
        }
        return raw;
      },
      format: function (raw) { return chunk(raw, sizes, [delim]); },
      value: function (raw) { return raw; },
      valid: function (raw) {
        if (raw.length !== total) return false;
        var p = split(raw);
        if (p.d && +p.d < 1) return false;
        if (p.m && +p.m < 1) return false;
        if (o.dateMin || o.dateMax) {
          var iso = this.iso(raw);
          if (o.dateMin && iso < o.dateMin) return false;
          if (o.dateMax && iso > o.dateMax) return false;
        }
        return true;
      },
      iso: function (raw) {
        if (raw.length !== total) return '';
        var p = split(raw), y = yearOf(p);
        return [y != null ? String(y) : '', p.m || '', p.d || ''].filter(Boolean).join('-');
      },
      toDate: function (raw) {
        if (raw.length !== total) return null;
        var p = split(raw), y = yearOf(p);
        return new Date(y == null ? new Date().getFullYear() : y, (+p.m || 1) - 1, +p.d || 1);
      }
    };
  }

  function timeMode(o) {
    var pattern = o.timePattern || ['h', 'm'];
    var delim = o.delimiter != null ? o.delimiter : ':';
    var h12 = o.hour12 === true;
    var def = { h: { size: 2, max: h12 ? 12 : 23 }, m: { size: 2, max: 59 }, s: { size: 2, max: 59 } };
    var fields = pattern.map(function (p) { return def[p]; });
    var sizes = fields.map(function (f) { return f.size; });
    return {
      numeric: true,
      raw: function (s) { return fieldsRaw(digits(s), fields); },
      format: function (raw) { return chunk(raw, sizes, [delim]); },
      value: function (raw) { return raw; },
      valid: function (raw) { return raw.length === sum(sizes) && !(h12 && raw.slice(0, 2) === '00'); }
    };
  }

  /* ---- Numbers & currency (locale-aware) ---- */
  function groupInt(int, style, sep) {
    if (!sep || style === 'none') return int;
    if (style === 'lakh') {
      if (int.length <= 3) return int;
      var head = int.slice(0, -3), tail = int.slice(-3);
      return head.replace(/\B(?=(\d{2})+(?!\d))/g, sep) + sep + tail;
    }
    if (style === 'wan') return int.replace(/\B(?=(\d{4})+(?!\d))/g, sep);
    return int.replace(/\B(?=(\d{3})+(?!\d))/g, sep);
  }

  function numberMode(o) {
    var info = localeInfo(o.locale);
    var cur = o.currency ? currencyInfo(o.locale, o.currency, o.currencyDisplay) : null;
    var th = o.thousandsSeparator != null ? o.thousandsSeparator : info.group;
    var dec = o.decimalMark || info.decimal;
    var scale = o.decimalScale != null ? o.decimalScale : (cur ? cur.scale : 2);
    var intScale = o.integerScale || 0;
    var posOnly = !!o.positiveOnly;
    var style = o.groupStyle || info.grouping;
    // Accept '.' or ',' as the decimal mark when that key is not the group separator.
    var decKeys = [dec, '.', ','].filter(function (c, i, a) { return c !== th && a.indexOf(c) === i; });

    return {
      numeric: true,
      decimal: scale > 0,
      prefix: cur ? cur.prefix : '',
      suffix: cur ? cur.suffix : '',
      raw: function (s) {
        s = String(s);
        var neg = !posOnly && /^\s*-/.test(s);
        if (th) s = s.split(th).join('');
        var int = '', frac = '', seen = false;
        for (var i = 0; i < s.length; i++) {
          var ch = s[i];
          if (ch >= '0' && ch <= '9') { if (seen) frac += ch; else int += ch; }
          else if (!seen && decKeys.indexOf(ch) >= 0) seen = true;   // with scale 0 the fraction is dropped
        }
        var hasDec = seen && scale > 0;
        int = int.replace(/^0+(?=\d)/, '');
        if (intScale) int = int.slice(0, intScale);
        if (hasDec && !int) int = '0';
        return (neg ? '-' : '') + int + (hasDec ? dec : '') + frac.slice(0, scale);
      },
      format: function (raw) {
        var neg = raw[0] === '-';
        var body = neg ? raw.slice(1) : raw;
        var at = body.indexOf(dec);
        var int = at < 0 ? body : body.slice(0, at);
        return (neg ? '-' : '') + groupInt(int, style, th) + (at < 0 ? '' : body.slice(at));
      },
      value: function (raw) { return raw.replace(dec, '.'); },           // "-1234.5"
      input: function (v) { return typeof v === 'number' ? String(v).replace('.', dec) : v; },
      valid: function (raw) {
        if (!/\d/.test(raw)) return false;
        var n = parseFloat(raw.replace(dec, '.'));
        if (o.min != null && n < o.min) return false;
        if (o.max != null && n > o.max) return false;
        return true;
      }
    };
  }

  /* ---- IBAN ---- */
  function ibanMode() {
    return {
      upper: true,
      raw: function (s) {
        var src = String(s).toUpperCase().replace(/[^A-Z0-9]/g, ''), out = '';
        for (var i = 0; i < src.length; i++) {
          var ch = src[i], idx = out.length;
          if (idx < 2 ? /[A-Z]/.test(ch) : idx < 4 ? /\d/.test(ch) : true) out += ch;
        }
        return out.slice(0, IBAN_LENGTHS[out.slice(0, 2)] || 34);
      },
      format: function (raw) { return raw.replace(/(.{4})(?=.)/g, '$1 '); },
      value: function (raw) { return raw; },
      meta: function (raw) { return raw.length >= 2 ? raw.slice(0, 2) : ''; },
      valid: function (raw) { return validate.iban(raw); }
    };
  }

  /* ---- National identifiers ---- */
  var NATIONAL_IDS = {
    TR: { pattern: '###########' },
    US: { pattern: '###-##-####' },
    BR: { pattern: '###.###.###-##' },
    IN: { pattern: '#### #### ####' },
    ES: { pattern: '########A', upper: true },
    CN: { pattern: '###### ######## ###*', upper: true }
  };

  function nationalIdMode(o) {
    var country = String(o.nationalId === true ? localeInfo(o.locale).region : o.nationalId).toUpperCase();
    var spec = NATIONAL_IDS[country];
    if (!spec) throw new Error('Fieldsmith: no nationalId format for "' + country + '". Use { pattern } instead.');
    var tokens = parsePattern(spec.pattern);
    var check = validate.nationalId[country];
    return {
      numeric: !spec.upper,
      upper: spec.upper,
      country: country,
      raw: function (s) {
        var r = patternExtract(String(s), tokens);
        return spec.upper ? r.toUpperCase() : r;
      },
      format: function (raw) { return patternApply(raw, tokens); },
      value: function (raw) { return raw; },
      valid: function (raw) { return raw.length === tokens.slots && check(raw); },
      meta: function () { return country; }
    };
  }

  /* ---- Free-form: pattern string ---- */
  function patternMode(o) {
    var tokens = parsePattern(o.pattern);
    var numericOnly = tokens.every(function (t) { return !t.slot || t.slot === SLOTS['#']; });
    return {
      numeric: numericOnly,
      upper: !!o.uppercase,
      raw: function (s) {
        var r = patternExtract(String(s), tokens);
        if (o.uppercase) r = r.toLocaleUpperCase(o.locale || undefined);
        if (o.lowercase) r = r.toLocaleLowerCase(o.locale || undefined);
        return r;
      },
      format: function (raw) { return patternApply(raw, tokens); },
      value: function (raw) { return raw; },
      valid: function (raw) { return raw.length === tokens.slots; }
    };
  }

  /* ---- Free-form: blocks + delimiters ---- */
  function blocksMode(o) {
    var blocks = o.blocks || [];
    var delims = o.delimiters || [o.delimiter != null ? o.delimiter : ' '];
    var total = sum(blocks);
    return {
      numeric: !!o.numericOnly,
      upper: !!o.uppercase,
      raw: function (s) {
        s = String(s);
        delims.forEach(function (d) { if (d) s = s.split(d).join(''); });
        if (o.numericOnly) s = digits(s);
        else if (o.alphanumericOnly) s = s.replace(LETTER.flags === 'u' ? new RegExp('[^\\p{L}\\d]', 'gu') : /[^0-9A-Za-zÀ-ɏ]/g, '');
        if (o.uppercase) s = s.toLocaleUpperCase(o.locale || undefined);
        if (o.lowercase) s = s.toLocaleLowerCase(o.locale || undefined);
        return total ? s.slice(0, total) : s;
      },
      format: function (raw) { return chunk(raw, blocks, delims); },
      value: function (raw) { return raw; },
      valid: function (raw) { return !total || raw.length === total; }
    };
  }

  /* ---- Mode registry ---- */
  var MODES = [
    ['creditCard', cardMode],
    ['phone', phoneMode],
    ['date', dateMode],
    ['time', timeMode],
    ['numeral', numberMode],
    ['number', numberMode],
    ['currency', numberMode],
    ['iban', ibanMode],
    ['nationalId', nationalIdMode],
    ['pattern', patternMode]
  ];

  function pickMode(o) {
    for (var i = 0; i < MODES.length; i++) if (o[MODES[i][0]]) return MODES[i][1](o);
    return blocksMode(o);
  }

  /* ==================================================================== *
   * Engine: mode + prefix/suffix + digit normalisation. DOM-free.
   * ==================================================================== */
  var defaults = {
    locale: (typeof navigator !== 'undefined' && navigator.language) || 'en-US'
  };

  function compile(opts) {
    var o = assign({}, defaults, opts);
    var mode = pickMode(o);
    var prefix = o.prefix != null ? o.prefix : (mode.prefix || '');
    var suffix = o.suffix != null ? o.suffix : (mode.suffix || '');

    function strip(s) {
      if (prefix) {
        if (s.indexOf(prefix) === 0) s = s.slice(prefix.length);
        else if (prefix.indexOf(s) === 0) return '';
      }
      if (suffix && s.length >= suffix.length && s.slice(-suffix.length) === suffix) s = s.slice(0, -suffix.length);
      return s;
    }
    function toRaw(s) { return mode.raw(strip(normalizeDigits(s == null ? '' : s))); }

    return {
      options: o,
      mode: mode,
      prefix: prefix,
      suffix: suffix,
      toRaw: toRaw,
      rawLen: function (s) { return toRaw(s).length; },
      toDisplay: function (raw, focused) {
        if (!raw) return focused && prefix && o.prefixOnFocus !== false ? prefix : '';
        return prefix + mode.format(raw) + suffix;
      }
    };
  }

  /* ==================================================================== *
   * DOM binding
   * ==================================================================== */
  function Fieldsmith(target, opts) {
    if (!(this instanceof Fieldsmith)) return new Fieldsmith(target, opts);
    var el = typeof target === 'string' ? document.querySelector(target) : target;
    if (!el) throw new Error('Fieldsmith: element not found: ' + target);
    if (el.__fieldsmith) el.__fieldsmith.destroy();

    this.el = el;
    this.opts = assign({}, opts);
    this._last = '';
    this._meta = undefined;
    this._compile();

    var self = this;
    this._h = {
      input: function (e) { self._onInput(e); },
      focus: function () { self._onFocus(); },
      blur: function () { self._onBlur(); }
    };
    el.addEventListener('input', this._h.input);
    el.addEventListener('focus', this._h.focus);
    el.addEventListener('blur', this._h.blur);
    el.__fieldsmith = this;

    this.setValue(el.value || this.opts.value || '');
  }

  Fieldsmith.prototype._compile = function () {
    this.engine = compile(this.opts);
    var m = this.engine.mode, el = this.el;
    if (!el.hasAttribute('inputmode') || el.__fsInputMode) {
      el.setAttribute('inputmode', m.numeric ? (m.decimal ? 'decimal' : 'numeric') : 'text');
      el.__fsInputMode = true;
    }
    if (m.upper && !el.style.textTransform) el.style.textTransform = 'uppercase';
  };

  Fieldsmith.prototype._onInput = function (e) {
    if (e && e.isComposing) return;
    var E = this.engine, el = this.el, v = el.value;
    var caret = el.selectionStart == null ? v.length : el.selectionStart;
    var type = (e && e.inputType) || '';

    // A deletion that reaches into the prefix is undone. Clearing the whole field,
    // or replacing a selection by typing, still works.
    if (E.prefix && type.indexOf('delete') === 0 && v && this._last.indexOf(E.prefix) === 0 && v.indexOf(E.prefix) !== 0) {
      this._write(this._last, E.prefix.length);
      return;
    }

    // Phone: "+<another country code>" typed or pasted → switch country.
    if (E.mode.redirect) {
      var r = E.mode.redirect(v);
      if (r) {
        this._setPhone({ country: r.country });
        E = this.engine; v = r.rest; caret = v.length;
        this._apply(v, caret);
        return;
      }
    }

    // Deleting a delimiter deletes the meaningful character next to it instead.
    if (type.indexOf('delete') === 0 && v !== this._last && E.rawLen(v) === E.rawLen(this._last)) {
      var meaningful = function (i) { return E.rawLen(v.slice(0, i + 1)) !== E.rawLen(v.slice(0, i)); };
      var k;
      if (type === 'deleteContentBackward') {
        k = caret - 1;
        while (k >= 0 && !meaningful(k)) k--;
        if (k >= 0) { v = v.slice(0, k) + v.slice(k + 1); caret = k; }
      } else if (type === 'deleteContentForward') {
        k = caret;
        while (k < v.length && !meaningful(k)) k++;
        if (k < v.length) v = v.slice(0, k) + v.slice(k + 1);
      }
    }
    this._apply(v, caret);
  };

  Fieldsmith.prototype._apply = function (v, caret) {
    var E = this.engine;
    var raw = E.toRaw(v);
    var focused = typeof document !== 'undefined' && document.activeElement === this.el;
    var out = E.toDisplay(raw, focused);

    // Keep the number of meaningful characters before the caret.
    var before = caret == null ? raw.length : E.rawLen(v.slice(0, caret));
    var pos = out.length;
    if (before < raw.length) {
      for (var i = 0; i <= out.length; i++) if (E.rawLen(out.slice(0, i)) >= before) { pos = i; break; }
    }
    if (E.prefix && out.indexOf(E.prefix) === 0) pos = Math.max(pos, E.prefix.length);
    if (E.suffix && raw) pos = Math.min(pos, out.length - E.suffix.length);

    this._write(out, focused ? pos : null);
  };

  Fieldsmith.prototype._write = function (out, pos) {
    var el = this.el, changed = out !== this._last;
    if (el.value !== out) el.value = out;
    if (pos != null && el.setSelectionRange) {
      try { el.setSelectionRange(pos, pos); } catch (err) { /* unsupported input type */ }
    }
    this._last = out;

    var mode = this.engine.mode, o = this.opts, raw = this.engine.toRaw(out);
    if (mode.meta) {
      var meta = mode.meta(raw);
      if (meta !== this._meta) {
        this._meta = meta;
        if (o.onCardType && mode === this.engine.mode && o.creditCard) o.onCardType.call(this, meta);
        if (o.onMeta) o.onMeta.call(this, meta);
        if (o.onCountryChange && mode.phone) o.onCountryChange.call(this, meta);
      }
    }
    if (o.rawTarget) {
      var t = typeof o.rawTarget === 'string' ? document.querySelector(o.rawTarget) : o.rawTarget;
      if (t) t.value = mode.value(raw);
    }
    if (changed && o.onChange) o.onChange.call(this, { value: out, raw: mode.value(raw), valid: !!mode.valid(raw) });
  };

  Fieldsmith.prototype._onFocus = function () {
    var E = this.engine, el = this.el;
    var fill = E.prefix || E.mode.focusValue;
    if (fill && !E.toRaw(el.value) && E.options.prefixOnFocus !== false) {
      this._write(E.prefix ? E.prefix : E.toDisplay(E.toRaw(fill), true), null);
      setTimeout(function () { try { el.setSelectionRange(el.value.length, el.value.length); } catch (e) {} }, 0);
    }
  };

  Fieldsmith.prototype._onBlur = function () {
    var E = this.engine, raw = E.toRaw(this.el.value);
    if ((E.prefix && !raw) || (E.mode.isBlank && E.mode.isBlank(raw))) this._write('', null);
  };

  Fieldsmith.prototype._setPhone = function (patch) {
    this.opts = assign({}, this.opts, { phone: assign({}, phoneOptions(this.opts), patch) });
    this._compile();
  };

  /* ---- Public instance API ---- */
  Fieldsmith.prototype.getValue = function () { return this.el.value; };
  Fieldsmith.prototype.getRawValue = function () { return this.engine.mode.value(this.engine.toRaw(this.el.value)); };
  Fieldsmith.prototype.setValue = function (v) {
    var m = this.engine.mode;
    if (m.input) v = m.input(v);
    this._apply(v == null ? '' : String(v), null);
    return this;
  };
  Fieldsmith.prototype.isValid = function () { return !!this.engine.mode.valid(this.engine.toRaw(this.el.value)); };
  Fieldsmith.prototype.getCardType = function () { return this.opts.creditCard ? this._meta : undefined; };
  Fieldsmith.prototype.getDate = function () { var m = this.engine.mode; return m.toDate ? m.toDate(this.engine.toRaw(this.el.value)) : null; };
  Fieldsmith.prototype.getISOString = function () { var m = this.engine.mode; return m.iso ? m.iso(this.engine.toRaw(this.el.value)) : ''; };
  /** Phone: ISO country of the current number (detected or selected). */
  Fieldsmith.prototype.getCountry = function () {
    var m = this.engine.mode;
    return m.phone ? m.meta(this.engine.toRaw(this.el.value)) : undefined;
  };
  /** Phone: switch country and keep the national number the user typed. */
  Fieldsmith.prototype.setCountry = function (iso) {
    var m = this.engine.mode;
    if (!m.phone) return this;
    iso = String(iso).toUpperCase();
    var c = COUNTRIES[iso];
    if (!c) throw new Error('Fieldsmith: unknown country "' + iso + '"');
    var nsn = m.nsn(this.engine.toRaw(this.el.value));
    this._setPhone({ country: iso });
    var focused = typeof document !== 'undefined' && document.activeElement === this.el;
    if (this.engine.mode.display === 'international') this._apply(nsn || focused ? '+' + c.dial + nsn : '', null);
    else this._apply(nsn, null);
    return this;
  };
  /** Phone: E.164 number, e.g. "+447700900123" (empty until a country code is known). */
  Fieldsmith.prototype.getNumber = function () {
    var v = this.getRawValue();
    return v.charAt(0) === '+' && v.length > 1 ? v : '';
  };

  Fieldsmith.prototype.setOptions = function (opts) {
    var m = this.engine.mode, raw = m.toDate ? this.engine.toRaw(this.el.value) : this.getRawValue();
    // Numbers travel as JS numbers so a locale change keeps the amount, not the characters.
    var keep = m.input && raw && !isNaN(+raw) ? +raw : raw;
    this.opts = assign({}, this.opts, opts);
    this._meta = undefined;
    this._compile();
    this.setValue(keep);
    return this;
  };
  Fieldsmith.prototype.destroy = function () {
    var el = this.el;
    el.removeEventListener('input', this._h.input);
    el.removeEventListener('focus', this._h.focus);
    el.removeEventListener('blur', this._h.blur);
    delete el.__fieldsmith;
  };

  /* ==================================================================== *
   * PhoneInput — phone field with a searchable country picker
   * ==================================================================== */
  var PHONE_CSS =
    '.fs-tel{position:relative;display:flex;align-items:stretch;width:100%}' +
    '.fs-tel__btn{display:flex;align-items:center;gap:6px;flex:none;padding:0 10px;min-height:44px;margin:0;' +
    'border:var(--fs-tel-border,1px solid #c8c8c8);border-right:0;border-radius:var(--fs-tel-radius,6px) 0 0 var(--fs-tel-radius,6px);' +
    'background:var(--fs-tel-btn-bg,transparent);color:inherit;font:inherit;cursor:pointer}' +
    '.fs-tel__btn:focus-visible{outline:2px solid var(--fs-tel-accent,#2563eb);outline-offset:-2px}' +
    '.fs-tel__btn[disabled]{cursor:default}' +
    '.fs-tel__flag{font-size:1.25em;line-height:1;min-width:1.4em;text-align:center}' +
    '.fs-tel__dial{font-variant-numeric:tabular-nums}' +
    '.fs-tel__arrow{width:0;height:0;border:4px solid transparent;border-top-color:currentColor;margin-top:4px;opacity:.55}' +
    '.fs-tel>.fs-tel__input{flex:1 1 auto;min-width:0;border-top-left-radius:0;border-bottom-left-radius:0}' +
    '.fs-tel__panel{position:absolute;top:calc(100% + 4px);left:0;z-index:1000;width:min(360px,100%);min-width:240px;' +
    'background:var(--fs-tel-panel-bg,Canvas);color:var(--fs-tel-panel-fg,CanvasText);border:var(--fs-tel-border,1px solid #c8c8c8);' +
    'border-radius:var(--fs-tel-radius,6px);box-shadow:0 14px 34px rgba(0,0,0,.18);overflow:hidden}' +
    '.fs-tel__panel[hidden]{display:none}' +
    '.fs-tel__search{display:block;width:100%;box-sizing:border-box;margin:0;padding:11px 12px;border:0;' +
    'border-bottom:var(--fs-tel-border,1px solid #c8c8c8);background:transparent;color:inherit;font:inherit;font-size:16px;outline:none}' +
    '.fs-tel__list{position:relative;list-style:none;margin:0;padding:4px 0;max-height:var(--fs-tel-list-height,280px);overflow-y:auto}' +
    '.fs-tel__item{display:flex;align-items:center;gap:10px;padding:8px 12px;cursor:pointer;line-height:1.3}' +
    '.fs-tel__item[aria-selected=true]{background:var(--fs-tel-active,rgba(127,127,127,.16))}' +
    '.fs-tel__item[aria-checked=true] .fs-tel__name{font-weight:600}' +
    '.fs-tel__name{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
    '.fs-tel__code{opacity:.6;font-variant-numeric:tabular-nums}' +
    '.fs-tel__sep{height:0;border-top:var(--fs-tel-border,1px solid #c8c8c8);margin:4px 0}' +
    '.fs-tel__empty{padding:10px 12px;opacity:.65}';

  function injectPhoneCss() {
    if (typeof document === 'undefined' || document.getElementById('fieldsmith-tel-css')) return;
    var s = document.createElement('style');
    s.id = 'fieldsmith-tel-css';
    s.textContent = PHONE_CSS;
    (document.head || document.documentElement).appendChild(s);
  }

  function emojiFlag(iso) {
    if (!/^[A-Z]{2}$/.test(iso)) return '';
    return String.fromCodePoint(0x1F1E6 + iso.charCodeAt(0) - 65, 0x1F1E6 + iso.charCodeAt(1) - 65);
  }

  function regionNames(locale) {
    try {
      var dn = new Intl.DisplayNames([locale, 'en'], { type: 'region' });
      return function (iso) { try { return dn.of(iso) || iso; } catch (e) { return iso; } };
    } catch (e) { return function (iso) { return iso; }; }
  }

  function fold(s) {
    s = String(s).toLowerCase();
    return s.normalize ? s.normalize('NFD').replace(/[̀-ͯ]/g, '') : s;
  }

  var telSeq = 0;

  /**
   * new Fieldsmith.PhoneInput('#tel', {
   *   country: 'GB',                 // default: region of the locale
   *   display: 'separate',           // 'separate' | 'national' | 'international'
   *   preferredCountries: ['GB', 'US'],
   *   onlyCountries, excludeCountries, lockCountry,
   *   locale, flag: iso => '…', searchPlaceholder, noResultsText,
   *   onChange, onCountryChange, injectStyles: true
   * })
   */
  function PhoneInput(target, opts) {
    if (!(this instanceof PhoneInput)) return new PhoneInput(target, opts);
    opts = opts || {};
    var self = this;
    var el = typeof target === 'string' ? document.querySelector(target) : target;
    if (!el) throw new Error('Fieldsmith.PhoneInput: element not found: ' + target);
    if (opts.injectStyles !== false) injectPhoneCss();

    var locale = opts.locale || defaults.locale;
    var nameOf = regionNames(locale);
    var flagOf = opts.flag === false ? function () { return ''; } : (opts.flag || emojiFlag);
    var display = opts.display || 'separate';
    var isAllowed = function (iso) {
      if (opts.onlyCountries && opts.onlyCountries.indexOf(iso) < 0) return false;
      if (opts.excludeCountries && opts.excludeCountries.indexOf(iso) >= 0) return false;
      return true;
    };
    var start = String(opts.country || localeInfo(locale).region || 'US').toUpperCase();
    if (!COUNTRIES[start] || !isAllowed(start)) start = Object.keys(COUNTRIES).filter(isAllowed)[0] || 'US';

    var uid = 'fs-tel-' + (++telSeq);
    this.el = el;
    this.opts = opts;
    this._open = false;

    // ---- DOM ----
    var wrap = document.createElement('div');
    wrap.className = 'fs-tel' + (opts.className ? ' ' + opts.className : '');
    el.parentNode.insertBefore(wrap, el);
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'fs-tel__btn';
    btn.setAttribute('aria-haspopup', 'listbox');
    btn.setAttribute('aria-expanded', 'false');
    btn.innerHTML = '<span class="fs-tel__flag" aria-hidden="true"></span>' +
      (display === 'separate' ? '<span class="fs-tel__dial"></span>' : '') +
      (opts.lockCountry ? '' : '<span class="fs-tel__arrow" aria-hidden="true"></span>');
    if (opts.lockCountry) btn.disabled = true;
    wrap.appendChild(btn);
    wrap.appendChild(el);
    el.classList.add('fs-tel__input');
    if (!el.getAttribute('type') || el.getAttribute('type') === 'text') el.setAttribute('type', 'tel');
    if (!el.hasAttribute('autocomplete')) el.setAttribute('autocomplete', 'tel');

    var panel = document.createElement('div');
    panel.className = 'fs-tel__panel';
    panel.hidden = true;
    var search = document.createElement('input');
    search.type = 'search';
    search.className = 'fs-tel__search';
    search.placeholder = opts.searchPlaceholder || 'Search country or code';
    search.setAttribute('aria-label', search.placeholder);
    search.setAttribute('role', 'combobox');
    search.setAttribute('aria-controls', uid + '-list');
    search.setAttribute('aria-expanded', 'true');
    search.setAttribute('aria-autocomplete', 'list');
    search.autocomplete = 'off';
    var list = document.createElement('ul');
    list.className = 'fs-tel__list';
    list.id = uid + '-list';
    list.setAttribute('role', 'listbox');
    panel.appendChild(search);
    panel.appendChild(list);
    wrap.appendChild(panel);

    // ---- country list ----
    var rows = Object.keys(COUNTRIES).filter(isAllowed).map(function (iso) {
      var c = COUNTRIES[iso], name = nameOf(iso);
      return { iso: iso, dial: c.dial, name: name, key: fold(name + ' ' + iso + ' +' + c.dial + ' ' + c.dial) };
    });
    try { var coll = new Intl.Collator(locale); rows.sort(function (a, b) { return coll.compare(a.name, b.name); }); }
    catch (e) { rows.sort(function (a, b) { return a.name < b.name ? -1 : 1; }); }
    var preferred = (opts.preferredCountries || []).map(function (s) { return String(s).toUpperCase(); })
      .filter(function (iso) { return COUNTRIES[iso] && isAllowed(iso); });

    var text = function (s) { return String(s).replace(/[&<>"']/g, function (ch) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]; }); };
    var flagHtml = function (iso) {
      var f = flagOf(iso);
      return f && f.nodeType ? '' : text(f || '');
    };
    var itemHtml = function (r, pref) {
      return '<li class="fs-tel__item" role="option" id="' + uid + (pref ? '-p-' : '-o-') + r.iso + '" data-iso="' + r.iso +
        '" aria-selected="false" aria-checked="false"><span class="fs-tel__flag" aria-hidden="true">' + flagHtml(r.iso) +
        '</span><span class="fs-tel__name">' + text(r.name) + '</span><span class="fs-tel__code">+' + r.dial + '</span></li>';
    };
    var byIso = {};
    rows.forEach(function (r) { byIso[r.iso] = r; });
    list.innerHTML =
      preferred.map(function (iso) { return itemHtml(byIso[iso], true); }).join('') +
      (preferred.length ? '<li class="fs-tel__sep" role="separator"></li>' : '') +
      rows.map(function (r) { return itemHtml(r, false); }).join('') +
      '<li class="fs-tel__empty" role="presentation" hidden>' + text(opts.noResultsText || 'No country found') + '</li>';
    var items = Array.prototype.slice.call(list.querySelectorAll('.fs-tel__item'));
    var sep = list.querySelector('.fs-tel__sep');
    var empty = list.querySelector('.fs-tel__empty');
    if (opts.flag && opts.flag !== emojiFlag) {
      // custom flag renderer that returns DOM nodes
      items.forEach(function (li) {
        var f = flagOf(li.getAttribute('data-iso'));
        if (f && f.nodeType) li.firstChild.appendChild(f);
      });
    }

    this._wrap = wrap;
    this._btn = btn;
    this._names = nameOf;
    this._flagOf = flagOf;

    // ---- formatter ----
    this.field = new Fieldsmith(el, assign({}, opts.fieldOptions, {
      locale: locale,
      phone: { country: start, display: display, lockCountry: opts.lockCountry, onlyCountries: opts.onlyCountries, excludeCountries: opts.excludeCountries },
      onCountryChange: function (iso) { self._show(iso); if (self._ready && opts.onCountryChange) opts.onCountryChange.call(self, iso); },
      onChange: function (e) { if (self._ready && opts.onChange) opts.onChange.call(self, assign({ country: self.getCountry(), number: self.getNumber() }, e)); }
    }));
    this._ready = true;   // user callbacks start after construction
    this._show(this.field.getCountry());

    // ---- behaviour ----
    var active = -1;
    var visible = function () { return items.filter(function (li) { return !li.hidden; }); };
    var setActive = function (i) {
      var vis = visible();
      if (!vis.length) { active = -1; search.removeAttribute('aria-activedescendant'); return; }
      active = Math.max(0, Math.min(i, vis.length - 1));
      items.forEach(function (li) { li.setAttribute('aria-selected', 'false'); });
      var li = vis[active];
      li.setAttribute('aria-selected', 'true');
      search.setAttribute('aria-activedescendant', li.id);
      var top = li.offsetTop, bottom = top + li.offsetHeight;
      if (top < list.scrollTop) list.scrollTop = top;
      else if (bottom > list.scrollTop + list.clientHeight) list.scrollTop = bottom - list.clientHeight;
    };
    var filter = function () {
      var q = fold(search.value.trim()).replace(/^\+/, '+');
      var any = false;
      items.forEach(function (li) {
        var r = byIso[li.getAttribute('data-iso')];
        var pref = li.id.indexOf('-p-') > 0;
        var show = q ? !pref && (r.key.indexOf(q) >= 0 || (q.charAt(0) === '+' && ('+' + r.dial).indexOf(q) === 0)) : true;
        li.hidden = !show;
        any = any || show;
      });
      if (sep) sep.hidden = !!q;
      empty.hidden = any;
      setActive(0);
    };
    var choose = function (iso) {
      self.setCountry(iso);
      self.close();
      el.focus();
    };

    this.open = function () {
      if (self._open || opts.lockCountry) return;
      self._open = true;
      panel.hidden = false;
      btn.setAttribute('aria-expanded', 'true');
      search.value = '';
      filter();
      var cur = self.getCountry(), vis = visible(), idx = 0;
      for (var i = 0; i < vis.length; i++) if (vis[i].getAttribute('data-iso') === cur && vis[i].id.indexOf('-o-') > 0) { idx = i; break; }
      items.forEach(function (li) { li.setAttribute('aria-checked', String(li.getAttribute('data-iso') === cur)); });
      setActive(idx);
      var sel = visible()[idx];
      if (sel) list.scrollTop = Math.max(0, sel.offsetTop - (list.clientHeight - sel.offsetHeight) / 2);
      search.focus();
    };
    this.close = function () {
      if (!self._open) return;
      self._open = false;
      panel.hidden = true;
      btn.setAttribute('aria-expanded', 'false');
    };

    var on = function (node, type, fn) { node.addEventListener(type, fn); self._off.push(function () { node.removeEventListener(type, fn); }); };
    this._off = [];
    on(btn, 'click', function () { if (self._open) self.close(); else self.open(); });
    on(btn, 'keydown', function (e) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); self.open(); }
    });
    on(search, 'input', filter);
    on(search, 'keydown', function (e) {
      if (e.key === 'ArrowDown') { e.preventDefault(); setActive(active + 1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(active - 1); }
      else if (e.key === 'PageDown') { e.preventDefault(); setActive(active + 8); }
      else if (e.key === 'PageUp') { e.preventDefault(); setActive(active - 8); }
      else if (e.key === 'Home' && !search.value) { e.preventDefault(); setActive(0); }
      else if (e.key === 'End' && !search.value) { e.preventDefault(); setActive(visible().length - 1); }
      else if (e.key === 'Enter') { e.preventDefault(); var li = visible()[active]; if (li) choose(li.getAttribute('data-iso')); }
      else if (e.key === 'Escape') { e.preventDefault(); self.close(); btn.focus(); }
      else if (e.key === 'Tab') self.close();
    });
    on(list, 'mousedown', function (e) { e.preventDefault(); });
    on(list, 'click', function (e) {
      var li = e.target.closest ? e.target.closest('.fs-tel__item') : null;
      if (li) choose(li.getAttribute('data-iso'));
    });
    on(list, 'mousemove', function (e) {
      var li = e.target.closest ? e.target.closest('.fs-tel__item') : null;
      if (li) { var i = visible().indexOf(li); if (i >= 0 && i !== active) setActive(i); }
    });
    on(document, 'mousedown', function (e) { if (self._open && !wrap.contains(e.target)) self.close(); });

  }

  PhoneInput.prototype._show = function (iso) {
    var c = COUNTRIES[iso];
    if (!c || !this._btn) return;
    var flag = this._btn.querySelector('.fs-tel__flag');
    var f = this._flagOf(iso);
    flag.textContent = '';
    if (f && f.nodeType) flag.appendChild(f); else flag.textContent = f || iso;
    var dial = this._btn.querySelector('.fs-tel__dial');
    if (dial) dial.textContent = '+' + c.dial;
    this._btn.setAttribute('aria-label', this._names(iso) + ' +' + c.dial + (this.opts.lockCountry ? '' : ', change country'));
    this._btn.title = this._names(iso);
  };
  PhoneInput.prototype.getCountry = function () { return this.field.getCountry(); };
  PhoneInput.prototype.setCountry = function (iso) { this.field.setCountry(iso); this._show(this.field.getCountry()); return this; };
  /** E.164, e.g. "+447700900123" */
  PhoneInput.prototype.getNumber = function () { return this.field.getNumber(); };
  PhoneInput.prototype.getValue = function () { return this.field.getValue(); };
  PhoneInput.prototype.setNumber = function (v) {
    var s = String(v == null ? '' : v);
    if (/^\s*(\+|00)/.test(s)) {
      var d = digits(normalizeDigits(s)); if (/^\s*00/.test(s)) d = d.slice(2);
      var det = detectCountry(d);
      if (det && this.field.engine.mode.display !== 'international') { this.setCountry(det.country.iso); s = det.nsn; }
    }
    this.field.setValue(s);
    this._show(this.field.getCountry());
    return this;
  };
  PhoneInput.prototype.isValid = function () { return this.field.isValid(); };
  PhoneInput.prototype.destroy = function () {
    this._off.forEach(function (f) { f(); });
    this.field.destroy();
    var wrap = this._wrap, el = this.el;
    el.classList.remove('fs-tel__input');
    wrap.parentNode.insertBefore(el, wrap);
    wrap.parentNode.removeChild(wrap);
  };

  /* ==================================================================== *
   * Static API
   * ==================================================================== */
  var PRESETS = {
    'card':         { creditCard: true },
    'expiry':       { date: true, datePattern: ['m', 'y'], delimiter: '/' },
    'phone':        { phone: true },
    'phone-intl':   { phone: { style: 'international' } },
    'date':         { date: true },
    'date-iso':     { date: true, datePattern: ['Y', 'm', 'd'], delimiter: '-' },
    'time':         { time: true },
    'time-seconds': { time: true, timePattern: ['h', 'm', 's'] },
    'number':       { number: true },
    'integer':      { number: true, decimalScale: 0 },
    'iban':         { iban: true },
    'national-id':  { nationalId: true }
  };

  function resolve(opts) {
    if (typeof opts === 'string') {
      if (!PRESETS[opts]) throw new Error('Fieldsmith: unknown preset "' + opts + '"');
      return assign({}, PRESETS[opts]);
    }
    return opts || {};
  }

  Fieldsmith.version = '1.0.0';
  Fieldsmith.defaults = defaults;
  Fieldsmith.presets = PRESETS;
  Fieldsmith.validate = validate;
  Fieldsmith.phoneCountries = Object.keys(COUNTRIES).sort();

  /** Calling-code data: { iso, dial, trunk, min, max } for one country, or all of them. */
  Fieldsmith.countries = function (iso) {
    var pick = function (c) { return { iso: c.iso, dial: c.dial, trunk: c.trunk, min: c.min, max: c.max }; };
    if (iso) { var c = COUNTRIES[String(iso).toUpperCase()]; return c ? pick(c) : null; }
    return Fieldsmith.phoneCountries.map(function (k) { return pick(COUNTRIES[k]); });
  };
  /** Detect the country of an international number: "+1 242 555 0123" → "BS". */
  Fieldsmith.detectCountry = function (number) {
    var s = normalizeDigits(number), d = digits(s);
    if (/^\s*00/.test(s)) d = d.slice(2);
    var det = detectCountry(d);
    return det ? det.country.iso : null;
  };
  /**
   * Use libphonenumber-js (or a compatible object) for exact formatting and validation:
   *   import * as lpn from 'libphonenumber-js'; Fieldsmith.usePhoneLibrary(lpn);
   * Pass null to go back to the built-in tables.
   */
  Fieldsmith.usePhoneLibrary = function (lib) { phoneLib = lib || null; };

  Fieldsmith.PhoneInput = PhoneInput;
  Fieldsmith.nationalIdCountries = Object.keys(NATIONAL_IDS);

  Fieldsmith.detectCard = function (num) { return detectCard(digits(normalizeDigits(num))).type; };
  Fieldsmith.localeInfo = function (locale) { return assign({}, localeInfo(locale || defaults.locale)); };

  /** Format without a DOM element: Fieldsmith.format('4111111111111111', 'card') */
  Fieldsmith.format = function (value, opts) {
    var E = compile(resolve(opts));
    return E.toDisplay(E.toRaw(E.mode.input ? E.mode.input(value) : value), false);
  };
  /** Raw value without a DOM element */
  Fieldsmith.raw = function (value, opts) {
    var E = compile(resolve(opts));
    return E.mode.value(E.toRaw(E.mode.input ? E.mode.input(value) : value));
  };
  /** Validate without a DOM element */
  Fieldsmith.isValid = function (value, opts) {
    var E = compile(resolve(opts));
    return !!E.mode.valid(E.toRaw(E.mode.input ? E.mode.input(value) : value));
  };

  /** Apply the same options to many elements */
  Fieldsmith.attach = function (selector, opts) {
    var list = typeof selector === 'string' ? document.querySelectorAll(selector) : selector;
    return Array.prototype.map.call(list, function (el) { return new Fieldsmith(el, resolve(opts)); });
  };

  /** <input data-fieldsmith="card">  or  data-fieldsmith='{"pattern":"AA-####"}' */
  Fieldsmith.auto = function (root) {
    root = root || document;
    return Array.prototype.map.call(root.querySelectorAll('[data-fieldsmith]'), function (el) {
      var spec = el.getAttribute('data-fieldsmith').trim(), opts;
      if (spec.charAt(0) === '{') { try { opts = JSON.parse(spec); } catch (e) { opts = {}; } }
      else opts = resolve(spec);
      if (el.hasAttribute('data-locale')) opts.locale = el.getAttribute('data-locale');
      return new Fieldsmith(el, opts);
    });
  };

  /** Change defaults for every new instance, e.g. Fieldsmith.setDefaults({ locale: 'de-DE' }) */
  Fieldsmith.setDefaults = function (o) { assign(defaults, o); return defaults; };

  /**
   * Register a custom mode. The factory receives the options and returns
   * { raw, format, value, valid } (see the built-in modes for the contract).
   *   Fieldsmith.register('isbn', o => ({ ... }));  new Fieldsmith(el, { isbn: true })
   */
  Fieldsmith.register = function (name, factory) {
    for (var i = 0; i < MODES.length; i++) if (MODES[i][0] === name) { MODES[i][1] = factory; return; }
    MODES.unshift([name, factory]);
  };

  return Fieldsmith;

})();

export default Fieldsmith;
export const format = Fieldsmith.format;
export const raw = Fieldsmith.raw;
export const isValid = Fieldsmith.isValid;
export const validate = Fieldsmith.validate;
export const detectCard = Fieldsmith.detectCard;
export const register = Fieldsmith.register;
