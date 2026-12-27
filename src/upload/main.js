// The upload page (step 17b): the owner's page for the shop's designs, not
// linked from the game. Three rows (Upper, Center, Bottom) of three places.
// In a place: a graphic (a whole page, read by image.js), its design's
// name and artist; it can be moved, replaced or removed. A switch per row
// lets buyers leave it empty (decision 75). The preview stacks one graphic
// of each row on the tee. Publish saves it all to GitHub as one change
// (github.js); the site shows it a few minutes later.
import { SLOTS } from '../catalog.js';
import { NAMES, PER_ROW, placesOf, listOf, messageOf, squareFor, rectOf, clean } from './layout.js';
import { readPage, hashOf, PageError } from './image.js';
import { createRepo, GitHubError, KEY_URL, REPO } from './github.js';

const $ = (s, el = document) => el.querySelector(s);
const KEY = 'tm.upload.key';
const SITE = `https://${REPO.owner}.github.io/${REPO.name}/`;
const STACK = ['center', 'upper', 'bottom'];          // drawing order, as the game's
const TEE = { black: '#161616', cream: '#ece3cf', olive: '#4b5532' };

// The key: for this tab only (until it closes), or, if the owner ticks
// "Keep me signed in", in this browser until they sign out.
const store = {
  get() {
    for (const s of ['sessionStorage', 'localStorage']) {
      try { const v = window[s].getItem(KEY); if (v) return v; } catch { /* no storage */ }
    }
    return null;
  },
  set(v, keep) {
    this.drop();
    try { window[keep ? 'localStorage' : 'sessionStorage'].setItem(KEY, v); } catch { /* this visit only */ }
  },
  drop() {
    for (const s of ['sessionStorage', 'localStorage']) {
      try { window[s].removeItem(KEY); } catch { /* fine */ }
    }
  },
};

let repo = null, me = null;
let loaded = null;        // the list as it is on GitHub
let head = null;          // the commit it is from
let state = null;         // the places (layout.placesOf), as edited
const look = Object.fromEntries(SLOTS.map((s) => [s, null]));   // the place each row shows in the preview
let tee = 'black';
let busy = 0;             // graphics being read
let publishing = false;

// ---------- sign in ----------
$('.key-link').href = KEY_URL;
function show(which) {
  $('.sign-in').hidden = which !== 'sign-in';
  $('.loading').hidden = which !== 'loading';
  $('.editor').hidden = which !== 'editor';
  $('.who').hidden = which !== 'editor';
}
function keyMessage(text) { $('.key-msg').textContent = text; }

$('.key-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const key = $('#key').value.trim();
  if (!key) { keyMessage('Paste your key first.'); return; }
  signIn(key, { keep: $('.keep-key').checked });
});

// `keep`: a key just typed, and whether to keep it; none: the one kept already.
async function signIn(key, { keep = null } = {}) {
  show('loading');
  keyMessage('');
  try {
    const r = createRepo(key);
    me = await r.who();
    head = await r.head();
    loaded = await r.readList(head);
    state = placesOf(structuredClone(loaded));
    await Promise.all(graphics().map(async (g) => attach(g, await r.readFile(g.file, head))));
    repo = r;
    if (keep !== null) store.set(key, keep);
    $('#key').value = '';
    $('.who-name').textContent = `Signed in as ${me.login}`;
    for (const s of SLOTS) look[s] = state.rows[s].places.findIndex(Boolean);
    for (const s of SLOTS) if (look[s] < 0) look[s] = null;
    renderRows();
    show('editor');
  } catch (err) {
    if (!(err instanceof GitHubError)) console.error(err);
    if (err.status === 401) store.drop();
    show('sign-in');
    keyMessage(err.message);
  }
}

$('.sign-out').addEventListener('click', () => {
  if (changes() && !confirm('Sign out and lose the changes you haven\'t published?')) return;
  store.drop();
  for (const g of graphics()) URL.revokeObjectURL(g.url);
  repo = me = loaded = head = state = null;
  show('sign-in');
  keyMessage('Signed out. The key is forgotten on this device.');
});

// ---------- the places ----------
const graphics = () => (state ? SLOTS.flatMap((s) => state.rows[s].places.filter(Boolean)) : []);
const sameDesign = (a, b) => clean(a).toLowerCase() === clean(b).toLowerCase();

// A graphic's picture, for its place and the preview.
function attach(g, blob) {
  g.url = URL.createObjectURL(blob);
  g.img = new Image();
  g.img.decoding = 'async';
  g.img.src = g.url;
  return g.img.decode().catch(() => {}).then(() => draw());
}

function renderRows() {
  const host = $('.rows');
  host.replaceChildren(...SLOTS.map(rowView));
  update();
}

function rowView(s) {
  const row = state.rows[s];
  const el = document.createElement('section');
  el.className = 'row panel';
  el.dataset.slot = s;
  const top = document.createElement('header');
  const h = document.createElement('h2');
  h.textContent = NAMES[s];
  const count = document.createElement('span');
  count.className = 'count';
  const n = row.places.filter(Boolean).length;
  count.textContent = n ? `${n} of ${PER_ROW}` : 'not offered';
  const sw = document.createElement('label');
  sw.className = 'switch';
  const box = document.createElement('input');
  box.type = 'checkbox';
  box.checked = row.blank;
  box.addEventListener('change', () => { row.blank = box.checked; update(); });
  const say = document.createElement('span');
  say.textContent = 'Buyers may leave it empty';
  sw.append(box, say);
  top.append(h, count, sw);
  const places = document.createElement('div');
  places.className = 'places';
  row.places.forEach((g, i) => places.append(g ? placeView(s, i, g) : emptyView(s, i)));
  el.append(top, places);
  return el;
}

// A file input, wrapped in a label so it looks like a button.
function filePicker(text, cls, onFile) {
  const label = document.createElement('label');
  label.className = cls;
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'image/png,image/webp';
  input.addEventListener('change', () => { if (input.files[0]) onFile(input.files[0]); input.value = ''; });
  const span = document.createElement('span');
  span.textContent = text;
  label.append(span, input);
  return label;
}

// Dropping a file on a place does what its button does.
function dropTarget(el, onFile) {
  el.addEventListener('dragover', (e) => { e.preventDefault(); el.classList.add('over'); });
  el.addEventListener('dragleave', () => el.classList.remove('over'));
  el.addEventListener('drop', (e) => {
    e.preventDefault();
    el.classList.remove('over');
    const f = e.dataTransfer?.files?.[0];
    if (f) onFile(f);
  });
}

function emptyView(s, i) {
  const el = document.createElement('article');
  el.className = 'place empty';
  el.dataset.index = i;
  el.append(filePicker('＋ Add a graphic', 'add btn ghost', (f) => upload(s, i, f, el)));
  const why = document.createElement('p');
  why.className = 'why';
  el.append(why);
  dropTarget(el, (f) => upload(s, i, f, el));
  return el;
}

function placeView(s, i, g) {
  const el = document.createElement('article');
  el.className = 'place';
  el.dataset.index = i;
  const thumb = document.createElement('button');
  thumb.type = 'button';
  thumb.className = 'thumb';
  thumb.title = 'Show it in the preview';
  const img = document.createElement('img');
  img.src = g.url;
  img.alt = '';
  thumb.append(img);
  thumb.addEventListener('click', () => {
    look[s] = look[s] === i ? null : i;
    update();
  });

  const name = field('Design', 'design', g.name, 'Its design\'s name');
  name.input.setAttribute('list', 'design-names');
  name.input.addEventListener('input', () => { g.name = name.input.value; update(); });
  // A name another graphic has: take that design's artist, if this one has none.
  name.input.addEventListener('change', () => {
    const other = graphics().find((o) => o !== g && sameDesign(o.name, g.name) && clean(o.artist));
    if (other && !clean(g.artist)) { g.artist = other.artist; artist.input.value = g.artist; update(); }
  });
  const artist = field('Artist', 'artist', g.artist, '@handle, if known');
  // One artist a design: the design's other graphics follow.
  artist.input.addEventListener('input', () => {
    g.artist = artist.input.value;
    for (const o of graphics()) {
      if (o === g || !sameDesign(o.name, g.name)) continue;
      o.artist = g.artist;
      const other = document.querySelector(`.place[data-key="${o.key}"] .artist`);
      if (other) other.value = g.artist;
    }
    update();
  });

  const tools = document.createElement('div');
  tools.className = 'tools';
  const move = (dir, text, label) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn small';
    b.textContent = text;
    b.setAttribute('aria-label', label);
    if (i + dir < 0 || i + dir >= PER_ROW) b.dataset.edge = '1';   // no place that way
    b.addEventListener('click', () => {
      const places = state.rows[s].places;
      [places[i], places[i + dir]] = [places[i + dir], places[i]];
      if (look[s] === i) look[s] = i + dir;
      else if (look[s] === i + dir) look[s] = i;
      renderRows();
    });
    return b;
  };
  const remove = document.createElement('button');
  remove.type = 'button';
  remove.className = 'btn small hot';
  remove.textContent = 'Remove';
  remove.addEventListener('click', () => {
    state.rows[s].places[i] = null;
    if (g.bytes) URL.revokeObjectURL(g.url);
    if (look[s] === i) look[s] = state.rows[s].places.findIndex(Boolean);
    if (look[s] < 0) look[s] = null;
    renderRows();
  });
  tools.append(move(-1, '←', 'Move left'), move(1, '→', 'Move right'),
    filePicker('Replace', 'btn small', (f) => upload(s, i, f, el, g)), remove);

  const why = document.createElement('p');
  why.className = 'why';
  g.key ??= `g${Math.random().toString(36).slice(2, 9)}`;
  el.dataset.key = g.key;
  el.append(thumb, name.label, artist.label, tools, why);
  dropTarget(el, (f) => upload(s, i, f, el, g));
  return el;
}

function field(text, cls, value, placeholder) {
  const label = document.createElement('label');
  label.className = 'field';
  const span = document.createElement('span');
  span.textContent = text;
  const input = document.createElement('input');
  input.className = cls;
  input.value = value ?? '';
  input.placeholder = placeholder;
  input.spellcheck = false;
  label.append(span, input);
  return { label, input };
}

// A new graphic in place i of row s (replacing `old`, if given: it keeps
// that one's design).
async function upload(s, i, file, el, old = null) {
  if (publishing || busy) return;
  busy++;
  el.classList.add('busy');
  const why = $('.why', el);
  why.textContent = 'Reading the page, finding the art, saving it as a picture… (a few seconds)';
  update();
  try {
    const others = graphics().filter((o) => o !== old).map((o) => o.box);
    const r = await readPage(file, { page: state.page, boxes: others });
    const g = {
      id: old?.id ?? null, n: old?.n ?? null, name: old?.name ?? '', artist: old?.artist ?? '',
      file: `${s}-${await hashOf(r.bytes)}.webp`, box: r.box, bytes: r.bytes,
    };
    await attach(g, new Blob([r.bytes], { type: 'image/webp' }));
    busy--;
    if (!state) return;                         // signed out meanwhile
    if (old?.bytes) URL.revokeObjectURL(old.url);
    state.rows[s].places[i] = g;
    if (look[s] == null || look[s] === i) look[s] = i;
    renderRows();
    if (!old) $(`.row[data-slot="${s}"] .place[data-index="${i}"] .design`)?.focus();
  } catch (err) {
    busy--;
    if (!(err instanceof PageError)) console.error(err);
    el.classList.remove('busy');
    why.textContent = err instanceof PageError ? err.message : `This page couldn't be read (${err.message}).`;
    update();
  }
}

// ---------- after every change: problems, the preview, publishing ----------
function changes() {
  return !!state && listOf(state, loaded).changed;
}

function update() {
  if (!state) return;
  const r = listOf(state, loaded);
  // what's wrong, under each place
  for (const el of document.querySelectorAll('.place:not(.empty):not(.busy)')) $('.why', el).textContent = '';
  for (const p of r.problems) {
    if (p.slot == null) continue;
    const el = $(`.row[data-slot="${p.slot}"] .place[data-index="${p.index}"] .why`);
    if (el) el.textContent = p.why;
  }
  for (const s of SLOTS) {
    document.querySelectorAll(`.row[data-slot="${s}"] .thumb`).forEach((b) => {
      b.setAttribute('aria-pressed', String(Number(b.closest('.place').dataset.index) === look[s]));
    });
  }
  // design names to pick from, and the first look
  const names = [...new Map(graphics().map((g) => clean(g.name)).filter(Boolean).map((n) => [n.toLowerCase(), n])).values()];
  $('#design-names').replaceChildren(...names.map((n) => Object.assign(document.createElement('option'), { value: n })));
  const sel = $('.start');
  const want = state.start && names.find((n) => sameDesign(n, state.start));
  sel.replaceChildren(
    Object.assign(document.createElement('option'), { value: '', textContent: 'Chosen by the site' }),
    ...names.map((n) => Object.assign(document.createElement('option'), { value: n, textContent: n })),
  );
  sel.value = want || '';
  $('.page-size').textContent = `${state.page.width} × ${state.page.height} pixels`;

  // While a page is read or a publish runs, the places hold still.
  const blocked = busy > 0 || publishing;
  for (const el of document.querySelectorAll('.rows input:not([type="file"]), .start')) el.disabled = publishing;
  for (const el of document.querySelectorAll('.rows input[type="file"]')) el.disabled = blocked;
  for (const b of document.querySelectorAll('.rows .tools button')) b.disabled = blocked || b.dataset.edge === '1';

  const btn = $('.publish-btn');
  btn.disabled = publishing || busy > 0 || r.problems.length > 0 || !r.changed;
  if (!publishing) {
    const general = r.problems.find((p) => p.slot == null);
    if (busy) say('Wait for the graphics being read.');
    else if (general) say(general.why);
    else if (r.problems.length) say('Fix what the places say, then publish.');
    else if (r.changed) say('Changes not published yet.');
    else if (!$('.publish-msg').dataset.keep) say('Everything here is published.');
  }
  draw();
}

$('.start').addEventListener('change', (e) => { state.start = e.target.value || null; update(); });

function say(text, { links = [], kind = '', keep = false } = {}) {
  const el = $('.publish-msg');
  el.className = `publish-msg msg ${kind}`;
  el.replaceChildren(text);
  for (const [label, href] of links) {
    el.append(' ', Object.assign(document.createElement('a'), { href, textContent: label, target: '_blank', rel: 'noopener' }));
  }
  if (keep) el.dataset.keep = '1';
  else delete el.dataset.keep;
}

// The preview: one graphic of each row, stacked as on the print, on the tee.
function draw() {
  const cv = $('.preview canvas');
  const c = cv.getContext('2d');
  const S = cv.width;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.fillStyle = TEE[tee];
  c.fillRect(0, 0, S, S);
  if (!state) return;
  const { square } = squareFor(state);
  if (!square) return;
  c.translate(S / 2, S / 2);
  c.scale(S * 0.47, S * 0.47);                 // the print's unit box, with a border
  c.imageSmoothingQuality = 'high';
  for (const s of STACK) {
    const g = look[s] == null ? null : state.rows[s].places[look[s]];
    if (!g?.img?.naturalWidth) continue;
    const [x, y, w, h] = rectOf(g.box, square);
    c.drawImage(g.img, x, y, w, h);
  }
}
for (const b of document.querySelectorAll('[data-tee]')) {
  b.addEventListener('click', () => {
    tee = b.dataset.tee;
    for (const o of document.querySelectorAll('[data-tee]')) o.setAttribute('aria-pressed', String(o === b));
    draw();
  });
}

// ---------- publish ----------
$('.publish-btn').addEventListener('click', async () => {
  const r = listOf(state, loaded);
  if (publishing || busy || r.problems.length || !r.changed) return;
  publishing = true;
  say('Publishing…');
  update();
  try {
    const sha = await repo.publish({
      base: head, add: r.add, remove: r.remove, list: r.list,
      message: messageOf(r.list), author: { name: me.login, email: me.email },
    });
    // What's on GitHub now: the new graphics are files like the others.
    const pictures = new Map(graphics().map((g) => [g.file, g]));
    for (const f of r.remove) {
      const g = pictures.get(f);
      if (g) URL.revokeObjectURL(g.url);
    }
    head = sha;
    loaded = r.list;
    state = placesOf(structuredClone(loaded));
    for (const g of graphics()) {
      const had = pictures.get(g.file);
      if (had) Object.assign(g, { url: had.url, img: had.img });
    }
    publishing = false;
    renderRows();
    say('Published. The site shows it in a few minutes (a phone that had it open may take up to ten).', {
      links: [['Open the site', SITE], ['See the change on GitHub', `https://github.com/${REPO.owner}/${REPO.name}/commit/${sha}`]],
      kind: 'ok', keep: true,
    });
  } catch (err) {
    if (!(err instanceof GitHubError)) console.error(err);
    publishing = false;
    update();
    say(err.message, { kind: 'error', keep: true });
  }
});

// Leaving with changes not published: the browser asks first.
addEventListener('beforeunload', (e) => { if (changes()) e.preventDefault(); });

// ---------- start ----------
const saved = store.get();
if (saved) signIn(saved);
else show('sign-in');

// For checks in the browser console.
window.upload = { get state() { return state; }, get loaded() { return loaded; }, listOf: () => listOf(state, loaded) };
