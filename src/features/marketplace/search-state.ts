/** Validate bookmark values before sending them to the listings API. Pages are zero based. */
export function readMarketplaceSearch(params: URLSearchParams) {
  const pageValue = params.get('page') || '0';
  const parsedPage = Number(pageValue);
  const page = /^\d+$/.test(pageValue) && Number.isSafeInteger(parsedPage) && parsedPage >= 0 ? parsedPage : 0;
  const sellerValue = params.get('sellerId') || '';
  const seller = Number(sellerValue);
  const sellerId = /^\d+$/.test(sellerValue) && Number.isSafeInteger(seller) && seller > 0 ? seller : undefined;
  const price = (key: string) => {
    const value = params.get(key)?.trim();
    if (!value || !/^\d+(\.\d+)?$/.test(value)) return undefined;
    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : undefined;
  };
  const sortValue = params.get('sort');
  const sort: 'newest' | 'price_asc' | 'price_desc' =
    sortValue === 'price_asc' || sortValue === 'price_desc' ? sortValue : 'newest';
  return {
    search: params.get('q') || '',
    category: params.get('category') || undefined,
    minPrice: price('minPrice'),
    maxPrice: price('maxPrice'),
    sellerId, sort, page, size: 12,
  };
}
