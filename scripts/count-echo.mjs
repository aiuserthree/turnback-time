// 여러 주에 걸쳐 산마다 나온 횟수를 셉니다. 답 원문은 남기지도 찍지도 않습니다.
//   GENRANK_API_KEY=... node scripts/count-echo.mjs 8
// 이미 센 주는 다시 부르지 않습니다. 규칙(lib/echo.mjs의 RULE)이 바뀌었을 때만 다시 받습니다.
import fs from 'node:fs/promises';
import { createClient, completedWeeks, remember } from '../lib/genrank.mjs';
import { addWeeks, anyOf, readEcho, saveEcho, sumEcho } from '../lib/echo.mjs';

const root = new URL('../', import.meta.url);
const want = Math.min(12, Math.max(1, Number(process.argv[2]) || 8)); // 12주면 많아야 75번쯤 부릅니다.
if (!process.env.GENRANK_API_KEY) { console.error('GENRANK_API_KEY가 없습니다.'); process.exit(1); }
const client = remember(createClient({ key: process.env.GENRANK_API_KEY, perMinute: Number(process.env.GENRANK_RPM) || 10 }));
const weeks = completedWeeks(await client.runs(Math.min(26, want + 1))).slice(0, want);
const { echo, added, check, stopped } = await addWeeks(client, await readEcho(root), weeks, { recount: true });
await saveEcho(root, echo, JSON.parse(await fs.readFile(new URL('data/courses.json', root), 'utf8')));

const row = (...cells) => console.log(`| ${cells.join(' | ')} |`);
const head = (...cells) => { row(...cells); row(...cells.map(() => '---')); };
const short = (list) => list.map((w) => w.slice(5)).join(' ');
const table = (title, list) => {
  const sum = sumEcho(list);
  console.log(`\n### ${title}\n`);
  if (!sum) { console.log('센 값이 없습니다.'); return; }
  const top = sum.mountains.slice(0, 3).map((m) => m.name);
  console.log(`${sum.from} 주부터 ${sum.to} 주까지 ${sum.weeks}주, 답 ${sum.answers}편. ${top.join(', ')} 가운데 하나라도 나온 답 ${anyOf(list, top)}편.\n`);
  head('산', '나온 답', '이름 목록으로 센 답', '나온 주', 'AI');
  for (const m of sum.mountains) row(m.name, m.answers, m.listed, short(m.weeks), Object.entries(m.models).map(([k, v]) => `${k} ${v}`).join(', '));
  console.log('');
  head('주', '답', 'AI마다 답', '받지 못한 답');
  for (const w of list) row(w.week_start, w.answers, w.models.map((m) => `${m.name}(${m.id}) ${m.answers}`).join(', '), w.missing.map((m) => `${m.question} ${m.model ?? ''} ${m.reason}`).join(', ') || '없음');
};
console.log(`부른 횟수 ${client.calls()}번, 새로 센 주 ${added.length}주.`);
table('산을 물은 질문 5개', echo.weeks);
table(`참고: ${echo.reference?.question.text ?? '국립공원 질문'} (${echo.reference?.question.slug ?? '찾지 못함'})`, echo.reference?.weeks ?? []);

// 규칙을 살피는 표. 이름과 수만 나옵니다.
const KINDS = { short: '짧은 이름만', trail: '둘레길로만', other: '이름이 같은 다른 산이라 뺌', titleOnly: '인용 제목에만 있어 뺌', textOnly: '글에만 있음', listOnly: '이름 목록에만 있음', landmark: '봉우리나 절만 말함', unknown: '우리가 찾지 않는 이름(이름 목록에서)' };
console.log('\n### 규칙 살피기\n');
for (const [kind, label] of Object.entries(KINDS)) {
  const count = (key) => {
    const n = {};
    for (const c of check.filter((x) => x.kind === kind)) n[c[key]] = (n[c[key]] ?? 0) + 1;
    return Object.entries(n).sort((a, b) => b[1] - a[1]).slice(0, 40).map(([k, v]) => `${k} ${v}`).join(', ');
  };
  console.log(`- ${label}: ${count('name') || '없음'}${count('name') ? ` / AI: ${count('model')} / 주: ${count('week')}` : ''}`);
}
if (stopped) console.log(`\n${process.env.GITHUB_ACTIONS ? '::warning::' : ''}산마다 세기가 도중에 멈췄습니다: ${stopped}. 센 주까지는 적어 두었습니다.`);
