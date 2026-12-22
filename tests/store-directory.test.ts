import assert from 'node:assert/strict';
import test from 'node:test';
import { summariseStores } from '../src/features/marketplace/store-directory.ts';

test('groups listings by seller and retains unique categories', () => {
  const seller = { id: 8, fullName: 'Asha', verified: true };
  const stores = summariseStores([
    { seller, category: 'Home' },
    { seller, category: 'Home', location: 'Block A' },
    { seller, category: 'Books' },
    { seller: { id: 0, fullName: 'Unknown', verified: false }, category: 'Home' },
  ]);
  assert.deepEqual(stores, [{ id: 8, name: 'Asha', verified: true, location: 'Block A', categories: ['Home', 'Books'], listingCount: 3 }]);
});
