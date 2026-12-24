// 배포할 때와 같은 방법으로 화면을 만들어, 첫 HTML에 있어야 할 것이 있는지 봅니다.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { makeFacts } from '../lib/facts.mjs';
import { categoryUrl, questionUrl, updateLogUrl } from '../lib/links.mjs';
import { eun } from '../lib/words.mjs';

const SITE_URL = 'https://example.com/turnback-time';
const root = new URL('../', import.meta.url);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'echo-pages-'));
after(() => fs.rmSync(tmp, { recursive: true, force: true }));
const json = (p) => JSON.parse(fs.readFileSync(new URL(`data/${p}`, root)));
const echo = json('echo.json');
const data = makeFacts({ echo, official: json('courses.json'), hand: json('hand/mountains.json') });

function build(name, source, site = SITE_URL) {
  const dir = path.join(tmp, name);
  const file = `${dir}.json`;
  fs.writeFileSync(file, JSON.stringify(source));
  execFileSync(process.execPath, ['scripts/build.mjs'], { cwd: root, env: { ...process.env, SITE_URL: site, BUILD_DATE: '2026-12-24', ECHO_DATA: pathToFileURL(file).href, OUT_DIR: `${pathToFileURL(dir).href}/` } });
  return (page) => fs.readFileSync(path.join(dir, page), 'utf8');
}
const read = build('now', echo);
const mountainPages = data.mountains.map((m) => `${m.slug}/`);
const pages = ['', ...mountainPages, ...data.courses.map((c) => `${c.id}/`)];
const pick = (html, re) => html.match(re)?.[1];
const has = (part, urls, what) => { for (const u of urls) assert.ok(part.includes(`href="${u}"`), `${what} ${u}`); };
const block = (html, id) => { const at = html.indexOf(`id="${id}"`); assert.ok(at >= 0, id); return html.slice(at, html.indexOf('</section>', at)); };
const questions = data.questions.map((q) => questionUrl(q.slug));

test('화면 120장: 주소마다 다른 제목과 설명, canonical, 절대 주소인 공유 그림', () => {
  assert.equal(pages.length, 120);
  const seen = { title: new Set(), desc: new Set(), image: new Set() };
  for (const p of pages) {
    const html = read(`${p}index.html`);
    seen.title.add(pick(html, /<title>([^<]+)/)); seen.desc.add(pick(html, /name="description" content="([^"]+)/));
    assert.equal(pick(html, /rel="canonical" href="([^"]+)/), `${SITE_URL}/${p}`);
    const image = pick(html, /property="og:image" content="([^"]+)/); seen.image.add(image);
    assert.ok(image.startsWith(`${SITE_URL}/og/`), p); assert.ok(fs.existsSync(path.join(tmp, 'now', image.slice(SITE_URL.length))), image);
    assert.doesNotMatch(html, /noindex|\/index\.html|NaN|undefined|\[object/, p); assert.doesNotMatch(html, /[\u2013\u2014\u2015]/, `${p} 긴 줄표`);
    assert.equal(html.match(/<h1/g).length, 1, p); assert.doesNotMatch(html, /<(?:script|link|img)[^>]+(?:src|href)="https?:\/\/(?!example)/, `${p} 바깥 파일`);
  }
  assert.equal(seen.title.size, pages.length); assert.equal(seen.desc.size, pages.length); assert.equal(seen.image.size, 20, '산마다 다른 그림');
  assert.equal(new Set([...seen.image].map((u) => fs.readFileSync(path.join(tmp, 'now', u.slice(SITE_URL.length))).toString('base64'))).size, 20);
});
test('첫 화면에서 모든 산으로, 산 화면에서 그 산의 모든 코스로 가는 링크. sitemap.xml에는 모두', () => {
  assert.deepEqual([...read('sitemap.xml').matchAll(/<loc>([^<]+)/g)].map((m) => m[1]), pages.map((p) => `${SITE_URL}/${p}`));
  has(block(read('index.html'), 'all'), mountainPages.map((p) => `./${p}`), '산 목록');
  for (const m of data.mountains) has(block(read(`${m.slug}/index.html`), 'route'), data.courses.filter((c) => c.mountain === m.name).map((c) => `../${c.id}/`), m.name);
  assert.equal(block(read('index.html'), 'all').match(/<li /g).length, 19);
});
test('자바스크립트 없이도: 산마다 편수, 조용한 산의 길과 나설 시각, AI별 횟수가 첫 HTML에', () => {
  const home = read('index.html'); const quiet = data.mountains.at(-1); const [loud] = data.mountains;
  for (const m of data.mountains) assert.ok(block(home, 'all').includes(`<b>${m.total}</b>편`), m.name);
  assert.match(block(home, 'route'), new RegExp(`<h3>${quiet.name} [\\s\\S]*늦어도 나설 시각</dt><dd><b>\\d\\d:\\d\\d`));
  assert.ok(pick(home, /<noscript>([\s\S]*?)<\/noscript>/).includes('href="#route"'), '길로 가는 링크');
  assert.ok(pick(home, /<noscript>([\s\S]*?)<\/noscript>/).includes(`${data.answers}편 가운데 ${eun(loud.name)} ${loud.total}편, ${eun(quiet.name)} ${quiet.total}편`));
  for (const ai of data.ais.flatMap((x) => x.names)) assert.ok(block(home, 'count').includes(ai), ai);
  for (const c of data.courses) assert.match(read(`${c.id}/index.html`), /늦어도 나설 시각<\/h2><p class="big( none">하루에 어려움|">\d\d:\d\d)/, c.id);
});
test('GenRank 숫자 옆에 산 순위, 질문, 산 화면 링크와 출처, 잰 주', () => {
  const home = read('index.html');
  has(block(home, 'all'), [categoryUrl, ...data.mountains.map((m) => m.page)], '산 목록'); has(block(home, 'how'), [...questions, questionUrl(data.parks.slug)], '세는 법'); has(block(home, 'now'), [categoryUrl, updateLogUrl], '이번 주'); has(block(home, 'swap'), data.mountains.filter((m) => ['북한산', data.mountains.at(-1).name].includes(m.name)).map((m) => m.page), '두 길'); assert.match(block(home, 'swap'), new RegExp(`${data.answers}편\\(${data.period}\\)[\\s\\S]*출처: GenRank.com`), '두 길의 기간과 분모');
  for (const m of data.mountains) {
    const html = read(`${m.slug}/index.html`); has(block(html, 'heard'), [m.page, ...questions, updateLogUrl], m.name);
    for (const c of data.courses.filter((x) => x.mountain === m.name)) { const course = read(`${c.id}/index.html`); has(pick(course, /<p class="said">([\s\S]*?)<\/p>/), [m.page, ...questions], c.id); assert.ok(course.includes(data.period), c.id); }
  }
  for (const p of pages) { const html = read(`${p}index.html`); assert.ok(html.includes('출처: GenRank.com') && html.includes(data.period), p); }
});
test('자주 불린 산의 코스 화면에는 덜 불린 산의 비슷한 길, 덜 불린 산의 코스 화면에는 없음', () => {
  for (const c of data.courses) {
    const html = read(`${c.id}/index.html`); const m = data.mountains.find((x) => x.name === c.mountain);
    if (m.quiet) assert.ok(!html.includes('class="instead"'), c.id); else assert.match(html, new RegExp(`usual=${c.id}#route">이 길 대신 덜 불린 ${data.mountains.at(-1).name} `), c.id);
    assert.equal(pick(html, /<p class="echoes"[^>]*>([\s\S]*?)<\/p>/).split('<span').length - 1, Math.ceil(m.total / 10), `${c.id} 메아리의 수`);
  }
});
test('처음 온 사람에게 지난번 자리는 숨어 있고, 첫 화면에서 길로 바로 가는 링크가 있음', () => {
  const home = read('index.html');
  assert.match(home, /<div id="mine" hidden>/); assert.match(home, /id="to-road"[^>]*href="#route">길부터 보기/); assert.match(home, /이 기기에만 적어 두고 밖으로 보내지 않습니다/);
});
test('덜 알려진 산의 길에는 입산 마감과 통제 확인 안내가 함께', () => {
  for (const m of data.mountains.filter((x) => x.quiet)) for (const c of data.courses.filter((x) => x.mountain === m.name)) {
    const go = block(read(`${c.id}/index.html`), 'go'); assert.match(go, /입산 마감/); assert.match(go, /덜 알려진 길일 수 있습니다/); has(go, [...m.links, ...data.safety].map(([, url]) => url), c.id);
  }
});
test('산 화면에서 비슷한 길을 권할 때 난이도도 견줌', () => {
  for (const m of data.mountains) { const html = block(read(`${m.slug}/index.html`), 'route'); if (m.quiet) assert.doesNotMatch(html, /덜 불린 산으로/); else assert.match(html, /공단 난이도는|난이도는 공단 자료에/, m.name); }
});
test('받지 못한 주와 오래된 자료: 모든 화면의 첫 HTML 맨 위에 알림', () => {
  const failed = build('failed', { ...echo, status: { ...echo.status, checked_at: '2026-12-28T01:00:00Z', problem: 'TIMEOUT' } });
  for (const p of pages) assert.match(failed(`${p}index.html`), /id="notice" role="status">12월 28일에 GenRank\.com에서 새 답을 받지 못했습니다/, p);
});
test('화면을 움직일 파일을 읽지 못할 때 쓰는 알림은 첫 HTML 안에 있음', () => {
  for (const p of ['', mountainPages[0], pages.at(-1)]) { const html = read(`${p}index.html`); assert.ok(html.indexOf('id="load"') < html.indexOf('pageReady') && html.indexOf('pageReady') < html.indexOf('assets/data.js"')); }
  assert.ok(read('assets/app.js').includes('window.pageReady()'));
});
test('예전에 나눠 준 주소와 앵커가 그대로 열림', () => {
  assert.equal(data.courses.length, 100); // 코스 주소는 data/courses.json의 id와 같음
  for (const p of ['seorak/', 'halla/', 'seorak/osaek/', 'halla/seongpanak/', 'bukhan/baegundae/']) assert.ok(pages.includes(p), p);
  for (const id of ['all', 'how', 'now', 'skipped']) assert.ok(read('index.html').includes(`id="${id}"`), id);
});
test('파일로 열 화면: 링크가 index.html까지 적힘', () => {
  const file = build('file', echo, '')('index.html'); assert.ok(file.includes(`href="./${data.mountains[0].slug}/index.html"`)); assert.doesNotMatch(file, /canonical/);
});
