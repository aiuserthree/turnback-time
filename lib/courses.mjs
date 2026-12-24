// 공식 파일의 줄을 화면에서 쓰는 코스 모양으로 바꿉니다.
// AI 도구로 하나씩 보고 쓰기로 적은 코스(data/hand/course-review.json)만 씁니다. 나머지는 이유와 함께 남깁니다.
import { parseClock } from './plan.mjs';

export const SPEED = [0.8, 4.5]; // 한 시간에 걷는 거리(km). 이 밖이면 시간이나 거리가 잘못 적힌 것으로 봅니다.

const need = (rows, columns, file) => {
  const lost = columns.filter((c) => !(c in (rows[0] ?? {})));
  if (lost.length) throw new Error(`${file}에 없는 항목: ${lost.join(', ')}`);
};
const clocks = (list, where) => list.map((x) => {
  const t = parseClock(x);
  if (t == null) throw new Error(`시각을 읽지 못함: ${where} ${x}`);
  return t;
});

// 하나씩 보지 않아도 파일만으로 뺄 수 있는 것
function unfit(row) {
  if (!/^탐방로/.test(row['거리유형'])) return '걷는 산길이 아님(해변길, 배나 차를 타는 여정)';
  if (!(Number(row['소요시간(분)']) > 0) || !(Number(row['거리(킬로미터)']) > 0)) return '소요시간이나 거리가 비어 있음';
  if (row['일정'] !== '당일') return '하루에 끝나지 않거나 일정이 비어 있음';
  return null;
}

export function knpsCourses(rows, mountains, review) {
  need(rows, ['공원명', '코스명', '일정', '난이도', '거리(킬로미터)', '거리유형', '소요시간(분)', '코스유형', '출발지', '도착지'], '탐방코스 파일');
  const why = new Map(Object.entries(review.skip).flatMap(([reason, names]) => names.map((n) => [n, reason])));
  const courses = [];
  const skipped = {};
  for (const row of rows) {
    const key = `${row['공원명']}/${row['코스명']}`;
    const use = review.use[key];
    const reason = unfit(row) ?? (use ? null : why.get(key) ?? '아직 확인하지 않은 코스');
    if (reason) { (skipped[reason] ??= []).push(key.replace('/', ' ')); continue; }
    const mountain = mountains.find((m) => m.name === row['공원명']);
    const type = row['코스유형'];
    const minutes = Number(row['소요시간(분)']);
    const km = Number(row['거리(킬로미터)']);
    const speed = km / (minutes / 60);
    if (!mountain) throw new Error(`좌표가 없는 산: ${key}`);
    if (!type && !use.web) throw new Error(`편도인지 확인한 표시가 없음: ${key}`);
    if (type && !['편도', '순환'].includes(type)) throw new Error(`쓸 수 없는 코스유형: ${key} ${type}`);
    if (speed < SPEED[0] || speed > SPEED[1]) throw new Error(`빠르기가 이상함: ${key} 시속 ${speed.toFixed(1)}km`);
    const gate = use.gate ? review.gates[use.gate] : null;
    const check = use.check ? review.checks[use.check] : null;
    if ((use.gate && !gate) || (use.check && !check)) throw new Error(`입산 마감 이름이 틀림: ${key}`);
    courses.push({
      id: `${mountain.slug}/${use.slug}`, mountain: mountain.name, name: row['코스명'], goal: use.goal, from: use.from ?? row['출발지'],
      km, minutes, loop: type === '순환' || Boolean(use.loop), ...(row['난이도'] ? { level: row['난이도'] } : {}), ...(use.web ? { web: true } : {}),
      gate: gate || check ? {
        src: 'knps', months: gate?.months ?? 'knps',
        ...(gate ? { point: gate.point, ...(gate.mid ? { mid: true } : {}), winter: clocks(gate.winter, key), summer: clocks(gate.summer, key) } : {}),
        ...(check ? { check: { point: check.point, reach: check.reach, winter: clocks([check.winter], key)[0], summer: clocks([check.summer], key)[0] } } : {}),
      } : null,
    });
  }
  return { courses, skipped };
}

// 공지를 따르고, 공공데이터포털 파일은 공지와 같은지 견주는 데 씁니다.
export function hallaCourses(rows, { notice, courses }) {
  need(rows, ['구분', '탐방로별', '통제장소', '동절기', '하절기'], '한라산 시간 파일');
  const differ = [];
  for (const r of rows) {
    const said = r['구분'] === '입산' ? notice.enter[`${r['탐방로별']}/${r['통제장소']}`] : notice.leave[r['탐방로별']];
    if (!said || said[0] !== r['동절기'] || said[1] !== r['하절기']) differ.push(`${r['구분']} ${r['탐방로별']} ${r['통제장소']}: 파일 ${r['동절기']}/${r['하절기']}, 공지 ${said?.join('/') ?? '없음'}`);
  }
  const season = (c, i) => clocks([notice.open, notice.enter[c.enter][i], ...(c.leave ? [notice.leave[c.leave][i]] : [])], c.name);
  return {
    differ,
    courses: courses.map((c) => ({
      id: `halla/${c.slug}`, mountain: '한라산', name: c.name, goal: c.goal, from: c.from, km: c.km, minutes: c.minutes, loop: false,
      gate: {
        src: 'halla', months: 'halla', point: `${c.from} 입구`, winter: season(c, 0), summer: season(c, 1),
        ...(c.check ? { check: { point: c.check.point, reach: c.check.reach, winter: clocks([notice.enter[c.check.row][0]], c.name)[0], summer: clocks([notice.enter[c.check.row][1]], c.name)[0] } } : {}),
      },
    })),
  };
}
