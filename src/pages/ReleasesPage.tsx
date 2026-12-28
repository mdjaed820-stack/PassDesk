import { ArrowLeft, Calendar, CheckCircle2, Sparkles, Tag } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import {
  findRelease,
  RELEASES,
  RELEASES_FEED,
  type ReleaseBadge,
  type ReleaseEntry,
} from '../data/releases';

interface ReleasesPageProps {
  version?: string;
}

const BADGE_STYLES: Record<ReleaseBadge, { wrapper: string; dot: string }> = {
  LATEST: {
    wrapper: 'border-indigo-400/40 bg-indigo-500/15 text-indigo-200',
    dot: 'bg-indigo-400',
  },
  STABLE: {
    wrapper: 'border-emerald-500/35 bg-emerald-500/10 text-emerald-300',
    dot: 'bg-emerald-400',
  },
  MAJOR: {
    wrapper: 'border-violet-400/35 bg-violet-500/15 text-violet-200',
    dot: 'bg-violet-400',
  },
  BETA: {
    wrapper: 'border-amber-500/35 bg-amber-500/10 text-amber-300',
    dot: 'bg-amber-400',
  },
};

function StatusBadge({ badge }: { badge: ReleaseBadge }) {
  const style = BADGE_STYLES[badge] || BADGE_STYLES.STABLE;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${style.wrapper}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} aria-hidden="true" />
      {badge}
    </span>
  );
}

function TimelineReleaseCard({
  release,
  isCurrent,
  onSelectVersion,
}: {
  release: ReleaseEntry;
  isCurrent: boolean;
  onSelectVersion?: (version: string) => void;
}) {
  return (
    <li className="relative pl-8 sm:pl-10">
      {/* Timeline Node */}
      <span
        aria-hidden="true"
        className={`absolute left-0 top-6 flex h-5 w-5 items-center justify-center rounded-full border ${
          isCurrent
            ? 'border-indigo-400 bg-indigo-600/30 shadow-[0_0_16px_rgba(99,102,241,0.55)]'
            : 'border-white/20 bg-[#151824]'
        }`}
      >
        <span
          className={`h-2 w-2 rounded-full ${isCurrent ? 'bg-indigo-300' : 'bg-zinc-400'}`}
        />
      </span>

      <article className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#11131c]/90 p-5 shadow-2xl shadow-black/40 backdrop-blur-xl transition-colors hover:border-white/15 sm:p-7">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-24 h-52 w-52 rounded-full bg-indigo-600/10 blur-3xl"
        />

        <div className="relative flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onSelectVersion ? () => onSelectVersion(release.version) : undefined}
            className={`inline-flex items-center gap-1.5 rounded-lg border border-indigo-500/30 bg-indigo-500/15 px-2.5 py-1 font-mono text-xs font-bold text-indigo-200 ${
              onSelectVersion ? 'cursor-pointer hover:bg-indigo-500/25 transition-colors' : ''
            }`}
          >
            <Tag className="h-3 w-3" aria-hidden="true" />
            {release.version}
          </button>

          <StatusBadge badge={release.badge} />

          {isCurrent ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-300">
              Current Version
            </span>
          ) : null}

          <span className="ml-auto inline-flex items-center gap-1.5 text-xs tabular-nums text-zinc-400">
            <Calendar className="h-3.5 w-3.5 text-zinc-500" aria-hidden="true" />
            {release.date}
          </span>
        </div>

        <h2 className="relative mt-4 font-display text-lg font-bold tracking-tight text-white sm:text-xl">
          {release.title}
        </h2>

        <ul className="relative mt-4 space-y-2.5 border-t border-white/[0.06] pt-4">
          {release.highlights.map((highlight) => (
            <li
              key={highlight}
              className="flex items-start gap-2.5 text-sm leading-relaxed text-zinc-300"
            >
              <CheckCircle2
                className="mt-1 h-4 w-4 shrink-0 text-emerald-400"
                aria-hidden="true"
              />
              <span>{highlight}</span>
            </li>
          ))}
        </ul>
      </article>
    </li>
  );
}

export function ReleasesPage({ version }: ReleasesPageProps) {
  const { navigate, settings } = useStore();
  const projectName = settings.storeName?.trim() || RELEASES_FEED.project || 'PassDesk';
  const latestVersion = RELEASES_FEED.latest_version;

  if (version) {
    const selected = findRelease(version);
    if (!selected) {
      return (
        <div className="min-h-[75vh] bg-[#0b0c12] px-4 py-14 sm:px-6">
          <div className="mx-auto max-w-2xl rounded-2xl border border-white/10 bg-[#11131c]/90 p-8 text-center shadow-2xl shadow-black/40">
            <span className="inline-flex items-center rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 font-mono text-xs text-zinc-300">
              {version}
            </span>
            <h1 className="mt-4 font-display text-2xl font-bold text-white">
              Release note not found
            </h1>
            <p className="mt-2 text-sm text-zinc-400">
              We could not find a published release note for that version.
            </p>
            <div className="mt-6 flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => navigate({ page: 'releases' })}
                className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-indigo-500"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                View Release Timeline
              </button>
              <button
                type="button"
                onClick={() => navigate({ page: 'home' })}
                className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-4 py-2 text-xs font-semibold text-zinc-200 transition-colors hover:bg-white/[0.08]"
              >
                Back to Store
              </button>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="min-h-[75vh] bg-[#0b0c12] px-4 py-10 sm:px-6 sm:py-14">
        <div className="mx-auto max-w-4xl">
          <div className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.08] pb-6">
            <div>
              <button
                type="button"
                onClick={() => navigate({ page: 'releases' })}
                className="mb-3 inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-zinc-400 transition-colors hover:text-white"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                All Releases
              </button>
              <h1 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
                {projectName} · {selected.version}
              </h1>
            </div>

            <div className="inline-flex items-center gap-2 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3.5 py-1.5 text-xs font-semibold text-indigo-200">
              <Sparkles className="h-3.5 w-3.5 text-indigo-300" aria-hidden="true" />
              <span>Current Version:</span>
              <span className="font-mono font-bold text-white">{latestVersion}</span>
            </div>
          </div>

          <ol className="relative space-y-6 before:absolute before:bottom-6 before:left-[9px] before:top-6 before:w-px before:bg-gradient-to-b before:from-indigo-500/60 before:via-white/15 before:to-transparent">
            <TimelineReleaseCard
              release={selected}
              isCurrent={selected.version.toLowerCase() === latestVersion.toLowerCase()}
            />
          </ol>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[75vh] bg-[#0b0c12] px-4 py-10 sm:px-6 sm:py-14">
      <div className="mx-auto max-w-4xl">
        <header className="mb-10 flex flex-col gap-5 border-b border-white/[0.08] pb-8 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-indigo-400">
              Release Notes &amp; Updates
            </p>
            <h1 className="mt-1.5 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
              {projectName} Changelog
            </h1>
            <p className="mt-2 max-w-xl text-sm text-zinc-400">
              New capabilities, checkout upgrades, and platform improvements across every release.
            </p>
          </div>

          <div className="inline-flex shrink-0 items-center gap-2.5 self-start rounded-2xl border border-indigo-500/35 bg-indigo-500/10 px-4 py-2.5 sm:self-auto">
            <Sparkles className="h-4 w-4 text-indigo-300" aria-hidden="true" />
            <div className="leading-tight">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-indigo-300/85">
                Current Version
              </div>
              <div className="mt-0.5 flex items-center gap-2">
                <span className="font-mono text-sm font-bold text-white">{latestVersion}</span>
                <span className="text-[11px] tabular-nums text-zinc-400">
                  · {RELEASES_FEED.updated_at}
                </span>
              </div>
            </div>
          </div>
        </header>

        <ol className="relative space-y-6 before:absolute before:bottom-6 before:left-[9px] before:top-6 before:w-px before:bg-gradient-to-b before:from-indigo-500/60 before:via-white/15 before:to-transparent">
          {RELEASES.map((release) => (
            <TimelineReleaseCard
              key={release.version}
              release={release}
              isCurrent={release.version.toLowerCase() === latestVersion.toLowerCase()}
              onSelectVersion={(v) => navigate({ page: 'releases', version: v })}
            />
          ))}
        </ol>
      </div>
    </div>
  );
}
