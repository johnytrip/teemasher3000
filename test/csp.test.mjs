// The pages' Content Security Policy (scripts/csp.mjs). Run: npm test.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { policyFor, withPolicy } from '../scripts/csp.mjs';

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('scripts in the page run by their hash, and only those', () => {
  const p = policyFor('<script>\n a()\n</script><script type="module" src="./x.js"></script>');
  const hash = createHash('sha256').update('\n a()\n').digest('base64');
  assert.match(p, /script-src 'self' 'wasm-unsafe-eval' /);
  assert.deepEqual(p.match(/'sha256-[^']+'/g), [`'sha256-${hash}'`]);
  assert.ok(!/unsafe-inline|'unsafe-eval'|\*/.test(p));
});

test('a page talks only to the site and the addresses it needs', () => {
  assert.match(policyFor('', ['https://shop.example.test', null]), /connect-src 'self' data: blob: https:\/\/shop\.example\.test;/);
  assert.match(policyFor('', [null]), /connect-src 'self' data: blob:;/);
});

test('every page takes its policy, before anything it loads, and has nothing the policy stops', () => {
  for (const f of ['index.html', 'terms.html', 'upload.html']) {
    const html = withPolicy(read(f), []);
    const at = html.indexOf('Content-Security-Policy');
    assert.ok(at > 0 && at < html.search(/<(script|link)/), f);
    assert.ok(!/\sstyle="|\son[a-z]+="|<style/.test(html), `${f}: no inline styles or handlers`);
  }
});
