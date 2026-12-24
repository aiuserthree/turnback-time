// 배포할 때와 같은 방법으로 화면을 만들어, 첫 HTML에 있어야 할 것이 있는지 봅니다.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { categoryUrl, questionUrl, mountainUrl, updateLogUrl } from '../lib/links.mjs';
import { fillUpdated } from '../lib/weeks.mjs';

const SITE_URL = 'https://example.com/turnback';
const root = new URL('../', import.meta.url);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'turnback-'));
after(() => fs.rmSync(tmp, { recursive: true, force: true }));
const site = JSON.parse(fs.readFileSync(new URL('data/site.json', root)));
const { genrank } = site;

function build(name, data) {
  const dir = path.join(tmp, name);
  const file = `${dir}.json`;
  fs.writeFileSync(file, JSON.stringify(data));
  execFileSync(process.execPath, ['scripts/build.mjs'], { cwd: root, env: { ...process.env, SITE_URL, SITE_DATA: pathToFileURL(file).href, OUT_DIR: `${pathToFileURL(dir).href}/` } });
  return (page) => fs.readFileSync(path.join(dir, page), 'utf8');
}
const read = build('now', site);
const pages = ['', ...site.mountains.map((m) => `${m.slug}/`), ...site.courses.map((c) => `${c.id}/`)];
const pick = (html, re) => html.match(re)?.[1];

test('주소마다 다른 제목과 설명, canonical, 절대 주소인 공유 그림', () => {
  const seen = { title: new Set(), desc: new Set() };
  for (const p of pages) {
    const html = read(`${p}index.html`);
    seen.title.add(pick(html, /<title>([^<]+)/)); seen.desc.add(pick(html, /name="description" content="([^"]+)/));
    assert.equal(pick(html, /rel="canonical" href="([^"]+)/), `${SITE_URL}/${p}`);
    const image = pick(html, /property="og:image" content="([^"]+)/);
    assert.ok(image.startsWith(`${SITE_URL}/og/`), p); assert.ok(fs.existsSync(path.join(tmp, 'now', image.slice(SITE_URL.length))), image);
    assert.doesNotMatch(html, /noindex|\/index\.html/, p);
  }
  assert.equal(seen.title.size, pages.length); assert.equal(seen.desc.size, pages.length);
});
test('첫 화면에서 모든 산과 코스로 가는 링크, sitemap.xml에도 모두', () => {
  const home = read('index.html');
  const map = [...read('sitemap.xml').matchAll(/<loc>([^<]+)/g)].map((m) => m[1]);
  assert.deepEqual(map, pages.map((p) => `${SITE_URL}/${p}`));
  for (const p of pages.slice(1)) assert.ok(home.includes(`href="./${p}"`), p);
  const list = pick(home, /id="all">[\s\S]*?<ul class="hop">([\s\S]*?)<\/ul>/);
  assert.equal(list.match(/<a /g).length, site.mountains.length, '펼치지 않아도 보이는 산 목록');
});
test('GenRank 숫자 옆에 산 순위, 질문, 산 화면 링크와 갱신 안내', () => {
  const near = (html, start, end) => { const at = html.indexOf(start); assert.ok(at >= 0, start); return html.slice(at, html.indexOf(end, at)); };
  const questions = genrank.count.questions.map((q) => questionUrl(q.slug));
  const has = (part, urls, what) => { for (const u of urls) assert.ok(part.includes(`href="${u}"`), `${what} ${u}`); };
  for (const p of pages) {
    const html = read(`${p}index.html`);
    const m = site.mountains.find((x) => p === '' ? x.slug === 'seorak' : x.slug === p.split('/')[0]);
    const mine = genrank.ranking.ranks[m.name] ? [mountainUrl(m.name)] : [];
    assert.ok(html.includes(`href="${updateLogUrl}"`), p);
    if (html.includes('class="mts"')) { has(near(html, 'AI의 답에서', '</section>'), [categoryUrl, ...questions, ...mine], p); continue; }
    has(near(html, 'id="rank"', '</small>'), [categoryUrl, ...questions, ...mine], `${p} 산 고르기`);
    has(near(html, 'class="count"', '<table'), [categoryUrl, ...questions], `${p} 여러 주 합계`);
    has(near(html, 'id="mountain-count"', '</p>'), [categoryUrl, ...questions, ...mine], `${p} 산을 말한 답`);
    has(near(html, '주의 답마다', '</table>'), questions, `${p} 답마다 표`);
  }
  has(near(read('index.html'), 'id="rt"', '</table>'), [categoryUrl, ...Object.keys(genrank.ranking.ranks).map(mountainUrl)], '순위 표');
});
test('받지 못한 주: 모든 화면의 첫 HTML 맨 위에 알림', () => {
  const failed = build('failed', { ...site, genrank: { ...genrank, checked_at: '2026-12-28T01:00:00Z', problem: 'TIMEOUT' } });
  for (const p of pages) {
    assert.match(failed(`${p}index.html`), /id="notice" role="status">12월 28일에 GenRank\.com에서 새 값을 받지 못했습니다/, p);
    if (!genrank.problem && !genrank.sample) assert.match(read(`${p}index.html`), /id="notice" role="status"( hidden><|>새 주의 값을)/, p);
  }
});
test('받지 못한 답은 표에 「답 없음」', () => {
  const [gone, ...answers] = genrank.count.answers;
  const partial = build('partial', { ...site, genrank: { ...genrank, count: { ...genrank.count, answers } } });
  const blanks = (html) => html.split('<td>답 없음</td>').length - 1;
  assert.ok(gone); assert.equal(blanks(partial('index.html')), blanks(read('index.html')) + 1);
});
test('자료 파일을 읽지 못할 때 쓰는 알림은 첫 HTML 안에 있음', () => {
  const html = read('index.html');
  assert.ok(html.indexOf('id="load"') < html.indexOf('turnbackReady') && html.indexOf('turnbackReady') < html.indexOf('src="./assets/data.js'));
  assert.ok(read('assets/app.js').includes('window.turnbackReady()'));
});
test('README의 갱신 날짜가 자료와 같음', () => {
  const readme = fs.readFileSync(new URL('README.md', root), 'utf8');
  assert.ok(readme.includes('<!-- updated -->')); assert.equal(fillUpdated(readme, genrank), readme);
});
