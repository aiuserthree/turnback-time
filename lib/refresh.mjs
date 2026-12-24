// GenRank에 새 주가 나왔는지 보고, 나왔으면 순위와 답을 다시 읽습니다.
// 받지 못하면 앞서 받은 값을 그대로 두고 까닭(problem)을 남깁니다. 그 까닭은 화면 맨 위에 나옵니다.
import { collectWeek } from './collect.mjs';
import { completedWeeks, GenRankError } from './genrank.mjs';
import { categoryUrl } from './links.mjs';

export const rankingOf = (body, names) => ({
  week_start: body.week_start, methodology_version: body.methodology_version ?? null, url: categoryUrl,
  ranks: Object.fromEntries((body.rankings ?? []).filter((r) => names.includes(r.name)).map((r) => [r.name, r.rank])),
});

export async function refresh(client, before, names, now = new Date()) {
  const checked_at = now.toISOString();
  try {
    const [week] = completedWeeks(await client.runs());
    if (!week) throw new GenRankError(404, 'NO_COMPLETED_WEEK');
    if (before?.count.week_start === week) return { ...before, checked_at, problem: null };
    const ranking = rankingOf(await client.rankings(week), names);
    const count = { ...(await collectWeek(client, week, names)), by: 'rule' };
    if (!count.answers.length) throw new GenRankError(404, 'NO_ANSWERS');
    return { sample: false, fetched_at: checked_at, checked_at, problem: null, ranking, count };
  } catch (error) {
    const problem = error instanceof GenRankError ? error.code : 'UNKNOWN';
    return before && { ...before, checked_at, problem };
  }
}
