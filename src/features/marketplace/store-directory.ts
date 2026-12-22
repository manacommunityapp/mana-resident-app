export interface StoreListing {
  seller: { id: number; fullName: string; verified: boolean };
  category: string;
  location?: string | null;
}

export function summariseStores(listings: StoreListing[]) {
  const stores = new Map<number, { id: number; name: string; verified: boolean; location: string; categories: string[]; listingCount: number }>();
  for (const listing of listings) {
    const { seller } = listing;
    if (!Number.isSafeInteger(seller.id) || seller.id <= 0) continue;
    const store = stores.get(seller.id) ?? {
      id: seller.id, name: seller.fullName, verified: seller.verified,
      location: listing.location || '', categories: [], listingCount: 0,
    };
    store.listingCount += 1;
    if (listing.category && !store.categories.includes(listing.category)) store.categories.push(listing.category);
    if (!store.location && listing.location) store.location = listing.location;
    stores.set(seller.id, store);
  }
  return [...stores.values()];
}
