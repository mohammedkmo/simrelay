import assert from 'node:assert/strict';
import { test } from 'node:test';
import { countParts, normalizeNumber } from '../src/sms.js';

test('counts Latin text in 160 and 153 character parts', () => {
  assert.equal(countParts('a'.repeat(160)), 1);
  assert.equal(countParts('a'.repeat(161)), 2);
  assert.equal(countParts('a'.repeat(306)), 2);
  assert.equal(countParts('a'.repeat(307)), 3);
  assert.equal(countParts('€'.repeat(80)), 1);
  assert.equal(countParts('€'.repeat(81)), 2);
});

test('counts Arabic and emoji text in 70 and 67 character parts', () => {
  assert.equal(countParts('م'.repeat(70)), 1);
  assert.equal(countParts('م'.repeat(71)), 2);
  assert.equal(countParts('م'.repeat(135)), 3);
  assert.equal(countParts('a'.repeat(69) + '🎂'), 2);
});

test('cleans up phone numbers and rejects everything else', () => {
  assert.equal(normalizeNumber('+964 (770) 123-4567'), '+9647701234567');
  assert.equal(normalizeNumber('009647701234567'), '+9647701234567');
  assert.equal(normalizeNumber('٠٧٧٠١٢٣٤٥٦٧'), '07701234567');
  assert.equal(normalizeNumber('\u202a+964 770 123 4567\u202c'), '+9647701234567');
  for (const bad of ['911', '', 'call me', '+', '1234567890123456', '77+01234567', null, 7701234567]) {
    assert.equal(normalizeNumber(bad), null, String(bad));
  }
});
