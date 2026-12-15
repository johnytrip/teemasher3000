// The shop's terms page (terms.html, step 16d). The words are in the page;
// the seller's details come from the shop's server, where the owner keeps
// them in its settings (decision 88), so they stay out of the repository.
// The prices and times in the page follow the game's own (test/terms.test.mjs).
import { SHOP_SERVER } from './shop.js';

const fields = [...document.querySelectorAll('[data-seller]')];
const msg = document.querySelector('.seller-msg');

const link = (href, text) => Object.assign(document.createElement('a'), { href, textContent: text });

// The details the server has; the others say they aren't there yet.
function show(seller) {
  for (const el of fields) {
    const k = el.dataset.seller;
    const v = typeof seller?.[k] === 'string' ? seller[k].trim() : '';
    el.replaceChildren();
    el.classList.toggle('unset', !v);
    if (!v) el.textContent = k === 'note' ? '' : 'not given yet';
    else if (k === 'email') el.append(link(`mailto:${v}`, v));
    else if (k === 'phone') el.append(link(`tel:${v.replace(/[^\d+]/g, '')}`, v));
    else el.textContent = v;
  }
}

async function load() {
  if (!SHOP_SERVER) return show({});
  try {
    // As text: a "simple" request, as the game sends its orders.
    const r = await fetch(SHOP_SERVER, { method: 'POST', body: JSON.stringify({ do: 'seller' }) });
    const out = await r.json();
    if (!out || typeof out.seller !== 'object') throw new Error('no details');
    show(out.seller);
  } catch {
    show({});
    msg.textContent = 'The seller\'s details couldn\'t be loaded just now. Reload the page to try again.';
    msg.hidden = false;
  }
}

load();
