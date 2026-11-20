import { deepStrictEqual, equal, match } from 'node:assert/strict';
import { test } from 'node:test';
import {
  allocationYen,
  exactYen,
  generateRoomId,
  integerInput,
  operationId,
  roomCode,
  roundYen,
  textWithin,
} from '../src/lib/format.ts';

test('Yen input rejects fractional and unsafe numbers', () => {
  const max = Number.MAX_SAFE_INTEGER;
  equal(integerInput(String(max), 1, max), max);
  for (const value of [
    '',
    '0',
    '-1',
    '1.5',
    '1e2',
    '２',
    ' 1',
    String(max + 1),
  ]) {
    equal(integerInput(value, 1, max), null, value);
  }
});

test('Positive and negative halves round away from zero', () => {
  equal(roundYen({ whole: 1, numerator: 1, denominator: 2 }), 2);
  equal(roundYen({ whole: -1, numerator: -1, denominator: 2 }), -2);
  equal(roundYen({ whole: -1, numerator: -2, denominator: 5 }), -1);
  equal(exactYen({ whole: 0, numerator: -1, denominator: 3 }), '−1/3円');
});

test('Allocations display equal, proportional, and explicit shares', () => {
  const shares = [{ member_id: 'a' }, { member_id: 'b' }, { member_id: 'c' }];
  deepStrictEqual(
    allocationYen(100, { mode: 'equal', shares }).map((share) => share.rounded),
    [33, 33, 33],
  );
  const weighted = shares.map((share, index) => ({
    ...share,
    value: index === 0 ? 2 : 1,
  }));
  deepStrictEqual(
    allocationYen(8000, { mode: 'ratio', shares: weighted }).map(
      (share) => share.rounded,
    ),
    [4000, 2000, 2000],
  );
  deepStrictEqual(
    allocationYen(4, {
      mode: 'fixed',
      shares: [
        { member_id: 'a', value: 3 },
        { member_id: 'b', value: 1 },
      ],
    }),
    [
      { memberId: 'a', rounded: 3 },
      { memberId: 'b', rounded: 1 },
    ],
  );
});

test('Text limits count graphemes and check line breaks', () => {
  equal(textWithin('👩‍👩‍👧‍👦'.repeat(32), 32, true), true);
  equal(textWithin('e\u0301'.repeat(33), 32, true), false);
  equal(textWithin('　', 32, true), false);
  equal(textWithin('a\nb', 32), false);
  equal(textWithin('a\nb', 32, false, true), true);
});

test('Generated identifiers follow the API formats', () => {
  match(generateRoomId(), roomCode);
  match(
    operationId(),
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
  );
});
