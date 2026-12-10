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
    api
      .get<AppReleasesData>("/app-downloads/github-releases")
      .then(({ data }) => {
        if (!cancelled && data?.android && data?.ios) {
          setReleases(data);
        }
      })
      .catch(() => {
        // Fallback to GitHub Releases page silently
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return releases;
}
