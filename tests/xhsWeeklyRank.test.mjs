import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { afterEach, test } from 'node:test';
import ts from 'typescript';

const source = readFileSync(new URL('../components/xhsWeeklyRank.ts', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, { compilerOptions: {
  target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext,
} });
const { weeklyRankBoard, weeklyRankPreview, submitWeeklyRank, formatWeeklyRank } =
  await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);

afterEach(() => { delete globalThis.window; });

function installBridge(miniTool, buildVersion = '9510004') {
  globalThis.window = { xhs: { launchOptions: { miniToolEnv: { buildVersion } }, miniTool } };
}

test('a song needs a unique board and every playable song needs an assignment', () => {
  const songs = ['supernatural', 'ditto'];
  assert.equal(weeklyRankBoard('ditto', songs, 'supernatural:1,ditto:2'), 2);
  assert.equal(weeklyRankBoard('attention', songs, 'supernatural:1,ditto:2'), undefined);
  assert.equal(weeklyRankBoard('supernatural', songs, 'supernatural:1'), undefined);
  assert.equal(weeklyRankBoard('supernatural', songs, 'supernatural:1,ditto:1'), undefined);
  assert.equal(weeklyRankBoard('supernatural', songs, 'supernatural:6,ditto:2'), undefined);
  assert.equal(weeklyRankBoard('supernatural', [...songs, 'omg', 'cookie', 'last-christmas', 'attention'],
    'supernatural:1,ditto:2,omg:3,cookie:4,last-christmas:5'), undefined);
});

test('submits the run once and reads rank for the same board and the current week', async () => {
  const calls = [];
  installBridge({
    async submitScore(options) { calls.push(['score', options]); return { score: 6000 }; },
    async getMyRank(options) { calls.push(['rank', options]); return { status: 'EXACT', rank: 12, score: 5200 }; },
  });
  assert.equal(await submitWeeklyRank(3, 4860), 12);
  assert.deepEqual(calls, [['score', { board: 3, score: 4860 }], ['rank', { board: 3, period: 'week' }]]);
});

test('outside the container or below the version floor there is no rank call', async () => {
  globalThis.window = {};
  assert.equal(submitWeeklyRank(1, 100), null);
  let calls = 0;
  const bridge = {
    async submitScore() { calls++; },
    async getMyRank() { calls++; return { status: 'EXACT', rank: 1 }; },
  };
  for (const version of ['9509999', 'invalid', null]) {
    installBridge(bridge, version);
    assert.equal(await submitWeeklyRank(1, 100), null);
  }
  assert.equal(calls, 0);
});

test('asynchronous version lookup and official rank statuses are handled', async () => {
  for (const [response, expected] of [
    [{ status: 'OVER_LIMIT', rank: null }, null],
    [{ status: 'NO_SCORE', rank: null }, null],
    [{ status: 'NOT_PARTICIPATING', rank: null }, null],
    [{ status: 'EXACT', rank: 501 }, 501],
    [{ status: 'EXACT', rank: 1000 }, 1000],
  ]) {
    installBridge({
      async getLaunchOptions() { return { miniToolEnv: { buildVersion: 9510000 } }; },
      async submitScore() {},
      async getMyRank() { return response; },
    }, null);
    assert.equal(await submitWeeklyRank(1, 100), expected);
  }
});

test('only exact ranks above 999 use the plus form', () => {
  for (const [rank, label] of [['500', '500'], ['501', '501'], ['999', '999'], ['1000', '999+']]) {
    assert.equal(formatWeeklyRank(weeklyRankPreview(rank)), label);
  }
  assert.equal(weeklyRankPreview('500+'), null);
  assert.equal(weeklyRankPreview(null), null);
});

test('checks an uncertain write and retries the read after the board warms up', async () => {
  let writes = 0, reads = 0;
  installBridge({
    async submitScore() { writes++; throw { errCode: 2004 }; },
    async getMyRank() {
      if (++reads === 1) throw { errCode: 2002 };
      return { status: 'EXACT', rank: 2 };
    },
  });
  assert.equal(await submitWeeklyRank(1, 100), 2);
  assert.deepEqual([writes, reads], [1, 2]);
});

test('an unauthorised submit hides the result without querying or resubmitting', async () => {
  let writes = 0, reads = 0;
  installBridge({
    async submitScore() { writes++; throw { errCode: 1005 }; },
    async getMyRank() { reads++; return { status: 'EXACT', rank: 1 }; },
  });
  assert.equal(await submitWeeklyRank(1, 100), null);
  assert.deepEqual([writes, reads], [1, 0]);
});
