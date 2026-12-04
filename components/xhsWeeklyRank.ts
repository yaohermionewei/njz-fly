export type WeeklyRank = number;
export type WeeklyRankDisplay = WeeklyRank | 'loading' | null;
export const WEEKLY_RANK_DISPLAY_LIMIT = 999;
type Board = 1 | 2 | 3 | 4 | 5;

interface LaunchOptions {
  miniToolEnv?: { buildVersion?: number | string };
}

interface MiniTool {
  getLaunchOptions?: () => Promise<LaunchOptions>;
  submitScore?: (options: { board: Board; score: number }) => Promise<unknown>;
  getMyRank?: (options: { board: Board; period: 'week' }) => Promise<{ status: string; rank?: number | null }>;
}

interface XhsBridge {
  launchOptions?: LaunchOptions;
  miniTool?: MiniTool;
}

// Each playable song must have its own board. The configuration lists the
// complete catalog's assignments, such as supernatural:1,ditto:2.
export function weeklyRankBoard(songId: string, catalog: readonly string[], configuration?: string) {
  if (!configuration || catalog.length > 5) return undefined;
  const assignments = new Map<string, Board>();
  const boards = new Set<number>();
  for (const entry of configuration.split(',')) {
    const match = /^([a-z0-9-]+):([1-5])$/.exec(entry.trim());
    if (!match) return undefined;
    const [, id, slot] = match;
    const board = Number(slot) as Board;
    if (assignments.has(id) || boards.has(board)) return undefined;
    assignments.set(id, board);
    boards.add(board);
  }
  return assignments.size === catalog.length && catalog.every(id => assignments.has(id))
    ? assignments.get(songId) : undefined;
}

export function weeklyRankPreview(value: string | null): WeeklyRank | null {
  return parseWeeklyRank(Number(value));
}

export function formatWeeklyRank(rank: WeeklyRank) {
  return rank > WEEKLY_RANK_DISPLAY_LIMIT ? `${WEEKLY_RANK_DISPLAY_LIMIT}+` : String(rank);
}

function parseWeeklyRank(rank: unknown): WeeklyRank | null {
  return typeof rank === 'number' && Number.isSafeInteger(rank) && rank >= 1 ? rank : null;
}

function buildVersion(options?: LaunchOptions) {
  const value = options?.miniToolEnv?.buildVersion;
  if ((typeof value !== 'number' && typeof value !== 'string') || !/^[1-9]\d{6,}$/.test(String(value))) return null;
  const build = Number(value);
  return Number.isSafeInteger(build) ? build : null;
}

function errorCode(error: unknown) {
  return error && typeof error === 'object' && 'errCode' in error ? error.errCode : undefined;
}

export async function getXhsClientVersion() {
  const xhs = (window as Window & { xhs?: XhsBridge }).xhs;
  const build = buildVersion(xhs?.launchOptions)
    ?? (typeof xhs?.miniTool?.getLaunchOptions === 'function' ? buildVersion(await xhs.miniTool.getLaunchOptions()) : null);
  return build === null ? null : Math.floor(build / 1000);
}

// Returns null immediately in the ordinary web game; a request only exists when
// the native bridge is present. The API reports the player's best rank this week.
export function submitWeeklyRank(board: Board, score: number): Promise<WeeklyRank | null> | null {
  const xhs = (window as Window & { xhs?: XhsBridge }).xhs;
  const miniTool = xhs?.miniTool;
  if (typeof miniTool?.submitScore !== 'function' || typeof miniTool.getMyRank !== 'function'
    || !Number.isFinite(score) || Math.abs(score) > 1_000_000) return null;

  const submit = miniTool.submitScore.bind(miniTool);
  const getRank = miniTool.getMyRank.bind(miniTool);
  return (async () => {
    const version = await getXhsClientVersion();
    if (version === null || version < 9510) return null;

    try {
      await submit({ board, score });
    } catch (error) {
      // For an unconfirmed write, read the actual weekly rank once available.
      // The platform requires reading back an uncertain write before any retry.
      if (errorCode(error) !== 2004) return null;
    }
    for (const delay of [0, 500, 1000, 2000, 4000]) {
      if (delay) await new Promise<void>(resolve => setTimeout(resolve, delay));
      try {
        const { status, rank } = await getRank({ board, period: 'week' });
        // OVER_LIMIT has no exact rank, so it cannot establish whether the player exceeded 999.
        return status === 'EXACT' ? parseWeeklyRank(rank) : null;
      } catch (error) {
        if (errorCode(error) !== 2002) return null;
      }
    }
    return null;
  })().catch(() => null);
}
