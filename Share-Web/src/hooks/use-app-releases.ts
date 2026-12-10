import { useEffect, useState } from "react";
import api from "@/utils/api";

export interface PlatformReleaseInfo {
  version: string | null;
  download_url: string;
  release_url: string;
  file_name: string | null;
  has_direct_asset: boolean;
}

export interface AppReleasesData {
  releases_url: string;
  android: PlatformReleaseInfo;
  ios: PlatformReleaseInfo;
}

const DEFAULT_RELEASES_URL = "https://github.com/YYY887/PaperShare/releases";
const PROXY_RELEASES_URL = "https://dowload.qianqiu.dev/releases";
const GH_DL_PREFIX = "https://github.com/YYY887/PaperShare/releases/download/";
const PROXY_DL_PREFIX = "https://dowload.qianqiu.dev/download/";

interface ProxyAsset {
  name?: string;
  size?: number;
  browser_download_url?: string;
}

interface ProxyRelease {
  tag_name?: string;
  name?: string;
  assets?: ProxyAsset[];
}

function toAcceleratedUrl(url: string): string {
  if (url.startsWith(GH_DL_PREFIX)) {
    return `${PROXY_DL_PREFIX}${url.slice(GH_DL_PREFIX.length)}`;
  }
  return url;
}

function parseProxyReleases(list: ProxyRelease[]): AppReleasesData | null {
  if (!Array.isArray(list) || list.length === 0) return null;

  let android: PlatformReleaseInfo = { ...DEFAULT_DATA.android };
  let ios: PlatformReleaseInfo = { ...DEFAULT_DATA.ios };

  for (const rel of list) {
    const tag = rel?.tag_name || "";
    const version = tag.replace(/^app-/, "") || null;
    const releaseUrl = tag
      ? `https://github.com/YYY887/PaperShare/releases/tag/${tag}`
      : DEFAULT_RELEASES_URL;
    const assets = Array.isArray(rel?.assets) ? rel.assets : [];

    if (!android.has_direct_asset) {
      const arm64Apk = assets.find((a) => {
        const n = (a?.name || "").toLowerCase();
        return n.includes("arm64") && n.endsWith(".apk");
      });
      const anyApk =
        arm64Apk ||
        assets.find((a) => (a?.name || "").toLowerCase().endsWith(".apk"));
      if (anyApk?.browser_download_url) {
        android = {
          version,
          download_url: toAcceleratedUrl(anyApk.browser_download_url),
          release_url: releaseUrl,
          file_name: anyApk.name || null,
          has_direct_asset: true,
        };
      }
    }

    if (!ios.has_direct_asset) {
      const ipa = assets.find((a) =>
        (a?.name || "").toLowerCase().endsWith(".ipa"),
      );
      if (ipa?.browser_download_url) {
        ios = {
          version,
          download_url: toAcceleratedUrl(ipa.browser_download_url),
          release_url: releaseUrl,
          file_name: ipa.name || null,
          has_direct_asset: true,
        };
      }
    }

    if (android.has_direct_asset && ios.has_direct_asset) break;
  }

  if (!android.has_direct_asset && !ios.has_direct_asset) return null;

  return {
    releases_url: DEFAULT_RELEASES_URL,
    android,
    ios,
  };
}

const DEFAULT_DATA: AppReleasesData = {
  releases_url: DEFAULT_RELEASES_URL,
  android: {
    version: null,
    download_url: DEFAULT_RELEASES_URL,
    release_url: DEFAULT_RELEASES_URL,
    file_name: null,
    has_direct_asset: false,
  },
  ios: {
    version: null,
    download_url: DEFAULT_RELEASES_URL,
    release_url: DEFAULT_RELEASES_URL,
    file_name: null,
    has_direct_asset: false,
  },
};

export function useAppReleases() {
  const [releases, setReleases] = useState<AppReleasesData>(DEFAULT_DATA);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      try {
        const res = await fetch(PROXY_RELEASES_URL);
        if (res.ok) {
          const list = (await res.json()) as ProxyRelease[];
          const parsed = parseProxyReleases(list);
          if (!cancelled && parsed) {
            setReleases(parsed);
            return;
          }
        }
      } catch {
        // Fallback to backend proxy endpoint below
      }

      try {
        const { data } = await api.get<AppReleasesData>(
          "/app-downloads/github-releases",
        );
        if (!cancelled && data?.android && data?.ios) {
          setReleases({
            ...data,
            android: {
              ...data.android,
              download_url: toAcceleratedUrl(data.android.download_url),
            },
            ios: {
              ...data.ios,
              download_url: toAcceleratedUrl(data.ios.download_url),
            },
          });
        }
      } catch {
        // Fallback to GitHub Releases page silently
      }
    };

    load();
    return () => {
      cancelled = true;
    };
  }, []);

  return releases;
}
