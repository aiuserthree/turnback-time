// 화면이 읽는 data/site.json을 만듭니다.
//   data/courses.json    공식 코스 자료. 파일이 새로 나오면 scripts/import-courses.mjs로 다시 만듦
//   GENRANK_API_KEY      있으면 GenRank의 최신 주를 받음. 없으면 앞서 받은 값이나 예시를 씀
import fs from 'node:fs/promises';
import { createClient, createSampleClient } from '../lib/genrank.mjs';
import { refresh, rankingOf } from '../lib/refresh.mjs';
import { tally } from '../lib/count.mjs';
import { fillUpdated, readWeeks, saveWeeks, weekRow } from '../lib/weeks.mjs';

const root = new URL('../', import.meta.url);
const json = async (path) => JSON.parse(await fs.readFile(new URL(path, root), 'utf8'));
const exists = (path) => fs.access(new URL(path, root)).then(() => true, () => false);

const { mountains, officialKnps } = await json('data/hand/mountains.json');
const { courses, sources, gates, skipped } = await json('data/courses.json');
const names = mountains.map((m) => m.name);

const handCount = async () => {
  const hand = await json('data/hand/count-2026-12-20.json');
  return { ...hand, by: 'hand', total: tally(hand.answers) };
};

const before = (await exists('data/site.json')) ? (await json('data/site.json')).genrank : null;
let genrank;
if (process.env.GENRANK_API_KEY) {
  const client = createClient({ key: process.env.GENRANK_API_KEY, perMinute: Number(process.env.GENRANK_RPM) || 10, log: console.log });
  genrank = await refresh(client, before?.sample ? null : before, names);
  if (!genrank || genrank.problem) {
    // 받지 못해도 앞서 받은 값으로 화면은 그대로 나오고, 까닭은 화면 맨 위에 적힙니다.
    console.log(`GenRank 자료를 받지 못했습니다: ${genrank?.problem ?? '앞서 받은 값도 없음'}`);
    if (process.env.GITHUB_ACTIONS) console.log('::warning::GenRank 자료를 받지 못해 앞서 받은 값을 씁니다.');
  } else {
    const { week_start: week, total } = genrank.count;
    const weeks = await readWeeks(root);
    if (!weeks.some((w) => w.week_start === week)) await saveWeeks(root, [...weeks, weekRow(week, genrank.count)]);
    console.log(`${week} 주 답 ${total.answers}편이 있습니다. 부른 횟수 ${client.calls()}번.`);
  }
}
if (!genrank && before && !before.sample) genrank = before;
if (!genrank) {
  const sample = createSampleClient(new URL('samples/genrank/', root));
  genrank = { sample: true, fetched_at: null, ranking: rankingOf(await sample.rankings(), names), count: await handCount() };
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
const readme = new URL('README.md', root);
await fs.writeFile(readme, fillUpdated(await fs.readFile(readme, 'utf8'), genrank));
console.log(`산 ${site.mountains.length}곳, 코스 ${courses.length}개를 data/site.json에 적었습니다. GenRank 순위: ${genrank.sample ? '예시' : genrank.ranking.week_start}`);
