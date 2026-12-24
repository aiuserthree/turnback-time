// data/echo.json의 센 값과 공식 코스 자료를 합쳐 화면과 README가 함께 쓰는 사실로 만듭니다.
// 산 이름, 차례, 조용한 산은 모두 여기서 자료를 보고 고릅니다. 코드에 적어 둔 산은 없습니다.
import { byNewest, WEEKS } from './echo.mjs';
import { categoryUrl, mountainUrl } from './links.mjs';
import { MAIN } from './names.mjs';
import { period } from './words.mjs';

const QUIET = 4; // 「가장 덜 불린 산」으로 내놓는 수
const FAINT = 0.01; // 답 백 편에 한 편도 안 되면 긴 고요 뒤에 울립니다.

// 능선 하나에 AI 하나. 모델이 바뀌어도 같은 능선에 들어가게 이름의 앞머리로 묶고, 묶은 이름은 화면에 모두 적습니다.
// 앞에 있을수록 앞 능선이고 차례에 뜻은 없습니다. 처음 보는 AI는 다섯째 능선에 둡니다.
const RIDGES = [['Claude', /^Claude/], ['Gemini', /^Gemini/], ['GPT', /GPT/], ['네이버 AI', /^Naver/], ['그 밖의 AI', null], ['구글 검색 AI', /^Google/]];
export function groupAis(names) {
  const at = (name) => { const i = RIDGES.findIndex(([, re]) => re?.test(name)); return i < 0 ? 4 : i; };
  return RIDGES.map(([short], i) => ({ short, names: names.filter((name) => at(name) === i) })).filter((ai) => ai.names.length)
    .map((ai) => (ai.names.join() === 'Microsoft Copilot' ? { ...ai, short: 'Copilot' } : ai));
}

const sum = (list) => list.reduce((a, b) => a + b, 0);
const saidWeek = (week, name, ais) => sum(Object.entries(week.said[name] ?? {}).map(([ai, asked]) => (!ais || ais.includes(ai) ? asked.length : 0)));
const nameList = (weeks) => [...new Set(weeks.flatMap((w) => w.models.filter((m) => m.answers).map((m) => m.name)))];
const inAll = (weeks) => nameList(weeks).filter((name) => weeks.every((w) => w.models.some((m) => m.name === name && m.answers)));

// 새 주에 달라진 것. 주마다 재는 AI와 답 수가 달라서, 견줄 때는 두 기간에 모두 있던 AI의 답만 씁니다.
export function thisWeek(list, names) {
  const weeks = byNewest(list).slice(0, WEEKS);
  const [now, before] = weeks;
  const lastSaid = (name) => weeks.slice(1).find((w) => saidWeek(w, name))?.week_start ?? null;
  const same = before ? inAll([now, before]) : [];
  const half = WEEKS / 2;
  const [late, early] = [weeks.slice(0, half), weeks.slice(half)];
  const steady = early.length === half ? inAll(weeks) : [];
  const share = (part, name) => {
    const answers = sum(part.map((w) => sum(w.models.filter((m) => steady.includes(m.name)).map((m) => m.answers))));
    const n = sum(part.map((w) => saidWeek(w, name, steady)));
    return { n, answers, rate: answers ? n / answers : 0 };
  };
  return {
    week: now.week_start, answers: now.answers, weeks: weeks.length,
    // 지난주에는 없다가 새 주에 나온 산. 새로 재기 시작한 AI만 부른 산은 넣지 않습니다.
    back: same.length ? names.filter((name) => saidWeek(now, name, same) && !saidWeek(before, name)).map((name) => ({ name, n: saidWeek(now, name), last: lastSaid(name) })).sort((a, b) => b.n - a.n) : null,
    silent: names.filter((name) => !saidWeek(now, name)).map((name) => ({ name, last: lastSaid(name) })),
    // 앞 4주보다 최근 4주에 답 백 편에 두 편 넘게 준 산
    quieter: steady.length ? names.map((name) => ({ name, late: share(late, name), early: share(early, name) }))
      .filter((x) => x.early.rate - x.late.rate >= 0.02).sort((a, b) => (b.early.rate - b.late.rate) - (a.early.rate - a.late.rate)).slice(0, 3) : null,
    steady: steady.length,
  };
}

export function makeFacts({ echo, official, hand }) {
  const weeks = byNewest(echo.weeks).slice(0, WEEKS);
  if (!weeks.length) throw new Error('data/echo.json에 센 답이 없습니다. GENRANK_API_KEY를 넣고 npm run data를 돌려 주세요.');
  const { questions } = echo;
  const answers = sum(weeks.map((w) => w.answers));
  const parks = echo.reference?.weeks.filter((w) => weeks.some((x) => x.week_start === w.week_start)) ?? [];
  const recent = (name) => sum(weeks.slice(0, 4).map((w) => saidWeek(w, name)));
  const fileCount = (name) => (name === '한라산' ? null : official.courses.filter((c) => c.mountain === name).length
    + official.skipped.flatMap((s) => s.names).filter((n) => n.startsWith(`${name} `)).length); // 한라산은 공단 파일에 없음
  const mountains = hand.mountains.map(({ name, slug, lat, lon, agency, main, official: links, note }) => {
    const { ownPage } = MAIN.find((m) => m.name === name);
    const said = weeks.flatMap((w) => Object.entries(w.said[name] ?? {}).flatMap(([ai, asked]) => asked.map((q) => ({ week: w.week_start, ai, q }))));
    const total = said.length;
    const by = {};
    for (const { ai } of said) by[ai] = (by[ai] ?? 0) + 1;
    const own = official.courses.filter((c) => c.mountain === name);
    // GenRank의 산 화면은 최근 답으로 만들어지므로, 최근 4주의 이름 목록에 있는 산만 산 화면으로 보내고 나머지는 산 순위로 보냅니다. ownPage를 적은 산은 그대로 따릅니다.
    const page = ownPage ?? weeks.slice(0, 4).some((w) => w.listed[name]) ? mountainUrl(name) : categoryUrl;
    return {
      name, slug, lat, lon, agency, links, note, total, by, page, recent: recent(name), hushed: total <= answers * FAINT,
      main: own.find((c) => c.id === `${slug}/${main}`)?.id ?? own[0].id, file: fileCount(name), only: total === 1 ? said[0] : null,
      asked: questions.map((_, q) => said.filter((x) => x.q === q).length),
      weekly: weeks.map((w) => saidWeek(w, name)).reverse(),
      near: sum(weeks.map((w) => Object.values(w.near[name] ?? {}).flat().length)), park: sum(parks.map((w) => saidWeek(w, name))),
    };
  }).sort((a, b) => b.total - a.total || b.recent - a.recent || a.name.localeCompare(b.name, 'ko'));
  mountains.slice(-QUIET).forEach((m) => { m.quiet = true; });
  const names = mountains.map((m) => m.name);
  const top = names.slice(0, 3);
  const withTop = sum(weeks.map((w) => new Set(top.flatMap((name) => Object.entries(w.said[name] ?? {}).flatMap(([ai, asked]) => asked.map((q) => `${ai}/${q}`)))).size));
  return {
    period: period(weeks.map((w) => w.week_start).reverse()), weeks: weeks.map((w) => ({ start: w.week_start, answers: w.answers })).reverse(),
    answers, questions, ais: groupAis(nameList(weeks)), missing: sum(weeks.map((w) => w.missing.length)),
    parks: parks.length ? { ...echo.reference.question, answers: sum(parks.map((w) => w.answers)) } : null,
    status: { ...echo.status, week: weeks[0].week_start }, week: thisWeek(weeks, names), mountains,
    top: { names: top, answers: withTop }, // 가장 많이 불린 세 산 가운데 하나라도 나온 답
    courses: official.courses, sources: official.sources, gates: official.gates, skipped: official.skipped, safety: hand.officialKnps,
  };
}

// 덜 불린 절반의 산에 공단 코스가 얼마나 있는지. 한라산은 공단 파일에 없어 뺍니다.
export function halfFact(mountains) {
  const filed = mountains.filter((m) => m.file);
  const less = filed.slice(-Math.floor(filed.length / 2));
  const part = (list, key) => sum(list.map((m) => m[key]));
  return { mountains: less.length, of: filed.length, courses: part(less, 'file'), allCourses: part(filed, 'file'), said: part(less, 'total'), allSaid: part(filed, 'total') };
}
