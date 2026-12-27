// The upload page (step 17b), against a pretend GitHub: sign in, today's
// list and pictures, new pages read and encoded in the browser, problems,
// and a publish as one commit. Nothing reaches the real GitHub: every call
// to api.github.com is answered here, and any other outside request is
// refused. The key typed in is a made-up test value.
// Run (with `npx vite preview --port 4173` serving the build):
//   node e2e/upload.js [http://localhost:4173/] [chromium|webkit]
const { chromium, webkit } = require('playwright');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const BASE = process.argv[2] || 'http://localhost:4173/';
const ENGINE = process.argv[3] === 'webkit' ? webkit : chromium;
const ROOT = path.join(__dirname, '..');
const DESIGNS = path.join(ROOT, 'public/designs');
const PAGES = path.join(ROOT, 'assets-src/designs');
const TODAY = fs.readFileSync(path.join(DESIGNS, 'designs.json'), 'utf8');
const REPO = '/repos/johnytrip/teemasher3000';
const KEY = 'test-key-not-real';

let fails = 0;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function check(label, got, want) {
  const ok = typeof want === 'function' ? want(got) : same(got, want);
  if (!ok) fails++;
  console.log(ok ? 'ok  ' : 'FAIL', label, ok ? '' : `got ${JSON.stringify(got)?.slice(0, 400)}${typeof want === 'function' ? '' : `, want ${JSON.stringify(want)}`}`);
}

// A pretend GitHub. moved: how the branch moves on before the first save
// lands ('same': another change, the list untouched; 'changed': the list
// changed). badKey: GitHub refuses the key.
function fakeGitHub({ moved = null, badKey = false } = {}) {
  const calls = [];
  const odd = [];
  let head = 'c0';
  let n = 0;
  const lists = { c0: TODAY };
  const trees = {};
  let refused = false;
  const cors = {
    'access-control-allow-origin': '*',
    'access-control-allow-headers': 'Authorization, Accept, Content-Type, X-GitHub-Api-Version',
    'access-control-allow-methods': 'GET, POST, PATCH, PUT, DELETE',
  };
  const json = (route, body, status = 200) => route.fulfill({ status, headers: { ...cors, 'content-type': 'application/json' }, body: JSON.stringify(body) });
  async function handle(route) {
    const req = route.request();
    const url = new URL(req.url());
    const m = req.method();
    const raw = (req.headers().accept || '').includes('raw');
    const p = url.pathname;
    if (m === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    const auth = req.headers().authorization;
    calls.push({ m, p, auth, body: req.postData() ? JSON.parse(req.postData()) : null });
    if (auth !== `Bearer ${KEY}`) odd.push(`${m} ${p} without the key`);
    if (badKey) return json(route, { message: 'Bad credentials' }, 401);
    if (m === 'GET' && p === '/user') return json(route, { login: 'test-owner', id: 4242 });
    if (m === 'GET' && p === `${REPO}/git/ref/heads/main`) return json(route, { object: { sha: head } });
    const file = p.match(new RegExp(`^${REPO}/contents/public/designs/(.+)$`));
    if (m === 'GET' && file) {
      const ref = url.searchParams.get('ref');
      if (file[1] === 'designs.json') {
        if (!(ref in lists)) return json(route, { message: 'No commit found' }, 404);
        if (raw) return route.fulfill({ status: 200, headers: { ...cors, 'content-type': 'application/octet-stream' }, body: lists[ref] });
        return json(route, { sha: `L-${crypto.createHash('sha1').update(lists[ref]).digest('hex').slice(0, 8)}` });
      }
      const f = path.join(DESIGNS, path.basename(file[1]));
      if (!raw || !fs.existsSync(f)) return json(route, { message: 'Not Found' }, 404);
      return route.fulfill({ status: 200, headers: { ...cors, 'content-type': 'application/octet-stream' }, body: fs.readFileSync(f) });
    }
    if (m === 'POST' && p === `${REPO}/git/blobs`) return json(route, { sha: `b${++n}` }, 201);
    const commit = p.match(new RegExp(`^${REPO}/git/commits/([\\w-]+)$`));
    if (m === 'GET' && commit) return json(route, { sha: commit[1], tree: { sha: `t-${commit[1]}` } });
    if (m === 'POST' && p === `${REPO}/git/trees`) {
      const sha = `t${++n}`;
      trees[sha] = calls.at(-1).body;
      return json(route, { sha }, 201);
    }
    if (m === 'POST' && p === `${REPO}/git/commits`) {
      const sha = `c${++n}`;
      trees[sha] = trees[calls.at(-1).body.tree];
      return json(route, { sha }, 201);
    }
    if (m === 'PATCH' && p === `${REPO}/git/refs/heads/main`) {
      const want = calls.at(-1).body.sha;
      if (moved && !refused) {
        refused = true;
        head = 'c-moved';
        lists[head] = moved === 'same' ? TODAY : TODAY.replace('Play Stupid', 'Play Smart');
        return json(route, { message: 'Update is not a fast forward' }, 422);
      }
      const put = trees[want].tree.find((e) => e.path.endsWith('/designs.json'));
      lists[want] = put.content;
      head = want;
      return json(route, { ref: 'refs/heads/main', object: { sha: want } });
    }
    odd.push(`${m} ${p}`);
    return json(route, { message: 'Not Found' }, 404);
  }
  return { calls, odd, handle, head: () => head };
}

async function open(browser, gh, { key = null } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  if (key) await ctx.addInitScript((k) => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('tm.upload.key', k); sessionStorage.setItem('seeded', '1'); } }, key);
  const p = await ctx.newPage();
  const errs = [];
  const outside = [];
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error' && !/status of 4\d\d|GitHub|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  await ctx.route('https://api.github.com/**', gh.handle);
  await ctx.route((u) => !u.href.startsWith(BASE) && !u.href.startsWith('https://api.github.com/') && !u.href.startsWith('blob:') && !u.href.startsWith('data:'),
    (r) => { outside.push(r.request().url()); return r.abort(); });
  await p.goto(`${BASE}upload.html`);
  return { ctx, p, errs, outside };
}

const view = (p) => p.evaluate(() => ({
  signIn: !document.querySelector('.sign-in').hidden,
  editor: !document.querySelector('.editor').hidden,
  who: document.querySelector('.who-name').textContent,
  rows: [...document.querySelectorAll('.row')].map((r) => [...r.querySelectorAll('.place')].map((pl) => (pl.classList.contains('empty') ? null : pl.querySelector('.design').value))),
  counts: [...document.querySelectorAll('.row .count')].map((c) => c.textContent),
  publish: !document.querySelector('.publish-btn').disabled,
  says: document.querySelector('.publish-msg').textContent,
}));
const place = (s, i) => `.row[data-slot="${s}"] .place[data-index="${i}"]`;
const editorShown = (p) => p.waitForFunction(() => !document.querySelector('.editor').hidden, null, { timeout: 30000 });
const settled = (p) => p.waitForFunction(() => !document.querySelector('.place.busy'), null, { timeout: 120000 });

// A picture made in the page (a PNG), as a file to upload.
async function png(p, w, h, draw) {
  // (As text: the page's policy doesn't let it make functions from text itself.)
  const url = await p.evaluate(`(() => {
    const cv = document.createElement('canvas');
    cv.width = ${w}; cv.height = ${h};
    ((c) => { ${draw} })(cv.getContext('2d'));
    return cv.toDataURL('image/png');
  })()`);
  return { name: 'page.png', mimeType: 'image/png', buffer: Buffer.from(url.split(',')[1], 'base64') };
}
async function addTo(p, s, i, file) {
  await p.setInputFiles(`${place(s, i)} input[type="file"]`, file);
  await p.waitForFunction((sel) => {
    const el = document.querySelector(sel);
    return el && !el.classList.contains('busy') && (!el.classList.contains('empty') || el.querySelector('.why').textContent);
  }, place(s, i), { timeout: 120000 });
  return p.evaluate((sel) => document.querySelector(`${sel} .why`)?.textContent ?? '', place(s, i));
}

// How alike two WebP pictures look (mean difference of all four channels,
// 0 to 255), drawn at the same size.
const alike = (p, a, b) => p.evaluate(async ([a, b]) => {
  const bm = await Promise.all([a, b].map(async (x) => createImageBitmap(new Blob([Uint8Array.from(atob(x), (c) => c.charCodeAt(0))], { type: 'image/webp' }))));
  const w = bm[0].width, h = bm[0].height;
  const px = bm.map((m) => {
    const c = new OffscreenCanvas(w, h).getContext('2d');
    c.drawImage(m, 0, 0, w, h);
    return c.getImageData(0, 0, w, h).data;
  });
  let d = 0;
  for (let i = 0; i < px[0].length; i++) d += Math.abs(px[0][i] - px[1][i]);
  return { size: [bm[0].width, bm[0].height, bm[1].width, bm[1].height], diff: d / px[0].length };
}, [a, b]);

(async () => {
  const browser = await ENGINE.launch();
  const T0 = Date.now();

  console.log('-- signing in: a key GitHub refuses');
  {
    const gh = fakeGitHub({ badKey: true });
    const { ctx, p, errs, outside } = await open(browser, gh);
    check('the sign-in steps show', (await view(p)).signIn, true);
    const href = await p.getAttribute('.key-link', 'href');
    check('the key link opens GitHub\'s filled-in form', href, (h) => h.startsWith('https://github.com/settings/personal-access-tokens/new?') && h.includes('contents=write') && h.includes('expires_in=366'));
    await p.click('.key-form button');
    check('no key: asks for one', await p.textContent('.key-msg'), 'Paste your key first.');
    await p.fill('#key', KEY);
    await p.click('.key-form button');
    await p.waitForFunction(() => document.querySelector('.key-msg').textContent, null, { timeout: 20000 });
    check('a refused key: says so', await p.textContent('.key-msg'), (t) => t.includes('doesn\'t accept this key'));
    check('…and keeps nothing', await p.evaluate(() => localStorage.getItem('tm.upload.key')), null);
    check('no errors, nothing else outside', [errs, outside], [[], []]);
    await ctx.close();
  }

  console.log('-- signing in, today\'s list');
  const gh = fakeGitHub();
  const { ctx, p, errs, outside } = await open(browser, gh);
  await p.fill('#key', KEY);
  await p.click('.key-form button');
  await editorShown(p);
  await p.waitForFunction(() => [...document.querySelectorAll('.thumb img')].every((i) => i.complete && i.naturalWidth), null, { timeout: 30000 });
  let v = await view(p);
  check('signed in', v.who, 'Signed in as test-owner');
  check('three rows of three', v.rows, ['upper', 'center', 'bottom'].map(() => ['Fuck Around', "Keep Trashin'", 'Play Stupid']));
  check('nothing to publish', [v.publish, v.says], [false, 'Everything here is published.']);
  const kept = (pg) => pg.evaluate(() => [sessionStorage.getItem('tm.upload.key'), localStorage.getItem('tm.upload.key')]);
  check('the key is kept for this tab only', await kept(p), [KEY, null]);
  {
    const p2 = await ctx.newPage();
    await p2.goto(`${BASE}upload.html`);
    check('…another tab asks for it', (await view(p2)).signIn, true);
    await p2.fill('#key', KEY);
    await p2.check('.keep-key');
    await p2.click('.key-form button');
    await editorShown(p2);
    check('"Keep me signed in": kept in this browser', await kept(p2), [null, KEY]);
    await p2.click('.sign-out');
    check('…until signing out', await kept(p2), [null, null]);
    await p2.close();
  }
  check('the first look', await p.$eval('.start', (s) => s.value), "Keep Trashin'");
  const inked = () => p.evaluate(() => {
    const c = document.querySelector('.preview canvas');
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - 0x16) + Math.abs(d[i + 1] - 0x16) + Math.abs(d[i + 2] - 0x16) > 60) n++;
    return n / (d.length / 4);
  });
  const ink0 = await inked();
  check('the preview shows the art', ink0, (x) => x > 0.03);
  await p.click(`${place('upper', 0)} .thumb`);
  check('a row left out of the preview shows less', await inked(), (x) => x < ink0);
  await p.click(`${place('upper', 0)} .thumb`);

  console.log('-- on a phone');
  {
    const ph = await browser.newContext({ viewport: { width: 375, height: 667 }, deviceScaleFactor: 2, isMobile: ENGINE === chromium, hasTouch: true });
    await ph.addInitScript((k) => localStorage.setItem('tm.upload.key', k), KEY);
    await ph.route('https://api.github.com/**', gh.handle);
    const pp = await ph.newPage();
    await pp.goto(`${BASE}upload.html`);
    await editorShown(pp);
    check('nothing wider than the screen', await pp.evaluate(() => [document.documentElement.scrollWidth, innerWidth]), ([w, iw]) => w <= iw);
    await ph.close();
  }

  console.log('-- a fresh visit signs in by itself');
  await p.reload();
  await editorShown(p);
  check('no key typed this time', (await view(p)).rows[0].length, 3);

  console.log('-- remove, then the same page uploaded again');
  await p.click(`${place('upper', 2)} .btn.hot`);
  v = await view(p);
  check('the place is empty', v.rows[0], ['Fuck Around', "Keep Trashin'", null]);
  check('publish waits', [v.publish, v.says], [true, 'Changes not published yet.']);
  const before = await p.evaluate(() => window.upload.loaded.slots.upper.pieces[2].rect);
  const t = Date.now();
  check('upper_graphic3.png is read', await addTo(p, 'upper', 2, path.join(PAGES, 'upper_graphic3.png')), 'Name its design.');
  console.log(`     (read and encoded in ${((Date.now() - t) / 1000).toFixed(1)} s)`);
  check('…its name is asked for, publish waits', (await view(p)).publish, false);
  check('…the name field has the focus', await p.evaluate(() => document.activeElement?.classList.contains('design')), true);
  await p.fill(`${place('upper', 2)} .design`, '  play   stupid ');
  v = await view(p);
  check('named: publish is ready', [v.publish, v.says], [true, 'Changes not published yet.']);
  const fresh = await p.evaluate(() => {
    const g = window.upload.state.rows.upper.places[2];
    const r = window.upload.listOf();
    return { file: g.file, size: g.bytes.length, rect: r.list.slots.upper.pieces[2].rect, add: r.add.map((a) => a.file), remove: r.remove, page: r.list.page };
  });
  check('its file is named from its bytes', fresh.file, (f) => /^upper-[0-9a-f]{10}\.webp$/.test(f));
  check('its place on the print is the old one', fresh.rect.map((x, i) => Math.abs(x - before[i]) < 0.0015), [true, true, true, true]);
  check('the print\'s square is kept', fresh.page, JSON.parse(TODAY).page);
  check('one file to add, one to remove', [fresh.add, fresh.remove], [[fresh.file], ['3-upper.webp']]);

  console.log('-- problems');
  await p.fill(`${place('upper', 0)} .design`, "keep trashin'");
  check('a design twice in a row', await p.textContent(`${place('upper', 0)} .why`), (t) => t.includes('in this row twice'));
  check('…publish waits', (await view(p)).publish, false);
  await p.fill(`${place('upper', 0)} .design`, 'Fuck Around');
  await p.click(`${place('bottom', 2)} .btn.hot`);
  const wrong = await png(p, 400, 400, "c.fillStyle='#fff'; c.fillRect(100,100,50,50);");
  check('a page of another shape', await addTo(p, 'bottom', 2, wrong), (t) => t.includes('different shape'));
  const solid = await png(p, 351, 496, "c.fillStyle='#fff'; c.fillRect(0,0,351,496);");
  check('a page with no transparency', await addTo(p, 'bottom', 2, solid), (t) => t.includes('no transparent background'));
  const blank = await png(p, 351, 496, '');
  check('an empty page', await addTo(p, 'bottom', 2, blank), (t) => t.includes('empty'));
  check('a file that isn\'t a picture', await addTo(p, 'bottom', 2, { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') }), (t) => t.includes('isn\'t a picture'));
  check('the place stays empty', (await view(p)).rows[2], ['Fuck Around', "Keep Trashin'", null]);

  console.log('-- a smaller page of the same shape, moving, the switch, the first look');
  const small = await png(p, 1754, 2480, "c.fillStyle='#e33'; c.fillRect(500,1500,700,300);");
  check('a half-size page is read', await addTo(p, 'bottom', 2, small), 'Name its design.');
  const box = await p.evaluate(() => window.upload.state.rows.bottom.places[2].box);
  check('…its box is in the list\'s page pixels', box.map((x) => Math.round(x)), [992, 2992, 2408, 3608]);
  await p.fill(`${place('bottom', 2)} .design`, 'Red Brick');
  await p.fill(`${place('bottom', 2)} .artist`, '@tester');
  await p.click(`${place('bottom', 2)} .btn[aria-label="Move left"]`);
  check('moved left', (await view(p)).rows[2], ['Fuck Around', 'Red Brick', "Keep Trashin'"]);
  await p.check('.row[data-slot="center"] .switch input');
  await p.selectOption('.start', 'Play Stupid');
  v = await view(p);
  check('ready to publish', [v.rows, v.publish], [[['Fuck Around', "Keep Trashin'", '  play   stupid '], ['Fuck Around', "Keep Trashin'", 'Play Stupid'], ['Fuck Around', 'Red Brick', "Keep Trashin'"]], true]);
  const bottomFile = await p.evaluate(() => window.upload.state.rows.bottom.places[1].file);

  console.log('-- publish');
  const n0 = gh.calls.length;
  await p.click('.publish-btn');
  await p.waitForFunction(() => !/^(Publishing…|Changes not published yet\.)$/.test(document.querySelector('.publish-msg').textContent), null, { timeout: 60000 });
  check('published', await p.textContent('.publish-msg'), (t) => t.startsWith('Published.'));
  const sent = gh.calls.slice(n0);
  check('the calls, in order', sent.map((c) => `${c.m} ${c.p.replace(REPO, '')}`), ['POST /git/blobs', 'POST /git/blobs', 'GET /git/commits/c0', 'POST /git/trees', 'POST /git/commits', 'PATCH /git/refs/heads/main']);
  const blob = sent[0].body;
  const bytes = Buffer.from(blob.content, 'base64');
  check('the new picture: lossless WebP', [blob.encoding, bytes.toString('latin1', 0, 4), bytes.toString('latin1', 8, 16)], ['base64', 'RIFF', 'WEBPVP8L']);
  const look = await alike(p, blob.content, fs.readFileSync(path.join(DESIGNS, '3-upper.webp')).toString('base64'));
  check('…the same size as build_designs.py made it', look.size.slice(0, 2).map((x, i) => Math.abs(x - look.size[2 + i]) <= 1), [true, true]);
  check(`…and alike (mean difference ${look.diff.toFixed(2)} of 255)`, look.diff, (d) => d < 6);
  const tree = sent[3].body;
  const list = JSON.parse(tree.tree.find((e) => e.path === 'public/designs/designs.json').content);
  check('one tree on the commit\'s', tree.base_tree, 't-c0');
  check('the files', tree.tree.map((e) => [e.path, e.sha === undefined ? 'content' : e.sha]), [
    [`public/designs/${fresh.file}`, 'b1'], [`public/designs/${bottomFile}`, 'b2'], ['public/designs/designs.json', 'content'],
    ['public/designs/3-upper.webp', null], ['public/designs/3-bottom.webp', null],
  ]);
  check('the list: rows', ['upper', 'center', 'bottom'].map((s) => list.slots[s].pieces.map((x) => x.design)), [['find-out', 'trashin', 'stupid'], ['find-out', 'trashin', 'stupid'], ['find-out', 'red-brick', 'trashin']]);
  check('…the new design', list.designs.find((d) => d.id === 'red-brick'), { id: 'red-brick', name: 'Red Brick', artist: '@tester' });
  check('…names kept, numbers kept', list.designs.filter((d) => d.n).map((d) => [d.id, d.n, d.name]), [['find-out', 1, 'Fuck Around'], ['trashin', 2, "Keep Trashin'"], ['stupid', 3, 'Play Stupid']]);
  check('…the switch and the first look', [list.slots.center.blank, list.slots.upper.blank, list.start], [true, false, 'stupid']);
  check('…its picture', list.slots.bottom.pieces[1].file, bottomFile);
  const commit = sent[4].body;
  check('the commit: its parent and author', [commit.parents, commit.author, commit.committer], [['c0'], { name: 'test-owner', email: '4242+test-owner@users.noreply.github.com' }, { name: 'test-owner', email: '4242+test-owner@users.noreply.github.com' }]);
  check('…its message', commit.message.split('\n')[0], 'Designs: published from the upload page');
  check('the branch moved to it', [sent[5].body, gh.head()], [{ sha: 'c4' }, 'c4']);
  v = await view(p);
  check('afterwards: nothing to publish', [v.publish, v.rows[2]], [false, ['Fuck Around', 'Red Brick', "Keep Trashin'"]]);
  check('…the links', await p.$$eval('.publish-msg a', (as) => as.map((a) => a.href)), ['https://johnytrip.github.io/teemasher3000/', 'https://github.com/johnytrip/teemasher3000/commit/c4']);

  console.log('-- sign out');
  await p.fill(`${place('upper', 0)} .artist`, '@someone');
  p.once('dialog', (d) => d.accept());
  await p.click('.sign-out');
  check('signed out, key forgotten', [(await view(p)).signIn, await p.evaluate(() => localStorage.getItem('tm.upload.key'))], [true, null]);
  check('only the pretend GitHub was called, always with the key', [gh.odd, outside], [[], []]);
  check('no errors', errs, []);
  await ctx.close();

  for (const moved of ['same', 'changed']) {
    console.log(`-- someone else saved first (${moved === 'same' ? 'the list untouched' : 'the list changed'})`);
    const g2 = fakeGitHub({ moved });
    const o = await open(browser, g2, { key: KEY });
    await editorShown(o.p);
    await o.p.check('.row[data-slot="bottom"] .switch input');
    await o.p.click('.publish-btn');
    await o.p.waitForFunction(() => !/^(Publishing…|Changes not published yet\.)$/.test(document.querySelector('.publish-msg').textContent), null, { timeout: 60000 });
    const msg = await o.p.textContent('.publish-msg');
    const commits = g2.calls.filter((c) => c.m === 'POST' && c.p.endsWith('/git/commits')).map((c) => c.body.parents[0]);
    if (moved === 'same') check('saved on top of the other change', [msg.slice(0, 10), commits, g2.head()], ['Published.', ['c0', 'c-moved'], 'c4']);
    else check('stops, and says to reload', [msg.includes('changed somewhere else') || msg, commits, g2.head()], [true, ['c0'], 'c-moved']);
    check('no errors', [o.errs, o.outside, g2.odd], [[], [], []]);
    await o.ctx.close();
  }

  await browser.close();
  console.log(`\n${fails ? `${fails} FAILED` : 'all ok'} (${((Date.now() - T0) / 1000).toFixed(0)} s, ${process.argv[3] || 'chromium'})`);
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
