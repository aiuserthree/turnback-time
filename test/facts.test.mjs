// 자료가 바뀌어도 화면과 README의 문장이 거짓이 되지 않는지 봅니다. 진짜 자료를 조금씩 고쳐서 화면을 만들어 봅니다.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { groupAis, halfFact, makeFacts, thisWeek } from '../lib/facts.mjs';
import { categoryUrl, mountainUrl } from '../lib/links.mjs';
import { fillReadme } from '../lib/readme.mjs';
import { gwa, iga, period } from '../lib/words.mjs';
import { homePage, mountainPage } from '../src/pages.mjs';
import { sinceCalled } from '../src/keep.mjs';
import { answerHtml, countHtml, mineHtml, newsOf, routeHtml, sinceText } from '../src/parts.mjs';
import { countEcho, echoTimes } from '../src/timing.mjs';

const json = (p) => JSON.parse(fs.readFileSync(new URL(`../data/${p}`, import.meta.url)));
const [real, official, hand] = ['echo.json', 'courses.json', 'hand/mountains.json'].map(json);
const readme = fs.readFileSync(new URL('../README.md', import.meta.url), 'utf8');
// 고쳐 보는 시험은 2026년 12월 20일 주까지의 자료로 고정합니다. 새 주가 더해져도 시험이 흔들려 갱신이 막히지 않게 하려는 것입니다.
const until = (list) => list.filter((w) => w.week_start <= '2026-12-20');
const live = makeFacts({ echo: real, official, hand });
function facts(change = () => {}) {
  const echo = structuredClone(real);
  echo.weeks = until(echo.weeks);
  echo.reference.weeks = until(echo.reference.weeks);
  change(echo);
  return makeFacts({ echo, official, hand });
}
const plain = (html) => html.replace(/<(style|script)[\s\S]*?<\/\1>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const ctx = (data) => ({ data: { ...data, today: '2026-12-24' }, date: '2026-12-24', siteUrl: 'https://example.com', style: '', loader: '' });
// 화면 20장과 README를 만들어, 어떤 자료에서도 지켜야 할 것을 봅니다.
function render(data) {
  const home = homePage(ctx(data));
  const pages = data.mountains.map((m) => mountainPage(ctx(data), m));
  for (const html of [home, ...pages]) assert.doesNotMatch(plain(html), /NaN|undefined|null|Infinity|한 번도|모르는 산|한적한 산|사람 없는/);
  assert.ok(plain(home).includes(newsOf(data).text), '첫 화면의 소식');
  data.mountains.forEach((m, i) => {
    assert.ok(plain(home).includes(`${m.name} ${m.file ? `공단 코스 ${m.file}개` : '공단 파일에 없음'} ${m.total} 편`), `${m.name} 첫 화면의 편수`);
    if (!m.total) assert.match(plain(pages[i]), new RegExp(`${iga(m.name)} 나온 답은 없었습니다`));
  });
  return { home, text: plain(home), pages, readme: fillReadme(readme, data) };
}
const wipe = (name) => (echo) => { for (const w of echo.weeks) { delete w.said[name]; delete w.listed[name]; } };

test('지금 자료: 편수의 합과 산마다, AI마다, 질문마다, 주마다 편수가 서로 맞음', () => {
  const data = live;
  assert.equal(data.answers, data.weeks.reduce((n, w) => n + w.answers, 0));
  const add = (list) => list.reduce((a, b) => a + b, 0);
  for (const m of data.mountains) {
    assert.ok(m.total <= data.answers);
    for (const list of [Object.values(m.by), m.asked, m.weekly, countEcho(data.ais, m).byAi]) assert.equal(add(list), m.total, m.name);
    assert.ok(Math.abs(add(countEcho(data.ais, m).shares.flat()) * 10 - m.total) < 1e-6, '메아리의 크기를 더하면 편수');
  }
  assert.equal(data.mountains.length, 19); assert.equal(data.mountains.filter((m) => m.quiet).length, 4); assert.ok(data.mountains.at(-1).quiet);
  assert.ok(data.mountains.every((m, i, all) => !i || m.total <= all[i - 1].total));
  const half = halfFact(data.mountains); assert.ok(half.said * 2 <= half.allSaid && half.courses <= half.allCourses);
  render(data);
});
test('가장 많이 불린 세 산이 나온 답은 겹쳐 세지 않음', () => {
  const { top, mountains, answers } = facts(); assert.deepEqual(top.names, mountains.slice(0, 3).map((m) => m.name));
  assert.ok(top.answers >= mountains[0].total && top.answers <= Math.min(answers, mountains.slice(0, 3).reduce((n, m) => n + m.total, 0)));
  assert.equal(facts((e) => { for (const w of e.weeks) w.said = Object.fromEntries(top.names.map((name) => [name, { 'Claude Haiku 5.5': [0, 1] }])); }).top.answers, 16);
});
test('README의 숫자가 자료와 같음', () => { assert.equal(fillReadme(readme, live), readme); });
test('가장 덜 불린 산이 더 불려 다른 산이 가장 조용해짐', () => {
  const before = facts().mountains.at(-1).name;
  const data = facts((echo) => { for (const w of echo.weeks) w.said[before] = { 'Claude Haiku 5.5': [0, 1, 2] }; });
  const quiet = data.mountains.at(-1); assert.notEqual(quiet.name, before);
  const { text, readme: doc } = render(data);
  assert.doesNotMatch(text, new RegExp(`${iga(before)}\\s+가장 덜 불렸습니다`));
  assert.ok(doc.includes(`${quiet.name}은 **${quiet.total}편**`) || doc.includes(`${quiet.name}는 **${quiet.total}편**`));
});
test('코스가 가장 많은 산이 가장 덜 불린 산이 아니면 그렇게 말하지 않음', () => {
  const most = [...facts().mountains].filter((m) => m.file).sort((a, b) => b.file - a.file)[0].name;
  assert.match(render(facts(wipe(most))).text, new RegExp(`코스가 가장 많은 ${iga(most)} 가장 덜 불렸습니다`));
  const loud = facts((echo) => { for (const w of echo.weeks) w.said[most] = { 'Claude Haiku 5.5': [0, 1, 2, 3, 4] }; });
  assert.doesNotMatch(render(loud).text, new RegExp(`가장 많은 ${iga(most)} 가장`));
});
test('0편인 산: 메아리 없이 대답이 없다고 말함', () => {
  const name = facts().mountains.at(-1).name;
  const data = facts(wipe(name)); const m = data.mountains.find((x) => x.name === name);
  assert.ok(m.quiet); assert.equal(m.total, 0);
  const times = echoTimes(countEcho(data.ais, m)); assert.deepEqual(times.notes, []); assert.ok(times.end > times.windEnd);
  assert.equal(answerHtml(data, m).name, '대답이 없습니다'); assert.match(plain(answerHtml(data, m).line), new RegExp(`답 ${data.answers}편에 ${iga(name)} 없었습니다`)); render(data);
});
test('1편이면 어느 주의 어느 AI인지 적고, 많이 불린 산은 자주 울림', () => {
  const data = facts((echo) => { wipe('치악산')(echo); echo.weeks[0].said['치악산'] = { 'GPT-6 Luna': [2] }; });
  const m = data.mountains.find((x) => x.name === '치악산');
  assert.match(plain(answerHtml(data, m).line), /가운데 1편\. .*주의 GPT-6 Luna입니다/); assert.ok(m.hushed);
  const [loud] = data.mountains; const times = echoTimes(countEcho(data.ais, loud)); assert.ok(!loud.hushed && times.notes.length >= 10 && times.end < 12);
});
test('처음 보는 AI는 다섯째 능선에, 이름은 화면에 그대로', () => {
  const names = ['Claude Haiku 5.5', 'Gemini 3.6 Flash', 'GPT-6 Luna', 'Naver AI Tab', 'Microsoft Copilot', 'Google AI Mode'];
  assert.deepEqual(groupAis(names).map((x) => x.short), ['Claude', 'Gemini', 'GPT', '네이버 AI', 'Copilot', '구글 검색 AI']);
  const more = groupAis([...names, 'Perplexity Sonar']); assert.deepEqual(more[4], { short: '그 밖의 AI', names: ['Microsoft Copilot', 'Perplexity Sonar'] });
  const data = facts((echo) => { echo.weeks[0].models.push({ id: 'x', name: 'Perplexity Sonar', answers: 5 }); echo.weeks[0].answers += 5; });
  assert.ok(render(data).text.includes('Perplexity Sonar'));
});
test('국립공원 질문이 자료에 없으면 그 말을 하지 않음', () => {
  for (const change of [(e) => { e.reference = null; }, (e) => { e.reference.weeks = []; }]) {
    const data = facts(change); assert.doesNotMatch(countHtml(data, data.mountains.at(-1)), /다르게 물으면/); assert.doesNotMatch(render(data).readme, /다르게 물으면 답도/);
  }
});

const ai = (name, answers) => ({ name, answers });
const week = (n, models, said) => ({ week_start: new Date(Date.parse('2026-11-01') + n * 6048e5).toISOString().slice(0, 10), models, answers: models.reduce((a, m) => a + m.answers, 0), said });
test('이번 주: 다시 불린 산, 대답 없는 산, 더 조용해진 산', () => {
  const list = Array.from({ length: 8 }, (_, n) => week(n, [ai('A', 5)], { ㄱ: { A: n < 4 ? [0, 1, 2] : [0] }, ...(n === 7 || n === 2 ? { ㄴ: { A: [1] } } : {}), ...(n === 5 ? { ㄷ: { A: [1] } } : {}) }));
  const got = thisWeek(list, ['ㄱ', 'ㄴ', 'ㄷ', 'ㄹ']);
  assert.deepEqual(got.back, [{ name: 'ㄴ', n: 1, last: list[2].week_start }]);
  assert.deepEqual(got.silent, [{ name: 'ㄷ', last: list[5].week_start }, { name: 'ㄹ', last: null }]);
  assert.deepEqual(got.quieter.map((x) => [x.name, x.early.n, x.late.n]), [['ㄱ', 12, 4]]);
});
test('이번 주: 재는 AI가 바뀌면 새 AI만 부른 산은 새로 불린 산이 아니고, 겹치는 AI가 없으면 견줄 수 없음', () => {
  const added = thisWeek([week(0, [ai('A', 5)], {}), week(1, [ai('A', 5), ai('B', 5)], { ㄱ: { B: [0] }, ㄴ: { A: [0] } })], ['ㄱ', 'ㄴ']);
  assert.deepEqual(added.back.map((x) => x.name), ['ㄴ']); assert.equal(added.quieter, null, '8주가 안 되면 견주지 않음');
  const other = thisWeek([week(0, [ai('A', 5)], {}), week(1, [ai('B', 5)], { ㄱ: { B: [0] } })], ['ㄱ']); assert.equal(other.back, null);
  assert.equal(thisWeek([week(0, [ai('A', 5)], {})], ['ㄱ']).back, null, '첫 주');
});
test('한 주만 있거나, AI가 모두 바뀌거나, 모든 산이 불린 주의 화면', () => {
  assert.match(render(facts((e) => { e.weeks = e.weeks.slice(0, 1); })).text, /견줄 수 없습니다/);
  assert.match(render(facts((e) => { for (const m of e.weeks[0].models) { const was = m.name; m.name = `새 ${was}`; for (const by of Object.values(e.weeks[0].said)) if (by[was]) { by[m.name] = by[was]; delete by[was]; } } })).text, /견줄 수 없습니다/);
  const all = facts((e) => { for (const w of e.weeks.slice(0, 2)) for (const m of hand.mountains) w.said[m.name] = { 'Claude Haiku 5.5': [0] }; });
  assert.match(render(all).text, /19곳이 모두 대답했습니다/);
});
test('센 주가 없으면 까닭을 말하고 멈춤', () => { assert.throws(() => facts((e) => { e.weeks = []; }), /센 답이 없습니다/); });
test('GenRank 산 화면은 최근 이름 목록에 있거나 열어서 확인한 산만, 나머지는 산 순위로', () => {
  const data = facts(); for (const m of [...data.mountains, ...live.mountains]) assert.ok([mountainUrl(m.name), categoryUrl].includes(m.page)); assert.equal(data.mountains[0].page, mountainUrl(data.mountains[0].name));
  assert.equal(facts((e) => { for (const w of e.weeks) delete w.listed['지리산']; }).mountains.find((m) => m.name === '지리산').page, categoryUrl);
  const page = (d, name) => d.mountains.find((m) => m.name === name).page;
  for (const d of [data, live, facts(wipe('월악산'))]) { assert.equal(page(d, '월악산'), 'https://www.genrank.com/ko-kr/e/' + encodeURIComponent('월악산')); assert.equal(page(d, '변산반도'), categoryUrl); }
});
test('기간과 조사', () => {
  assert.equal(period(['2026-11-01', '2026-11-08']), '11월 1일 주부터 2주'); assert.equal(period(['2026-11-01', '2026-11-15']), '11월 1일 주와 11월 15일 주 사이의 2주'); assert.equal(period(['2026-11-01']), '11월 1일 주');
  assert.equal(gwa(['팔공산', '변산반도', '가야산']), '팔공산과 변산반도와 가야산'); assert.equal(iga('변산반도'), '변산반도가');
});

// 맞바꾸기: 두 산의 편수와 메아리의 크기가 자료와 같고, 같을 때만 같다고 말함
const echoSum = (html) => [...html.matchAll(/class="e[^"]*" font-size="([\d.]+)"/g)].map((x) => Number(x[1]));
function swap(data, usual, quiet) {
  const r = routeHtml(data, { usual, quiet, date: '2026-12-26' });
  const [old, now] = [data.mountains.find((m) => m.name === r.usual.mountain), r.v.mountain];
  const [a, b] = [r.usual, r.v.course];
  for (const [html, m] of [[r.was, old], [r.is, now]]) {
    assert.ok(plain(html).includes(`${m.total} 편 ${iga(m.name)} 나온 AI 답`));
    assert.equal(echoSum(html).length, Math.ceil(m.total / 10), `${m.name} 이름의 수`);
    if (m.total >= 10) assert.equal(Math.max(...echoSum(html)), 40, '두 쪽의 자가 같음');
  }
  const same = a.loop === b.loop && a.km === b.km && a.minutes === b.minutes;
  const text = plain(`${r.hinge} ${r.found} ${r.message}`);
  if (same) assert.match(text, /거리도 걷는 시간도 똑같습니다.*똑같이.*거리도 걷는 시간도 똑같이/);
  if (/똑같/.test(text)) { const k = (c) => (a.loop === b.loop || c.loop ? 1 : 2); assert.ok(Math.abs(a.km * k(a) - b.km * k(b)) < 0.05 && a.minutes * k(a) === b.minutes * k(b), `${a.id} ${b.id} 같지 않은데 같다고 함`); }
  if (a.level && b.level && a.level !== b.level) for (const part of [r.hinge, r.found]) assert.ok(part.includes(`「${a.level}」과 「${b.level}」으로 다릅니다`), '다른 난이도');
  assert.ok(r.message.includes(`${old.name} ${old.total}편, ${now.name} ${now.total}편`)); assert.doesNotMatch(text, /NaN|undefined|null/);
  return same;
}
test('맞바꾸기: 늘 가던 길 모두와 덜 불린 산 네 곳의 짝마다 문장이 사실과 같음', () => {
  for (const data of [live, facts(wipe('월악산'))]) {
    let same = 0; let all = 0;
    for (const m of data.mountains.filter((x) => !x.quiet)) for (const c of data.courses.filter((x) => x.mountain === m.name)) for (const q of data.mountains.filter((x) => x.quiet)) { same += swap(data, c.id, q.name); all += 1; }
    assert.ok(all > 200 && same < all, `${same}/${all}`);
  }
  assert.ok(swap(facts(), 'bukhan/baegundae', '월악산'));
});
test('첫 화면의 소식: 다시 불린 산, 없으면 대답 없는 산, 그것도 없으면 모두 대답함', () => {
  const back = facts(); assert.match(newsOf(back).text, /^12월 20일 주, 팔공산이 다시 대답했습니다$/); assert.match(newsOf(back).more, /12월 20일 주의 답이 2편/);
  const quiet = facts((e) => { e.weeks[0].said = structuredClone(e.weeks[1].said); delete e.weeks[0].said['월악산']; }); assert.equal(quiet.week.back.length, 0);
  assert.match(newsOf(quiet).text, /대답이 없습니다$/); assert.ok(quiet.week.silent.some((x) => x.name === newsOf(quiet).name));
  const all = facts((e) => { for (const w of e.weeks.slice(0, 2)) for (const m of hand.mountains) w.said[m.name] = { 'Claude Haiku 5.5': [0] }; });
  assert.deepEqual([newsOf(all).name, newsOf(all).text], ['', '12월 20일 주, 19곳이 모두 대답했습니다']);
  for (const data of [back, quiet, all]) render(data);
});
test('지난번 부른 뒤: 새로 잰 주의 답만 세고, 새 주가 없으면 말하지 않음', () => {
  const data = facts(); const said = (called) => sinceCalled(data, called);
  assert.deepEqual(said({}), []); assert.deepEqual(said({ 'no-such': '2026-12-13', worak: '<b>' }), [], '이상한 값은 버림');
  const [none] = said({ worak: '2026-12-20' }); assert.equal(none.answers, 0); assert.match(plain(mineHtml([none])), /새 답 없음/);
  const m = data.mountains.find((x) => x.name === '팔공산');
  const [x] = said({ palgong: '2026-12-13' }); assert.deepEqual([x.answers, x.n, x.whole], [data.weeks.at(-1).answers, m.weekly.at(-1), false]);
  assert.equal(sinceText(x), '지난번 부른 뒤 새 답 30편 가운데 2편이 팔공산을 불렀습니다');
  assert.match(sinceText(said({ worak: '2026-12-13' })[0]), /새 답 30편에 월악산이 없었습니다/);
  const [old] = said({ worak: '2026-01-04' }); assert.ok(old.whole); assert.equal(old.answers, data.answers); assert.match(sinceText(old), /최근 답 289편 가운데 1편/);
  assert.deepEqual(said({ seorak: '2026-12-13', worak: '2026-12-13' }).map((y) => y.name), ['월악산', '설악산'], '마지막에 부른 산부터');
});
test('두 번째부터는 더 짧게, 메아리의 수는 그대로', () => {
  for (const m of [live.mountains[0], live.mountains.at(-1)]) {
    const count = countEcho(live.ais, m); const [first, again] = [echoTimes(count), echoTimes(count, true)];
    assert.ok(again.end < first.end * 0.8, `${m.name} ${first.end} ${again.end}`); assert.equal(first.notes.length, again.notes.length);
    if (m.hushed && m.total) for (const t of [first, again]) assert.ok(t.notes[0].t > t.windEnd, '바람이 멎은 다음에 대답');
  }
});
