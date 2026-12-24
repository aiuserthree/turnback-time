import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createClient, GenRankError } from '../lib/genrank.mjs';
import { makeFacts } from '../lib/facts.mjs';
import { parseCsv } from '../lib/csv.mjs';
import * as T from '../src/trip.mjs';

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
test('쉼표와 따옴표가 든 CSV', () => {
  assert.deepEqual(parseCsv('\uFEFFa,b\r\n"1,2","x ""y"""\r\n'), [{ a: '1,2', b: 'x "y"' }]);
});

const json = (p) => JSON.parse(fs.readFileSync(new URL(`../data/${p}`, import.meta.url)));
const data = json('courses.json');
const site = makeFacts({ echo: json('echo.json'), official: data, hand: json('hand/mountains.json') });
const s = { course: 'seorak/osaek', date: '2026-12-24', depart: 540, pace: 'normal', margin: 60, ratio: 'same' };
test('일정 파일: 줄 길이 75바이트 이하, 시각은 세계 표준시', () => {
  const v = T.compute(site, s);
  for (const [events, start] of [[T.turnEvents(v), '20261224T033500Z'], [T.leaveEvents(v), '20261223T231000Z']]) { // 12:35 돌아서기, 08:10 나서기
    const text = T.icsText(s.date, s.course, events, '20261224T000000Z');
    assert.ok(text.split('\r\n').every((l) => Buffer.byteLength(l) <= 75));
    assert.ok(text.includes(`DTSTART:${start}`), text);
    assert.equal(text.match(/BEGIN:VEVENT/g).length, events.length); assert.ok(!/[^\r]\n/.test(text));
  }
});
test('보낼 문장에 긴 줄표가 없고 시각이 들어 있음', () => {
  const v = T.compute(site, s);
  const family = T.familyText(v, s, 'https://example.com/'); assert.match(family, /12:35/);
  const friend = T.friendText(site, { course: v.course, gap: 0 }, site.courses.find((c) => c.id === 'bukhan/baegundae'), v, s, 'https://example.com/'); assert.match(friend, /북한산 백운대코스 대신 설악산.*입산 마감은 \d\d:\d\d/); assert.ok(friend.includes(`AI 답 ${site.answers}편 가운데`) && friend.includes(site.period) && friend.includes('출처: GenRank.com'), '편수에는 기간, 답의 수, 출처');
  for (const t of [family, friend]) assert.doesNotMatch(t, /[\u2013\u2014\u2015]/);
});
test('가장 가까운 길: 저 자신이 있으면 저 자신, 난이도가 다르면 다르다고 적음', () => {
  for (const usual of site.courses) {
    const others = site.courses.filter((c) => c.mountain !== usual.mountain);
    assert.equal(T.likest(site.courses, usual).gap, 0);
    const text = T.compareText(T.likest(others, usual), usual); assert.doesNotMatch(text, /NaN|undefined|null/, usual.id); assert.match(text, /같은 길이라는 뜻은 아닙니다/);
  }
  const [a, b] = [{ km: 2, minutes: 60, loop: false, level: '쉬움' }, { km: 4, minutes: 120, loop: true, level: '어려움' }];
  assert.match(T.compareText({ course: a, gap: 0 }, b), /거리와 걷는 시간이 같습니다. 공단 난이도는 「어려움」과 「쉬움」으로 다릅니다/);
  assert.match(T.compareText({ course: a, gap: 0.9 }, { ...b, km: 12, level: undefined }), /비슷한 길이 없어.*견주지 못했습니다/);
});
test('이번 주말: 토요일과 일요일', () => {
  assert.deepEqual(T.weekend('2026-12-24'), ['2026-12-26', '2026-12-27']); assert.deepEqual(T.weekend('2026-12-26'), ['2026-12-26', '2026-12-27']);
  assert.deepEqual(T.weekend('2026-12-27'), ['2027-01-02', '2027-01-03']);
});
test('모든 코스, 모든 달, 온종일 어떤 값에도 깨진 글이 없음', () => {
  for (const c of site.courses) for (let m = 1; m <= 12; m += 1) for (let depart = 0; depart < 1440; depart += 110) for (const pace of ['slow', 'fast']) {
    const st = { ...s, course: c.id, date: `2027-${String(m).padStart(2, '0')}-28`, depart, pace };
    const v = T.compute(site, st);
    const all = JSON.stringify(T.answerText(v)) + T.stepsHtml(v) + T.notesHtml(site, v, st) + T.gateLine(v).text + T.sumHtml(v, st) + T.shorterHtml(site, st, v, '') + T.goHtml(site, v, st) + T.familyText(v, st, '');
    assert.doesNotMatch(all, /NaN|undefined|null|Infinity/, `${c.id} ${st.date} ${depart}`);
  }
});
// 공식 코스 자료
import { knpsCourses, SPEED } from '../lib/courses.mjs';
const review = json('hand/course-review.json');
const halla = json('hand/halla.json');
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
test('마감이 지난 출발이면 어느 코스에서나 입산 마감이 첫 글', () => {
  let n = 0;
  for (const c of site.courses) for (const date of ['2026-12-24', '2027-06-21']) {
    const g = T.compute(site, { ...s, course: c.id, date }).gate;
    const close = g?.close ?? g?.check?.close;
    if (close == null) continue;
    const at = (depart) => T.compute(site, { ...s, course: c.id, date, depart });
    const v = at(close); n += 1;
    assert.match(T.answerText(v).big, /^입산 마감 \d\d:\d\d 지남$/, c.id); assert.equal(v.plan.kind, 'stay'); assert.ok(T.gateLine(v).closed);
    assert.ok(!T.answerText(at(close - 1)).closed || g.check?.close < close, c.id);
  }
  assert.ok(n > 150, `${n}번`);
});
