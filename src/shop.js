// What a buyer picks besides the pieces, and where the real shop is
// (step 16). Pure, so the shop's server (server/) shares it.

// The tee's colours (decision 40). tee.js tints the model with them.
export const COLOURS = [
  { id: 'black', name: 'Black' },
  { id: 'cream', name: 'Cream' },
  { id: 'olive', name: 'Olive' },
];

// Sizes, one unisex fit (decision 79), measured on the blank, laid flat, in
// cm: width across the chest, length from the collar at the shoulder to the
// hem, sleeve from the shoulder seam.
export const SIZES = [
  { id: 'S', width: 57.5, length: 66, sleeve: 21 },
  { id: 'M', width: 61, length: 68.5, sleeve: 21 },
  { id: 'L', width: 64.5, length: 71, sleeve: 20.5 },
  { id: 'XL', width: 68, length: 73.5, sleeve: 20.5 },
];
export const inches = (cm) => (cm / 2.54).toFixed(1);

// The shop's server on Cloudflare (server/, README "The shop's server"):
// Stripe's payment page and the orders. Empty: no real checkout, the
// prototype's pretend order. A build can name another (VITE_SHOP_SERVER,
// for tests).
export const SHOP_SERVER = import.meta.env?.VITE_SHOP_SERVER || '';

// Open to everyone (step 16d, going live). Until then only a device that
// opened the site with ?shop=test pays, in Stripe's test mode; ?shop=off
// ends that.
export const SHOP_OPEN = false;

// What the terms promise (terms.html; decisions 81, 87 and 89): each tee is
// posted within this long of its order, and can be sent back within this
// many days of delivery, the buyer paying the postage back.
export const POSTED_WITHIN = '3 weeks';
export const RETURN_DAYS = 14;

// Where the game lives, for the server: a payment returns here.
export const SITE = 'https://johnytrip.github.io/teemasher3000/';
