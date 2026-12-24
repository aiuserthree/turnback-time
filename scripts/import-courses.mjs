// 공공데이터포털에서 받은 두 파일을 읽어 화면에 쓰는 항목만 data/courses.json에 옮깁니다.
// 받은 파일은 이 저장소에 넣지 않습니다. 파일이 새로 나왔을 때만 돌립니다. 매주 갱신에는 들어 있지 않습니다.
//   node scripts/import-courses.mjs 탐방코스.csv 한라산시간.csv
import fs from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { readCsv } from '../lib/csv.mjs';
import { knpsCourses, hallaCourses } from '../lib/courses.mjs';

const [knpsPath, hallaPath] = process.argv.slice(2);
if (!knpsPath || !hallaPath) { console.error('쓰는 법: node scripts/import-courses.mjs 탐방코스.csv 한라산시간.csv'); process.exit(1); }
const root = new URL('../', import.meta.url);
const json = async (path) => JSON.parse(await fs.readFile(new URL(path, root), 'utf8'));
const { mountains } = await json('data/hand/mountains.json');
const review = await json('data/hand/course-review.json');
const hallaHand = await json('data/hand/halla.json');
const facts = async (path) => {
  const bytes = await fs.readFile(path);
  return { bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') };
};

const knpsRows = await readCsv(knpsPath);
const hallaRows = await readCsv(hallaPath);
const knps = knpsCourses(knpsRows, mountains, review);
const halla = hallaCourses(hallaRows, hallaHand);
const missing = Object.keys(review.use).filter((k) => !knpsRows.some((r) => `${r['공원명']}/${r['코스명']}` === k));
if (missing.length) console.log(`새 파일에 없는 코스: ${missing.join(', ')}`);
console.log(halla.differ.length ? `한라산 파일과 공지가 다른 줄(공지를 씀):\n- ${halla.differ.join('\n- ')}` : `한라산 파일 ${hallaRows.length}줄이 공지와 모두 같습니다.`);

const out = {
  note: '공식 파일에서 화면에 쓰는 항목만 옮긴 것입니다. scripts/import-courses.mjs가 만듭니다. 시각은 0시부터 센 분, gate의 winter와 summer는 [입산 시작, 입산 마감, 목적지에서 내려가라고 한 시각]입니다.',
  sources: {
    knps: { name: '국립공원공단 탐방코스 정보', url: 'https://www.data.go.kr/data/15165516/fileData.do', asOf: '2026-09-15', rows: knpsRows.length, license: '이용허락범위 제한 없음', ...await facts(knpsPath) },
    hallaTimes: { name: '제주특별자치도 한라산 입산 하산 시간 현황', url: 'https://www.data.go.kr/data/15056441/fileData.do', asOf: '2025-11-10', rows: hallaRows.length, license: '이용허락범위 제한 없음', ...await facts(hallaPath) },
  },
  gates: {
    knps: { name: '국립공원공단 입산시간지정제 표', url: review.gateSource, asOf: `${review.gateReadOn}에 본 표` },
    halla: { name: '한라산국립공원 공지', url: hallaHand.notice.url, asOf: `${hallaHand.notice.date} 공지` },
  },
  courses: [...knps.courses, ...halla.courses],
  skipped: Object.entries(knps.skipped).map(([why, names]) => ({ why, names })).sort((a, b) => b.names.length - a.names.length),
};
const { courses, skipped, ...head } = out;
const line = (list) => list.map((x) => `  ${JSON.stringify(x)}`).join(',\n');
await fs.writeFile(new URL('data/courses.json', root), `${JSON.stringify(head, null, 1).slice(0, -2)},\n "courses": [\n${line(courses)}\n ],\n "skipped": [\n${line(skipped)}\n ]\n}\n`);
console.log(`탐방코스 ${knpsRows.length}개 가운데 ${knps.courses.length}개를 쓰고 ${skipped.reduce((n, s) => n + s.names.length, 0)}개를 뺐습니다. 한라산 ${halla.courses.length}개.`);
for (const s of skipped) console.log(`- 뺀 코스 ${s.names.length}개: ${s.why}`);
