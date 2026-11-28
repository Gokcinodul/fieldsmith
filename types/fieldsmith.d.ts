// Type definitions for Fieldsmith 1.0

export type CardType =
  | 'visa' | 'mastercard' | 'amex' | 'discover' | 'diners' | 'jcb' | 'unionpay'
  | 'maestro' | 'mir' | 'rupay' | 'troy' | 'elo' | 'hipercard' | 'unknown';

export type NationalIdCountry = 'TR' | 'US' | 'BR' | 'IN' | 'ES' | 'CN';

export type PresetName =
  | 'card' | 'expiry' | 'phone' | 'phone-intl' | 'date' | 'date-iso' | 'time'
  | 'time-seconds' | 'number' | 'integer' | 'iban' | 'national-id';

export interface ChangeEvent {
  /** What the user sees, e.g. "(212) 555-0123" */
  value: string;
  /** Clean value, e.g. "+12125550123" */
  raw: string;
  valid: boolean;
}

export interface PhoneOptions {
  /** ISO 3166-1 alpha-2 code. Defaults to the region of `locale`. */
  country?: string;
  /**
   * 'national'      "07700 900123" (default)
   * 'international' "+44 7700 900123", country follows the typed code
   * 'separate'      "7700 900123", the dial code is shown outside the field (PhoneInput)
   */
  display?: 'national' | 'international' | 'separate';
  /** @deprecated use display */
  style?: 'national' | 'international';
  /** Override the display pattern: '#' = digit, other characters are literals. */
  pattern?: string;
  minLength?: number;
  /** Ignore "+<code>" typed by the user instead of switching country. */
  lockCountry?: boolean;
  onlyCountries?: string[];
  excludeCountries?: string[];
}

export interface PhoneInputOptions {
  country?: string;
  display?: 'separate' | 'national' | 'international';
  locale?: string;
  preferredCountries?: string[];
  onlyCountries?: string[];
  excludeCountries?: string[];
  lockCountry?: boolean;
  /** Return text (default: emoji flag) or a DOM node; `false` hides flags. */
  flag?: false | ((iso: string) => string | Node);
  searchPlaceholder?: string;
  noResultsText?: string;
  className?: string;
  /** Inject the default stylesheet (themable with --fs-tel-* custom properties). Default true. */
  injectStyles?: boolean;
  /** Extra Fieldsmith options for the underlying field. */
  fieldOptions?: FieldsmithOptions;
  onChange?: (this: PhoneInput, e: ChangeEvent & { country: string; number: string }) => void;
  onCountryChange?: (this: PhoneInput, iso: string) => void;
}

export declare class PhoneInput {
  constructor(target: string | HTMLInputElement, options?: PhoneInputOptions);
  readonly el: HTMLInputElement;
  readonly field: Fieldsmith;
  open(): void;
  close(): void;
  getCountry(): string;
  setCountry(iso: string): this;
  /** E.164, e.g. "+447700900123" */
  getNumber(): string;
  /** Accepts national digits or an international number; switches country when needed. */
  setNumber(value: string): this;
  getValue(): string;
  isValid(): boolean;
  destroy(): void;
}

export interface PhoneCountry { iso: string; dial: string; trunk: string; min: number; max: number }

export interface FieldsmithOptions {
  /** BCP 47 locale, e.g. 'de-DE'. Defaults to navigator.language. */
  locale?: string;

  // modes (pick one)
  creditCard?: boolean;
  phone?: boolean | PhoneOptions;
  date?: boolean;
  time?: boolean;
  number?: boolean;
  /** Alias of `number`. */
  numeral?: boolean;
  /** ISO 4217 code, e.g. 'EUR'. Implies number mode with the currency's symbol and decimals. */
  currency?: string;
  iban?: boolean;
  /** `true` uses the region of `locale`. */
  nationalId?: boolean | NationalIdCountry;
  /** '#' digit, 'A' letter, '*' letter or digit, '\\' escapes the next character. */
  pattern?: string;
  blocks?: number[];

  // credit card
  cardMaxLength?: number;
  onCardType?: (type: CardType) => void;

  // date & time
  datePattern?: Array<'d' | 'm' | 'Y' | 'y'>;
  /** ISO date 'YYYY-MM-DD' */
  dateMin?: string;
  dateMax?: string;
  timePattern?: Array<'h' | 'm' | 's'>;
  hour12?: boolean;

  // number & currency
  thousandsSeparator?: string;
  decimalMark?: string;
  decimalScale?: number;
  integerScale?: number;
  positiveOnly?: boolean;
  groupStyle?: 'thousand' | 'lakh' | 'wan' | 'none';
  currencyDisplay?: 'symbol' | 'narrowSymbol' | 'code' | 'name';
  min?: number;
  max?: number;

  // blocks & pattern
  delimiter?: string;
  delimiters?: string[];
  numericOnly?: boolean;
  alphanumericOnly?: boolean;
  uppercase?: boolean;
  lowercase?: boolean;

  // shared
  prefix?: string;
  suffix?: string;
  /** Show the prefix as soon as the field gets focus. Default true. */
  prefixOnFocus?: boolean;
  /** Initial value when the element is empty. */
  value?: string | number;
  /** An element (or selector) that receives the raw value, e.g. a hidden input. */
  rawTarget?: string | HTMLInputElement;
  onChange?: (this: Fieldsmith, e: ChangeEvent) => void;
  /** Card type, phone country, IBAN country or ID country when it changes. */
  onMeta?: (this: Fieldsmith, meta: string) => void;
  /** Phone modes: ISO country when it changes. */
  onCountryChange?: (this: Fieldsmith, iso: string) => void;

  /** Custom modes registered with Fieldsmith.register() */
  [custom: string]: unknown;
}

export interface Mode {
  raw(input: string): string;
  format(raw: string): string;
  value(raw: string): string;
  valid(raw: string): boolean;
  prefix?: string;
  suffix?: string;
  numeric?: boolean;
  decimal?: boolean;
  upper?: boolean;
  meta?(raw: string): string;
  input?(value: unknown): string;
}

export interface LocaleInfo {
  locale: string;
  group: string;
  decimal: string;
  grouping: 'thousand' | 'lakh' | 'wan' | 'none';
  dateOrder: Array<'d' | 'm' | 'Y'>;
  dateSep: string;
  hour12: boolean;
  region: string;
}

declare class Fieldsmith {
  constructor(target: string | HTMLInputElement, options?: FieldsmithOptions);
  readonly el: HTMLInputElement;

  getValue(): string;
  getRawValue(): string;
  setValue(value: string | number): this;
  isValid(): boolean;
  getCardType(): CardType | undefined;
  getDate(): Date | null;
  getISOString(): string;
  setOptions(options: Partial<FieldsmithOptions>): this;
  destroy(): void;
  /** Phone modes */
  getCountry(): string | undefined;
  setCountry(iso: string): this;
  getNumber(): string;

  static readonly version: string;
  static readonly defaults: { locale: string };
  static readonly presets: Record<PresetName, FieldsmithOptions>;
  static readonly phoneCountries: string[];
  static readonly nationalIdCountries: NationalIdCountry[];
  static readonly validate: {
    luhn(value: string): boolean;
    iban(value: string): boolean;
    verhoeff(value: string): boolean;
    nationalId: Record<NationalIdCountry, (value: string) => boolean>;
  };

  static format(value: string | number, options?: FieldsmithOptions | PresetName): string;
  static raw(value: string | number, options?: FieldsmithOptions | PresetName): string;
  static isValid(value: string | number, options?: FieldsmithOptions | PresetName): boolean;
  static detectCard(value: string): CardType;
  static localeInfo(locale?: string): LocaleInfo;
  static attach(selector: string | ArrayLike<HTMLInputElement>, options?: FieldsmithOptions | PresetName): Fieldsmith[];
  static auto(root?: ParentNode): Fieldsmith[];
  static setDefaults(options: Partial<{ locale: string }>): { locale: string };
  static register(name: string, factory: (options: FieldsmithOptions) => Mode): void;
  static countries(): PhoneCountry[];
  static countries(iso: string): PhoneCountry | null;
  static detectCountry(number: string): string | null;
  /** Plug in libphonenumber-js (or a compatible object) for exact formatting; null to remove. */
  static usePhoneLibrary(lib: unknown): void;
  static PhoneInput: typeof PhoneInput;
}

export default Fieldsmith;
export declare const format: typeof Fieldsmith.format;
export declare const raw: typeof Fieldsmith.raw;
export declare const isValid: typeof Fieldsmith.isValid;
export declare const validate: typeof Fieldsmith.validate;
export declare const detectCard: typeof Fieldsmith.detectCard;
export declare const register: typeof Fieldsmith.register;
