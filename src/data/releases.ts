import releasesJson from './releases.json';

export type ReleaseBadge = 'LATEST' | 'STABLE' | 'MAJOR' | 'BETA';

export interface ReleaseEntry {
  version: string;
  date: string;
  title: string;
  badge: ReleaseBadge;
  highlights: string[];
}

export interface ReleasesFeed {
  project: string;
  latest_version: string;
  updated_at: string;
  releases: ReleaseEntry[];
}

export const RELEASES_FEED: ReleasesFeed = releasesJson as ReleasesFeed;
export const RELEASES: ReleaseEntry[] = RELEASES_FEED.releases;
export const LATEST_RELEASE: ReleaseEntry | undefined = RELEASES[0];

export function normalizeReleaseVersion(version: string): string {
  return version.trim().replace(/^v/i, '');
}

export function findRelease(version: string): ReleaseEntry | undefined {
  const normalized = normalizeReleaseVersion(version);
  return RELEASES.find(
    (entry) => normalizeReleaseVersion(entry.version).toLowerCase() === normalized.toLowerCase()
  );
}
