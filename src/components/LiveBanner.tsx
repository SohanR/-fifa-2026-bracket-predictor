import { Activity, CalendarClock, RefreshCcw, WifiOff } from "lucide-react";
import type { Match, Team } from "../types";

interface LiveBannerProps {
  upcomingMatch?: Match;
  isLoading: boolean;
  error?: string;
  lastFetchedAt?: string;
  teamsById: Record<string, Team>;
  onRefresh: () => void;
}

const formatTeamName = (teamId: string | undefined, fallback: string | undefined, teamsById: Record<string, Team>) => {
  if (teamId && teamsById[teamId]) return teamsById[teamId].name;
  return fallback ?? "TBD";
};

const localTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

const formatKickoff = (kickoffAt?: string) => {
  if (!kickoffAt) return "Time TBD";
  const date = new Date(kickoffAt);
  if (Number.isNaN(date.getTime())) return kickoffAt;

  return new Intl.DateTimeFormat(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(date);
};

const formatUpdatedAt = (value?: string) => {
  if (!value) return undefined;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;

  return new Intl.DateTimeFormat(undefined, {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    timeZoneName: "short",
  }).format(date);
};

const scoreText = (match?: Match) => {
  if (
    !match ||
    (match.status !== "LIVE" && match.status !== "HALFTIME" && match.status !== "FINISHED") ||
    match.score.home === undefined ||
    match.score.away === undefined
  ) {
    return "vs";
  }
  return `${match.score.home} - ${match.score.away}`;
};

const scoreLabel = (match?: Match) => {
  if (!match) return "No match selected";
  if (match.status === "LIVE" || match.status === "HALFTIME") return "Live score";
  if (match.status === "FINISHED") return "Final score";
  return "Scheduled";
};

export function LiveBanner({
  upcomingMatch,
  isLoading,
  error,
  lastFetchedAt,
  teamsById,
  onRefresh,
}: LiveBannerProps) {
  const isLive = upcomingMatch?.status === "LIVE" || upcomingMatch?.status === "HALFTIME";
  const homeName = formatTeamName(upcomingMatch?.home?.teamId, upcomingMatch?.home?.name, teamsById);
  const awayName = formatTeamName(upcomingMatch?.away?.teamId, upcomingMatch?.away?.name, teamsById);

  return (
    <section className="border-b border-white/10 bg-pitch-950/80 px-4 py-4 backdrop-blur md:px-8">
      <div className="mx-auto flex max-w-[1800px] flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0">
          <div className="mb-2 flex flex-wrap items-center gap-3 text-xs font-semibold uppercase tracking-[0.18em] text-gold-300">
            {error ? (
              <>
                <WifiOff className="h-4 w-4" />
                Data feed unavailable
              </>
            ) : isLive ? (
              <>
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-400 shadow-[0_0_18px_rgba(52,211,153,0.9)] animate-pulse" />
                Live match
              </>
            ) : (
              <>
                <CalendarClock className="h-4 w-4" />
                Upcoming match
              </>
            )}
          </div>

          <div className="grid gap-2 md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] md:items-center">
            <h1 className="truncate text-2xl font-black text-white md:text-4xl">{homeName}</h1>
            <div className="w-fit rounded border border-white/15 bg-white/10 px-4 py-2 text-center">
              <div className="text-xl font-black text-white">{scoreText(upcomingMatch)}</div>
              <div className="text-[0.65rem] font-black uppercase tracking-[0.14em] text-white/45">
                {scoreLabel(upcomingMatch)}
              </div>
            </div>
            <h2 className="truncate text-2xl font-black text-white md:text-right md:text-4xl">{awayName}</h2>
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-3 text-sm text-white/60">
            <span>Local kickoff: {formatKickoff(upcomingMatch?.kickoffAt)}</span>
            <span>Timezone: {localTimeZone}</span>
            {lastFetchedAt ? <span>Updated {formatUpdatedAt(lastFetchedAt)}</span> : null}
            {error ? <span className="text-red-300">{error}</span> : null}
          </div>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={isLoading}
          className="inline-flex h-11 items-center justify-center gap-2 rounded border border-gold-300/40 bg-gold-400 px-4 text-sm font-black text-black transition hover:bg-gold-300 disabled:cursor-wait disabled:opacity-60"
        >
          <RefreshCcw className={isLoading ? "h-4 w-4 animate-spin" : "h-4 w-4"} />
          Refresh
        </button>
      </div>
    </section>
  );
}
