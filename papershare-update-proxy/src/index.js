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

    if (path === '/') {
      return new Response(renderLandingHtml(url.origin), {
        status: 200,
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'public, max-age=300',
        },
      });
    }

    if (path === '/health') {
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
        const contentMatch = block.match(/<content[^>]*>([\s\S]*?)<\/content>/);
        const body = contentMatch ? decodeHtmlAndStrip(contentMatch[1]) : '';
        tags.push({
          tag,
          title: titleMatch ? titleMatch[1] : tag,
          updated: updatedMatch ? updatedMatch[1] : '',
          body,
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
        body: item.body || '',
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

function decodeHtmlAndStrip(raw) {
  return raw
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|li|h[1-6]|div)>/gi, '\n')
    .replace(/<li>/gi, '- ')
    .replace(/<[^>]+>/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function corsHeaders() {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
    'Access-Control-Allow-Headers': 'Range, Accept, Content-Type',
  };
}

function renderLandingHtml(origin) {
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>破万卷 · PaperShare App 官方下载</title>
  <style>
    :root {
      --ink: #111827;
      --muted: #6b7280;
      --line: #e5e7eb;
      --card: rgba(255, 255, 255, 0.88);
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", "Microsoft YaHei", sans-serif;
      color: var(--ink);
      background: #ffffff;
      line-height: 1.6;
      -webkit-font-smoothing: antialiased;
    }
    .aurora {
      position: fixed;
      inset: 0 0 auto 0;
      height: 360px;
      z-index: -1;
      background: linear-gradient(125deg, #c7ebff 0%, #e0d7ff 38%, #cff7e8 72%, #fde4ec 100%);
      -webkit-mask-image: linear-gradient(to bottom, #000 0%, rgba(0,0,0,0.45) 55%, transparent 100%);
      mask-image: linear-gradient(to bottom, #000 0%, rgba(0,0,0,0.45) 55%, transparent 100%);
      pointer-events: none;
    }
    .wrap {
      max-width: 960px;
      margin: 0 auto;
      padding: 24px 20px 64px;
    }
    header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 8px 0 36px;
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 10px;
      font-weight: 700;
      font-size: 17px;
      letter-spacing: -0.02em;
    }
    .brand-mark {
      width: 34px;
      height: 34px;
      border-radius: 10px;
      background: #111827;
      color: #fff;
      display: grid;
      place-items: center;
      font-size: 15px;
      font-weight: 800;
    }
    .nav-links {
      display: flex;
      gap: 16px;
      font-size: 13.5px;
    }
    .nav-links a {
      color: var(--muted);
      text-decoration: none;
      font-weight: 500;
    }
    .nav-links a:hover { color: var(--ink); }
    .hero {
      text-align: center;
      padding: 20px 0 42px;
    }
    .ver-pill {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 5px 14px;
      border-radius: 999px;
      background: var(--card);
      border: 1px solid var(--line);
      backdrop-filter: blur(10px);
      font-size: 12.5px;
      font-weight: 600;
      color: #374151;
      margin-bottom: 18px;
    }
    .dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: #10b981;
    }
    h1 {
      font-size: clamp(28px, 5vw, 44px);
      font-weight: 800;
      letter-spacing: -0.03em;
      line-height: 1.2;
      margin-bottom: 14px;
    }
    .subtitle {
      max-width: 560px;
      margin: 0 auto 28px;
      font-size: 15.5px;
      color: var(--muted);
    }
    .cta-row {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 12px;
      margin-bottom: 14px;
    }
    .btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      height: 48px;
      padding: 0 24px;
      border-radius: 14px;
      font-size: 14.5px;
      font-weight: 600;
      text-decoration: none;
      transition: transform 0.15s ease, box-shadow 0.15s ease;
      cursor: pointer;
    }
    .btn:active { transform: scale(0.98); }
    .btn-primary {
      background: #111827;
      color: #ffffff;
      box-shadow: 0 10px 24px rgba(17, 24, 39, 0.14);
    }
    .btn-secondary {
      background: var(--card);
      color: var(--ink);
      border: 1px solid var(--line);
      backdrop-filter: blur(10px);
    }
    .sub-hint {
      font-size: 12.5px;
      color: #9ca3af;
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
      gap: 14px;
      margin: 28px 0 36px;
    }
    .card {
      background: #ffffff;
      border: 1px solid var(--line);
      border-radius: 18px;
      padding: 20px;
      box-shadow: 0 2px 10px rgba(0, 0, 0, 0.025);
    }
    .card-icon {
      width: 38px;
      height: 38px;
      border-radius: 10px;
      background: #f3f4f6;
      display: grid;
      place-items: center;
      font-size: 18px;
      margin-bottom: 12px;
    }
    .card h3 {
      font-size: 15.5px;
      font-weight: 700;
      margin-bottom: 6px;
    }
    .card p {
      font-size: 13px;
      color: var(--muted);
    }
    .release-box {
      background: #ffffff;
      border: 1px solid var(--line);
      border-radius: 20px;
      padding: 22px;
      box-shadow: 0 4px 16px rgba(0, 0, 0, 0.03);
    }
    .release-head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding-bottom: 14px;
      border-bottom: 1px solid #f1f5f9;
      margin-bottom: 14px;
    }
    .asset-list {
      display: grid;
      gap: 10px;
    }
    .asset-item {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 12px 14px;
      border-radius: 12px;
      background: #f8fafc;
      border: 1px solid #f1f5f9;
    }
    .asset-name {
      font-size: 13.5px;
      font-weight: 600;
      word-break: break-all;
    }
    .asset-dl {
      padding: 6px 14px;
      border-radius: 999px;
      background: #111827;
      color: #fff;
      font-size: 12.5px;
      font-weight: 600;
      text-decoration: none;
      white-space: nowrap;
    }
    .qr-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 14px;
      margin-bottom: 24px;
    }
    .qr-card {
      background: #ffffff;
      border: 1px solid var(--line);
      border-radius: 18px;
      padding: 18px;
      display: flex;
      align-items: center;
      gap: 14px;
      box-shadow: 0 2px 10px rgba(0, 0, 0, 0.025);
    }
    .qr-img {
      width: 84px;
      height: 84px;
      border-radius: 10px;
      border: 1px solid #f1f5f9;
      background: #fff;
      flex-shrink: 0;
    }
    footer {
      text-align: center;
      margin-top: 44px;
      font-size: 12.5px;
      color: #9ca3af;
    }
    footer a { color: #6b7280; text-decoration: none; }
  </style>
</head>
<body>
  <div class="aurora"></div>
  <div class="wrap">
    <header>
      <div class="brand">
        <div class="brand-mark">卷</div>
        <span>PaperShare · 破万卷</span>
      </div>
      <nav class="nav-links">
        <a href="https://share.qianqiu.dev" target="_blank" rel="noreferrer">网页版</a>
        <a href="https://github.com/YYY887/PaperShare" target="_blank" rel="noreferrer">GitHub</a>
      </nav>
    </header>

    <section class="hero">
      <div class="ver-pill">
        <span class="dot"></span>
        <span id="verLabel">正在获取最新版本...</span>
      </div>
      <h1>高校学习资料共享客户端</h1>
      <p class="subtitle">
        极简液态玻璃交互，支持 PDF / Word 在线高清预览、本地离线缓存、左右滑动切分类与 Cloudflare 国内边缘加速更新。
      </p>
      <div class="cta-row">
        <a id="btnAndroid" class="btn btn-primary" href="#releases">
          <span>下载 Android APK</span>
        </a>
        <a id="btnIos" class="btn btn-secondary" href="#releases">
          <span>下载 iOS IPA</span>
        </a>
        <a class="btn btn-secondary" href="https://share.qianqiu.dev" target="_blank" rel="noreferrer">
          <span>直接打开网页版</span>
        </a>
      </div>
      <div class="sub-hint">通过 dowload.qianqiu.dev 边缘加速节点分发 · 安装包同步自 GitHub Releases</div>
    </section>

    <section class="grid">
      <div class="card">
        <div class="card-icon">📄</div>
        <h3>双列封面与离线预览</h3>
        <p>首页双列资料封面直观展示，下载后自动保存至本地双列库，随时离线打开或导出。</p>
      </div>
      <div class="card">
        <div class="card-icon">🔍</div>
        <h3>聚焦历史与滑切分类</h3>
        <p>支持关键词与拼音缩写模糊匹配，聚焦搜索框展开历史记录，左右滑动即可切换科目。</p>
      </div>
      <div class="card">
        <div class="card-icon">✨</div>
        <h3>积分激励与 AI 摘要</h3>
        <p>每日签到、上传分享自动生成内容摘要与封面，审核通过即可获得积分奖励。</p>
      </div>
      <div class="card">
        <div class="card-icon">🚀</div>
        <h3>国内加速直连更新</h3>
        <p>内置同版本缓存与 Cloudflare 边缘代理分发，Android / iOS 均可应用内下载安装包。</p>
      </div>
    </section>

    <section class="qr-grid">
      <div class="qr-card">
        <img id="qrAndroid" class="qr-img" alt="Android 扫码下载" src="https://api.qrserver.com/v1/create-qr-code/?size=180x180&margin=6&data=${encodeURIComponent(origin)}" />
        <div>
          <strong style="font-size:14.5px;display:block;margin-bottom:4px;">Android 扫码下载</strong>
          <span id="qrAndroidVer" style="font-size:12.5px;color:#6b7280;">手机相机扫码直连加速下载 APK</span>
        </div>
      </div>
      <div class="qr-card">
        <img id="qrIos" class="qr-img" alt="iOS 扫码下载" src="https://api.qrserver.com/v1/create-qr-code/?size=180x180&margin=6&data=${encodeURIComponent(origin)}" />
        <div>
          <strong style="font-size:14.5px;display:block;margin-bottom:4px;">iOS 扫码下载 IPA</strong>
          <span id="qrIosVer" style="font-size:12.5px;color:#6b7280;">支持巨魔商店 / AltStore / 个人自签</span>
        </div>
      </div>
    </section>

    <section id="releases" class="release-box">
      <div class="release-head">
        <div>
          <strong id="relTitle" style="font-size:16px;">最新发布版本</strong>
          <div id="relMeta" style="font-size:12.5px;color:#6b7280;">正在加载构建产物...</div>
        </div>
        <a href="https://github.com/YYY887/PaperShare/releases" target="_blank" rel="noreferrer" style="font-size:13px;color:#374151;text-decoration:none;font-weight:600;">查看全部历史版本 →</a>
      </div>
      <div id="assetList" class="asset-list"></div>
    </section>

    <footer>
      PaperShare · 破万卷 · <a href="https://share.qianqiu.dev">share.qianqiu.dev</a> · <a href="${origin}/releases">JSON API</a>
    </footer>
  </div>

  <script>
    (async () => {
      try {
        const res = await fetch('/releases');
        const list = await res.json();
        if (!Array.isArray(list) || list.length === 0) {
          document.getElementById('verLabel').textContent = '暂无已发布安装包';
          return;
        }
        const latest = list[0];
        const tag = latest.tag_name || '';
        const ver = tag.replace(/^app-/, '');
        document.getElementById('verLabel').textContent = '最新版本 ' + ver + ' · 国内加速就绪';
        document.getElementById('relTitle').textContent = latest.name || ('PaperShare ' + ver);
        document.getElementById('relMeta').textContent = 'Tag: ' + tag + (latest.published_at ? ' · ' + latest.published_at.slice(0, 10) : '');

        const assets = Array.isArray(latest.assets) ? latest.assets : [];
        const arm64 = assets.find(a => /arm64.*\.apk$/i.test(a.name)) || assets.find(a => /\.apk$/i.test(a.name));
        const ipa = assets.find(a => /\.ipa$/i.test(a.name));

        if (arm64) {
          const b = document.getElementById('btnAndroid');
          b.href = arm64.browser_download_url;
          b.querySelector('span').textContent = '下载 Android (' + ver + ')';
          document.getElementById('qrAndroid').src = 'https://api.qrserver.com/v1/create-qr-code/?size=180x180&margin=6&data=' + encodeURIComponent(arm64.browser_download_url);
          document.getElementById('qrAndroidVer').textContent = ver + ' · arm64-v8a 加速直链';
        }
        if (ipa) {
          const b = document.getElementById('btnIos');
          b.href = ipa.browser_download_url;
          b.querySelector('span').textContent = '下载 iOS IPA (' + ver + ')';
          document.getElementById('qrIos').src = 'https://api.qrserver.com/v1/create-qr-code/?size=180x180&margin=6&data=' + encodeURIComponent(ipa.browser_download_url);
          document.getElementById('qrIosVer').textContent = ver + ' · 未签名 IPA 加速直链';
        }

        const box = document.getElementById('assetList');
        box.innerHTML = assets
          .filter(a => /\.(apk|ipa)$/i.test(a.name))
          .map(a => {
            const sizeMb = a.size > 0 ? ' · ' + (a.size / 1048576).toFixed(1) + ' MB' : '';
            return '<div class="asset-item"><span class="asset-name">' + a.name + sizeMb + '</span><a class="asset-dl" href="' + a.browser_download_url + '">加速下载</a></div>';
          })
          .join('');
      } catch (e) {
        document.getElementById('verLabel').textContent = '版本信息加载失败，请稍后刷新';
      }
    })();
  </script>
</body>
</html>`;
}
