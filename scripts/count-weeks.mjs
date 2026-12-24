// 여러 주에 걸쳐 답을 셉니다. 원문은 남기지 않고 편수만 data/weeks.json에 적습니다.
//   GENRANK_API_KEY=... node scripts/count-weeks.mjs 8
//   node scripts/count-weeks.mjs --sample     (예시 응답으로 돌려 보기, 파일은 안 씀)
import fs from 'node:fs/promises';
import { createClient, createSampleClient, completedWeeks, GenRankError } from '../lib/genrank.mjs';
import { collectWeek } from '../lib/collect.mjs';
import { byNewest, readWeeks, saveWeeks, weekRow } from '../lib/weeks.mjs';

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

const saved = sample ? [] : await readWeeks(root);
const byWeek = new Map(saved.map((w) => [w.week_start, w]));
// 이번 주가 아직 재는 중일 수 있어 한 주 더 물어봅니다.
let stopped = null;
const why = (error) => (error instanceof GenRankError ? error.message : error.name);
const runs = await client.runs(Math.min(26, want + 1)).catch((error) => { stopped = why(error); return {}; });
const weeks = completedWeeks(runs).slice(0, want);
if (!stopped) console.log(`${want}주를 부탁했고, 다 잰 주는 ${weeks.length}주입니다.`);
for (const week of weeks) {
  if (byWeek.get(week)?.hits) continue; // 이미 센 주는 다시 부르지 않습니다. 걸린 낱말이 없는 옛 값만 다시 셉니다.
  try {
    const got = await collectWeek(client, week, names);
    if (!got.answers.length) { console.log(`${week}: 답이 없습니다.`); continue; }
    byWeek.set(week, weekRow(week, got));
  } catch (error) {
    stopped = why(error);
    break;
  }
}
const list = byNewest([...byWeek.values()]);
console.log('주          답  해 지는 때  내려올 시각  입산 마감  빠진 답');
for (const w of list) console.log(`${w.week_start}  ${w.answers}  ${w.sunset}  ${w.descend}  ${w.closing}  ${w.missing}`);
console.log('\n규칙에 걸린 낱말 (최신 주는 공개 화면의 답과 맞춰 볼 수 있음)');
for (const w of list) for (const h of w.hits ?? []) if (h.closing || h.descend) console.log(`${w.week_start}  ${h.question}  ${h.model}  ${[h.descend, h.closing].filter(Boolean).join(' / ')}`);
if (!sample) await saveWeeks(root, list);
// 한도를 다 써서 멈춰도 센 주는 남기고, 화면 만들기는 이어 갑니다.
if (stopped) console.log(`${process.env.GITHUB_ACTIONS ? '::warning::' : ''}답 세기가 도중에 멈췄습니다: ${stopped}. 센 주까지는 적어 두었습니다.`);
