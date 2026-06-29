import { DragDropContext, Draggable, Droppable, type DropResult } from "@hello-pangea/dnd";
import clsx from "clsx";
import { ExternalLink, GitFork, Github, Mail, RotateCcw, Shield, Star, UserRound } from "lucide-react";
import { useEffect, useMemo, type KeyboardEvent } from "react";
import { LiveBanner } from "./LiveBanner";
import { MatchCard } from "./MatchCard";
import { useBracketStore } from "../stores/useBracketStore";
import type { BracketMatch, BracketRound, TeamId } from "../types";

const BRACKET_ROUNDS: BracketRound[] = ["ROUND_OF_32", "ROUND_OF_16", "QUARTER_FINAL", "SEMI_FINAL", "FINAL"];
const SIDE_ROUNDS: BracketRound[] = ["ROUND_OF_32", "ROUND_OF_16", "QUARTER_FINAL", "SEMI_FINAL"];

const roundTitle: Record<BracketRound, string> = {
  ROUND_OF_32: "Round of 32",
  ROUND_OF_16: "Round of 16",
  QUARTER_FINAL: "Quarter-finals",
  SEMI_FINAL: "Semi-finals",
  FINAL: "Final",
};

const roundLayout: Record<BracketRound, { rowSpan: number }> = {
  ROUND_OF_32: { rowSpan: 1 },
  ROUND_OF_16: { rowSpan: 2 },
  QUARTER_FINAL: { rowSpan: 4 },
  SEMI_FINAL: { rowSpan: 8 },
  FINAL: { rowSpan: 8 },
};

const leftColumns: Record<BracketRound, number> = {
  ROUND_OF_32: 1,
  ROUND_OF_16: 2,
  QUARTER_FINAL: 3,
  SEMI_FINAL: 4,
  FINAL: 5,
};

const rightColumns: Record<BracketRound, number> = {
  ROUND_OF_32: 9,
  ROUND_OF_16: 8,
  QUARTER_FINAL: 7,
  SEMI_FINAL: 6,
  FINAL: 5,
};

const parseSlotDrop = (droppableId: string) => {
  const [kind, matchId, slotIndex] = droppableId.split(":");
  if (kind !== "slot" || !matchId || (slotIndex !== "0" && slotIndex !== "1")) return undefined;
  return { matchId, slotIndex: Number(slotIndex) as 0 | 1 };
};

const parseTeamDrag = (draggableId: string): TeamId | undefined => {
  if (!draggableId.startsWith("team:")) return undefined;
  return draggableId.slice("team:".length);
};

const sortByMatchNumber = (a: BracketMatch, b: BracketMatch) => {
  const aParts = a.id.split("-");
  const bParts = b.id.split("-");
  const aIndex = Number(aParts[aParts.length - 1]);
  const bIndex = Number(bParts[bParts.length - 1]);
  return aIndex - bIndex;
};

const createSplitVisualRounds = (
  bracketByRound: Record<BracketRound, BracketMatch[]>,
): {
  left: Record<BracketRound, BracketMatch[]>;
  right: Record<BracketRound, BracketMatch[]>;
  final?: BracketMatch;
} => {
  const sourcesByTarget = Object.values(bracketByRound)
    .flat()
    .reduce<Record<string, BracketMatch[]>>((acc, match) => {
      if (!match.nextMatchId) return acc;
      acc[match.nextMatchId] = [...(acc[match.nextMatchId] ?? []), match].sort(
        (a, b) => (a.nextSlot ?? 0) - (b.nextSlot ?? 0),
      );
      return acc;
    }, {});

  const collectRound = (match: BracketMatch, targetRound: BracketRound): BracketMatch[] => {
    if (match.round === targetRound) return [match];
    return (sourcesByTarget[match.id] ?? []).flatMap((sourceMatch) => collectRound(sourceMatch, targetRound));
  };

  const final = bracketByRound.FINAL[0];
  const emptySide = {
    ROUND_OF_32: [],
    ROUND_OF_16: [],
    QUARTER_FINAL: [],
    SEMI_FINAL: [],
    FINAL: [],
  } as Record<BracketRound, BracketMatch[]>;

  if (!final) return { left: emptySide, right: emptySide };

  const semifinalRoots = sourcesByTarget[final.id] ?? [];
  const buildSide = (root: BracketMatch | undefined): Record<BracketRound, BracketMatch[]> => {
    if (!root) return emptySide;

    return SIDE_ROUNDS.reduce(
      (acc, round) => {
        acc[round] = collectRound(root, round);
        return acc;
      },
      { ...emptySide },
    );
  };

  const left = buildSide(semifinalRoots[0]);
  const right = buildSide(semifinalRoots[1]);

  if (left.ROUND_OF_32.length !== 8 || right.ROUND_OF_32.length !== 8) {
    return BRACKET_ROUNDS.reduce(
      (acc, round) => {
        const matches = bracketByRound[round];
        if (round === "FINAL") return acc;
        const half = Math.ceil(matches.length / 2);
        acc.left[round] = matches.slice(0, half);
        acc.right[round] = matches.slice(half);
        return acc;
      },
      { left: { ...emptySide }, right: { ...emptySide }, final },
    );
  }

  return { left, right, final };
};

export function BracketDashboard() {
  const {
    allTeams,
    bracket,
    matches,
    upcomingMatch,
    selectedPoolTeamId,
    isLoading,
    error,
    lastFetchedAt,
    fetchTournamentData,
    eraseBracket,
    placeTeamInSlot,
    selectWinner,
    setSelectedPoolTeam,
  } = useBracketStore();

  useEffect(() => {
    void fetchTournamentData();
  }, [fetchTournamentData]);

  const teamsById = useMemo(
    () => Object.fromEntries(allTeams.map((team) => [team.id, team])),
    [allTeams],
  );

  const bracketByRound = useMemo(() => {
    const rounds = Object.values(bracket).reduce(
      (acc, match) => {
        acc[match.round].push(match);
        return acc;
      },
      {
        ROUND_OF_32: [],
        ROUND_OF_16: [],
        QUARTER_FINAL: [],
        SEMI_FINAL: [],
        FINAL: [],
      } as Record<BracketRound, BracketMatch[]>,
    );

    for (const round of Object.keys(rounds) as BracketRound[]) {
      rounds[round].sort(sortByMatchNumber);
    }
    return rounds;
  }, [bracket]);

  const splitBracket = useMemo(() => createSplitVisualRounds(bracketByRound), [bracketByRound]);

  const bannerMatch = upcomingMatch ? matches[upcomingMatch.matchId] : undefined;

  const handleDragEnd = (result: DropResult) => {
    const teamId = parseTeamDrag(result.draggableId);
    const destination = result.destination ? parseSlotDrop(result.destination.droppableId) : undefined;
    if (!teamId || !destination) return;

    placeTeamInSlot({
      source: "TEAM_POOL",
      teamId,
      targetMatchId: destination.matchId,
      targetSlotIndex: destination.slotIndex,
    });
  };

  const handleSlotClick = (matchId: string, slotIndex: 0 | 1) => {
    if (!selectedPoolTeamId) return;
    placeTeamInSlot({
      source: "TEAM_POOL",
      teamId: selectedPoolTeamId,
      targetMatchId: matchId,
      targetSlotIndex: slotIndex,
    });
  };

  const nextLabel = (match: BracketMatch) =>
    match.nextMatchId && bracket[match.nextMatchId] ? bracket[match.nextMatchId].label : undefined;

  const renderBracketMatch = (match: BracketMatch, index: number, side: "left" | "right" | "center") => {
    const layout = roundLayout[match.round];
    const column = side === "right" ? rightColumns[match.round] : leftColumns[match.round];
    const rowStart = index * layout.rowSpan + 1;
    const pointsRight = side !== "right";

    return (
      <div
        key={match.id}
        className="relative flex items-center"
        style={{
          gridColumn: column,
          gridRow: `${rowStart} / span ${layout.rowSpan}`,
        }}
      >
        {match.round !== "FINAL" && pointsRight ? (
          <span className="pointer-events-none absolute left-[13rem] right-[-1.15rem] top-1/2 h-px bg-gold-300/35">
            <span className="absolute right-0 top-1/2 h-2 w-2 -translate-y-1/2 rotate-45 border-r border-t border-gold-300/60" />
          </span>
        ) : null}
        {match.round !== "FINAL" && !pointsRight ? (
          <span className="pointer-events-none absolute left-[-1.15rem] right-[13rem] top-1/2 h-px bg-gold-300/35">
            <span className="absolute left-0 top-1/2 h-2 w-2 -translate-y-1/2 -rotate-[135deg] border-r border-t border-gold-300/60" />
          </span>
        ) : null}
        {match.round !== "ROUND_OF_32" && pointsRight ? (
          <span className="pointer-events-none absolute left-[-1.35rem] top-1/2 h-px w-5 bg-white/15" />
        ) : null}
        {match.round !== "ROUND_OF_32" && !pointsRight ? (
          <span className="pointer-events-none absolute right-[-1.35rem] top-1/2 h-px w-5 bg-white/15" />
        ) : null}
        <MatchCard
          match={match}
          teamsById={teamsById}
          liveMatch={match.liveMatchId ? matches[match.liveMatchId] : undefined}
          selectedPoolTeamId={selectedPoolTeamId}
          nextMatchLabel={nextLabel(match)}
          connectorSide={undefined}
          onSlotClick={handleSlotClick}
          onWinnerSelect={selectWinner}
        />
      </div>
    );
  };

  return (
    <DragDropContext onDragEnd={handleDragEnd}>
      <div className="min-h-screen text-white">
        <LiveBanner
          upcomingMatch={bannerMatch}
          isLoading={isLoading}
          error={error}
          lastFetchedAt={lastFetchedAt}
          teamsById={teamsById}
          onRefresh={fetchTournamentData}
        />

        <main className="mx-auto flex max-w-[1800px] flex-col gap-6 px-4 py-6 md:px-8">
          <section className="flex flex-col gap-4 border border-white/10 bg-pitch-950/70 p-4 shadow-glow lg:flex-row lg:items-center lg:justify-between">
            <div>
              <p className="text-xs font-black uppercase tracking-[0.18em] text-gold-300">Prediction Control</p>
              <h1 className="mt-1 text-2xl font-black text-white">World Cup 2026 Knockout Bracket</h1>
            </div>
            <button
              type="button"
              onClick={eraseBracket}
              className="inline-flex h-11 items-center justify-center gap-2 rounded border border-red-300/30 bg-red-500/12 px-4 text-sm font-black text-red-100 transition hover:bg-red-500/20"
            >
              <RotateCcw className="h-4 w-4" />
              Erase Bracket
            </button>
          </section>

          <section className="overflow-x-auto border border-white/10 bg-black/20 p-3">
            <div className="min-w-[136rem]">
              <div className="mb-2 grid grid-cols-9 gap-5">
                {[
                  "ROUND_OF_32",
                  "ROUND_OF_16",
                  "QUARTER_FINAL",
                  "SEMI_FINAL",
                  "FINAL",
                  "SEMI_FINAL",
                  "QUARTER_FINAL",
                  "ROUND_OF_16",
                  "ROUND_OF_32",
                ].map((round, index) => (
                  <h2
                    key={`${round}-${index}`}
                    className={clsx(
                      "text-xs font-black uppercase tracking-[0.18em]",
                      round === "FINAL" ? "text-gold-300" : "text-white/45",
                    )}
                  >
                    {roundTitle[round as BracketRound]}
                  </h2>
                ))}
              </div>
              <div className="grid grid-cols-[13rem_13rem_13rem_13rem_13rem_13rem_13rem_13rem_13rem] grid-rows-[repeat(8,7.85rem)] gap-x-5">
                {SIDE_ROUNDS.flatMap((round) =>
                  splitBracket.left[round].map((match, index) => renderBracketMatch(match, index, "left")),
                )}
                {splitBracket.final ? renderBracketMatch(splitBracket.final, 0, "center") : null}
                {SIDE_ROUNDS.flatMap((round) =>
                  splitBracket.right[round].map((match, index) => renderBracketMatch(match, index, "right")),
                )}
              </div>
            </div>
          </section>

          <section className="border border-white/10 bg-pitch-950/78 p-4">
            <div className="mb-4 flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
              <div>
                <p className="text-xs font-black uppercase tracking-[0.18em] text-gold-300">Master Pool</p>
                <h2 className="text-xl font-black text-white">All 48 Teams</h2>
                <p className="mt-1 text-sm text-white/55">
                  Drag a team onto any Round of 32 slot, or click a team and then click a target slot.
                </p>
              </div>
              {selectedPoolTeamId ? (
                <button
                  type="button"
                  onClick={() => setSelectedPoolTeam(undefined)}
                  className="w-fit rounded border border-white/15 px-3 py-2 text-sm font-bold text-white/70 hover:bg-white/10"
                >
                  Clear selected team
                </button>
              ) : null}
            </div>

            <Droppable droppableId="team-pool" direction="horizontal" isDropDisabled>
              {(provided) => (
                <div
                  ref={provided.innerRef}
                  {...provided.droppableProps}
                  className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8"
                >
                  {allTeams.map((team, index) => (
                    <Draggable key={team.id} draggableId={`team:${team.id}`} index={index} disableInteractiveElementBlocking>
                      {(dragProvided, snapshot) => (
                        <div
                          ref={dragProvided.innerRef}
                          {...dragProvided.draggableProps}
                          {...dragProvided.dragHandleProps}
                          role="button"
                          tabIndex={0}
                          onClick={() => setSelectedPoolTeam(team.id)}
                          onKeyDown={(event: KeyboardEvent<HTMLDivElement>) => {
                            if (event.key !== "Enter" && event.key !== " ") return;
                            event.preventDefault();
                            setSelectedPoolTeam(team.id);
                          }}
                          className={clsx(
                            "flex min-h-14 cursor-grab items-center gap-3 rounded border px-3 py-2 text-left transition active:cursor-grabbing",
                            selectedPoolTeamId === team.id
                              ? "border-gold-300 bg-gold-300/15"
                              : team.status === "ELIMINATED"
                                ? "border-white/5 bg-white/[0.025] opacity-45 grayscale hover:opacity-70"
                                : "border-white/10 bg-white/[0.045] hover:bg-white/[0.075]",
                            snapshot.isDragging && "border-emerald-300 bg-emerald-300/15 shadow-glow",
                          )}
                        >
                          <span className="grid h-8 w-8 shrink-0 place-items-center rounded bg-white/10">
                            {team.flagUrl ? (
                              <img src={team.flagUrl} alt="" className="h-5 w-7 object-cover" />
                            ) : (
                              <Shield className="h-4 w-4 text-white/55" />
                            )}
                          </span>
                          <span className="min-w-0">
                            <span className="block truncate text-sm font-black text-white">{team.name}</span>
                            <span className="block truncate text-xs text-white/45">
                              {team.status === "ELIMINATED"
                                ? "Eliminated"
                                : team.status === "QUALIFIED"
                                  ? "Qualified"
                                  : team.code ?? team.group ?? "FIFA"}
                            </span>
                          </span>
                        </div>
                      )}
                    </Draggable>
                  ))}
                  {provided.placeholder}
                </div>
              )}
            </Droppable>
          </section>

          <footer className="border border-white/10 bg-pitch-950/78 p-4 shadow-glow">
            <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
              <div>
                <p className="text-xs font-black uppercase tracking-[0.18em] text-gold-300">Project Credit</p>
                <h2 className="mt-1 flex flex-wrap items-center gap-2 text-xl font-black text-white">
                  <UserRound className="h-5 w-5 text-gold-300" />
                  Made by Md Mizanur Rahman
                </h2>
                <p className="mt-2 max-w-3xl text-sm leading-6 text-white/60">
                  If this FIFA 2026 bracket predictor helps you, please support the project with a GitHub star.
                  Anyone can contribute: fork the repository, improve the tracker, and open a pull request.
                </p>
              </div>

              <div className="flex flex-wrap gap-2 lg:justify-end">
                <a
                  href="mailto:sohanjs.bd@gmail.com"
                  className="inline-flex h-10 items-center gap-2 rounded border border-white/10 bg-white/[0.045] px-3 text-sm font-bold text-white/75 transition hover:bg-white/10 hover:text-white"
                >
                  <Mail className="h-4 w-4" />
                  Email
                </a>
                <a
                  href="https://github.com/SohanR"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-10 items-center gap-2 rounded border border-white/10 bg-white/[0.045] px-3 text-sm font-bold text-white/75 transition hover:bg-white/10 hover:text-white"
                >
                  <Github className="h-4 w-4" />
                  GitHub
                </a>
                <a
                  href="https://www.linkedin.com/in/mizanurrahman"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-10 items-center gap-2 rounded border border-white/10 bg-white/[0.045] px-3 text-sm font-bold text-white/75 transition hover:bg-white/10 hover:text-white"
                >
                  <ExternalLink className="h-4 w-4" />
                  LinkedIn
                </a>
                <a
                  href="https://mrsohan.netlify.app/"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-10 items-center gap-2 rounded border border-white/10 bg-white/[0.045] px-3 text-sm font-bold text-white/75 transition hover:bg-white/10 hover:text-white"
                >
                  <ExternalLink className="h-4 w-4" />
                  Portfolio
                </a>
                <a
                  href="https://github.com/SohanR/fifa-2026-bracket-predictor"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-10 items-center gap-2 rounded border border-gold-300/40 bg-gold-300 px-3 text-sm font-black text-black transition hover:bg-gold-400"
                >
                  <Star className="h-4 w-4" />
                  Star
                </a>
                <a
                  href="https://github.com/SohanR/fifa-2026-bracket-predictor/fork"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-10 items-center gap-2 rounded border border-emerald-300/30 bg-emerald-300/12 px-3 text-sm font-black text-emerald-100 transition hover:bg-emerald-300/20"
                >
                  <GitFork className="h-4 w-4" />
                  Fork
                </a>
              </div>
            </div>
          </footer>
        </main>
      </div>
    </DragDropContext>
  );
}
