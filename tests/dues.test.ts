import assert from 'node:assert/strict';
import test from 'node:test';
import { amountToPay, canPayOnline, isLate, owed, totalOwed } from '../src/lib/dues.ts';

const bill = { id: '7', totalAmount: 2950, paidAmount: 1000, dueAmount: 1950, dueDate: '2027-01-15' };

test('what is owed leaves out what was paid', () => {
  assert.equal(owed(bill), 1950);
  assert.equal(owed({ ...bill, dueAmount: null }), 1950);
  assert.equal(totalOwed([bill, { id: '8', dueAmount: 0.1 }, { id: '9', dueAmount: 0.2 }]), 1950.3);
});

test('a bill is late from the day after its last day', () => {
  assert.deepEqual([isLate(bill, '2027-01-15'), isLate(bill, '2027-01-16'), isLate({ ...bill, dueAmount: 0 }, '2027-02-01')], [false, true, false]);
});

test('a part can be paid, but never more than what is left', () => {
  assert.equal(amountToPay(bill, ''), 1950);
  assert.equal(amountToPay(bill, '1,000.50'), 1000.5);
  assert.throws(() => amountToPay(bill, '1951'), /more than/);
  assert.throws(() => amountToPay(bill, '0'), /above 0/);
  assert.throws(() => amountToPay(bill, '1.005'), /two decimals/);
});

test('an order nobody can pay does not open the checkout', () => {
  assert.equal(canPayOnline({ orderId: 'order_Abc', key: 'rzp_test_1' }), true);
  assert.equal(canPayOnline({ orderId: 'order_mana_7_1', key: 'rzp_test_1' }), false);
  assert.equal(canPayOnline({ orderId: 'order_Abc', key: '' }), false);
});
