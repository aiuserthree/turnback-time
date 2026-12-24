// 자료가 오래됐거나, 받지 못했거나, 비었을 때 화면에 나오는 글
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { refresh } from '../lib/echo.mjs';
import { makeFacts } from '../lib/facts.mjs';
import { QUESTIONS, createClient } from '../lib/genrank.mjs';
import { freshHtml, nextCheck, noticeText } from '../src/fresh.mjs';
import { answerText, compute, goHtml, shorterHtml } from '../src/trip.mjs';

const json = (p) => JSON.parse(fs.readFileSync(new URL(`../data/${p}`, import.meta.url)));
const s = { course: 'seorak/osaek', date: '2026-12-24', depart: 540, pace: 'normal', margin: 60, ratio: 'same' };
// 시험이 자료의 날짜에 매이지 않게 12월 20일 주 하나만 있는 자료로 고정합니다.
const week = '2026-12-20';
const before = {
  questions: QUESTIONS,
  status: { fetched_at: '2026-12-24T02:31:13Z', checked_at: '2026-12-24T02:31:13Z', problem: null },
  weeks: [{ week_start: week, rule: 2, answers: 1, models: [{ id: 'a', name: 'A', answers: 1 }], missing: [], said: {}, near: {}, listed: {} }],
  reference: { question: { slug: 'q', text: 'ㄱ' }, weeks: [{ week_start: week, rule: 2, answers: 0, models: [], missing: [], said: {}, near: {}, listed: {} }] },
};
const statusOf = (echo) => ({ ...echo.status, week: echo.weeks[0].week_start });
const monday = new Date('2026-12-28T01:00:00Z');
const reply = (body, status = 200) => new Response(JSON.stringify(body), { status });
const clientOf = (fetchImpl) => createClient({ key: 'test-key', perMinute: 1e6, wait: async () => {}, fetchImpl });
const runs = (start) => ({ runs: [{ week_start: start, status: 'completed', language: 'ko' }] });
const timeout = () => { throw Object.assign(new Error('late'), { name: 'TimeoutError' }); };

test('API 오류와 느린 응답: 센 값을 두고, 까닭을 화면에 적음', async () => {
  const cases = [
    [timeout, 'TIMEOUT', /20초 안에 응답이 오지 않았습니다/],
    [() => { throw new Error('down'); }, 'NETWORK', /연결이 되지 않았습니다/],
    [() => reply({ code: 'QUOTA_EXCEEDED' }, 429), 'QUOTA_EXCEEDED', /횟수를 다 썼습니다/],
    [() => reply({ code: 'INTERNAL' }, 500), 'INTERNAL', /오류를 돌려주었습니다/],
    [() => reply({ runs: [] }), 'NO_COMPLETED_WEEK', /측정이 끝난 주가 없었습니다/],
  ];
  for (const [fetchImpl, problem, words] of cases) {
    const { echo } = await refresh(clientOf(fetchImpl), before, monday);
    assert.equal(echo.status.problem, problem);
    assert.deepEqual(echo.weeks, before.weeks, '앞서 센 값이 그대로여야 함');
    const text = noticeText(statusOf(echo), '2026-12-28');
    assert.match(text, words); assert.match(text, /12월 28일에/); assert.match(text, /12월 20일 주까지/);
  }
});
test('새 주의 답이 비면: 빈 화면 대신 앞서 센 값과 알림', async () => {
  const { echo } = await refresh(clientOf((url) => reply(url.pathname.endsWith('/runs') ? runs('2026-12-27') : { models: [], responses: [] })), before, monday);
  assert.equal(echo.status.problem, 'NO_ANSWERS'); assert.equal(echo.weeks[0].week_start, week); assert.match(noticeText(statusOf(echo), '2026-12-28'), /답이 비어 있었습니다/);
});
test('새 주가 나오면 더하고 알림이 사라짐', async () => {
  const fresh = clientOf((url) => reply(url.pathname.endsWith('/runs') ? runs('2026-12-27') : { models: [{ model_id: 'a', name: 'A' }], responses: [{ model_id: 'a', status: 'ok', response_text: '설악산이 좋습니다.' }] }));
  const { echo } = await refresh(fresh, { ...before, status: { ...before.status, problem: 'TIMEOUT' } }, monday);
  assert.equal(echo.status.problem, null); assert.deepEqual(echo.weeks.map((w) => w.week_start), ['2026-12-27', week]); assert.equal(echo.weeks[0].said['설악산'].A.length, 5);
  assert.equal(noticeText(statusOf(echo), '2026-12-28'), '');
});
test('새 주가 아직이면 값은 두고 확인한 날만 바뀜', async () => {
  const { echo } = await refresh(clientOf(() => reply(runs(week))), before, monday);
  assert.deepEqual(echo, { ...before, status: { ...before.status, checked_at: monday.toISOString() } });
  assert.match(freshHtml(statusOf(echo), '2026-12-28'), /12월 24일에 받았습니다. 마지막 확인은 12월 28일입니다/);
});
test('자료가 오래됨: 16일까지는 조용하고 그 뒤로는 알림', () => {
  assert.equal(noticeText(statusOf(before), '2027-01-05'), ''); assert.match(noticeText(statusOf(before), '2027-01-06'), /새 주의 답을 아직 받지 못했습니다/);
});
test('다음 확인은 월요일이고 예약과 같음', () => {
  assert.equal(nextCheck('2026-12-24', '2026-12-24'), '2026-12-28'); assert.equal(nextCheck('2026-12-24', '2026-12-28'), '2026-12-28'); assert.equal(nextCheck('2026-12-28', '2026-12-28'), '2027-01-04');
  const yml = fs.readFileSync(new URL('../.github/workflows/weekly.yml', import.meta.url), 'utf8');
  assert.ok(yml.includes("cron: '0 1 * * 1'"), '화면에는 월요일 10시(한국 시각)라고 적혀 있음');
  assert.ok(yml.split('uses: actions/').filter((x) => /^(configure-pages|upload-pages)/.test(x)).every((x) => x.includes("github.ref == 'refs/heads/main'")), 'main에서만 배포');
});
test('고른 조건에 맞는 길이 없음', () => {
  const site = makeFacts({ echo: json('echo.json'), official: json('courses.json'), hand: json('hand/mountains.json') });
  const late = { ...s, depart: 1430 }; assert.match(shorterHtml(site, late, compute(site, late), './'), /코스가 이 산에는 없습니다.*다른 산/);
  const shortest = site.courses.map((c) => ({ ...s, course: c.id })).find((x) => /이보다 짧은 길은 없습니다/.test(shorterHtml(site, x, compute(site, x), './'))); assert.ok(shortest);
  const hard = site.courses.map((c) => ({ ...s, course: c.id, pace: 'slow', margin: 120 })).map((x) => [x, compute(site, x)]).find(([, v]) => answerText(v).sub.includes('이날 이 빠르기로는'));
  assert.ok(hard, '하루에 다녀올 수 없는 코스'); assert.match(goHtml(site, hard[1], hard[0]), /하루에 어려움/);
});
