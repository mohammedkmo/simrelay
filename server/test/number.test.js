import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';

const require = createRequire(import.meta.url);
globalThis.libphonenumber = require('libphonenumber-js/mobile');
const { formatDigits, readNumber } = await import('../public/number.js');
const examples = require('libphonenumber-js/examples.mobile.json');
const read = (typed, country = 'IQ') => readNumber(typed, country, examples);

test('every usual way to write a number gives the same number', () => {
  for (const typed of [
    '7500000133', '750 000 0133', '07500000133', '+9647500000133', '+964 (0) 750 000 0133', '009647500000133', '9647500000133',
    '٠٧٥٠٠٠٠٠١٣٣', '٧٥٠ ٠٠٠ ٠١٣٣', 'Sara: 0750-000-0133',
  ]) {
    const { country, digits, number, problem } = read(typed);
    assert.deepEqual([country, digits, number, problem], ['IQ', '7500000133', '+9647500000133', null], typed);
  }
});

test('a number with its country code changes the country', () => {
  assert.equal(read('+447400123456').country, 'GB');
  assert.equal(read('+447400123456').number, '+447400123456');
  assert.equal(read('+44').country, 'GB');
  assert.equal(read('+1').country, 'US');
  assert.equal(read('+1 604 555 0123').country, 'CA');
  assert.equal(read('+1', 'CA').country, 'CA');
});

test('a country code that is still being typed is kept as it is', () => {
  assert.equal(read('+').digits, '+');
  assert.equal(read('00').digits, '+');
  assert.equal(read('+96').digits, '+96');
  assert.deepEqual([read('+964', 'US').country, read('+964', 'US').digits], ['IQ', '']);
});

test('a number is never accepted unless it can exist', () => {
  assert.deepEqual([read('750000').problem, read('750000').missing, read('750000').number], ['short', 4, null]);
  assert.deepEqual([read('75000001334').problem, read('75000001334').number], ['long', null]);
  assert.deepEqual([read('1234567890').problem, read('1234567890').number], ['wrong', null]);
  assert.deepEqual([read('').problem, read('').number], ['empty', null]);
});

test('numbers are spaced while they are typed', () => {
  assert.equal(formatDigits('7500000133', 'IQ'), '750 000 0133');
  assert.equal(formatDigits('750', 'IQ'), '750');
  assert.equal(formatDigits('2025550123', 'US'), '202 555 0123');
  assert.equal(formatDigits('+96', 'IQ'), '+96');
  assert.equal(formatDigits('', 'IQ'), '');
});

test('the example number of every country is accepted in that country', () => {
  for (const [country, digits] of Object.entries(examples)) {
    const result = read(digits, country);
    assert.equal(result.problem, null, `${country} ${digits}`);
    assert.equal(result.number, `+${globalThis.libphonenumber.getCountryCallingCode(country)}${digits}`);
  }
});
