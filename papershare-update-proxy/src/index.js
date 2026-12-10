const GITHUB_OWNER = 'YYY887';
const GITHUB_REPO = 'PaperShare';
const RELEASES_API = `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/releases?per_page=15`;
const RELEASE_DL_PREFIX = `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases/download/`;

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname;

    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: corsHeaders(),
      });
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
      return handleReleases(url.origin);
    }

    // Supports /download/<tag>/<filename> and /releases/download/<tag>/<filename>
    if (path.startsWith('/download/') || path.startsWith('/releases/download/')) {
      const stripped = path.startsWith('/releases/download/')
        ? path.slice('/releases/download/'.length)
        : path.slice('/download/'.length);
      return handleDownload(request, stripped);
    }

    return new Response('Not Found', { status: 404, headers: corsHeaders() });
  },
};

async function handleReleases(origin) {
  const resp = await fetch(RELEASES_API, {
    headers: {
      'User-Agent': 'PaperShare-Update-Proxy/1.0',
      Accept: 'application/vnd.github+json',
    },
    cf: {
      cacheTtl: 60,
      cacheEverything: true,
    },
  });

  if (!resp.ok) {
    return new Response(await resp.text(), {
      status: resp.status,
      headers: {
        ...corsHeaders(),
        'Content-Type': 'application/json; charset=utf-8',
      },
    });
  }

  const releases = await resp.json();
  const slim = [];
  if (Array.isArray(releases)) {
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
  }

  return new Response(JSON.stringify(slim), {
    status: 200,
    headers: {
      ...corsHeaders(),
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'public, max-age=60',
    },
  });
}

async function handleDownload(request, subpath) {
  const parts = subpath.split('/').filter(Boolean);
  if (parts.length < 2) {
    return new Response('Invalid download path', {
      status: 400,
      headers: corsHeaders(),
    });
  }

  const targetUrl = `${RELEASE_DL_PREFIX}${parts.map(encodeURIComponent).join('/')}`;
  const forwardHeaders = new Headers({
    'User-Agent': 'PaperShare-Update-Proxy/1.0',
  });
  const range = request.headers.get('Range');
  if (range) {
    forwardHeaders.set('Range', range);
  }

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
