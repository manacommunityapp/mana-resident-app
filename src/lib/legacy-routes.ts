/** Resolve only legacy URLs that lead to the same workflow in Resident. */
export function resolveResidentLegacyUrl(pathname: string, search = '', hash = ''): string | null {
  if (pathname !== '/marketplace') return null;

  const params = new URLSearchParams(search);
  const tab = params.get('tab');
  if (tab !== 'cart' && tab !== 'orders' && tab !== 'vendors') return null;

  params.delete('tab');
  const remainingQuery = params.toString();
  const target = tab === 'vendors' ? 'stores' : tab;
  return `/marketplace/${target}${remainingQuery ? `?${remainingQuery}` : ''}${hash}`;
}

/** Known legacy routes that must not be interpreted as Marketplace listing IDs. */
export const unextractedMarketplacePaths = new Set([
  'sell',
  'create',
  'my-listings',
  'donations',
  'group-orders',
  'lost-found',
]);

/** Legacy URLs that need a distinct workflow before they can be redirected. */
export const unextractedLegacyPaths = new Set([
  '/events/registration',
  '/events/schedule',
  '/amenity-access',
]);
