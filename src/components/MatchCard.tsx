import { Droppable } from "@hello-pangea/dnd";
import clsx from "clsx";
import { Shield, Trophy } from "lucide-react";
import type { KeyboardEvent } from "react";
import type { BracketMatch, Team, TeamId, Match } from "../types";

interface MatchCardProps {
  match: BracketMatch;
  teamsById: Record<TeamId, Team>;
  liveMatch?: Match;
  selectedPoolTeamId?: TeamId;
  nextMatchLabel?: string;
  connectorSide?: "left" | "right";
  showNextLabel?: boolean;
  onSlotClick: (matchId: string, slotIndex: 0 | 1) => void;
  onWinnerSelect: (matchId: string, teamId: TeamId) => void;
}

const slotTeamName = (teamId: TeamId | undefined, seedLabel: string, teamsById: Record<TeamId, Team>) => {
  if (teamId && teamsById[teamId]) return teamsById[teamId].name;
  return teamId ?? seedLabel;
};

const slotTeam = (teamId: TeamId | undefined, teamsById: Record<TeamId, Team>) =>
  teamId ? teamsById[teamId] : undefined;

const liveScoreForSlot = (liveMatch: Match | undefined, slotIndex: 0 | 1) => {
  if (!liveMatch) return undefined;
  const value = slotIndex === 0 ? liveMatch.score.home : liveMatch.score.away;
  return value === undefined ? undefined : String(value);
};

export function MatchCard({
  match,
  teamsById,
  liveMatch,
  selectedPoolTeamId,
  nextMatchLabel,
  connectorSide,
  showNextLabel = false,
  onSlotClick,
  onWinnerSelect,
}: MatchCardProps) {
  const isLive = liveMatch?.status === "LIVE" || liveMatch?.status === "HALFTIME";

  const handleSlotKeyDown = (
    event: KeyboardEvent<HTMLDivElement>,
    slotIndex: 0 | 1,
    teamId: TeamId | undefined,
    canDrop: boolean,
  ) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    if (selectedPoolTeamId && canDrop) {
      onSlotClick(match.id, slotIndex);
      return;
    }
    if (teamId) onWinnerSelect(match.id, teamId);
  };

  return (
    <article
      className={clsx(
        "relative w-[13rem] rounded border bg-pitch-900/92 p-1.5 shadow-glow backdrop-blur",
        isLive ? "border-emerald-300/40" : "border-white/10",
      )}
    >
      <div className="mb-1 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-[0.65rem] font-black uppercase tracking-[0.12em] text-white/45">{match.label}</p>
          {liveMatch?.venue ? <p className="truncate text-xs text-white/35">{liveMatch.venue}</p> : null}
        </div>
        {isLive ? (
          <span className="inline-flex items-center gap-1.5 rounded bg-emerald-400/15 px-2 py-1 text-[0.68rem] font-black uppercase text-emerald-200">
            <span className="h-2 w-2 rounded-full bg-emerald-300 animate-pulse" />
            Live
          </span>
        ) : null}
      </div>

      <div className="grid gap-1">
        {match.slots.map((slot, index) => {
          const slotIndex = index as 0 | 1;
          const hasTeam = Boolean(slot.teamId);
          const isWinner = slot.teamId && slot.teamId === match.predictedWinnerId;
          const score = liveScoreForSlot(liveMatch, slotIndex);
          const canDrop = match.round === "ROUND_OF_32" && !slot.lockedByLiveData;
          const team = slotTeam(slot.teamId, teamsById);

          return (
            <Droppable key={slot.id} droppableId={`slot:${match.id}:${slotIndex}`} isDropDisabled={!canDrop}>
              {(provided, snapshot) => (
                <div
                  ref={provided.innerRef}
                  {...provided.droppableProps}
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    if (selectedPoolTeamId && canDrop) {
                      onSlotClick(match.id, slotIndex);
                      return;
                    }
                    if (slot.teamId) onWinnerSelect(match.id, slot.teamId);
                  }}
                  onKeyDown={(event) => handleSlotKeyDown(event, slotIndex, slot.teamId, canDrop)}
                  className={clsx(
                    "grid min-h-9 w-full cursor-pointer grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded border px-2 py-1 text-left transition",
                    isWinner
                      ? "border-gold-300 bg-gold-300/16 text-white"
                      : "border-white/10 bg-white/[0.045] text-white/80",
                    snapshot.isDraggingOver && "border-emerald-300 bg-emerald-300/12",
                    canDrop && selectedPoolTeamId && "ring-1 ring-gold-300/50",
                    !hasTeam && "text-white/40",
                  )}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="grid h-7 w-7 shrink-0 place-items-center overflow-hidden rounded bg-white/10">
                      {team?.flagUrl ? (
                        <img src={team.flagUrl} alt="" className="h-5 w-7 object-cover" />
                      ) : (
                        <Shield className="h-3.5 w-3.5 text-white/45" />
                      )}
                    </span>
                    <span className="min-w-0">
                      <span className="flex min-w-0 items-center gap-1.5">
                        {isWinner ? <Trophy className="h-3.5 w-3.5 shrink-0 text-gold-300" /> : null}
                        <span className="truncate text-xs font-black">{slotTeamName(slot.teamId, slot.seedLabel, teamsById)}</span>
                      </span>
                      <span className="block truncate text-[0.62rem] font-bold uppercase text-white/38">
                        {team?.fifaCode ?? team?.code ?? (canDrop ? "Drop here" : slot.seedLabel)}
                      </span>
                    </span>
                  </span>
                  <span className="min-w-7 rounded bg-black/30 px-1.5 py-1 text-center text-xs font-black text-white">
                    {score ?? "-"}
                  </span>
                  {provided.placeholder}
                </div>
              )}
            </Droppable>
          );
        })}
      </div>
      {nextMatchLabel && showNextLabel ? (
        <div className="mt-2 flex items-center justify-end gap-2 text-[0.62rem] font-black uppercase tracking-[0.12em] text-gold-300/80">
          <span className="h-px w-8 bg-gold-300/40" />
          Winner to {nextMatchLabel}
        </div>
      ) : null}
      {nextMatchLabel && connectorSide === "right" ? (
        <span className="pointer-events-none absolute right-[-1.15rem] top-1/2 h-px w-5 bg-gold-300/55">
          <span className="absolute right-0 top-1/2 h-2 w-2 -translate-y-1/2 rotate-45 border-r border-t border-gold-300/70" />
        </span>
      ) : null}
      {nextMatchLabel && connectorSide === "left" ? (
        <span className="pointer-events-none absolute left-[-1.15rem] top-1/2 h-px w-5 bg-gold-300/55">
          <span className="absolute left-0 top-1/2 h-2 w-2 -translate-y-1/2 -rotate-[135deg] border-r border-t border-gold-300/70" />
        </span>
      ) : null}
    </article>
  );
}
