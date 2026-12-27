const JSON_LD_ID = 'mana-seo-jsonld';

export interface SeoConfig {
  title: string;
  description: string;
  canonicalPath: string;
  jsonLd?: Record<string, unknown> | null;
}

function upsertMeta(attr: 'name' | 'property', key: string, content: string): void {
  let el = document.head.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

export function applySeo(config: SeoConfig): () => void {
  const prevTitle = document.title;
  document.title = config.title;
  upsertMeta('name', 'description', config.description);
  upsertMeta('property', 'og:title', config.title);
  upsertMeta('property', 'og:description', config.description);

  const canonicalUrl = `${window.location.origin}${config.canonicalPath}`;
  let link = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', canonicalUrl);

  let script = document.getElementById(JSON_LD_ID) as HTMLScriptElement | null;
  if (config.jsonLd) {
    if (!script) {
      script = document.createElement('script');
      script.id = JSON_LD_ID;
      script.type = 'application/ld+json';
      document.head.appendChild(script);
    }
    script.textContent = JSON.stringify(config.jsonLd);
  } else if (script) {
    script.remove();
  }

  return () => {
    document.title = prevTitle;
    const stale = document.getElementById(JSON_LD_ID);
    if (stale) stale.remove();
  };
}

export function buildListingJsonLd(item: {
  id: string;
  module: string;
  title: string;
  subtitle?: string | null;
  description?: string | null;
  imageUrl?: string | null;
}): Record<string, unknown> {
  const mod = item.module.toUpperCase();
  const schemaType = mod.includes('SPORTS')
    ? 'SportsEvent'
    : mod.includes('EVENT')
      ? 'Event'
      : mod.includes('SCHOOL') || mod.includes('EDUCATION')
        ? 'School'
        : mod.includes('PRODUCT') || mod.includes('FRESH') || mod.includes('MARKETPLACE')
          ? 'Product'
          : 'Thing';

  const data: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': schemaType,
    name: item.title,
    url: `${window.location.origin}/explore/listing/${item.id}`,
  };
  if (item.description || item.subtitle) {
    data.description = item.description || item.subtitle;
  }
  if (item.imageUrl) {
    data.image = item.imageUrl;
  }
  return data;
}
