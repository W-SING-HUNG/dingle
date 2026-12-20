/**
 * 决策主流程共享类型（与 server/engine/rank.js、service/decision.js 对齐）。
 */

export type Method = 'single_choice' | 'approval' | 'ranking' | 'score' | 'budget' | 'yes_no';

export type Anonymity = 'none' | 'partial' | 'full';
export type Visibility = 'space' | 'link';
export type Threshold = 'majority' | 'supermajority' | 'unanimous';
export type DecisionStatus = 'open' | 'closed' | 'canceled';

export interface DecisionOption {
  id: string;
  label: string;
  note?: string;
  imageUrl?: string | null;
}

export interface DecisionSettings {
  anonymity: Anonymity;
  deadline: string | null;
  allowChange: boolean;
  visibility: Visibility;
  liveResult: boolean;
  quorumPct: number;
  threshold: Threshold;
  guestAllowed: boolean;
  maxPoints: number;
  /** 是否向参与者公开未投票名单（false 时后端不下发名单与未投票计数） */
  showWhoNotVoted?: boolean;
}

export interface MyBallot {
  participantId: string;
  payload: Record<string, unknown>;
  revision: number;
  updatedAt: string;
}

export interface DecisionDTO {
  id: string;
  spaceId: string | null;
  spaceName: string | null;
  title: string;
  description: string;
  method: Method;
  options: DecisionOption[];
  settings: DecisionSettings;
  status: DecisionStatus;
  owner: { id: string; name: string; avatar: string } | null;
  createdAt: string;
  closedAt: string | null;
  deadline: string | null;
  participantCount: number;
  invitedCount: number;
  votedCount: number;
  participationPct: number;
  myParticipant: { id: string; name: string; weight: number; hasVoted: boolean } | null;
  myBallot: MyBallot | null;
  canManage: boolean;
  result: Result | null;
  shareUrl: string;
  participants: { id: string; name: string; hasVoted: boolean }[] | null;
  /** 未投票人数；showWhoNotVoted=false 时后端返回 null */
  notVotedCount: number | null;
}

export interface ResultRow {
  optionId: string;
  label: string;
  rank: number;
  score: number;
  share: number;
  stats: {
    firstPlace?: number;
    avgScore?: number;
    medianScore?: number;
    approvals?: number;
    points?: number;
  };
  tie?: number;
}

export interface Result {
  method: Method;
  counts: {
    participants: number;
    voted: number;
    weightedVoted: number;
    invited: number;
    participationPct: number;
    quorumMet: boolean;
  };
  ranking: ResultRow[];
  winners: string[];
  winner: string | null;
  passed: boolean | null;
  pairwise: number[][] | null;
  condorcet: string | null;
  consistency: {
    condorcetWinnerExists: boolean;
    cycleDetected: boolean;
    topGapPct: number;
  };
  explanation: string[];
  integrity: {
    algorithm: string;
    version: string;
    hash: string;
    computedAt: string;
    ballotCount: number;
  };
}

/** 选票 payload，契约见 docs/CONTRACT.md §2.3.1；选项一律用 optionId。 */
export type BallotPayload =
  | { optionId: string }
  | { optionIds: string[] }
  | { ranked: string[] }
  | { scores: Record<string, number> }
  | { allocations: Record<string, number> }
  | { choice: 'yes' | 'no' | 'abstain' };

/** 回填草稿时用的宽松形态：服务端只回存过的字段，可能缺项。 */
export type BallotPayloadDraft = Partial<{
  optionId: string;
  optionIds: string[];
  ranked: string[];
  scores: Record<string, number>;
  allocations: Record<string, number>;
  choice: 'yes' | 'no' | 'abstain';
}>;

export interface Evidence {
  decisionId: string;
  title?: string;
  method: Method;
  options: DecisionOption[];
  settings?: DecisionSettings;
  ballots: { participantId: string; weight: number; payload: Record<string, unknown> }[];
  result?: Result | null;
  hash?: string | null;
  generatedAt?: string;
}
