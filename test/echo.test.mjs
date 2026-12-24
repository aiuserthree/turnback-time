// 산마다 나온 횟수(data/echo.json). 답은 모두 시험하려고 지은 가짜입니다.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { answerBody, countWeek, readEcho, refresh, RULE, saidIn, saveEcho } from '../lib/echo.mjs';
import { createClient, GenRankError, QUESTIONS } from '../lib/genrank.mjs';
import { MAIN, OTHERS } from '../lib/names.mjs';

const reply = (body, status = 200) => new Response(JSON.stringify(body), { status });

const say = (text) => saidIn(text);
test('산 이름 찾기: 온 이름, 짧은 이름, 둘레길', () => {
  assert.deepEqual(say('설악산국립공원과 남설악, 내변산').sort(), ['변산반도', '설악산']);
  assert.deepEqual(say('설악, 월악에서는 눈꽃이 좋다').sort(), ['설악산', '월악산']);
  assert.deepEqual(say('북한산 둘레길을 권합니다'), ['북한산']);
  assert.deepEqual(saidIn(answerBody('**월악**산이 좋다')), ['월악산']);
});
test('산 이름이 아닌 것은 세지 않음', () => {
  for (const t of ['태백산맥과 소백산맥', '설악면 맛집', '설악 IC', '주왕계곡', '가야 할 곳', '내장이 비었다', '오대천', '북한 소식', '변산바람꽃', '태백 여행', '서울 남산', '금산군'])
    assert.deepEqual(say(t), [], t);
});
test('이름이 같은 다른 산은 가려냄', () => {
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
  const row = await countWeek(fake().client, '2026-12-20');
  assert.equal(row.answers, 5);
  assert.deepEqual(row.models, [{ id: 'a', name: 'AI 가', answers: 5 }, { id: 'b', name: 'AI 나', answers: 0 }]);
  assert.deepEqual(row.said, { 설악산: { 'AI 가': [0, 1, 2, 3, 4] }, 가야산: { 'AI 가': [0, 1, 2, 3, 4] } });
  assert.deepEqual(row.listed, { 설악산: 5 });
  assert.equal(row.missing.filter((m) => m.reason === 'failed').length, 5);
  assert.equal(row.missing.filter((m) => m.reason === 'absent' && m.model === 'AI 다').length, 5);
  assert.ok(!JSON.stringify(row).includes('비밀문장'));
});
test('산 이름 없이 명소만 나온 답은 따로 셈', async () => {
  const client = { results: async () => ({ models, responses: [{ model_id: 'a', status: 'ok', response_text: '옥순봉과 성판악. 설악산 울산바위.' }] }) };
  const row = await countWeek(client, '2026-12-20', [QUESTIONS[0]]);
  assert.deepEqual(row.said, { 설악산: { 'AI 가': [0] } });
  assert.deepEqual(row.near, { 한라산: { 'AI 가': [0] }, 월악산: { 'AI 가': [0] } });
});
test('재지 않은 주(404)는 답이 0편', async () => {
  const row = await countWeek({ results: async () => { throw new GenRankError(404, 'WEEK_NOT_MEASURED'); } }, '2020-01-05');
  assert.equal(row.answers, 0); assert.deepEqual(row.said, {});
});
const none = { status: {}, weeks: [], reference: null };
const starts = (list) => list.map((w) => w.week_start);
test('없는 주만 받음, 참고 질문은 따로 셈', async () => {
  const one = fake();
  const { echo } = await refresh(one.client, none);
  assert.equal(one.asked.length, 1 + 2 * 5 + 2 + 2); // 주 목록, 산 질문, 참고 질문 찾기, 참고 질문
  assert.deepEqual(starts(echo.weeks), ['2026-12-20', '2026-12-13']); assert.equal(echo.reference.question.slug, 'park-q'); assert.deepEqual(echo.reference.weeks.map((w) => w.answers), [1, 1]);
  const two = fake(); await refresh(two.client, echo); assert.equal(two.asked.length, 1, '새 주가 없으면 주 목록만 봄');
  const three = fake({ runs: ['2026-12-27', '2026-12-20'] }); const next = await refresh(three.client, echo);
  assert.equal(three.asked.length, 1 + 6); assert.deepEqual(starts(next.echo.weeks), ['2026-12-27', '2026-12-20', '2026-12-13']);
});
test('처음부터 8주를 세어도 60번 넘게 부르지 않음', async () => {
  const runs = Array.from({ length: 9 }, (_, i) => new Date(Date.parse('2026-12-20') - i * 6048e5).toISOString().slice(0, 10));
  const f = fake({ runs }); const { echo } = await refresh(f.client, none);
  assert.equal(echo.weeks.length, 8); assert.ok(f.asked.length <= 60, `${f.asked.length}번`);
});
test('세는 규칙이 바뀌면 그 주를 다시 셈', async () => {
  const { echo } = await refresh(fake().client, none);
  echo.weeks[1].rule = RULE - 1;
  const f = fake(); await refresh(f.client, echo); assert.equal(f.asked.length, 1 + 5); assert.ok(f.asked.slice(1).every((x) => x.endsWith('2026-12-13')));
});
test('한도를 다 쓰면 멈추고, 다 못 센 주는 넣지 않음', async () => {
  const c = fake({ fail: (at) => (at.endsWith('2026-12-13') ? reply({ code: 'QUOTA_EXCEEDED' }, 429) : null) });
  const { echo, stopped } = await refresh(c.client, none);
  assert.equal(stopped, 'QUOTA_EXCEEDED'); assert.deepEqual(starts(echo.weeks), ['2026-12-20']); assert.equal(echo.status.problem, null, '가장 새 주는 받았으므로 화면 알림은 없음');
});
test('저장하고 다시 읽어도 같음', async () => {
  const root = pathToFileURL(`${fs.mkdtempSync(path.join(os.tmpdir(), 'echo-'))}/`); fs.mkdirSync(new URL('data/', root));
  assert.deepEqual(await readEcho(root), none);
  const { echo } = await refresh(fake().client, none); await saveEcho(root, echo);
  const back = await readEcho(root); for (const key of ['status', 'weeks', 'reference']) assert.deepEqual(back[key], echo[key]);
});
const file = new URL('../data/echo.json', import.meta.url);
test('저장된 자료: 편수가 맞고 이름과 수만 있음', () => {
  const echo = JSON.parse(fs.readFileSync(file)); const known = new Set([...MAIN, ...OTHERS].map((m) => m.name));
  for (const [list, max] of [[echo.weeks, echo.questions.length], [echo.reference?.weeks ?? [], 1]]) for (const w of list) {
    assert.equal(w.models.reduce((a, m) => a + m.answers, 0), w.answers);
    for (const [name, by] of Object.entries(w.said)) { assert.ok(known.has(name), name); for (const [model, q] of Object.entries(by)) {
      assert.ok(q.every((i) => Number.isInteger(i) && i >= 0 && i < max)); assert.equal(new Set(q).size, q.length); assert.ok(q.length <= w.models.find((m) => m.name === model).answers); } }
  }
});
test('AI 도구로 하나씩 읽고 적은 30편과 규칙으로 센 값이 같음', () => {
  const read = JSON.parse(fs.readFileSync(new URL('../data/hand/read-2026-12-20.json', import.meta.url)));
  const week = JSON.parse(fs.readFileSync(file)).weeks.find((w) => w.week_start === read.week_start);
  assert.equal(read.answers.length, 30);
  for (const { name } of MAIN) for (const [i, q] of QUESTIONS.entries()) for (const { name: model } of week.models) {
    const hand = read.answers.some((a) => a.question === q.slug && a.model === model && a.mountains.includes(name));
    assert.equal(week.said[name]?.[model]?.includes(i) ?? false, hand, `${name} ${q.slug} ${model}`);
  }
});
