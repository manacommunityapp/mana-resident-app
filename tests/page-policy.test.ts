import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { extendPageTag, extendPolicy, extraSources, parsePolicy } from '../pagePolicy.ts';

const shared = "default-src 'self'; script-src 'self'; object-src 'none'; form-action 'self';";

test('adds hosts to existing directives without repeating a directive', () => {
  const twice = extendPolicy(extendPolicy(shared));
  assert.equal(twice, extendPolicy(shared));
  assert.equal(twice.match(/frame-src/g)?.length, 1);
  const policy = parsePolicy(twice);
  assert.deepEqual(policy.get('script-src'), ["'self'", ...extraSources['script-src']]);
  assert.deepEqual(policy.get('object-src'), ["'none'"]);
});

test('extends the page tag and refuses a page without one', () => {
  const html = `<meta http-equiv="Content-Security-Policy" content="${shared.replaceAll("'", '&#39;')}">`;
  assert.match(extendPageTag(html), /form-action 'self' https:\/\/api\.cashfree\.com/);
  assert.throws(() => extendPageTag('<head></head>'));
});

test('nginx allows every host the page allows', () => {
  const template = readFileSync(new URL('../deploy/nginx.conf.template', import.meta.url), 'utf8');
  const nginx = parsePolicy(/Content-Security-Policy "([^"]+)"/.exec(template)![1]);
  for (const [name, sources] of Object.entries(extraSources)) {
    for (const source of sources) assert.ok(nginx.get(name)?.includes(source), `nginx ${name} lacks ${source}`);
  }
});
