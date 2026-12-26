import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveResidentLegacyUrl, unextractedLegacyPaths, unextractedMarketplacePaths } from '../src/lib/legacy-routes.ts';

test('keeps legacy event and amenity routes out of the unextracted placeholder list now that they are extracted', () => {
  for (const path of ['/events/registration', '/events/schedule', '/amenity-access']) {
    assert.equal(resolveResidentLegacyUrl(path, '?community=7'), null);
    assert.equal(unextractedLegacyPaths.has(path), false);
  }
});

test('maps supported Marketplace tab links and preserves unrelated query state', () => {
  assert.equal(resolveResidentLegacyUrl('/marketplace', '?tab=cart&returnTo=checkout', '#items'), '/marketplace/cart?returnTo=checkout#items');
  assert.equal(resolveResidentLegacyUrl('/marketplace', '?tab=orders&page=2'), '/marketplace/orders?page=2');
  assert.equal(resolveResidentLegacyUrl('/marketplace', '?tab=vendors&source=home', '#stores'), '/marketplace/stores?source=home#stores');
  assert.equal(resolveResidentLegacyUrl('/marketplace', '?tab=wishlist'), null);
  assert.equal(resolveResidentLegacyUrl('/marketplace', '?q=lamp'), null);
});

test('does not guess compatibility for unreviewed route families', () => {
  assert.equal(resolveResidentLegacyUrl('/guards'), null);
  assert.equal(resolveResidentLegacyUrl('/events/registration/42'), null);
  assert.equal(unextractedMarketplacePaths.has('sell'), false);
  assert.equal(unextractedMarketplacePaths.has('donations'), false);
});
