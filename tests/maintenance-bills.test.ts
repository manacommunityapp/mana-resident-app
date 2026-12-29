import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildStatementPath, CHARGE_CATEGORY_OPTIONS, resolveBillChargeLines } from '../src/lib/maintenanceBills.ts';

test('buildStatementPath omits query string when category is empty and encodes valid categories', () => {
  assert.equal(buildStatementPath(''), '/finance/maintenance/bills/statement');
  assert.equal(buildStatementPath('water'), '/finance/maintenance/bills/statement?category=WATER');
  assert.equal(buildStatementPath('sinking_fund'), '/finance/maintenance/bills/statement?category=SINKING_FUND');
  assert.ok(CHARGE_CATEGORY_OPTIONS.some((o) => o.value === 'PARKING'));
});

test('resolveBillChargeLines prefers backend itemized charges and falls back to scalar fields', () => {
  const fromCharges = resolveBillChargeLines({
    id: '1',
    monthYear: '2026-12',
    billNumber: 'INV-1',
    totalAmount: 4500,
    status: 'PENDING',
    charges: [{ item: 'Base Maintenance', amount: 3000 }, { item: 'Water', amount: 1500 }],
  });
  assert.deepEqual(fromCharges, [{ item: 'Base Maintenance', amount: 3000 }, { item: 'Water', amount: 1500 }]);

  const fromScalars = resolveBillChargeLines({
    id: '2',
    monthYear: '2026-12',
    billNumber: 'INV-2',
    totalAmount: 3200,
    maintenanceAmount: 2500,
    sinkingFund: 500,
    parkingCharges: 300,
    discountAmount: 100,
    status: 'PENDING',
  });
  assert.deepEqual(fromScalars, [
    { item: 'Maintenance', amount: 2500 },
    { item: 'Sinking Fund', amount: 500 },
    { item: 'Parking Charges', amount: 300 },
    { item: 'Discount', amount: -100 },
  ]);
});
