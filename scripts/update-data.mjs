// 화면이 읽는 data/site.json을 만듭니다.
//   data/courses.json    공식 코스 자료. 파일이 새로 나오면 scripts/import-courses.mjs로 다시 만듦
//   GENRANK_API_KEY      있으면 GenRank의 최신 주를 받음. 없으면 앞서 받은 값이나 예시를 씀
import fs from 'node:fs/promises';
import { createClient, createSampleClient, completedWeeks, GenRankError, categoryUrl } from '../lib/genrank.mjs';
import { collectWeek } from '../lib/collect.mjs';
import { tally } from '../lib/count.mjs';
import { readWeeks, saveWeeks, weekRow } from '../lib/weeks.mjs';

const root = new URL('../', import.meta.url);
const json = async (path) => JSON.parse(await fs.readFile(new URL(path, root), 'utf8'));
const exists = (path) => fs.access(new URL(path, root)).then(() => true, () => false);

const { mountains, officialKnps } = await json('data/hand/mountains.json');
const { courses, sources, gates, skipped } = await json('data/courses.json');
const names = mountains.map((m) => m.name);

const rankingOf = (body) => ({
  week_start: body.week_start, methodology_version: body.methodology_version ?? null, url: categoryUrl,
  ranks: Object.fromEntries((body.rankings ?? []).filter((r) => names.includes(r.name)).map((r) => [r.name, r.rank])),
});
const handCount = async () => {
  const hand = await json('data/hand/count-2026-12-20.json');
  return { ...hand, by: 'hand', total: tally(hand.answers) };
};

const before = (await exists('data/site.json')) ? (await json('data/site.json')).genrank : null;
let genrank;
if (process.env.GENRANK_API_KEY) {
  const client = createClient({ key: process.env.GENRANK_API_KEY, perMinute: Number(process.env.GENRANK_RPM) || 10, log: console.log });
  try {
    const [week] = completedWeeks(await client.runs());
    if (!week) throw new GenRankError(404, 'NO_COMPLETED_WEEK');
    if (before && !before.sample && before.count.week_start === week) {
      genrank = before;
      console.log(`이미 ${week} 주 자료가 있습니다.`);
    } else {
      const ranking = rankingOf(await client.rankings(week));
      const count = { ...(await collectWeek(client, week, names)), by: 'rule' };
      if (!count.answers.length) throw new GenRankError(404, 'NO_ANSWERS');
      const weeks = await readWeeks(root);
      if (!weeks.some((w) => w.week_start === week)) await saveWeeks(root, [...weeks, weekRow(week, count)]);
      genrank = { sample: false, fetched_at: new Date().toISOString(), ranking, count };
      console.log(`${week} 주 답 ${count.total.answers}편을 읽었습니다. 부른 횟수 ${client.calls()}번.`);
    }
  } catch (error) {
    // 받지 못해도 앞서 받은 값으로 화면은 그대로 나옵니다.
    console.log(`GenRank 자료를 받지 못했습니다: ${error instanceof GenRankError ? error.message : error.name}`);
    if (process.env.GITHUB_ACTIONS) console.log('::warning::GenRank 자료를 받지 못해 앞서 받은 값을 씁니다.');
  }
}
if (!genrank && before && !before.sample) genrank = before;
if (!genrank) {
  const sample = createSampleClient(new URL('samples/genrank/', root));
  genrank = { sample: true, fetched_at: null, ranking: rankingOf(await sample.rankings()), count: await handCount() };
  console.log('GenRank 순위는 예시, 답 세기는 공개 화면에서 읽고 센 값을 씁니다.');
}

// AI 답에 많이 나온 산부터, 같으면 가나다순
const said = (name) => genrank.count.answers.filter((a) => a.mountains.includes(name)).length;
const used = new Set(courses.map((c) => c.mountain));
const site = {
  sample: { genrank: genrank.sample },
  genrank, officialKnps, sources, gates,
  skipped: skipped.map(({ why, names: list }) => ({ why, names: list })),
  mountains: mountains.filter((m) => used.has(m.name)).map((m) => ({ ...m, said: said(m.name) })).sort((a, b) => b.said - a.said || a.name.localeCompare(b.name, 'ko')),
  courses,
};
await fs.writeFile(new URL('data/site.json', root), `${JSON.stringify(site, null, 1)}\n`);
console.log(`산 ${site.mountains.length}곳, 코스 ${courses.length}개를 data/site.json에 적었습니다. GenRank 순위: ${genrank.sample ? '예시' : genrank.ranking.week_start}`);
