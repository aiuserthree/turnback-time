import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { classifyAnswer } from '../lib/count.mjs';
import { createClient, createSampleClient, completedWeeks, GenRankError } from '../lib/genrank.mjs';
import { collectWeek } from '../lib/collect.mjs';
import { parseCsv } from '../lib/csv.mjs';
import { compute, icsText, shareText } from '../src/view.mjs';

const say = (t) => { const c = classifyAnswer(t); return [c.sunset, c.descend, c.closing].map(Number).join(''); };
test('답 가리기', () => {
  assert.equal(say('해가 일찍 지니 오후 3시에는 하산하세요.'), '110');
  assert.equal(say('해 지기 전에 하산하세요.'), '100');
  assert.equal(say('왕복 3시간이면 하산합니다.'), '000');
  assert.equal(say('원점 회귀 기록은 27:20입니다.'), '000');
  assert.equal(say('16:30까지 내려오세요.'), '010');
  assert.equal(say('이곳은 일몰 명소입니다.'), '000');
  assert.equal(say('탐방로 통제 여부를 확인하세요.'), '000');
  assert.equal(say('동절기 입산 마감은 12시입니다.'), '001');
  assert.equal(say('산이 좋습니다.\n[1] 일몰 전 하산 12시 입산 마감'), '000');
  assert.equal(say('오전 8시에 주차장이 찹니다. 내려올 때 조심하세요.'), '000');
  assert.equal(say(null), '000');
});

const ok = (body) => new Response(JSON.stringify(body), { status: 200 });
const bad = (status, code, headers = {}) => new Response(JSON.stringify({ error: 'x', code }), { status, headers });
const client = (list, waits = []) => createClient({ key: 'test-key', perMinute: 1e6, wait: async (ms) => { waits.push(ms); }, fetchImpl: async () => list.shift()() });
test('요청이 몰리면 기다렸다가 다시, 한도를 다 쓰면 바로 멈춤', async () => {
  const waits = [];
  assert.deepEqual(await client([() => bad(429, 'RATE_LIMITED', { 'retry-after': '7' }), () => bad(503, 'UNAVAILABLE'), () => ok({ runs: [] })], waits).runs(), { runs: [] });
  assert.ok(waits.includes(7000));
  await assert.rejects(client([() => bad(429, 'QUOTA_EXCEEDED')]).runs(), (e) => e instanceof GenRankError && e.code === 'QUOTA_EXCEEDED');
  await assert.rejects(client([() => { throw new Error('test-key'); }, () => { throw new Error('test-key'); }, () => { throw new Error('test-key'); }]).runs(), (e) => !e.message.includes('test-key'));
});
test('예시 응답에서 끝난 주를 고르고 실패한 답은 빼고 셈', async () => {
  const c = createSampleClient(new URL('../samples/genrank/', import.meta.url));
  assert.deepEqual(completedWeeks(await c.runs()), ['2026-12-20', '2026-12-13']);
  const w = await collectWeek(c, '2026-12-20', ['설악산', '지리산', '한라산']);
  assert.deepEqual(w.total, { answers: 10, sunset: 5, descend: 5, closing: 0 });
  assert.equal(w.missing.length, 5);
  assert.ok(!JSON.stringify(w).includes('권합니다'), '답 원문이 남으면 안 됨');
});
test('여러 주: /runs에 주 수를 넘김, 합계, README 표', async () => {
  let asked; const c = createClient({ key: 'test-key', wait: async () => {}, fetchImpl: async (u) => { asked = new URL(u); return new Response('{"runs":[]}'); } });
  await c.runs(9); assert.equal(asked.searchParams.get('weeks'), '9');
  const W = await import('../lib/weeks.mjs');
  const list = JSON.parse(fs.readFileSync(new URL('../data/weeks.json', import.meta.url))).weeks;
  const sum = W.sumWeeks(list);
  assert.equal(sum.answers, list.reduce((n, w) => n + w.answers, 0)); assert.equal(sum.weeks, new Set(list.map((w) => w.week_start)).size); assert.ok(sum.from <= sum.to);
  for (const w of list) for (const k of ['sunset', 'descend', 'closing']) assert.ok(w[k] >= 0 && w[k] <= w.answers, `${w.week_start} ${k}`);
  const readme = fs.readFileSync(new URL('../README.md', import.meta.url), 'utf8');
  assert.equal(W.fillReadme(readme, list), readme, 'README의 표가 weeks.json과 같아야 함'); assert.ok(readme.includes(`**${sum.answers}편**`));
  assert.equal(W.sumWeeks([]), null); assert.equal(W.fillReadme(readme, []), readme);
});
test('규칙에 걸린 낱말만 남김', async () => {
  const { matchedWords } = await import('../lib/count.mjs');
  assert.deepEqual(matchedWords('산이 좋습니다. 입산 통제 여부를 확인하세요. 오후 4시 전에 하산하세요.'), { descend: '하산, 4시', closing: '입산 통제 여부' });
  assert.deepEqual(matchedWords('설악산을 권합니다.'), {});
  for (const t of ['해가 일찍 집니다.', '입산 시간 제한이 있습니다.', '일몰 명소입니다.', '정오에는 돌아서세요.', '탐방로 통제 여부를 보세요.']) {
    const a = classifyAnswer(t); assert.deepEqual(Object.keys(matchedWords(t)), Object.keys(a).filter((k) => a[k]), t);
  }
});
test('AI 순위에 있는 산: 순위 차례, 첫 문장의 수가 표와 같음', async () => {
  const V = await import('../src/view.mjs');
  for (const date of ['2026-12-22', '2027-03-15', '2027-06-21']) {
    const list = V.ranked(site, { ...s, date });
    if (!list.length) { assert.match(V.rankedHtml(site, { ...s, date }), /찾지 못했습니다/); continue; }
    assert.equal(list.length, site.mountains.filter((m) => site.genrank.ranking.ranks[m.name]).length);
    assert.ok(list.every((x, i) => !i || x.rank > list[i - 1].rank));
    for (const { v, last } of list) if (last != null) { assert.equal(compute(site, { ...s, date, course: v.course.id, depart: last }).plan.kind, 'goal', v.course.id); }
    const html = V.rankedHtml(site, { ...s, date }); const late = list.filter((x) => x.last == null || x.last < 540).length;
    assert.ok(late ? html.includes(`${list.length}곳 가운데 ${late}곳`) : html.includes('곳 모두')); assert.doesNotMatch(html, /NaN|undefined|null/);
  }
  assert.ok(V.mountainCountHtml(site, { mountain: { name: '변산반도' } }).includes('변산반도를'));
  assert.ok(V.mountainCountHtml(site, { mountain: { name: '설악산' } }).includes('설악산을'));
});
test('재지 않은 주(404)는 건너뜀', async () => {
  const w = await collectWeek({ results: async () => { throw new GenRankError(404, 'WEEK_NOT_MEASURED'); } }, '2020-01-05', []);
  assert.equal(w.answers.length, 0); assert.equal(w.missing.length, 5);
});
test('읽고 센 값: 30편 중 5, 1, 0', () => {
  const { answers } = JSON.parse(fs.readFileSync(new URL('../data/hand/count-2026-12-20.json', import.meta.url)));
  assert.deepEqual([answers.length, ...['sunset', 'descend', 'closing'].map((k) => answers.filter((a) => a[k]).length)], [30, 5, 1, 0]);
});
test('쉼표와 따옴표가 든 CSV', () => {
  assert.deepEqual(parseCsv('\uFEFFa,b\r\n"1,2","x ""y"""\r\n'), [{ a: '1,2', b: 'x "y"' }]);
});

const site = JSON.parse(fs.readFileSync(new URL('../data/site.json', import.meta.url)));
const s = { course: 'seorak/osaek', date: '2026-12-24', depart: 540, pace: 'normal', margin: 60, ratio: 'same' };
test('달력 파일: 줄 길이 75바이트 이하, 시각은 세계 표준시', () => {
  const text = icsText(compute(site, s), s, '20261224T000000Z');
  assert.ok(text.split('\r\n').every((l) => Buffer.byteLength(l) <= 75));
  assert.match(text, /DTSTART:20261224T033500Z/); // 12:35 한국 시각
  assert.equal((text.match(/BEGIN:VEVENT/g) ?? []).length, (text.match(/END:VEVENT/g) ?? []).length);
  assert.ok(!/[^\r]\n/.test(text));
});
test('보낼 문장에 긴 줄표가 없고 시각이 들어 있음', () => {
  const t = shareText(compute(site, s), s, 'https://example.com/');
  assert.match(t, /12:35/); assert.doesNotMatch(t, /[\u2013\u2014\u2015]/);
});
test('모든 코스, 모든 달, 온종일 어떤 값에도 깨진 글이 없음', async () => {
  const V = await import('../src/view.mjs');
  for (const c of site.courses) for (let m = 1; m <= 12; m += 1) for (let depart = 0; depart < 1440; depart += 110) for (const pace of ['slow', 'fast']) {
    const st = { ...s, course: c.id, date: `2027-${String(m).padStart(2, '0')}-28`, depart, pace };
    const v = compute(site, st);
    const all = JSON.stringify(V.answerText(v)) + V.stepsHtml(v) + V.notesHtml(site, v, st) + V.gateLine(v).text + V.sumHtml(v, st) + V.shorterHtml(site, st, v) + V.shareText(v, st, '');
    assert.doesNotMatch(all, /NaN|undefined|null|Infinity/, `${c.id} ${st.date} ${depart}`);
  }
});
test('답 세기 제목은 값을 따라감', async () => {
  const { countTitle } = await import('../src/view.mjs');
  assert.match(countTitle({ answers: 30, descend: 1 }), /거의/); assert.match(countTitle({ answers: 30, descend: 6 }), /드물게/);
  for (const t of [{ answers: 10, descend: 5 }, { answers: 0, descend: 0 }]) assert.match(countTitle(t), /확인하세요/);
});

// 공식 코스 자료
import { knpsCourses, SPEED } from '../lib/courses.mjs';
const data = JSON.parse(fs.readFileSync(new URL('../data/courses.json', import.meta.url)));
const review = JSON.parse(fs.readFileSync(new URL('../data/hand/course-review.json', import.meta.url)));
const halla = JSON.parse(fs.readFileSync(new URL('../data/hand/halla.json', import.meta.url)));
test('쓰는 코스와 뺀 코스를 더하면 파일의 줄 수', () => {
  const knps = data.courses.filter((c) => c.mountain !== '한라산').length;
  assert.equal(knps + data.skipped.reduce((n, s) => n + s.names.length, 0), data.sources.knps.rows);
  assert.equal(data.sources.knps.rows, 247); assert.equal(data.sources.hallaTimes.rows, 13);
  assert.equal(knps, Object.keys(review.use).length); assert.equal(data.courses.length - knps, halla.courses.length);
  assert.equal(new Set(data.courses.map((c) => c.id)).size, data.courses.length, '주소가 겹치면 안 됨');
});
test('이상값: 시간, 거리, 빠르기, 입산 시각의 순서', () => {
  for (const c of data.courses) {
    const kmh = c.km / (c.minutes / 60);
    assert.ok(kmh >= SPEED[0] && kmh <= SPEED[1], `${c.id} 시속 ${kmh.toFixed(2)}km`);
    assert.ok(c.minutes >= 30 && c.minutes <= 720 && c.km > 0.5 && c.km <= 20, c.id);
    assert.match(c.id, /^[a-z]+\/[a-z0-9-]+$/); assert.ok(c.goal && c.from && c.name, c.id);
    if (!c.gate) continue;
    for (const k of ['winter', 'summer']) {
      const [open, close, leaveBy] = c.gate[k] ?? [];
      if (close != null) assert.ok(open >= 180 && open <= 300 && close >= 600 && close <= 1080 && open < close, `${c.id} ${k}`);
      if (leaveBy != null) assert.ok(leaveBy >= close, `${c.id} 하산 시각`);
      const check = c.gate.check;
      if (check) assert.ok(check.reach > 0 && check.reach < (c.loop ? c.minutes / 2 : c.minutes) && check[k] >= 600, `${c.id} 중간 통제지점`);
    }
    if (c.gate.winter) assert.ok(c.gate.summer[1] >= c.gate.winter[1], `${c.id} 하절기 마감이 더 이를 수 없음`);
  }
});
test('짐작으로 넣지 않음: 확인 안 한 코스는 빠지고, 이상한 값은 멈춤', () => {
  const row = { 공원명: '설악산', 코스명: '새 코스', 일정: '당일', 난이도: '', '거리(킬로미터)': '3', 거리유형: '탐방로', '소요시간(분)': '90', 코스유형: '편도', 출발지: 'ㄱ', 도착지: 'ㄴ' };
  const mt = [{ name: '설악산', slug: 'seorak' }];
  const run = (change, use) => knpsCourses([{ ...row, ...change }], mt, { gates: {}, checks: {}, skip: {}, use: use ? { '설악산/새 코스': { slug: 'new', goal: 'ㄴ', ...use } } : {} });
  assert.deepEqual(run({}).skipped, { '아직 확인하지 않은 코스': ['설악산 새 코스'] });
  assert.equal(run({}, {}).courses.length, 1);
  assert.throws(() => run({ 코스유형: '' }, {}), /편도인지/); assert.equal(run({ 코스유형: '' }, { web: true }).courses.length, 1);
  assert.throws(() => run({ '소요시간(분)': '20' }, {}), /빠르기/); assert.throws(() => run({ '소요시간(분)': '900' }, {}), /빠르기/);
  assert.throws(() => run({ 코스유형: '종주' }, {}), /코스유형/); assert.throws(() => run({}, { gate: '없음' }), /입산 마감/);
  for (const c of [{ '소요시간(분)': '' }, { '거리(킬로미터)': '0' }, { 일정: '1박2일' }, { 일정: '' }, { 거리유형: '해변길' }]) assert.equal(run(c, {}).courses.length, 0, JSON.stringify(c));
});
test('마감이 지난 출발이면 어느 코스에서나 입산 마감이 첫 글', async () => {
  const V = await import('../src/view.mjs');
  let n = 0;
  for (const c of site.courses) for (const date of ['2026-12-24', '2027-06-21']) {
    const g = V.compute(site, { ...s, course: c.id, date }).gate;
    const close = g?.close ?? g?.check?.close;
    if (close == null) continue;
    const at = (depart) => V.compute(site, { ...s, course: c.id, date, depart });
    const v = at(close); n += 1;
    assert.match(V.answerText(v).big, /^입산 마감 \d\d:\d\d 지남$/, c.id); assert.equal(v.plan.kind, 'stay'); assert.ok(V.gateLine(v).closed);
    assert.ok(!V.answerText(at(close - 1)).closed || g.check?.close < close, c.id);
  }
  assert.ok(n > 150, `${n}번`);
});
test('공개할 자료에 예시 코스가 남아 있지 않음', () => {
  assert.deepEqual(Object.keys(site.sample), ['genrank']); assert.equal(site.courses.length, data.courses.length);
  assert.ok(!fs.existsSync(new URL('../samples/courses.csv', import.meta.url)));
});
