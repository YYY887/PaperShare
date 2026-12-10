const GITHUB_OWNER = 'YYY887';
const GITHUB_REPO = 'PaperShare';
const RELEASES_API = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/releases?per_page=20`;
const RELEASES_ATOM = `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases.atom`;
const RELEASES_LATEST = `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases/latest`;
const RELEASE_DL_PREFIX = `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases/download/`;

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname;

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders() });
    }

    if (path === '/' || path === '/health') {
      return Response.json(
        {
          ok: true,
          service: 'papershare-update-proxy',
          repo: `${GITHUB_OWNER}/${GITHUB_REPO}`,
        },
        { headers: corsHeaders() },
      );
    }

    if (path === '/releases' || path === '/api/releases') {
      return handleReleases(request, url.origin, ctx);
    }

    if (path.startsWith('/download/') || path.startsWith('/releases/download/')) {
      const stripped = path.startsWith('/releases/download/')
        ? path.slice('/releases/download/'.length)
        : path.slice('/download/'.length);
      return handleDownload(request, stripped);
    }

    return new Response('Not Found', { status: 404, headers: corsHeaders() });
  },
};

async function handleReleases(request, origin, ctx) {
  const cache = caches.default;
  const cacheKey = new Request(`${origin}/releases?v=slim5`, { method: 'GET' });
  const cached = await cache.match(cacheKey);
  if (cached) {
    return cached;
  }

  let slim = null;

  try {
    const resp = await fetch(RELEASES_API, {
      headers: {
        'User-Agent': 'PaperShare-Update-Proxy/1.0',
        Accept: 'application/vnd.github+json',
      },
    });
    if (resp.ok) {
      const releases = await resp.json();
      slim = formatApiReleases(releases, origin);
    }
  } catch (_) {}

  // Fallback to GitHub web Atom + expanded_assets (immune to API 60/hr rate limit)
  if (!slim || slim.length === 0) {
    slim = await fetchViaAtomFallback(origin);
  }

  const out = new Response(JSON.stringify(slim), {
    status: 200,
    headers: {
      ...corsHeaders(),
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'public, max-age=180',
    },
  });

  if (slim.length > 0 && ctx && typeof ctx.waitUntil === 'function') {
    ctx.waitUntil(cache.put(cacheKey, out.clone()));
  }

  return out;
}

function formatApiReleases(releases, origin) {
  const slim = [];
  if (!Array.isArray(releases)) return slim;

  for (const rel of releases) {
    if (!rel || rel.draft || rel.prerelease) continue;
    const tag = rel.tag_name || '';
    const rawAssets = Array.isArray(rel.assets) ? rel.assets : [];
    const assets = rawAssets
      .filter((a) => {
        const name = (a?.name || '').toLowerCase();
        return name.endsWith('.apk') || name.endsWith('.ipa') || name.endsWith('.sha256');
      })
      .map((a) => {
        let dl = a.browser_download_url || '';
        if (dl.startsWith(RELEASE_DL_PREFIX)) {
          dl = `${origin}/download/${dl.slice(RELEASE_DL_PREFIX.length)}`;
        }
        return {
          name: a.name,
          size: a.size,
          browser_download_url: dl,
        };
      });

    if (!tag.startsWith('app-v') && !assets.some((a) => a.name.endsWith('.apk'))) {
      continue;
    }

    slim.push({
      tag_name: tag,
      name: rel.name || tag,
      published_at: rel.published_at || rel.created_at || '',
      body: rel.body || '',
      assets,
    });

    if (slim.length >= 5) break;
  }
  return slim;
}

async function fetchViaAtomFallback(origin) {
  const tags = [];
  const seen = new Set();

  // Check /releases/latest redirect first
  try {
    const latestResp = await fetch(RELEASES_LATEST, {
      headers: { 'User-Agent': 'PaperShare-Update-Proxy/1.0' },
      redirect: 'manual',
    });
    const loc = latestResp.headers.get('location') || '';
    const m = loc.match(/\/releases\/tag\/([^/?#]+)/);
    if (m && m[1] && m[1].startsWith('app-v') && !seen.has(m[1])) {
      seen.add(m[1]);
      tags.push({ tag: m[1], title: `PaperShare App ${m[1].replace(/^app-/, '')}`, updated: '' });
    }
  } catch (_) {}

  try {
    const atomResp = await fetch(RELEASES_ATOM, {
      headers: { 'User-Agent': 'PaperShare-Update-Proxy/1.0' },
    });
    if (atomResp.ok) {
      const xml = await atomResp.text();
      const entryRegex = /<entry>([\s\S]*?)<\/entry>/g;
      let match;
      while ((match = entryRegex.exec(xml)) !== null) {
        const block = match[1];
        const tagMatch = block.match(/\/releases\/tag\/(app-v[^"<\s]+)/);
        if (!tagMatch) continue;
        const tag = tagMatch[1];
        if (seen.has(tag)) continue;
        seen.add(tag);
        const titleMatch = block.match(/<title>([^<]*)<\/title>/);
        const updatedMatch = block.match(/<updated>([^<]*)<\/updated>/);
        tags.push({
          tag,
          title: titleMatch ? titleMatch[1] : tag,
          updated: updatedMatch ? updatedMatch[1] : '',
        });
        if (tags.length >= 5) break;
      }
    }
  } catch (_) {}

  const topTags = tags.slice(0, 5);
  const results = await Promise.all(
    topTags.map(async (item) => {
      const assets = [];
      try {
        const expUrl = `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases/expanded_assets/${encodeURIComponent(item.tag)}`;
        const expResp = await fetch(expUrl, {
          headers: { 'User-Agent': 'PaperShare-Update-Proxy/1.0' },
        });
        if (expResp.ok) {
          const html = await expResp.text();
          const linkRegex = /href="\/[^"]+\/releases\/download\/([^"\/]+)\/([^"?#]+)"/g;
          let lm;
          const seenNames = new Set();
          while ((lm = linkRegex.exec(html)) !== null) {
            const dlTag = decodeURIComponent(lm[1]);
            const name = decodeURIComponent(lm[2]);
            const lower = name.toLowerCase();
            if (seenNames.has(name)) continue;
            if (!lower.endsWith('.apk') && !lower.endsWith('.ipa') && !lower.endsWith('.sha256')) {
              continue;
            }
            seenNames.add(name);
            assets.push({
              name,
              size: 0,
              browser_download_url: `${origin}/download/${dlTag}/${name}`,
            });
          }
        }
      } catch (_) {}
      return {
        tag_name: item.tag,
        name: item.title,
        published_at: item.updated,
        body: '',
        assets,
      };
    }),
  );

  return results;
}

async function handleDownload(request, subpath) {
  const parts = subpath.split('/').filter(Boolean);
  if (parts.length < 2) {
    return new Response('Invalid download path', { status: 400, headers: corsHeaders() });
  }

  const targetUrl = `${RELEASE_DL_PREFIX}${parts.map(encodeURIComponent).join('/')}`;
  const forwardHeaders = new Headers({ 'User-Agent': 'PaperShare-Update-Proxy/1.0' });
  const range = request.headers.get('Range');
  if (range) forwardHeaders.set('Range', range);

  const upstream = await fetch(targetUrl, {
    method: request.method === 'HEAD' ? 'HEAD' : 'GET',
    headers: forwardHeaders,
    redirect: 'follow',
  });

  const outHeaders = new Headers(corsHeaders());
  for (const key of [
    'content-type',
    'content-length',
    'content-disposition',
    'content-range',
    'accept-ranges',
    'etag',
    'last-modified',
  ]) {
    const val = upstream.headers.get(key);
    if (val) outHeaders.set(key, val);
  }
  outHeaders.set('Cache-Control', 'public, max-age=86400');

  return new Response(upstream.body, {
    status: upstream.status,
    headers: outHeaders,
  });
}

function corsHeaders() {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
    'Access-Control-Allow-Headers': 'Range, Accept, Content-Type',
  };
}
