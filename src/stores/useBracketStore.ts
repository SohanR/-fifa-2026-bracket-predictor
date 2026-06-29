import { create } from "zustand";
import type {
  BracketMatch,
  BracketPlacementPayload,
  BracketRound,
  BracketSlot,
  BracketState,
  BracketStoreState,
  FetchTournamentDataResult,
  GroupStanding,
  Match,
  MatchId,
  MatchScore,
  MatchStatus,
  MatchTeamRef,
  StandingTeam,
  Team,
  TeamId,
  TournamentStage,
  UpcomingMatch,
} from "../types";

const API_BASE_URL = "https://worldcup26.ir/get";

const BRACKET_ROUNDS: BracketRound[] = [
  "ROUND_OF_32",
  "ROUND_OF_16",
  "QUARTER_FINAL",
  "SEMI_FINAL",
  "FINAL",
];

const ROUND_LABELS: Record<BracketRound, string> = {
  ROUND_OF_32: "Round of 32",
  ROUND_OF_16: "Round of 16",
  QUARTER_FINAL: "Quarter-final",
  SEMI_FINAL: "Semi-final",
  FINAL: "Final",
};

const MATCH_COUNTS: Record<BracketRound, number> = {
  ROUND_OF_32: 16,
  ROUND_OF_16: 8,
  QUARTER_FINAL: 4,
  SEMI_FINAL: 2,
  FINAL: 1,
};

type JsonObject = Record<string, unknown>;

const isRecord = (value: unknown): value is JsonObject =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const STADIUM_TIME_ZONES: Record<string, string> = {
  "1": "America/Mexico_City",
  "2": "America/Mexico_City",
  "3": "America/Monterrey",
  "4": "America/Chicago",
  "5": "America/Chicago",
  "6": "America/Chicago",
  "7": "America/New_York",
  "8": "America/New_York",
  "9": "America/New_York",
  "10": "America/New_York",
  "11": "America/New_York",
  "12": "America/Toronto",
  "13": "America/Vancouver",
  "14": "America/Los_Angeles",
  "15": "America/Los_Angeles",
  "16": "America/Los_Angeles",
};

const asArray = (value: unknown): unknown[] => {
  if (Array.isArray(value)) return value;
  if (!isRecord(value)) return [];

  for (const key of ["data", "teams", "groups", "games", "matches", "response", "results"]) {
    const nested = value[key];
    if (Array.isArray(nested)) return nested;
  }

  return [];
};

const read = (source: unknown, keys: string[]): unknown => {
  if (!isRecord(source)) return undefined;
  for (const key of keys) {
    const value = source[key];
    if (value !== undefined && value !== null && value !== "") return value;
  }
  return undefined;
};

const stringValue = (source: unknown, keys: string[], fallback = ""): string => {
  const value = read(source, keys);
  if (typeof value === "string") return value.trim();
  if (typeof value === "number") return String(value);
  return fallback;
};

const numberValue = (source: unknown, keys: string[]): number | undefined => {
  const value = read(source, keys);
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : undefined;
  }
  return undefined;
};

const offsetInMilliseconds = (date: Date, timeZone: string): number => {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);

  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  const asUtc = Date.UTC(
    Number(values.year),
    Number(values.month) - 1,
    Number(values.day),
    Number(values.hour),
    Number(values.minute),
    Number(values.second),
  );

  return asUtc - date.getTime();
};

const zonedDateTimeToUtcIso = (
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  timeZone: string,
): string => {
  const utcGuess = new Date(Date.UTC(year, month - 1, day, hour, minute));
  const offset = offsetInMilliseconds(utcGuess, timeZone);
  const corrected = new Date(utcGuess.getTime() - offset);
  const secondOffset = offsetInMilliseconds(corrected, timeZone);

  return new Date(utcGuess.getTime() - secondOffset).toISOString();
};

const normalizeStatus = (value: unknown): MatchStatus => {
  const status = String(value ?? "").toLowerCase();
  if (["live", "in_play", "playing", "first_half", "second_half"].includes(status)) return "LIVE";
  if (/^\d+$/.test(status)) return "LIVE";
  if (["ht", "halftime", "half_time"].includes(status)) return "HALFTIME";
  if (["finished", "ft", "full_time", "completed"].includes(status)) return "FINISHED";
  if (["postponed"].includes(status)) return "POSTPONED";
  if (["cancelled", "canceled"].includes(status)) return "CANCELLED";
  if (["scheduled", "fixture", "not_started", "notstarted", "upcoming"].includes(status)) return "SCHEDULED";
  return "UNKNOWN";
};

const normalizeStage = (source: unknown, matchNumber?: number): TournamentStage => {
  const raw = stringValue(source, ["stage", "round", "type", "phase", "match_type", "matchType"]).toLowerCase();
  if (raw === "group" || raw.includes("group")) return "GROUP";
  if (raw === "r32" || raw.includes("32")) return "ROUND_OF_32";
  if (raw === "r16" || raw.includes("16")) return "ROUND_OF_16";
  if (raw === "qf" || raw.includes("quarter")) return "QUARTER_FINAL";
  if (raw === "sf" || raw.includes("semi")) return "SEMI_FINAL";
  if (raw === "third" || raw.includes("third") || raw.includes("3rd")) return "THIRD_PLACE";
  if (raw === "final" || raw.includes("final")) return "FINAL";

  if (matchNumber !== undefined) {
    if (matchNumber <= 72) return "GROUP";
    if (matchNumber <= 88) return "ROUND_OF_32";
    if (matchNumber <= 96) return "ROUND_OF_16";
    if (matchNumber <= 100) return "QUARTER_FINAL";
    if (matchNumber <= 102) return "SEMI_FINAL";
    if (matchNumber === 103) return "THIRD_PLACE";
    if (matchNumber === 104) return "FINAL";
  }

  return "UNKNOWN";
};

const normalizeDate = (source: unknown): string | undefined => {
  const localDate = read(source, ["local_date"]);
  if (typeof localDate === "string") {
    const match = localDate.match(/^(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}):(\d{2})$/);
    const stadiumId = stringValue(source, ["stadium_id", "stadiumId"]);
    const timeZone = STADIUM_TIME_ZONES[stadiumId];

    if (match && timeZone) {
      const [, month, day, year, hour, minute] = match;
      return zonedDateTimeToUtcIso(
        Number(year),
        Number(month),
        Number(day),
        Number(hour),
        Number(minute),
        timeZone,
      );
    }
  }

  const value = read(source, [
    "kickoffAt",
    "date",
    "datetime",
    "matchDate",
    "match_date",
    "time",
    "utcDate",
  ]);
  if (typeof value !== "string" && typeof value !== "number") return undefined;

  if (typeof value === "string") {
    const match = value.match(/^(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}):(\d{2})$/);
    if (match) {
      const [, month, day, year, hour, minute] = match;
      return new Date(Number(year), Number(month) - 1, Number(day), Number(hour), Number(minute)).toISOString();
    }
  }

  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toISOString();
};

const normalizeTeam = (payload: unknown, fallbackIndex = 0): Team => {
  const id =
    stringValue(payload, ["id", "team_id", "teamId", "_id", "code", "fifa_code", "fifaCode"]) ||
    `team-${fallbackIndex + 1}`;
  const name =
    stringValue(payload, ["name_en", "name", "team", "team_name", "teamName", "country", "country_name"]) ||
    `Team ${fallbackIndex + 1}`;

  return {
    id,
    name,
    code: stringValue(payload, ["code", "abbr", "abbreviation"]) || undefined,
    fifaCode: stringValue(payload, ["fifa_code", "fifaCode"]) || undefined,
    flagUrl: stringValue(payload, ["flag", "flag_url", "flagUrl", "logo"]) || undefined,
    group: stringValue(payload, ["group", "groups", "group_id", "groupId"]) || undefined,
    confederation: stringValue(payload, ["confederation", "continent"]) || undefined,
    raw: payload,
  };
};

const normalizeMatchTeam = (payload: unknown, prefix: "home" | "away"): MatchTeamRef | undefined => {
  const nested = read(payload, [prefix, `${prefix}Team`, `${prefix}_team`]);
  const source = isRecord(nested) ? nested : payload;
  const id = isRecord(nested)
    ? stringValue(source, ["id", "team_id", "teamId", "_id"])
    : stringValue(source, [`${prefix}_team_id`, `${prefix}TeamId`, `${prefix}_id`]);
  const name = stringValue(source, [
    "name_en",
    "name",
    "team",
    "team_name",
    "teamName",
    `${prefix}Team`,
    `${prefix}_team`,
    `${prefix}_team_name_en`,
    `${prefix}_team_label`,
    `${prefix}Name`,
    `${prefix}_name`,
  ]);

  if ((!id || id === "0") && !name) return undefined;

  return {
    teamId: id && id !== "0" ? id : undefined,
    name: name || "TBD",
    code: stringValue(source, ["code", "abbr", "abbreviation", `${prefix}Code`, `${prefix}_code`]) || undefined,
    flagUrl: stringValue(source, ["flag", "flag_url", "flagUrl", `${prefix}Flag`, `${prefix}_flag`]) || undefined,
  };
};

const normalizeScore = (payload: unknown): MatchScore => ({
  home: numberValue(payload, ["homeScore", "home_score", "scoreHome", "home_goals", "goalsHome"]),
  away: numberValue(payload, ["awayScore", "away_score", "scoreAway", "away_goals", "goalsAway"]),
  homePenalty: numberValue(payload, ["homePenalty", "home_penalty", "home_penalties"]),
  awayPenalty: numberValue(payload, ["awayPenalty", "away_penalty", "away_penalties"]),
});

const normalizeMatch = (payload: unknown, fallbackIndex = 0): Match => {
  const matchNumber = numberValue(payload, ["matchNumber", "match_number", "gameNumber", "game_number", "number"]);
  const id =
    stringValue(payload, ["id", "match_id", "matchId", "game_id", "gameId"]) ||
    (matchNumber ? `match-${matchNumber}` : `match-${fallbackIndex + 1}`);
  const stage = normalizeStage(payload, matchNumber);

  return {
    id,
    matchNumber,
    stage,
    status:
      stringValue(payload, ["finished"]).toLowerCase() === "true"
        ? "FINISHED"
        : normalizeStatus(read(payload, ["status", "match_status", "state", "time_elapsed"])),
    group: stringValue(payload, ["group", "group_id", "groupId"]) || undefined,
    home: normalizeMatchTeam(payload, "home"),
    away: normalizeMatchTeam(payload, "away"),
    score: normalizeScore(payload),
    winnerTeamId: stringValue(payload, ["winnerTeamId", "winner_team_id", "winner", "winner_id"]) || undefined,
    kickoffAt: normalizeDate(payload),
    venue: stringValue(payload, ["venue", "stadium", "location"]) || undefined,
    raw: payload,
  };
};

const normalizeStandingTeam = (payload: unknown, group: string, fallbackIndex: number): StandingTeam => {
  const teamId = stringValue(payload, ["teamId", "team_id", "id", "code"]) || `${group}-${fallbackIndex + 1}`;

  return {
    teamId,
    teamName:
      stringValue(payload, ["teamName", "team_name", "name_en", "name", "team", "country"]) || `Team ${fallbackIndex + 1}`,
    group,
    position: numberValue(payload, ["position", "rank", "place"]) ?? fallbackIndex + 1,
    played: numberValue(payload, ["played", "playedGames", "played_games", "mp"]),
    won: numberValue(payload, ["won", "wins", "w"]),
    drawn: numberValue(payload, ["drawn", "draws", "d"]),
    lost: numberValue(payload, ["lost", "losses", "l"]),
    goalsFor: numberValue(payload, ["goalsFor", "goals_for", "gf"]),
    goalsAgainst: numberValue(payload, ["goalsAgainst", "goals_against", "ga"]),
    goalDifference: numberValue(payload, ["goalDifference", "goal_difference", "gd"]),
    points: numberValue(payload, ["points", "pts"]),
    raw: payload,
  };
};

const normalizeGroups = (payload: unknown): GroupStanding[] => {
  const groups = asArray(payload);

  return groups.map((groupPayload, groupIndex) => {
    const group =
      stringValue(groupPayload, ["group", "group_id", "groupId", "name", "letter"]) ||
      String.fromCharCode(65 + groupIndex);
    const teamsPayload = asArray(read(groupPayload, ["teams", "standings", "table"]) ?? groupPayload);

    return {
      group,
      teams: teamsPayload
        .map((teamPayload, teamIndex) => normalizeStandingTeam(teamPayload, group, teamIndex))
        .sort((a, b) => a.position - b.position),
      raw: groupPayload,
    };
  });
};

const fetchJson = async (path: string): Promise<unknown> => {
  const response = await fetch(`${API_BASE_URL}/${path}`);
  if (!response.ok) {
    throw new Error(`GET /${path} failed with ${response.status}`);
  }
  return response.json();
};

export const getNextChronologicalMatch = (matches: Record<MatchId, Match>, now = new Date()): UpcomingMatch | undefined => {
  const live = Object.values(matches)
    .filter((match) => match.status === "LIVE" || match.status === "HALFTIME")
    .sort((a, b) => (Date.parse(a.kickoffAt ?? "") || 0) - (Date.parse(b.kickoffAt ?? "") || 0))[0];

  const unfinished = Object.values(matches).filter(
    (match) =>
      match.status !== "FINISHED" &&
      match.status !== "CANCELLED" &&
      match.status !== "POSTPONED" &&
      match.kickoffAt &&
      Number.isFinite(Date.parse(match.kickoffAt)),
  );
  const next24Hours = unfinished
    .filter((match) => {
      const kickoff = Date.parse(match.kickoffAt ?? "");
      return kickoff >= now.getTime() && kickoff <= now.getTime() + 24 * 60 * 60 * 1000;
    })
    .sort((a, b) => Date.parse(a.kickoffAt ?? "") - Date.parse(b.kickoffAt ?? ""))[0];
  const next = unfinished
    .filter((match) => Date.parse(match.kickoffAt ?? "") >= now.getTime())
    .sort((a, b) => Date.parse(a.kickoffAt ?? "") - Date.parse(b.kickoffAt ?? ""))[0];

  const match = live ?? next24Hours ?? next;
  if (!match) return undefined;

  return {
    matchId: match.id,
    status: match.status,
    kickoffAt: match.kickoffAt,
    home: match.home,
    away: match.away,
    score: match.score,
  };
};

const createBracketMatch = (round: BracketRound, index: number): BracketMatch => {
  const roundIndex = BRACKET_ROUNDS.indexOf(round);
  const id = `${round}-${index + 1}`;
  const nextRound = BRACKET_ROUNDS[roundIndex + 1];
  const nextIndex = Math.floor(index / 2);

  return {
    id,
    round,
    label: `${ROUND_LABELS[round]} ${index + 1}`,
    nextMatchId: nextRound ? `${nextRound}-${nextIndex + 1}` : undefined,
    nextSlot: nextRound ? ((index % 2) as 0 | 1) : undefined,
    slots: [
      { id: `${id}-slot-1`, seedLabel: "TBD" },
      { id: `${id}-slot-2`, seedLabel: "TBD" },
    ],
  };
};

const createEmptyBracket = (): BracketState => {
  const bracket: BracketState = {};
  for (const round of BRACKET_ROUNDS) {
    for (let index = 0; index < MATCH_COUNTS[round]; index += 1) {
      const match = createBracketMatch(round, index);
      bracket[match.id] = match;
    }
  }
  return bracket;
};

const sortedKnockoutMatches = (matches: Record<MatchId, Match>): Match[] =>
  Object.values(matches)
    .filter((match) => match.stage !== "GROUP" && match.stage !== "THIRD_PLACE" && match.stage !== "UNKNOWN")
    .sort((a, b) => {
      const numberA = a.matchNumber ?? Number.MAX_SAFE_INTEGER;
      const numberB = b.matchNumber ?? Number.MAX_SAFE_INTEGER;
      return numberA - numberB || String(a.kickoffAt ?? "").localeCompare(String(b.kickoffAt ?? ""));
    });

const inferQualifiedTeams = (groups: GroupStanding[]): TeamId[] => {
  const topTwo = groups.flatMap((group) => group.teams.filter((team) => team.position <= 2));
  const thirdPlaced = groups
    .flatMap((group) => group.teams.filter((team) => team.position === 3))
    .sort((a, b) => {
      const points = (b.points ?? 0) - (a.points ?? 0);
      if (points !== 0) return points;
      return (b.goalDifference ?? 0) - (a.goalDifference ?? 0);
    })
    .slice(0, 8);

  return [...topTwo, ...thirdPlaced].map((team) => team.teamId).slice(0, 32);
};

const getQualifiedTeamIds = (matches: Record<MatchId, Match>, groups: GroupStanding[]): Set<TeamId> => {
  const roundOf32TeamIds = sortedKnockoutMatches(matches)
    .filter((match) => match.stage === "ROUND_OF_32")
    .flatMap((match) => [match.home?.teamId, match.away?.teamId])
    .filter((teamId): teamId is TeamId => Boolean(teamId));

  return new Set(roundOf32TeamIds.length >= 32 ? roundOf32TeamIds : inferQualifiedTeams(groups));
};

const applyTeamStatuses = (
  teams: Team[],
  matches: Record<MatchId, Match>,
  groups: GroupStanding[],
): Team[] => {
  const qualifiedTeamIds = getQualifiedTeamIds(matches, groups);
  if (qualifiedTeamIds.size === 0) return teams.map((team) => ({ ...team, status: "UNKNOWN" }));

  return teams.map((team) => ({
    ...team,
    status: qualifiedTeamIds.has(team.id) ? "QUALIFIED" : "ELIMINATED",
  }));
};

const parseSourceMatchNumber = (label: string | undefined): MatchId | undefined => {
  const match = label?.match(/Winner Match\s+(\d+)/i);
  return match?.[1];
};

const initializeBracketFromTournament = (
  matches: Record<MatchId, Match>,
  groups: GroupStanding[],
): BracketState => {
  const bracket = assignLiveMatchLinks(createEmptyBracket(), matches);
  const knockoutMatches = sortedKnockoutMatches(matches);
  const roundOf32 = knockoutMatches.filter((match) => match.stage === "ROUND_OF_32").slice(0, 16);

  if (roundOf32.length > 0) {
    roundOf32.forEach((apiMatch, index) => {
      const bracketId = `ROUND_OF_32-${index + 1}`;
      const bracketMatch = bracket[bracketId];
      if (!bracketMatch) return;

      bracket[bracketId] = {
        ...bracketMatch,
        liveMatchId: apiMatch.id,
        slots: [
          {
            ...bracketMatch.slots[0],
            seedLabel: apiMatch.home?.name ?? "TBD",
            teamId: apiMatch.home?.teamId,
            lockedByLiveData: false,
          },
          {
            ...bracketMatch.slots[1],
            seedLabel: apiMatch.away?.name ?? "TBD",
            teamId: apiMatch.away?.teamId,
            lockedByLiveData: false,
          },
        ],
      };
    });
    return bracket;
  }

  inferQualifiedTeams(groups).forEach((teamId, index) => {
    const matchIndex = Math.floor(index / 2);
    const slotIndex = (index % 2) as 0 | 1;
    const bracketId = `ROUND_OF_32-${matchIndex + 1}`;
    const bracketMatch = bracket[bracketId];
    if (!bracketMatch) return;

    const slots = [...bracketMatch.slots] as [BracketSlot, BracketSlot];
    slots[slotIndex] = {
      ...slots[slotIndex],
      teamId,
      seedLabel: `Qualified ${index + 1}`,
      lockedByLiveData: false,
    };
    bracket[bracketId] = { ...bracketMatch, slots };
  });

  return bracket;
};

const assignLiveMatchLinks = (bracket: BracketState, matches: Record<MatchId, Match>): BracketState => {
  const nextBracket = { ...bracket };
  const knockoutMatches = sortedKnockoutMatches(matches);
  const apiMatchToBracketId = new Map<MatchId, MatchId>();

  for (const round of BRACKET_ROUNDS) {
    const apiRoundMatches = knockoutMatches.filter((match) => match.stage === round).slice(0, MATCH_COUNTS[round]);
    apiRoundMatches.forEach((apiMatch, index) => {
      const bracketId = `${round}-${index + 1}`;
      const bracketMatch = nextBracket[bracketId];
      if (!bracketMatch) return;
      apiMatchToBracketId.set(apiMatch.id, bracketId);
      nextBracket[bracketId] = {
        ...bracketMatch,
        label: `${ROUND_LABELS[round]} ${apiMatch.id}`,
        liveMatchId: apiMatch.id,
      };
    });
  }

  for (const apiMatch of knockoutMatches) {
    const targetBracketId = apiMatchToBracketId.get(apiMatch.id);
    if (!targetBracketId) continue;

    const homeSource = parseSourceMatchNumber(stringValue(apiMatch.raw, ["home_team_label"]));
    const awaySource = parseSourceMatchNumber(stringValue(apiMatch.raw, ["away_team_label"]));

    [
      [homeSource, 0],
      [awaySource, 1],
    ].forEach(([sourceApiMatchId, nextSlot]) => {
      if (typeof sourceApiMatchId !== "string") return;
      const sourceBracketId = apiMatchToBracketId.get(sourceApiMatchId);
      if (!sourceBracketId) return;
      const sourceMatch = nextBracket[sourceBracketId];
      nextBracket[sourceBracketId] = {
        ...sourceMatch,
        nextMatchId: targetBracketId,
        nextSlot: nextSlot as 0 | 1,
      };
    });
  }

  return nextBracket;
};

const eraseBracketPredictions = (matches: Record<MatchId, Match>): BracketState =>
  assignLiveMatchLinks(createEmptyBracket(), matches);

const fetchTournamentDataSnapshot = async (): Promise<FetchTournamentDataResult> => {
  const [gamesPayload, teamsPayload, groupsPayload] = await Promise.all([
    fetchJson("games"),
    fetchJson("teams"),
    fetchJson("groups"),
  ]);

  const groups = normalizeGroups(groupsPayload);
  const matches = Object.fromEntries(
    asArray(gamesPayload).map((payload, index) => {
      const match = normalizeMatch(payload, index);
      return [match.id, match];
    }),
  );
  const teams = applyTeamStatuses(asArray(teamsPayload).map(normalizeTeam), matches, groups);

  return {
    teams,
    groups,
    matches,
    upcomingMatch: getNextChronologicalMatch(matches),
  };
};

const clearDownstream = (bracket: BracketState, matchId?: MatchId): BracketState => {
  if (!matchId) return bracket;
  const match = bracket[matchId];
  if (!match) return bracket;

  let nextBracket = bracket;
  if (match.predictedWinnerId || match.slots.some((slot) => slot.teamId && !slot.lockedByLiveData)) {
    nextBracket = {
      ...nextBracket,
      [matchId]: {
        ...match,
        predictedWinnerId: undefined,
        slots: match.slots.map((slot) => ({
          ...slot,
          teamId: slot.lockedByLiveData ? slot.teamId : undefined,
          seedLabel: slot.lockedByLiveData ? slot.seedLabel : "TBD",
          sourceMatchId: slot.lockedByLiveData ? slot.sourceMatchId : undefined,
          sourceSlot: slot.lockedByLiveData ? slot.sourceSlot : undefined,
        })) as [BracketSlot, BracketSlot],
      },
    };
  }

  return clearDownstream(nextBracket, match.nextMatchId);
};

const advanceWinner = (bracket: BracketState, matchId: MatchId, teamId: TeamId): BracketState => {
  const match = bracket[matchId];
  if (!match?.nextMatchId || match.nextSlot === undefined) return bracket;

  const nextMatch = bracket[match.nextMatchId];
  if (!nextMatch) return bracket;

  const slots = [...nextMatch.slots] as [BracketSlot, BracketSlot];
  slots[match.nextSlot] = {
    ...slots[match.nextSlot],
    teamId,
    seedLabel: "Winner",
    sourceMatchId: matchId,
    sourceSlot: "WINNER",
    lockedByLiveData: false,
  };

  return {
    ...bracket,
    [nextMatch.id]: {
      ...nextMatch,
      slots,
    },
  };
};

export const useBracketStore = create<BracketStoreState>((set, get) => ({
  allTeams: [],
  groupStandings: [],
  matches: {},
  bracket: createEmptyBracket(),
  upcomingMatch: undefined,
  selectedPoolTeamId: undefined,
  isLoading: false,
  error: undefined,
  lastFetchedAt: undefined,

  fetchTournamentData: async () => {
    set({ isLoading: true, error: undefined });
    try {
      const snapshot = await fetchTournamentDataSnapshot();
      set({
        allTeams: snapshot.teams,
        groupStandings: snapshot.groups,
        matches: snapshot.matches,
        upcomingMatch: snapshot.upcomingMatch,
        bracket: initializeBracketFromTournament(snapshot.matches, snapshot.groups),
        lastFetchedAt: new Date().toISOString(),
        isLoading: false,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to fetch tournament data";
      set({ error: message, isLoading: false });
    }
  },

  selectWinner: (matchId, teamId) => {
    const current = get().bracket;
    const match = current[matchId];
    if (!match) return;

    const teamIsInMatch = match.slots.some((slot) => slot.teamId === teamId);
    if (!teamIsInMatch) return;

    const changedWinner = match.predictedWinnerId && match.predictedWinnerId !== teamId;
    const withWinner = {
      ...current,
      [matchId]: {
        ...match,
        predictedWinnerId: teamId,
      },
    };

    const cleared = changedWinner ? clearDownstream(withWinner, match.nextMatchId) : withWinner;
    set({ bracket: advanceWinner(cleared, matchId, teamId) });
  },

  placeTeamInSlot: (payload: BracketPlacementPayload) => {
    const current = get().bracket;
    const match = current[payload.targetMatchId];
    if (!match || match.round !== "ROUND_OF_32") return;

    const targetSlot = match.slots[payload.targetSlotIndex];
    if (targetSlot.lockedByLiveData) return;

    const slots = [...match.slots] as [BracketSlot, BracketSlot];
    slots[payload.targetSlotIndex] = {
      ...targetSlot,
      teamId: payload.teamId,
      seedLabel: "User pick",
      sourceMatchId: undefined,
      sourceSlot: undefined,
      lockedByLiveData: false,
    };

    const updated = {
      ...current,
      [match.id]: {
        ...match,
        slots,
        predictedWinnerId:
          match.predictedWinnerId === targetSlot.teamId ? undefined : match.predictedWinnerId,
      },
    };

    set({
      bracket: clearDownstream(updated, match.nextMatchId),
      selectedPoolTeamId: undefined,
    });
  },

  setSelectedPoolTeam: (teamId) => set({ selectedPoolTeamId: teamId }),

  eraseBracket: () => {
    const { matches, groupStandings } = get();
    set({
      bracket: initializeBracketFromTournament(matches, groupStandings),
      selectedPoolTeamId: undefined,
    });
  },
}));
