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
export const unextractedMarketplacePaths = new Set<string>();

/** Legacy URLs that previously showed placeholders before extraction. */
export const unextractedLegacyPaths = new Set<string>();
