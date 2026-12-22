import assert from 'node:assert/strict';
import test from 'node:test';
import { readMarketplaceSearch } from '../src/features/marketplace/search-state.ts';

test('restores a bookmarked page and seller alongside the existing filters', () => {
  assert.deepEqual(readMarketplaceSearch(new URLSearchParams('q=lamp&category=Home&sellerId=8&page=2&minPrice=0&maxPrice=1200.50&sort=price_asc')), {
    search: 'lamp', category: 'Home', sellerId: 8, page: 2, size: 12,
    minPrice: 0, maxPrice: 1200.5, sort: 'price_asc',
  });
});

test('rejects malformed pages and unsafe or nonpositive seller identifiers', () => {
  for (const value of ['-1', '1.5', 'Infinity', '9007199254740992', '1e2', 'hello']) {
    assert.equal(readMarketplaceSearch(new URLSearchParams({ page: value })).page, 0);
    assert.equal(readMarketplaceSearch(new URLSearchParams({ sellerId: value })).sellerId, undefined);
  }
  assert.equal(readMarketplaceSearch(new URLSearchParams('sellerId=0')).sellerId, undefined);
});

test('normalizes unsupported sorting and rejects invalid prices', () => {
  for (const value of ['-2', 'Infinity', '0x10', 'abc', '']) {
    const search = readMarketplaceSearch(new URLSearchParams({ minPrice: value, maxPrice: value, sort: 'unsupported' }));
    assert.equal(search.minPrice, undefined);
    assert.equal(search.maxPrice, undefined);
    assert.equal(search.sort, 'newest');
  }
});
