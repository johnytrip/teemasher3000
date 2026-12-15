// Checks that the shop's terms page (terms.html) says what the game and
// the shop's server do: its prices, times and rules come from the same
// settings (src/pricing.js, src/shop.js, src/codes.js), so a change there
// fails here until the page says it too. Run: npm test
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { PRICES, CREDIT_RULES, REGIONS } from '../src/pricing.js';
import { SIZES, POSTED_WITHIN, RETURN_DAYS } from '../src/shop.js';
import { GIFT_DAYS } from '../src/codes.js';
import { SELLER } from '../server/main.js';

const html = readFileSync(new URL('../terms.html', import.meta.url), 'utf8');
const words = ['none', 'one', 'two', 'three'];
const says = (text) => assert.ok(html.includes(text), `terms.html should say: ${text}`);

test('the terms say the game\'s prices, times and rules', () => {
  says(`<b>€${PRICES.tee}</b> for the tee and <b>€${PRICES.part}</b> for each printed piece`);
  says(`<b>€${PRICES.shipping.eu}</b> in the EU, <b>€${PRICES.shipping.world}</b> to the rest of the world`);
  says(`(€${PRICES.part} off)`);
  says(`Outside the EU an order is ${words[REGIONS.world.maxShirts]} tee`);
  says(`its size (${SIZES.slice(0, -1).map((s) => s.id).join(', ')} or ${SIZES.at(-1).id}, one unisex fit`);
  assert.equal(CREDIT_RULES.perOrder, 1);
  says('Each order earns a credit');
  assert.equal(CREDIT_RULES.fullSetBonus, 1);
  says('earns one more');
  says(`an order can use up to ${words[CREDIT_RULES.maxUsedPerOrder]}`);
  says(`if they order within ${GIFT_DAYS} days`);
  says(`or after the ${GIFT_DAYS} days if they don't`);
  says(`post it <b>within ${POSTED_WITHIN}</b> of your order`);
  says(`<h2>Returns: ${RETURN_DAYS} days</h2>`);
  says(`<b>within ${RETURN_DAYS} days</b> of delivery`);
  says(`post the tee back within ${RETURN_DAYS} days`);
  says('<b>You pay the postage back.</b>');
});

test('the terms show every detail of the seller the server keeps', () => {
  const shown = [...html.matchAll(/data-seller="(\w+)"/g)].map((m) => m[1]);
  assert.deepEqual(shown.sort(), Object.keys(SELLER).sort());
});
