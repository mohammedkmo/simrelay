// Understands a phone number however it is written. The libphonenumber library knows the numbers of every country.
const lib = globalThis.libphonenumber;

export const COUNTRIES = lib.getCountries();
export const callingCode = (country) => lib.getCountryCallingCode(country);

/** Some countries share a calling code. This is the one that is meant until the number itself says otherwise. */
const MAIN = { 1: 'US', 7: 'RU', 39: 'IT', 44: 'GB', 47: 'NO', 61: 'AU', 212: 'MA', 262: 'RE', 290: 'SH', 358: 'FI', 590: 'GP', 599: 'CW' };
function countryOf(code, current) {
  if (callingCode(current) === code) return current;
  return MAIN[code] ?? COUNTRIES.find((country) => callingCode(country) === code);
}

/**
 * Reads what was typed or pasted, with or without the country code or the leading 0.
 * Returns the country, the digits after its code, and the full number once it is one that can exist.
 * Otherwise `problem` is 'empty', 'short', 'long' or 'wrong', and `missing` counts the digits still to come.
 */
export function readNumber(typed, country, examples = {}) {
  const raw = lib.parseIncompletePhoneNumber(typed.replace(/^[^+\d٠-٩۰-۹]+/, '')).replace(/^00/, '+');
  const typing = new lib.AsYouType(country);
  typing.input(raw);
  const code = typing.getCallingCode();
  if (raw.startsWith('+') && !code) return { country, digits: raw, number: null, problem: 'short', missing: 0 };
  if (!code && raw.startsWith(callingCode(country)) && lib.validatePhoneNumberLength(raw, country) === 'TOO_LONG') {
    return readNumber(`+${raw}`, country, examples); // The country code, typed again without its +.
  }
  if (code) country = typing.getCountry() ?? countryOf(code, country);

  const digits = typing.getNationalNumber();
  const full = `+${callingCode(country)}${digits}`;
  const found = lib.parsePhoneNumberFromString(full);
  if (found?.isValid()) return { country: found.country ?? country, digits, number: found.number, problem: null, missing: 0 };

  const missing = Math.max(0, (examples[country]?.length ?? 0) - digits.length);
  const length = lib.validatePhoneNumberLength(full);
  let problem = 'wrong';
  if (!digits) problem = 'empty';
  else if (length === 'TOO_LONG') problem = 'long';
  else if (missing || length === 'TOO_SHORT') problem = 'short';
  return { country, digits, number: null, problem, missing };
}

/** Spaces the digits the way they are written in that country: 750 000 0133. */
export function formatDigits(digits, country) {
  if (!digits || digits.startsWith('+')) return digits;
  const code = `+${callingCode(country)}`;
  const text = new lib.AsYouType().input(code + digits);
  return text.startsWith(`${code} `) ? text.slice(code.length + 1) : digits;
}

/** Spaces a full number so that it can be read: +964 750 000 0133. */
export const readable = (number) => lib.parsePhoneNumberFromString(number)?.formatInternational() ?? number;
