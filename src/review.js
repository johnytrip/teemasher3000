// The order review: after the last piece is locked in, the camera moves in on
// the print (see stage.focusOn) and this sheet slides up with the order.
//
// The sheet starts small (a summary and the hold button) so the design gets
// the screen; swipe it up or tap the summary for every line of the order.
//
// Leaving: the back button, a swipe down on the sheet, or the phone's own
// back gesture (the review is a history entry, #review). Ordering: hold the
// button until it fills, so a stray tap never orders.
//
// After the order, each credit earned is a ticket: swipe it up to keep it,
// or right to gift it to a friend as a link with a code (see gift.js).
import { quote, euro, PRICES, REGIONS } from './pricing.js';
import { PART_NAMES } from './graphics.js';
import { makeCode, giftLink, redeem, REDEEM_MESSAGES, markSent, markUsed } from './gift.js';

const HOLD_MS = 1200;
const CLOSE_DRAG = 70;          // px down that closes the sheet
const TICKET_FLING = 60;        // px a ticket must travel to be kept or gifted

export function createReview(el, { getOrder, store, onOpen, onClose, onOrdered, onAgain, onTicket, onSide, onBack, onHold }) {
  const $ = (s) => el.querySelector(s);
  const sheet = $('.sheet'), lines = $('.lines'), note = $('.note');
  const worldNote = note.textContent;
  const totalEl = $('.total strong'), hold = $('.hold'), holdLabel = $('.hold-label');
  const orderView = $('.sheet-order'), doneView = $('.sheet-done');
  const back = $('.review-back');
  const summary = $('.summary'), details = $('.details');
  const sideBtn = $('.review-side'), backBtn = $('.back-toggle');
  let expanded = false;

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
    current = quote({ ...order, region, credits: credits(), gift: !!store.get('tm.gift') });
    lines.innerHTML = '';
    for (const l of current.lines) {
      const li = document.createElement('li');
      li.className = `line ${l.kind}${l.free ? ' free' : ''}`;
      const name = document.createElement('span');
      if (l.kind === 'part') {
        name.innerHTML = `<b></b> <small></small>`;
        const where = current.hasBack ? `${l.side === 'back' ? 'Back' : 'Front'} ${PART_NAMES[l.part].toLowerCase()}` : PART_NAMES[l.part];
        name.querySelector('b').textContent = `${where} · ${l.label}`;
        name.querySelector('small').textContent = l.artist ? `by ${l.artist}` : '';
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
    // What stops the order, if anything; else, outside the EU, the one-tee rule.
    note.textContent = current.problems[0] ?? worldNote;
    note.hidden = !current.problems.length && region !== 'world';
    totalEl.textContent = euro(current.total);
    holdLabel.innerHTML = `Hold to order<span class="sep"> · </span><span class="sum"></span>`;
    holdLabel.querySelector('.sum').textContent = euro(current.total);
    hold.disabled = !current.ok;
    $('.code-entry').hidden = !!store.get('tm.gift');
    const pieces = current.lines.filter((l) => l.kind === 'part').length;
    $('.summary-sub').textContent = current.hasBack
      ? `${order.colour} · front + back · ${pieces} pieces · ${REGIONS[region].name}`
      : `${order.colour} · ${pieces === 1 ? '1 piece' : `${pieces} pieces`} · ${REGIONS[region].name} shipping`;
    // Front and back: a button turns the character round.
    sideBtn.hidden = !current.hasBack;
    sideBtn.textContent = order.viewing === 'back' ? 'Front' : 'Back';      // the turn mark comes from CSS
    sideBtn.setAttribute('aria-label', order.viewing === 'back' ? 'Show the front' : 'Show the back');
    backBtn.textContent = current.hasBack ? 'Remove the back' : `Add a back · +${euro(order.backPrice * 100)}`;
    backBtn.classList.toggle('remove', current.hasBack);
    return band();                  // the sheet's height is known only now
  }

  // The screen band the print fills on the shirt: below the back button,
  // above the sheet. The stage frames the 3D print into it.
  function band() {
    const H = innerHeight;
    const sheetH = sheet.getBoundingClientRect().height;
    const top = Math.max(0.09, (back.getBoundingClientRect().bottom + 10) / H);
    const bottom = Math.max(top + 0.25, (H - sheetH - 22) / H);
    return { top, bottom };
  }

  // Small sheet ↔ the whole order. The camera follows the space.
  function expand(on) {
    if (on === expanded) return;
    expanded = on;
    details.hidden = !on;
    sheet.classList.toggle('expanded', on);
    summary.setAttribute('aria-expanded', String(on));
    $('.summary-more').textContent = on ? 'Less' : 'Details';
    const b = render();
    onOpen?.(b);
  }
  summary.addEventListener('click', () => expand(!expanded));

  // ---- open / close, as a history entry so "back" works ----
  function open() {
    if (isOpen) return;
    isOpen = true;
    orderView.hidden = false;
    doneView.hidden = true;
    el.hidden = false;
    sheet.style.translate = '';
    expanded = false;
    details.hidden = true;
    sheet.classList.remove('expanded');
    summary.setAttribute('aria-expanded', 'false');
    $('.summary-more').textContent = 'Details';
    const b = render();
    history.pushState({ review: true }, '', '#review');
    requestAnimationFrame(() => {
      el.classList.add('on');
      document.body.classList.add('reviewing');
      onOpen?.(b);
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
  sideBtn.addEventListener('click', () => onSide?.());
  backBtn.addEventListener('click', () => onBack?.(current.hasBack ? 'remove' : 'add'));
  $('.again').addEventListener('click', () => { close(); onAgain?.(); });

  // ---- swipe the sheet: up for the details, down for less, then close ----
  let drag = null;
  function startDrag(id, y) {
    drag = { id, y, dy: 0 };
    try { sheet.setPointerCapture(id); } catch {}
    sheet.classList.add('dragging');
  }
  sheet.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button, input, form, .gift-card')) return;
    startDrag(e.pointerId, e.clientY);
  });
  sheet.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    drag.dy = e.clientY - drag.y;
    sheet.style.translate = `0 ${drag.dy > 0 ? drag.dy : drag.dy / 4}px`;   // stiff upwards
  });
  const endDrag = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dy = drag.dy;
    drag = null;
    sheet.classList.remove('dragging');
    sheet.style.translate = '';
    if (dy < -30 && !orderView.hidden) expand(true);
    else if (dy > CLOSE_DRAG) {
      if (expanded) expand(false);
      else close();
    }
  };
  sheet.addEventListener('pointerup', endDrag);
  sheet.addEventListener('pointercancel', endDrag);

  // ---- hold to order ----
  // onHold(ms) is told when a hold starts and returns what to call if it
  // stops short (the sound's whirr).
  let holdTimer = 0, holdStop = null;
  function startHold() {
    if (hold.disabled || holdTimer) return;
    hold.classList.add('holding');
    try { navigator.vibrate?.(6); } catch { /* fine */ }
    holdStop = onHold?.(HOLD_MS) || null;
    holdTimer = setTimeout(() => { holdTimer = 0; holdStop = null; hold.classList.remove('holding'); place(); }, HOLD_MS);
  }
  function cancelHold() {
    if (holdTimer) holdStop?.();
    clearTimeout(holdTimer);
    holdTimer = 0;
    holdStop = null;
    hold.classList.remove('holding');
  }
  // A finger that moves on the button is swiping the sheet, not holding:
  // the hold stops and the sheet takes the finger over.
  let press = null;
  hold.addEventListener('pointerdown', (e) => {
    press = { id: e.pointerId, x: e.clientX, y: e.clientY };
    try { hold.setPointerCapture(e.pointerId); } catch {}
    startHold();
  });
  hold.addEventListener('pointermove', (e) => {
    if (!press || e.pointerId !== press.id) return;
    if (Math.hypot(e.clientX - press.x, e.clientY - press.y) < 10) return;
    cancelHold();
    const y = press.y;
    press = null;
    hold.releasePointerCapture?.(e.pointerId);
    startDrag(e.pointerId, y);
  });
  hold.addEventListener('pointerup', () => { press = null; cancelHold(); });
  hold.addEventListener('pointercancel', cancelHold);
  hold.addEventListener('contextmenu', (e) => e.preventDefault());   // long-press menu
  hold.addEventListener('keydown', (e) => {
    if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); startHold(); }
  });
  hold.addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') cancelHold(); });

  // ---- a gift code, typed ----
  const codeForm = $('.code-form'), codeMsg = $('.code-msg');
  $('.code-toggle').addEventListener('click', () => {
    codeForm.hidden = !codeForm.hidden;
    codeMsg.textContent = '';
    if (!codeForm.hidden) codeForm.code.focus();
    onOpen?.(render());
  });
  codeForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const why = redeem(codeForm.code.value, store);
    codeMsg.textContent = REDEEM_MESSAGES[why];
    codeMsg.classList.toggle('ok', why === 'ok');
    if (why === 'ok') { codeForm.hidden = true; codeForm.code.value = ''; codeForm.code.blur(); }
    onOpen?.(render());
  });

  // ---- after the order: tickets to keep or gift ----
  const ticketsEl = $('.tickets'), giftsEl = $('.gifts'), wallet = $('.wallet');
  let queue = [];               // credits earned and not yet kept or gifted

  function place() {
    const q = current;
    // Earned credits count as kept unless gifted, so leaving early loses nothing.
    store.set('tm.credits', String(credits() - q.creditsUsed + q.creditsEarned));
    store.set('tm.orders', String((parseInt(store.get('tm.orders'), 10) || 0) + 1));
    if (q.giftUsed) { markUsed(store, store.get('tm.gift')); store.set('tm.gift', ''); }
    $('.friend-note').hidden = !q.giftUsed;

    queue = [];
    for (let i = 0; i < q.creditsEarned; i++) queue.push(i === 1 && q.fullSet ? 'Full set bonus' : 'Earned with this order');
    giftsEl.innerHTML = '';
    orderView.hidden = true;
    doneView.hidden = false;
    showTicket();
    // The finger is still down, and a button or the ticket may now sit
    // under it: arm the done view only once the hold has been let go.
    doneView.classList.add('arming');
    for (const b of doneView.querySelectorAll('button')) b.disabled = true;
    const arm = () => {
      removeEventListener('pointerup', arm);
      removeEventListener('keyup', arm);
      setTimeout(() => {
        doneView.classList.remove('arming');
        for (const b of doneView.querySelectorAll('button')) b.disabled = false;
      }, 350);
    };
    addEventListener('pointerup', arm);
    addEventListener('keyup', arm);
    onOrdered?.(q);
    onOpen?.(band());
  }

  function showTicket() {
    ticketsEl.innerHTML = '';
    const left = queue.length;
    for (const sel of ['.ticket-hint', '.ticket-actions']) $(sel).hidden = !left;
    wallet.hidden = !!left;
    if (left) {
      const t = document.createElement('div');
      t.className = 'ticket';
      t.innerHTML = '<span class="ticket-kicker"></span><span class="ticket-big">Free piece</span><span class="ticket-value"></span>';
      t.querySelector('.ticket-kicker').textContent = left > 1 ? `${queue[0]} · 1 of ${left}` : queue[0];
      t.querySelector('.ticket-value').textContent = euro(PRICES.part * 100);
      t.setAttribute('aria-label', `A free piece, worth ${euro(PRICES.part * 100)}. ${queue[0]}.`);
      if (left > 1) t.classList.add('stacked');
      ticketsEl.append(t);
      dragTicket(t);
    } else {
      const n = credits();
      wallet.textContent = n === 0
        ? 'No credits kept for now.'
        : `You have ${n === 1 ? '1 credit' : `${n} credits`}: ${n === 1 ? 'a piece' : 'up to 2 pieces'} of your next tee ${n === 1 ? 'is' : 'are'} free.`;
    }
    if (isOpen) onOpen?.(band());
  }

  function resolve(kind) {
    const t = ticketsEl.querySelector('.ticket');
    if (!t || !queue.length || doneView.classList.contains('arming')) return;
    // From wherever the finger let go: up and away, or off to the right.
    t.classList.add('fly');
    t.style.translate = kind === 'keep' ? '0 -170%' : '130% -10%';
    t.style.rotate = kind === 'keep' ? '0deg' : '8deg';
    queue.shift();
    if (kind === 'gift') {
      store.set('tm.credits', String(Math.max(0, credits() - 1)));
      const code = makeCode();
      markSent(store, code);
      addGift(code);
    }
    onTicket?.(kind);
    setTimeout(showTicket, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 260);
  }
  $('.keep').addEventListener('click', () => resolve('keep'));
  $('.give').addEventListener('click', () => resolve('gift'));

  // The ticket follows the finger; far enough up keeps it, right gifts it.
  function dragTicket(t) {
    let d = null;
    t.addEventListener('pointerdown', (e) => {
      if (doneView.classList.contains('arming')) return;
      d = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
      try { t.setPointerCapture(e.pointerId); } catch {}
      t.classList.add('dragging');
      e.stopPropagation();          // not a sheet drag
    });
    t.addEventListener('pointermove', (e) => {
      if (!d || e.pointerId !== d.id) return;
      d.dx = e.clientX - d.x; d.dy = e.clientY - d.y;
      const x = Math.max(-20, d.dx), y = Math.min(20, d.dy);
      t.style.translate = `${x}px ${y}px`;
      t.style.rotate = `${x / 30}deg`;
    });
    const end = (e) => {
      if (!d || e.pointerId !== d.id) return;
      const { dx, dy } = d;
      d = null;
      t.classList.remove('dragging');
      if (-dy > TICKET_FLING && -dy > Math.abs(dx)) resolve('keep');
      else if (dx > TICKET_FLING && dx > Math.abs(dy)) resolve('gift');
      else t.style.translate = t.style.rotate = '';     // springs back
    };
    t.addEventListener('pointerup', end);
    t.addEventListener('pointercancel', end);
  }

  function addGift(code) {
    const url = giftLink(code, location.href);
    const li = document.createElement('li');
    li.className = 'gift-card';
    li.innerHTML = `<p class="gift-say">Send this to a friend: their first order gets a free piece, and your credit comes back when they buy.</p>
      <p class="gift-code"></p><p class="gift-url"></p>
      <div class="gift-buttons"><button class="share" type="button">Share link</button><button class="copy" type="button">Copy link</button></div>`;
    li.querySelector('.gift-code').textContent = code;
    li.querySelector('.gift-url').textContent = url;
    const copyBtn = li.querySelector('.copy');
    const copy = async () => {
      try {
        await navigator.clipboard.writeText(url);
        copyBtn.textContent = 'Copied';
      } catch {
        // No clipboard here: select the link so it can be copied by hand.
        const r = document.createRange();
        r.selectNodeContents(li.querySelector('.gift-url'));
        getSelection().removeAllRanges();
        getSelection().addRange(r);
        copyBtn.textContent = 'Selected: copy it';
      }
    };
    copyBtn.addEventListener('click', copy);
    const shareBtn = li.querySelector('.share');
    if (!navigator.share) shareBtn.hidden = true;
    shareBtn.addEventListener('click', async () => {
      try {
        await navigator.share({ title: 'A free piece for your tee', text: `A free piece for your first tee. Code: ${code}`, url });
      } catch { /* cancelled */ }
    });
    giftsEl.append(li);
  }

  return {
    open, close,
    refresh() { if (isOpen && !orderView.hidden) render(); },
    // The order changed in a way that moves the camera (a side, the back).
    reframe() { if (isOpen) onOpen?.(orderView.hidden ? band() : render()); },
    get isOpen() { return isOpen; },
  };
}
