// The strip's geometry: room to scroll for every chip, each chip centred.
const { chromium, devices } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  for (const [name, opts] of [['iPhone 13', devices['iPhone 13']], ['iPhone SE', devices['iPhone SE']], ['desk 1440', { viewport: { width: 1440, height: 900 } }]]) {
    const p = await (await b.newContext(opts)).newPage();
    await p.goto('http://localhost:4173/?bg=room');
    await p.waitForFunction(() => window.tee && tee.picker, null, { timeout: 60000 });
    await p.waitForTimeout(800);
    const g = await p.evaluate(async () => {
      const out = [];
      for (const part of ['upper', 'center', 'bottom']) {
        const r = tee.picker.rows[part];
        const room = r.el.scrollWidth - r.el.clientWidth;
        const offs = [];
        for (let i = 0; i < r.items.length; i++) {
          r.el.style.scrollSnapType = 'none'; r.el.scrollLeft = i * 76;
          const c = r.el.children[i].getBoundingClientRect(), e = r.el.getBoundingClientRect();
          offs.push(Math.round(c.left + c.width / 2 - (e.left + e.width / 2)));
        }
        r.el.style.scrollSnapType = ''; r.go(r.index, false);
        out.push({ part, room, offs });
      }
      return out;
    });
    console.log(name, JSON.stringify(g));
    await p.close();
  }
  await b.close();
})();
