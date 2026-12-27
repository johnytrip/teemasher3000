// The upload page's storage: the site's own GitHub repository (step 17b).
// The page reads the list and the pictures as they are on the main branch,
// and a publish is one commit that changes public/designs/ only; the deploy
// (.github/workflows/pages.yml) puts it live. It signs in with the owner's
// fine-grained key for this repository only (Contents: read and write),
// kept in their browser (for the tab, or longer if they say so), never in
// the site.
export const REPO = { owner: 'johnytrip', name: 'teemasher3000', branch: 'main' };
export const DIR = 'public/designs';
const API = 'https://api.github.com';

// Opens GitHub's new-key form already filled in: the name, a year, and the
// one permission. The repository is the one thing to pick there.
export const KEY_URL = 'https://github.com/settings/personal-access-tokens/new?'
  + new URLSearchParams({
    name: 'TeeMasher upload page',
    description: 'Publishes designs from the TeeMasher upload page',
    expires_in: '366',
    contents: 'write',
  });

// A failed call, with what the owner can do about it.
export class GitHubError extends Error {
  constructor(status, why) {
    super(why);
    this.status = status;
  }
}
function explain(status, body) {
  if (status === 401) return 'GitHub doesn\'t accept this key any more (it may have expired or been deleted). Sign out and make a new one.';
  if (status === 403 && /rate limit/i.test(body?.message ?? '')) return 'GitHub asks to wait a little (too many requests). Try again in a few minutes.';
  if (status === 403) return 'The key may read but not publish. Make a new one with Contents: read and write.';
  if (status === 404) return 'The key can\'t see the teemasher3000 repository. When you make the key, pick that repository under Repository access.';
  return `GitHub said no (${status}${body?.message ? `: ${body.message}` : ''}). Try again in a minute.`;
}

const b64 = (bytes) => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};

export function createRepo(key, repo = REPO) {
  const base = `${API}/repos/${repo.owner}/${repo.name}`;
  async function call(path, { method = 'GET', body, raw = false } = {}) {
    let r;
    try {
      r = await fetch(path.startsWith('/user') ? API + path : base + path, {
        method,
        cache: 'no-store',
        headers: {
          Authorization: `Bearer ${key}`,
          Accept: raw ? 'application/vnd.github.raw' : 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
          ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      });
    } catch {
      throw new GitHubError(0, 'No connection to GitHub. Check the internet connection and try again.');
    }
    if (!r.ok) {
      const err = await r.json().catch(() => ({}));
      throw new GitHubError(r.status, explain(r.status, err));
    }
    return raw ? r : r.json();
  }
  const contents = (path, ref) => `/contents/${path.split('/').map(encodeURIComponent).join('/')}?ref=${ref}`;
  const head = async () => (await call(`/git/ref/heads/${repo.branch}`)).object.sha;
  const listVersion = async (ref) => (await call(contents(`${DIR}/designs.json`, ref))).sha;

  return {
    // Who is signing in: their login, and the address GitHub keeps private
    // for them (commits made here use it, so no real email goes public).
    async who() {
      let u;
      try { u = await call('/user'); } catch (e) {
        if (e.status === 401) throw e;
        u = (await call('')).owner;               // the repository's owner, if /user is not allowed
      }
      return { login: u.login, email: `${u.id}+${u.login}@users.noreply.github.com` };
    },
    head,                                       // the main branch's latest commit
    async readList(ref) {
      return (await call(contents(`${DIR}/designs.json`, ref), { raw: true })).json();
    },
    async readFile(name, ref) {
      try {
        return await (await call(contents(`${DIR}/${name}`, ref), { raw: true })).blob();
      } catch (e) {
        if (e.status === 404) throw new GitHubError(404, `The list names a picture that isn't in the repository (${name}). Ask for help: the list needs fixing by hand.`);
        throw e;
      }
    },
    /**
     * Publishes: the new pictures (add: [{ file, bytes }]), the list, and
     * the pictures no longer used (remove: file names), as one commit on top
     * of `base`. If the branch moved on meanwhile (another change was saved),
     * it goes on top of that, unless the list itself changed there: then it
     * stops, so nothing is overwritten. Returns the new commit's id.
     */
    async publish({ base, add, remove, list, message, author }) {
      const pictures = [];
      for (const f of add) {
        const blob = await call('/git/blobs', { method: 'POST', body: { content: b64(f.bytes), encoding: 'base64' } });
        pictures.push({ path: `${DIR}/${f.file}`, mode: '100644', type: 'blob', sha: blob.sha });
      }
      const entries = [
        ...pictures,
        { path: `${DIR}/designs.json`, mode: '100644', type: 'blob', content: `${JSON.stringify(list, null, 2)}\n` },
        ...remove.map((f) => ({ path: `${DIR}/${f}`, mode: '100644', type: 'blob', sha: null })),
      ];
      let parent = base;
      for (let attempt = 0; attempt < 3; attempt++) {
        const commit = await call(`/git/commits/${parent}`);
        const tree = await call('/git/trees', { method: 'POST', body: { base_tree: commit.tree.sha, tree: entries } });
        const made = await call('/git/commits', {
          method: 'POST',
          body: { message, tree: tree.sha, parents: [parent], author, committer: author },
        });
        try {
          await call(`/git/refs/heads/${repo.branch}`, { method: 'PATCH', body: { sha: made.sha } });
          return made.sha;
        } catch (e) {
          if (e.status !== 422) throw e;
        }
        // The list's own version (its blob) tells whether it changed there.
        const now = await head();
        if (await listVersion(now) !== await listVersion(base)) {
          throw new GitHubError(409, 'The designs were changed somewhere else since this page loaded them. Reload the page to see them, then make your changes again.');
        }
        parent = now;
      }
      throw new GitHubError(409, 'GitHub kept refusing the save. Reload the page and try again.');
    },
  };
}
