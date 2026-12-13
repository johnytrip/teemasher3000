// The order review: after the last piece is locked in, the camera moves in on
// the print (see stage.focusOn) and this sheet slides up with the order.
//
// Leaving: the back button, a swipe down on the sheet, or the phone's own
// back gesture (the review is a history entry, #review). Ordering: hold the
// button until it fills, so a stray tap never orders.
import { quote, euro, PRICES, REGIONS } from './pricing.js';
import { PART_NAMES } from './graphics.js';

const HOLD_MS = 1200;
const CLOSE_DRAG = 70;          // px down that closes the sheet

export function createReview(el, { getOrder, store, onOpen, onClose, onOrdered, onAgain }) {
  const $ = (s) => el.querySelector(s);
  const sheet = $('.sheet'), lines = $('.lines'), note = $('.note');
  const totalEl = $('.total strong'), hold = $('.hold'), holdLabel = $('.hold-label');
  const orderView = $('.sheet-order'), doneView = $('.sheet-done');

  let region = store.get('tm.region') === 'world' ? 'world' : 'eu';
  let isOpen = false;
  let current = null;            // the last quote shown

  for (const b of el.querySelectorAll('[data-region]')) {
    const r = b.dataset.region;
    b.textContent = `${REGIONS[r].name} · +${euro(PRICES.shipping[r] * 100)}`;
    b.addEventListener('click', () => { region = r; store.set('tm.region', r); render(); });
  }

  function credits() { return Math.max(0, parseInt(store.get('tm.credits'), 10) || 0); }

  function render() {
    const order = getOrder();
    current = quote({ ...order, region, credits: credits() });
    lines.innerHTML = '';
    for (const l of current.lines) {
      const li = document.createElement('li');
      li.className = `line ${l.kind}${l.free ? ' free' : ''}`;
      const name = document.createElement('span');
      if (l.kind === 'part') {
        name.innerHTML = `<b></b> <small></small>`;
        name.querySelector('b').textContent = `${PART_NAMES[l.part]} · ${l.label}`;
        name.querySelector('small').textContent = `by ${l.artist}`;
      } else {
        name.textContent = l.label;
      }
      const price = document.createElement('span');
      price.className = 'price';
      price.textContent = euro(l.cents);
      li.append(name, price);
      lines.append(li);
    }
    for (const b of el.querySelectorAll('[data-region]')) {
      b.setAttribute('aria-pressed', String(b.dataset.region === region));
    }
    note.hidden = region !== 'world';
    totalEl.textContent = euro(current.total);
    holdLabel.textContent = `Hold to order · ${euro(current.total)}`;
    hold.disabled = !current.ok;
  }

  // ---- open / close, as a history entry so "back" works ----
  function open() {
    if (isOpen) return;
    isOpen = true;
    orderView.hidden = false;
    doneView.hidden = true;
    render();
    el.hidden = false;
    sheet.style.translate = '';
    history.pushState({ review: true }, '', '#review');
    requestAnimationFrame(() => {
      el.classList.add('on');
      document.body.classList.add('reviewing');
      onOpen?.(sheet.getBoundingClientRect().height / innerHeight);
    });
  }
  function hide() {
    if (!isOpen) return;
    isOpen = false;
    cancelHold();
    el.classList.remove('on');
    document.body.classList.remove('reviewing');
    setTimeout(() => { if (!isOpen) el.hidden = true; }, 400);
    onClose?.();
  }
  function close() {
    if (history.state?.review) history.back();   // popstate does the rest
    else hide();
  }
  addEventListener('popstate', () => { if (!history.state?.review) hide(); });
  // A reload on #review starts in the lobby.
  if (location.hash === '#review') history.replaceState(null, '', location.pathname + location.search);

  $('.review-back').addEventListener('click', close);
  $('.again').addEventListener('click', () => { close(); onAgain?.(); });

  // ---- swipe the sheet down to close ----
  let drag = null;
  sheet.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) return;
    drag = { id: e.pointerId, y: e.clientY, dy: 0 };
    sheet.setPointerCapture?.(e.pointerId);
    sheet.classList.add('dragging');
  });
  sheet.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    drag.dy = Math.max(0, e.clientY - drag.y);
    sheet.style.translate = `0 ${drag.dy}px`;
  });
  const endDrag = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const far = drag.dy > CLOSE_DRAG;
    drag = null;
    sheet.classList.remove('dragging');
    sheet.style.translate = '';
    if (far) close();
  };
  sheet.addEventListener('pointerup', endDrag);
  sheet.addEventListener('pointercancel', endDrag);

  // ---- hold to order ----
  let holdTimer = 0;
  function startHold() {
    if (hold.disabled || holdTimer) return;
    hold.classList.add('holding');
    try { navigator.vibrate?.(6); } catch { /* fine */ }
    holdTimer = setTimeout(() => { holdTimer = 0; hold.classList.remove('holding'); place(); }, HOLD_MS);
  }
  function cancelHold() {
    clearTimeout(holdTimer);
    holdTimer = 0;
    hold.classList.remove('holding');
  }
  hold.addEventListener('pointerdown', (e) => { hold.setPointerCapture?.(e.pointerId); startHold(); });
  hold.addEventListener('pointerup', cancelHold);
  hold.addEventListener('pointercancel', cancelHold);
  hold.addEventListener('contextmenu', (e) => e.preventDefault());   // long-press menu
  hold.addEventListener('keydown', (e) => {
    if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); startHold(); }
  });
  hold.addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') cancelHold(); });

  function place() {
    const q = current;
    const left = credits() - q.creditsUsed + q.creditsEarned;
    store.set('tm.credits', String(left));
    const n = q.creditsEarned;
    $('.earned').textContent =
      `You earned ${n === 1 ? 'a credit' : `${n} credits`}${q.fullSet ? ' (one for the full set)' : ''}. ` +
      `${left === 1 ? 'One piece' : `Up to ${Math.min(left, 2)} pieces`} of your next tee ${left === 1 ? 'is' : 'are'} on us.`;
    orderView.hidden = true;
    doneView.hidden = false;
    // The finger is still down, and "Design another" may now sit under it:
    // arm the button only once the hold has been let go.
    const again = $('.again');
    again.disabled = true;
    const arm = () => {
      removeEventListener('pointerup', arm);
      removeEventListener('keyup', arm);
      setTimeout(() => { again.disabled = false; }, 350);
    };
    addEventListener('pointerup', arm);
    addEventListener('keyup', arm);
    onOrdered?.(q);
    onOpen?.(sheet.getBoundingClientRect().height / innerHeight);
  }

  return {
    open, close,
    refresh() { if (isOpen && !orderView.hidden) render(); },
    get isOpen() { return isOpen; },
    get quote() { return current; },
  };
}
