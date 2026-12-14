// A tiny WebDriver client for WebKitGTK's MiniBrowser.
const D = 'http://127.0.0.1:4444';
async function call(method, path, body) {
  const r = await fetch(D + path, { method, headers: { 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json();
  if (j.value && j.value.error) throw new Error(j.value.error + ': ' + j.value.message);
  return j.value;
}
export async function session() {
  const v = await call('POST', '/session', { capabilities: { alwaysMatch: { 'webkitgtk:browserOptions': { binary: '/usr/lib/x86_64-linux-gnu/webkit2gtk-4.1/MiniBrowser', args: ['--automation'] } } } });
  const id = v.sessionId;
  const s = (m, p, b) => call(m, `/session/${id}${p}`, b);
  return {
    caps: v.capabilities,
    go: (url) => s('POST', '/url', { url }),
    js: (script, args = []) => s('POST', '/execute/sync', { script, args }),
    jsAsync: (script, args = []) => s('POST', '/execute/async', { script, args }),
    actions: (actions) => s('POST', '/actions', { actions }),
    release: () => s('DELETE', '/actions'),
    rect: (r) => s('POST', '/window/rect', r),
    shot: () => s('GET', '/screenshot'),
    quit: () => s('DELETE', ''),
  };
}
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
