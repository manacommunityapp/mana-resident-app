import assert from 'node:assert/strict';
import { test } from 'node:test';
import { localDate } from '../src/lib/localDate.ts';

process.env.TZ = 'Asia/Kolkata';

test('uses the date in India in the hours when UTC is still on the day before', () => {
  const at = new Date('2026-12-28T19:30:00Z'); // 1:00 am on 29 December in India
  assert.equal(at.toISOString().slice(0, 10), '2026-12-28');
  assert.equal(localDate(at), '2026-12-29');
});

test('agrees with UTC for the rest of the day and pads the month and day', () => {
  assert.equal(localDate(new Date('2026-12-28T06:00:00Z')), '2026-12-28');
  assert.equal(localDate(new Date('2027-01-04T20:00:00Z')), '2027-01-05');
});
