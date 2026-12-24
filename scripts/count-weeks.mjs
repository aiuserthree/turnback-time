// 여러 주에 걸쳐 답을 셉니다. 원문은 남기지 않고 편수만 data/weeks.json에 적습니다.
//   GENRANK_API_KEY=... node scripts/count-weeks.mjs 8
//   node scripts/count-weeks.mjs --sample     (예시 응답으로 돌려 보기, 파일은 안 씀)
import fs from 'node:fs/promises';
import { createClient, createSampleClient, completedWeeks, GenRankError } from '../lib/genrank.mjs';
import { collectWeek } from '../lib/collect.mjs';

const root = new URL('../', import.meta.url);
const sample = process.argv.includes('--sample');
const want = Math.min(26, Math.max(1, Number(process.argv.find((a) => /^\d+$/.test(a))) || 8));
const { mountains } = JSON.parse(await fs.readFile(new URL('data/hand/mountains.json', root), 'utf8'));
const names = mountains.map((m) => m.name);

if (!sample && !process.env.GENRANK_API_KEY) {
  console.error('GENRANK_API_KEY가 없습니다. 예시로 돌리려면 --sample을 붙이세요.');
  process.exit(1);
}
const client = sample
  ? createSampleClient(new URL('samples/genrank/', root))
  : createClient({ key: process.env.GENRANK_API_KEY, perMinute: Number(process.env.GENRANK_RPM) || 10, log: console.log });

const file = new URL('data/weeks.json', root);
const saved = sample ? [] : await fs.readFile(file, 'utf8').then((t) => JSON.parse(t).weeks, () => []);
const byWeek = new Map(saved.map((w) => [w.week_start, w]));
const weeks = completedWeeks(await client.runs()).slice(0, want);
let stopped = null;
for (const week of weeks) {
  if (byWeek.has(week)) continue; // 이미 센 주는 다시 부르지 않습니다.
  try {
    const { answers, missing, total } = await collectWeek(client, week, names);
    if (!answers.length) { console.log(`${week}: 답이 없습니다.`); continue; }
    byWeek.set(week, { week_start: week, ...total, missing: missing.length });
  } catch (error) {
    stopped = error instanceof GenRankError ? error.message : error.name;
    break;
  }
}
const list = [...byWeek.values()].sort((a, b) => (a.week_start < b.week_start ? 1 : -1));
console.log('주          답  해 지는 때  내려올 시각  입산 마감  빠진 답');
for (const w of list) console.log(`${w.week_start}  ${w.answers}  ${w.sunset}  ${w.descend}  ${w.closing}  ${w.missing}`);
if (!sample) await fs.writeFile(file, `${JSON.stringify({ weeks: list }, null, 1)}\n`);
if (stopped) { console.log(`도중에 멈췄습니다: ${stopped}. 센 주까지는 적어 두었습니다.`); process.exitCode = 1; }
