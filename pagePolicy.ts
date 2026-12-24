/** Hosts the page may use on top of the shared policy. Browsers also enforce deploy/nginx.conf.template, so both must allow them. */
export const extraSources: Record<string, string[]> = {
  'script-src': ['https://sdk.cashfree.com', 'https://checkout.razorpay.com'],
  'frame-src': [
    'https://sdk.cashfree.com', 'https://api.cashfree.com', 'https://payments.cashfree.com', 'https://sandbox.cashfree.com',
    'https://checkout.razorpay.com', 'https://api.razorpay.com',
    'https://www.youtube.com', 'https://www.youtube-nocookie.com', 'https://player.twitch.tv',
  ],
  'form-action': ['https://api.cashfree.com', 'https://sandbox.cashfree.com'],
};

export function parsePolicy(policy: string) {
  return new Map(policy.split(';').map((directive) => directive.trim()).filter(Boolean).map((directive) => {
    const [name, ...sources] = directive.split(/\s+/);
    return [name, sources] as const;
  }));
}

export function extendPolicy(policy: string) {
  const directives = parsePolicy(policy);
  for (const [name, sources] of Object.entries(extraSources)) {
    directives.set(name, [...new Set([...(directives.get(name) ?? []), ...sources])]);
  }
  return [...directives].map(([name, sources]) => [name, ...sources].join(' ')).join('; ') + ';';
}

export function extendPageTag(html: string) {
  const tag = /(http-equiv="Content-Security-Policy" content=")([^"]*)"/;
  if (!tag.test(html)) throw new Error('The page policy tag was not found, so its extra hosts could not be allowed.');
  return html.replace(tag, (_match, start: string, policy: string) => `${start}${extendPolicy(policy.replaceAll('&#39;', "'"))}"`);
}
