// 산마다 나온 횟수(data/echo.json). 답은 모두 시험하려고 지은 가짜입니다.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { addWeeks, answerBody, anyOf, collectEcho, courseCounts, findMountains, readEcho, RULE, saidIn, saveEcho, sumEcho } from '../lib/echo.mjs';
import { createClient, QUESTIONS, remember } from '../lib/genrank.mjs';
import { MAIN } from '../lib/names.mjs';

const official = JSON.parse(fs.readFileSync(new URL('../data/courses.json', import.meta.url)));
const reply = (body, status = 200) => new Response(JSON.stringify(body), { status });

test('산 이름 찾기: 온 이름, 짧은 이름, 둘레길', () => {
  assert.deepEqual(findMountains('설악산국립공원과 남설악, 내변산'), { 설악산: 'full', 변산반도: 'full' });
  assert.deepEqual(findMountains('설악, 월악에서는 눈꽃이 좋다'), { 설악산: 'short', 월악산: 'short' });
  assert.deepEqual(findMountains('북한산 둘레길을 권합니다'), { 북한산: 'trail' });
  assert.deepEqual(findMountains('북한산 둘레길과 북한산 백운대'), { 북한산: 'full' });
  assert.deepEqual(saidIn(answerBody('**월악**산이 좋다')), ['월악산']);
});
test('산 이름이 아닌 것은 세지 않음', () => {
  for (const t of ['태백산맥과 소백산맥', '설악면 맛집', '설악 IC', '주왕계곡', '가야 할 곳', '내장이 비었다', '오대천', '북한 소식', '변산바람꽃', '태백 여행', '서울 남산', '금산군'])
    assert.deepEqual(findMountains(t), {}, t);
});
test('이름이 같은 다른 산은 가려냄', () => {
  assert.deepEqual(findMountains('충남 서산과 예산에 걸친 가야산'), { 가야산: 'other' });
  assert.deepEqual(saidIn('충남 서산과 예산에 걸친 가야산'), []);
  assert.deepEqual(saidIn('합천 해인사가 있는 가야산'), ['가야산']);
  assert.deepEqual(saidIn('가야산이 좋다'), ['가야산']);
  assert.deepEqual(saidIn('전북 장수군의 팔공산'), []);
  assert.deepEqual(saidIn('대구 팔공산 갓바위'), ['팔공산']);
  assert.deepEqual(saidIn('거제 계룡산, 통영 사량도 지리산'), []);
  assert.deepEqual(saidIn('경주의 남산과 남해 금산'), ['경주 남산', '남해 금산']);
});
test('인용 글 제목은 빼고 셈', () => {
  const cite = [{ title: '오대산 겨울 산행 코스 총정리' }];
  assert.deepEqual(saidIn(answerBody('태백산이 좋다 [1].\n[1] 설악산 후기\n[2] 덕유산 후기')), ['태백산']);
  assert.deepEqual(saidIn(answerBody('태백산이 좋다.\n출처: 오대산 겨울 산행 코스 총정리', cite)), ['태백산']);
});

const models = [{ model_id: 'a', name: 'AI 가' }, { model_id: 'b', name: 'AI 나' }, { model_id: 'c', name: 'AI 다' }];
const body = { models, responses: [
  { model_id: 'a', status: 'ok', response_text: '설악산은 비밀문장. 가야산도 좋다.', entities: [{ name: '설악산' }], citations: [] },
  { model_id: 'b', status: 'failed', response_text: null, entities: [] },
] };
const REF = '경관이 가장 빼어난 국립공원은?';
function fake({ runs = ['2026-12-20', '2026-12-13'], fail = () => null } = {}) {
  const asked = [];
  const client = createClient({ key: 'test-key', perMinute: 1e6, wait: async () => {}, fetchImpl: async (url) => {
    const at = `${url.pathname.replace('/api/v2', '')} ${url.searchParams.get('week') ?? ''}`.trim();
    asked.push(at);
    const bad = fail(at); if (bad) return bad;
    if (at.startsWith('/runs')) return reply({ runs: runs.map((week_start) => ({ week_start, status: 'completed', language: 'ko' })) });
    if (at.startsWith('/categories')) return reply({ questions: at.includes('parks') ? [] : [{ slug: 'park-q', text: REF }] });
    return reply(body);
  } });
  return { asked, client };
}
test('한 주 세기: 답이 0편인 AI와 받지 못한 답을 남기고 원문은 남기지 않음', async () => {
  const { row, check } = await collectEcho(fake().client, '2026-12-20');
  assert.equal(row.answers, 5);
  assert.deepEqual(row.models, [{ id: 'a', name: 'AI 가', answers: 5 }, { id: 'b', name: 'AI 나', answers: 0 }]);
  assert.deepEqual(row.said, { 설악산: { 'AI 가': [0, 1, 2, 3, 4] }, 가야산: { 'AI 가': [0, 1, 2, 3, 4] } });
  assert.deepEqual(row.listed, { 설악산: 5 });
  assert.equal(row.missing.filter((m) => m.reason === 'failed').length, 5);
  assert.equal(row.missing.filter((m) => m.reason === 'absent' && m.model === 'AI 다').length, 5);
  assert.ok(!JSON.stringify([row, check]).includes('비밀문장'));
});
test('산 이름 없이 명소만 나온 답은 따로 셈', async () => {
  const client = { results: async () => ({ models, responses: [{ model_id: 'a', status: 'ok', response_text: '옥순봉과 성판악. 설악산 울산바위.' }] }) };
  const { row } = await collectEcho(client, '2026-12-20', [QUESTIONS[0]]);
  assert.deepEqual(row.said, { 설악산: { 'AI 가': [0] } });
  assert.deepEqual(row.near, { 한라산: { 'AI 가': [0] }, 월악산: { 'AI 가': [0] } });
  assert.equal(sumEcho([row]).mountains.find((m) => m.name === '월악산').near, 1);
});
test('없는 주만 받음, 참고 질문은 따로 셈', async () => {
  const one = fake();
  const first = await addWeeks(one.client, { weeks: [], reference: null }, ['2026-12-20', '2026-12-13']);
  assert.equal(one.asked.length, 2 * 5 + 2 + 2); // 산 질문, 참고 질문 찾기, 참고 질문
  assert.deepEqual(first.added, ['2026-12-20', '2026-12-13']);
  assert.equal(first.echo.reference.question.slug, 'park-q');
  assert.equal(sumEcho(first.echo.weeks).answers, 10); assert.equal(sumEcho(first.echo.reference.weeks).answers, 2);
  const two = fake();
  await addWeeks(two.client, first.echo, ['2026-12-20', '2026-12-13']);
  assert.deepEqual(two.asked, []);
  const three = fake();
  await addWeeks(three.client, first.echo, ['2026-12-27', '2026-12-20']);
  assert.equal(three.asked.length, 6); assert.ok(three.asked.every((x) => x.endsWith('2026-12-27')));
  assert.deepEqual(first.echo.weeks.map((w) => w.week_start), ['2026-12-27', '2026-12-20', '2026-12-13']);
});
test('규칙이 바뀐 주는 다시 셀 때만 새로 받음', async () => {
  const old = () => ({ weeks: [{ week_start: '2026-12-20', rule: RULE - 1, answers: 1, models: [], missing: [], said: {}, listed: {} }], reference: { question: { slug: 'park-q', text: REF }, weeks: [{ week_start: '2026-12-20', rule: RULE, answers: 1, models: [], missing: [], said: {}, listed: {} }] } });
  const a = fake(); await addWeeks(a.client, old(), ['2026-12-20']); assert.equal(a.asked.length, 0);
  const b = fake(); await addWeeks(b.client, old(), ['2026-12-20'], { recount: true }); assert.equal(b.asked.length, 5);
});
test('한도를 다 쓰면 멈추고, 다 못 센 주는 넣지 않음', async () => {
  const c = fake({ fail: (at) => (at.endsWith('2026-12-13') ? reply({ code: 'QUOTA_EXCEEDED' }, 429) : null) });
  const { echo, stopped } = await addWeeks(c.client, { weeks: [], reference: null }, ['2026-12-20', '2026-12-13']);
  assert.match(stopped, /QUOTA_EXCEEDED/); assert.deepEqual(echo.weeks.map((w) => w.week_start), ['2026-12-20']);
});
test('갱신할 때 이미 받은 답을 두 번 부르지 않음', async () => {
  const f = fake(); const c = remember(f.client);
  await c.results(QUESTIONS[0].slug, '2026-12-20'); await c.results(QUESTIONS[0].slug, '2026-12-20'); await c.runs(); await c.runs();
  assert.equal(f.asked.length, 2);
});
test('저장하고 다시 읽어도 같음, 합계와 겹침', async () => {
  const root = pathToFileURL(`${fs.mkdtempSync(path.join(os.tmpdir(), 'echo-'))}/`); fs.mkdirSync(new URL('data/', root));
  assert.deepEqual(await readEcho(root), { weeks: [], reference: null });
  const { echo } = await addWeeks(fake().client, { weeks: [], reference: null }, ['2026-12-20', '2026-12-13']);
  await saveEcho(root, echo, official);
  const back = await readEcho(root); assert.deepEqual(back.weeks, echo.weeks); assert.deepEqual(back.reference, echo.reference);
  const sum = sumEcho(back.weeks); assert.equal(sum.mountains.length, 19);
  assert.equal(sum.mountains.find((m) => m.name === '설악산').answers, 10); assert.equal(sum.mountains.find((m) => m.name === '월악산').answers, 0);
  assert.equal(sumEcho(back.weeks, 1).answers, 5); assert.equal(anyOf(back.weeks, ['설악산', '가야산']), 10, '한 답에 둘이 나와도 한 번');
});
test('공단 파일의 코스 수: 뺀 코스도 셈', () => {
  const n = Object.fromEntries(courseCounts(official).map((m) => [m.name, m]));
  assert.equal(n['월악산'].fileCourses, 23); assert.equal(n['한라산'].fileCourses, null);
  assert.equal(Math.max(...Object.values(n).map((m) => m.fileCourses)), 23);
  assert.equal(Object.values(n).reduce((a, m) => a + m.courses, 0), official.courses.length);
});
const file = new URL('../data/echo.json', import.meta.url);
test('저장된 자료: 편수가 맞고 이름과 수만 있음', { skip: !fs.existsSync(file) }, () => {
  const echo = JSON.parse(fs.readFileSync(file)); const known = new Set([...MAIN.map((m) => m.name), ...echo.others.map((m) => m.name)]);
  for (const [list, max] of [[echo.weeks, echo.questions.length], [echo.reference?.weeks ?? [], 1]]) for (const w of list) {
    assert.equal(w.models.reduce((a, m) => a + m.answers, 0), w.answers);
    for (const [name, by] of Object.entries(w.said)) { assert.ok(known.has(name), name); for (const [model, q] of Object.entries(by)) {
      assert.ok(q.every((i) => Number.isInteger(i) && i >= 0 && i < max)); assert.equal(new Set(q).size, q.length); assert.ok(q.length <= w.models.find((m) => m.name === model).answers); } }
  }
  const weeks = JSON.parse(fs.readFileSync(new URL('../data/weeks.json', import.meta.url))).weeks;
  for (const w of echo.weeks) { const other = weeks.find((x) => x.week_start === w.week_start); if (other) assert.equal(w.answers, other.answers, `${w.week_start} 답 수`); }
});
