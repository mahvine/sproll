export type Face = 1 | 2 | 3 | 4 | 5 | 6;
export type FeatureType = 2 | 3 | 4 | 5 | 6;
/** Orientation order: [top, bottom, north, south, east, west]. */
export type Orientation = readonly [Face, Face, Face, Face, Face, Face];
export type Direction = 'N' | 'S' | 'E' | 'W';
export type Cell = { readonly x: number; readonly y: number };
export type Die = Cell & {
  readonly id: string;
  readonly orientation: Orientation;
};
export type Feature = {
  readonly id: string;
  readonly type: FeatureType;
  readonly cells: readonly Cell[];
  /** True when a wildcard die (top face 1) was part of the group. */
  readonly wildcard: boolean;
};

export type Objective = { readonly type: FeatureType; readonly count: number };

export type Puzzle = {
  readonly id: string;
  readonly title?: string;
  readonly date?: string;
  readonly rulesetVersion: string;
  readonly width: number;
  readonly height: number;
  readonly initialDice: readonly Die[];
  readonly blockedCells: readonly Cell[];
  /**
   * Ice: a die that rolls onto ice keeps sliding the same way (on the same
   * face) until the next cell is blocked or it reaches normal ground.
   * Optional; puzzles without it play exactly as before.
   */
  readonly iceCells?: readonly Cell[];
  /** Mud: a die that lands here is stuck for good (it can still be planted). */
  readonly mudCells?: readonly Cell[];
  /** Fire: a die that lands here burns up; the fire goes out, leaving ash. */
  readonly fireCells?: readonly Cell[];
  readonly moveBudget: number;
  readonly objectives: readonly Objective[];
  readonly wildcardEnabled: boolean;
  /** Weekly curve: 1 easy (Mon–Tue) · 2 medium (Wed–Thu) · 3 hard (Fri–Sat) · 4 hardest (Sun). */
  readonly difficulty?: Difficulty;
};

export type Difficulty = 1 | 2 | 3 | 4;

export type Action =
  | {
      readonly type: 'ROLL';
      readonly dieId: string;
      readonly direction: Direction;
    }
  | {
      readonly type: 'PLANT';
      readonly dieIds: readonly string[];
      readonly target: FeatureType;
    }
  | { readonly type: 'FINISH' };

export type RunStatus = 'ACTIVE' | 'FINISHED';

export type GameState = {
  readonly puzzleId: string;
  readonly rulesetVersion: string;
  readonly dice: readonly Die[];
  readonly features: readonly Feature[];
  readonly movesUsed: number;
  readonly status: RunStatus;
  /** Rolls used when every objective first became satisfied on this action path. */
  readonly firstCompletionMoves: number | null;
  /** Fires that have burned a die and gone out (ash). Absent until one does. */
  readonly burned?: readonly Cell[];
};

export type ErrorCode =
  | 'RUN_FINISHED'
  | 'NO_MOVES'
  | 'UNKNOWN_DIE'
  | 'OUT_OF_BOUNDS'
  | 'BLOCKED'
  | 'OCCUPIED'
  | 'STUCK'
  | 'BAD_GROUP_SIZE'
  | 'DUPLICATE_DIE'
  | 'NOT_CONNECTED'
  | 'FACE_MISMATCH'
  | 'WILDCARD_NOT_ALLOWED'
  | 'OBJECTIVES_UNMET'
  | 'BAD_ACTION'
  | 'WRONG_PUZZLE'
  | 'WRONG_RULESET'
  | 'TOO_MANY_ACTIONS';

export type EngineError = {
  readonly code: ErrorCode;
  readonly message: string;
};
export type Result<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: EngineError };

export const ok = <T>(value: T): Result<T> => ({ ok: true, value });
export const fail = <T>(code: ErrorCode, message: string): Result<T> => ({
  ok: false,
  error: { code, message },
});
