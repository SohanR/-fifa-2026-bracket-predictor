export type TeamId = string;
export type MatchId = string;
export type GroupId = string;

export type TournamentStage =
  | "GROUP"
  | "ROUND_OF_32"
  | "ROUND_OF_16"
  | "QUARTER_FINAL"
  | "SEMI_FINAL"
  | "THIRD_PLACE"
  | "FINAL"
  | "UNKNOWN";

export type BracketRound =
  | "ROUND_OF_32"
  | "ROUND_OF_16"
  | "QUARTER_FINAL"
  | "SEMI_FINAL"
  | "FINAL";

export type MatchStatus =
  | "SCHEDULED"
  | "LIVE"
  | "HALFTIME"
  | "FINISHED"
  | "POSTPONED"
  | "CANCELLED"
  | "UNKNOWN";

export interface Team {
  id: TeamId;
  name: string;
  code?: string;
  fifaCode?: string;
  flagUrl?: string;
  group?: GroupId;
  confederation?: string;
  status?: "QUALIFIED" | "ELIMINATED" | "UNKNOWN";
  raw?: unknown;
}

export interface StandingTeam {
  teamId: TeamId;
  teamName: string;
  group: GroupId;
  position: number;
  played?: number;
  won?: number;
  drawn?: number;
  lost?: number;
  goalsFor?: number;
  goalsAgainst?: number;
  goalDifference?: number;
  points?: number;
  raw?: unknown;
}

export interface GroupStanding {
  group: GroupId;
  teams: StandingTeam[];
  raw?: unknown;
}

export interface MatchTeamRef {
  teamId?: TeamId;
  name: string;
  code?: string;
  flagUrl?: string;
}

export interface MatchScore {
  home?: number;
  away?: number;
  homePenalty?: number;
  awayPenalty?: number;
}

export interface Match {
  id: MatchId;
  matchNumber?: number;
  stage: TournamentStage;
  status: MatchStatus;
  group?: GroupId;
  home?: MatchTeamRef;
  away?: MatchTeamRef;
  score: MatchScore;
  winnerTeamId?: TeamId;
  kickoffAt?: string;
  venue?: string;
  raw?: unknown;
}

export interface BracketSlot {
  id: string;
  seedLabel: string;
  teamId?: TeamId;
  sourceMatchId?: MatchId;
  sourceSlot?: "WINNER" | "LOSER";
  lockedByLiveData?: boolean;
}

export interface BracketMatch {
  id: MatchId;
  round: BracketRound;
  label: string;
  nextMatchId?: MatchId;
  nextSlot?: 0 | 1;
  liveMatchId?: MatchId;
  slots: [BracketSlot, BracketSlot];
  predictedWinnerId?: TeamId;
}

export type BracketState = Record<MatchId, BracketMatch>;

export interface UpcomingMatch {
  matchId: MatchId;
  status: MatchStatus;
  kickoffAt?: string;
  home?: MatchTeamRef;
  away?: MatchTeamRef;
  score: MatchScore;
}

export interface BracketPlacementPayload {
  source: "TEAM_POOL" | "BRACKET_SLOT";
  teamId: TeamId;
  targetMatchId: MatchId;
  targetSlotIndex: 0 | 1;
}

export interface FetchTournamentDataResult {
  teams: Team[];
  groups: GroupStanding[];
  matches: Record<MatchId, Match>;
  upcomingMatch?: UpcomingMatch;
}

export interface BracketStoreState {
  allTeams: Team[];
  groupStandings: GroupStanding[];
  matches: Record<MatchId, Match>;
  bracket: BracketState;
  upcomingMatch?: UpcomingMatch;
  selectedPoolTeamId?: TeamId;
  isLoading: boolean;
  error?: string;
  lastFetchedAt?: string;
  fetchTournamentData: () => Promise<void>;
  selectWinner: (matchId: MatchId, teamId: TeamId) => void;
  placeTeamInSlot: (payload: BracketPlacementPayload) => void;
  setSelectedPoolTeam: (teamId?: TeamId) => void;
  eraseBracket: () => void;
}
