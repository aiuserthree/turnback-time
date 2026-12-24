// 자료가 오래됐거나, 받지 못했거나, 비었을 때 화면에 나오는 글
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createClient } from '../lib/genrank.mjs';
import { refresh } from '../lib/refresh.mjs';
import { noticeText, freshHtml, nextCheck } from '../src/fresh.mjs';
import { answerText, compute, rankHtml, rankedHtml, shorterHtml, mountainCountHtml } from '../src/view.mjs';

const site = JSON.parse(fs.readFileSync(new URL('../data/site.json', import.meta.url)));
const names = site.mountains.map((m) => m.name);
const s = { course: 'seorak/osaek', date: '2026-12-24', depart: 540, pace: 'normal', margin: 60, ratio: 'same' };
// 시험이 자료의 날짜에 매이지 않게 12월 20일 주로 고정합니다.
const before = { ...site.genrank, sample: false, problem: null, fetched_at: '2026-12-24T02:31:13Z', checked_at: '2026-12-24T02:31:13Z', count: { ...site.genrank.count, week_start: '2026-12-20' } };
const monday = new Date('2026-12-28T01:00:00Z');

const reply = (body, status = 200) => new Response(JSON.stringify(body), { status });
const clientOf = (fetchImpl) => createClient({ key: 'test-key', perMinute: 1e6, wait: async () => {}, fetchImpl });
const runs = (week) => ({ runs: [{ week_start: week, status: 'completed', language: 'ko' }] });
const timeout = () => { throw Object.assign(new Error('late'), { name: 'TimeoutError' }); };

test('API 오류와 느린 응답: 지난 값을 두고, 까닭을 화면에 적음', async () => {
  const cases = [
    [timeout, 'TIMEOUT', /20초 안에 응답이 오지 않았습니다/],
    [() => { throw new Error('down'); }, 'NETWORK', /연결이 되지 않았습니다/],
    [() => reply({ code: 'QUOTA_EXCEEDED' }, 429), 'QUOTA_EXCEEDED', /횟수를 다 썼습니다/],
    [() => reply({ code: 'INTERNAL' }, 500), 'INTERNAL', /오류를 돌려주었습니다/],
    [() => reply({ runs: [] }), 'NO_COMPLETED_WEEK', /측정이 끝난 주가 없었습니다/],
  ];
  for (const [fetchImpl, problem, words] of cases) {
    const g = await refresh(clientOf(fetchImpl), before, names, monday);
    assert.equal(g.problem, problem);
    assert.deepEqual(g.count, before.count, '지난 값이 그대로여야 함');
    const text = noticeText(g, '2026-12-28');
    assert.match(text, words); assert.match(text, /12월 28일에/); assert.match(text, /12월 20일 주 값/);
  }
});
test('새 주의 답이 비면: 빈 화면 대신 지난 값과 알림', async () => {
  const empty = clientOf((url) => reply(url.pathname.endsWith('/runs') ? runs('2026-12-27') : url.pathname.endsWith('/rankings') ? { week_start: '2026-12-27', rankings: [] } : { models: [], responses: [] }));
  const g = await refresh(empty, before, names, monday);
  assert.equal(g.problem, 'NO_ANSWERS'); assert.equal(g.count.week_start, '2026-12-20');
  assert.match(noticeText(g, '2026-12-28'), /답이 비어 있었습니다/);
});
test('새 주가 나오면 순위와 답을 다시 읽고 알림이 사라짐', async () => {
  const fresh = clientOf((url) => reply(url.pathname.endsWith('/runs') ? runs('2026-12-27')
    : url.pathname.endsWith('/rankings') ? { week_start: '2026-12-27', rankings: [{ name: '설악산', rank: 2 }] }
      : { models: [{ model_id: 'a', name: 'A' }], responses: [{ model_id: 'a', status: 'ok', response_text: '설악산은 오후 3시에는 하산하세요.' }] }));
  const g = await refresh(fresh, { ...before, problem: 'TIMEOUT' }, names, monday);
  assert.equal(g.problem, null); assert.equal(g.ranking.ranks['설악산'], 2); assert.equal(g.count.week_start, '2026-12-27'); assert.equal(g.count.total.descend, 5);
  assert.equal(noticeText(g, '2026-12-28'), '');
});
test('새 주가 아직이면 값은 두고 확인한 날만 바뀜', async () => {
  const g = await refresh(clientOf(() => reply(runs('2026-12-20'))), before, names, monday);
  assert.deepEqual({ ...g, checked_at: 0 }, { ...before, checked_at: 0 });
  assert.match(freshHtml(g, '2026-12-28'), /12월 24일에 받았습니다. 마지막 확인은 12월 28일입니다/);
});
test('자료가 오래됨: 16일까지는 조용하고 그 뒤로는 알림', () => {
  assert.equal(noticeText(before, '2027-01-05'), '');
  assert.match(noticeText(before, '2027-01-06'), /새 주의 값을 아직 받지 못했습니다/);
  assert.match(noticeText({ ...before, sample: true }, '2026-12-24'), /예시/);
});
test('다음 확인은 월요일이고 예약과 같음', () => {
  assert.equal(nextCheck('2026-12-24', '2026-12-24'), '2026-12-28');
  assert.equal(nextCheck('2026-12-24', '2026-12-28'), '2026-12-28');
  assert.equal(nextCheck('2026-12-28', '2026-12-28'), '2027-01-04');
  const yml = fs.readFileSync(new URL('../.github/workflows/weekly.yml', import.meta.url), 'utf8');
  assert.ok(yml.includes("cron: '0 1 * * 1'"), '화면에는 월요일 10시(한국 시각)라고 적혀 있음');
});
test('순위에 우리 산이 하나도 없음', () => {
  const none = { ...site, genrank: { ...before, ranking: { ...before.ranking, ranks: {} } } };
  assert.match(rankedHtml(none, s), /여기 실린 산을 찾지 못했습니다/); assert.doesNotMatch(rankedHtml(none, s), /<table|0곳/);
  assert.match(rankHtml(none, compute(none, s)), /순위에 여기 실린 산이 없음/);
});
test('아무 답도 말하지 않은 산', () => {
  const quiet = { ...site, genrank: { ...before, count: { ...before.count, answers: [] } } };
  assert.match(mountainCountHtml(quiet, compute(quiet, s)), /말한 답은 없었습니다/);
});
test('고른 조건에 맞는 더 짧은 코스가 없음', () => {
  const late = { ...s, depart: 1430 };
  assert.match(shorterHtml(site, late, compute(site, late)), /코스가 이 산에는 없습니다.*다른 산/);
  const texts = site.courses.map((c) => answerText(compute(site, { ...s, course: c.id, pace: 'slow', margin: 120 })).sub);
  assert.ok(texts.some((x) => x.includes('이날 이 빠르기로는')), '하루에 다녀올 수 없는 코스');
});
