import { createManaViteConfig } from '@manacommunityapp/config';
import type { Plugin } from 'vite';
import { extendPageTag, extendPolicy } from './pagePolicy.ts';

const pagePolicy: Plugin = {
  name: 'resident-page-policy',
  configResolved(config) {
    for (const headers of [config.server.headers, config.preview.headers]) {
      const policy = headers?.['Content-Security-Policy'];
      if (headers && typeof policy === 'string') headers['Content-Security-Policy'] = extendPolicy(policy);
    }
  },
  transformIndexHtml: { order: 'post', handler: extendPageTag },
};

export default createManaViteConfig({ portal: 'resident', plugins: [pagePolicy] });
