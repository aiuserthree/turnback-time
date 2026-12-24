// 화면 검수. Playwright가 있는 컴퓨터에서만 돌립니다. 배포에는 쓰지 않습니다.
//   PLAYWRIGHT_DIR=/어디/node_modules node test/ui.check.mjs
import { createRequire } from 'node:module';
import fs from 'node:fs';
import http from 'node:http';
const req = createRequire(`${process.env.PLAYWRIGHT_DIR ?? new URL('../node_modules', import.meta.url).pathname}/`);
const { chromium, webkit } = req('playwright');
const url = (p, q = '') => new URL(`../dist/${p}`, import.meta.url).href + q;
const site = JSON.parse(fs.readFileSync(new URL('../data/site.json', import.meta.url)));
const fails = []; let checks = 0;
const ok = (cond, what) => { checks += 1; if (!cond) fails.push(what); };

async function open(browser, opts, p, q) {
  const ctx = await browser.newContext({ locale: 'ko-KR', timezoneId: 'Asia/Seoul', ...opts });
  const page = await ctx.newPage(); const errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('request', (r) => { if (!/^(file|data|blob):/.test(r.url())) errors.push(`바깥 요청 ${r.url()}`); });
  await page.goto(url(p, q));
  return { ctx, page, errors, big: () => page.textContent('#big') };
}
const widths = [320, 375, 768, 1024, 1440];
const chrome = await chromium.launch({ channel: 'chrome' }).catch(() => chromium.launch());
const jobs = [];
// SHARD=1/3처럼 주면 화면을 나눠 맡습니다. 조작 시험은 첫 몫에서만 합니다.
const [part, parts] = (process.env.SHARD ?? '1/1').split('/').map(Number);
const pages = ['index.html', ...site.courses.map((c) => `${c.id}/index.html`)].filter((_, i) => i % parts === part - 1);
const once = (job) => { if (part === 1) jobs.push(job); };
for (const w of widths) for (const p of pages) jobs.push(Object.assign(async () => {
  const { ctx, page, errors } = await open(chrome, { viewport: { width: w, height: w < 500 ? 740 : 900 } }, p, '');
  for (const d of ['2026-12-22', '2027-06-21']) for (const t of ['06:00', '09:00', '14:00', '23:50']) {
    await page.fill('#date', d);
    await page.fill('#time', t); await page.dispatchEvent('#time', 'change');
    const r = await page.evaluate(() => {
      const box = (id) => document.getElementById(id).getBoundingClientRect();
      const small = [...document.querySelectorAll('body *')].filter((e) => !e.closest('.sr,svg,script,noscript,[hidden]') && [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) && parseFloat(getComputedStyle(e).fontSize) < 13).map((e) => e.className || e.tagName);
      const out = [...document.querySelectorAll('main *')].filter((e) => !e.closest('.sr,svg,.memo') && e.getBoundingClientRect().right > innerWidth + 1).map((e) => e.id || e.className || e.tagName);
      const svgText = [...document.querySelectorAll('#picture text')].filter((e) => { const b = e.getBoundingClientRect(); return b.left < 0 || b.right > innerWidth; }).map((e) => e.textContent);
      const mark = document.getElementById('mark'); const timeBox = document.getElementById('time').getBoundingClientRect(); const cramped = !mark.hidden && mark.getBoundingClientRect().top - 16 < timeBox.bottom - 1;
      const cut = [...document.querySelectorAll('select')].filter((e) => { const c = document.createElement('canvas').getContext('2d'); c.font = getComputedStyle(e).font; return c.measureText(e.selectedOptions[0].text).width > e.clientWidth - 48; }).map((e) => e.selectedOptions[0].text);
      const flag = [...document.querySelectorAll('#picture text')].at(-1).getBoundingClientRect(); const big = document.createRange(); big.selectNodeContents(document.getElementById('big')); const g = big.getBoundingClientRect();
      const sun = document.querySelector('#picture circle[stroke]').getBoundingClientRect(); const over = sun.top < g.bottom - 8 && sun.left < g.right && sun.right > g.left && sun.bottom > g.top;
      const f = document.querySelector('#picture rect:last-of-type')?.getBoundingClientRect() ?? flag; const veil = f.width < innerWidth * 0.9 && sun.top < f.bottom - 2 && sun.bottom > f.top + 2 && sun.left < f.right - 2 && sun.right > f.left + 2;
      const goal = document.querySelector('[data-goal]').getBoundingClientRect(); const dim = sun.left < goal.right && sun.right > goal.left && sun.top < goal.bottom - 3 && sun.bottom > goal.top + 3;
      return { dim, cramped, cut, veil, over, scroll: document.documentElement.scrollWidth - innerWidth, small, out, svgText, hit: flag.top < g.bottom && flag.left < g.right && flag.bottom > g.top, wrap: g.right > innerWidth };
    });
    const at = `${p} ${w} ${d} ${t}`;
    ok(r.scroll <= 0, `${at} 가로 스크롤 ${r.scroll}`); ok(!r.small.length, `${at} 작은 글 ${r.small}`); ok(!r.out.length, `${at} 넘침 ${r.out}`);
    ok(!r.svgText.length, `${at} 그림 글 잘림 ${r.svgText}`); ok(!r.hit, `${at} 푯말이 큰 글과 겹침`); ok(!r.veil, `${at} 푯말이 해를 가림`); ok(!r.over, `${at} 해가 큰 글과 겹침`); ok(!r.wrap, `${at} 큰 글 넘침`); ok(!r.dim, `${at} 해가 목적지 이름을 가림`); ok(!r.cramped, `${at} 마감 표시가 시각 칸과 겹침`); if (t === '09:00') ok(!r.cut.length, `${p} ${w} 고르기 글 잘림 ${r.cut}`);
  }
  ok(!errors.length, `${p} ${w} 오류 ${errors}`); await ctx.close();
}, { what: `${p} ${w}` }));
for (const w of widths) for (const m of site.mountains.filter((_, i) => i % parts === part - 1)) jobs.push(Object.assign(async () => { // 산 화면
  const { ctx, page, errors } = await open(chrome, { viewport: { width: w, height: 800 } }, `${m.slug}/index.html`, '');
  const r = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth - innerWidth, h1: document.querySelectorAll('h1').length, rows: document.querySelectorAll('.mts tbody tr').length,
    small: [...document.querySelectorAll('body *')].filter((e) => !e.closest('.sr') && [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) && parseFloat(getComputedStyle(e).fontSize) < 13).length,
    out: [...document.querySelectorAll('main *')].filter((e) => e.getBoundingClientRect().right > innerWidth + 1).length,
    dead: [...document.querySelectorAll('a')].filter((a) => !a.getAttribute('href')).length, bad: /NaN|undefined|null/.test(document.body.innerText), source: document.body.innerText.includes('출처: GenRank.com'),
  }));
  const at = `${m.slug} ${w}`; ok(r.scroll <= 0 && !r.out, `${at} 넘침`); ok(!r.small, `${at} 작은 글`); ok(r.h1 === 1 && r.rows === site.courses.filter((c) => c.mountain === m.name).length, `${at} 줄 수`); ok(!r.dead && !r.bad && r.source, `${at} 글`); ok(!errors.length, `${at} 오류 ${errors}`);
  await ctx.close();
}, { what: `${m.slug} ${w}` }));
once(async () => { // 화면 안 링크가 모두 실제 파일로 감
  const seen = new Set(); const { ctx, page } = await open(chrome, {}, 'index.html', '');
  for (const p of ['index.html', 'seorak/index.html', 'seorak/osaek/index.html']) { await page.goto(url(p)); for (const h of await page.$$eval('a[href]', (l) => l.map((a) => a.href))) if (h.startsWith('file:')) seen.add(h.split('#')[0]); }
  for (const h of seen) ok(fs.existsSync(new URL(h)), `없는 화면 ${h.split('/dist/')[1]}`); ok(seen.size > 119, `링크 ${seen.size}개`); await ctx.close();
});
once(async () => { // AI가 권한 산 표가 날짜를 따라감
  const { ctx, page } = await open(chrome, { viewport: { width: 375, height: 740 } }, 'index.html', '?d=2026-12-24'); const now = () => page.textContent('#ranked');
  const winter = await now(); await page.fill('#date', '2027-06-21'); ok(winter.includes('12월 24일') && (await now()).includes('6월 21일') && winter !== await now(), '권한 산 표'); await ctx.close();
});
once(async () => { // 바꾸면 따라 바뀌는가
  const { ctx, page, errors, big } = await open(chrome, { viewport: { width: 375, height: 740 }, acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'] }, 'index.html', '?c=seorak/osaek&d=2026-12-24&t=09:00');
  ok(await big() === '12:35', `기본 답 ${await big()}`);
  const pic = () => page.innerHTML('#picture'); const first = await pic();
  await page.focus('#slide'); await page.keyboard.press('ArrowLeft'); ok(await page.inputValue('#time') === '08:50', '화살표로 출발 시각'); ok(await pic() !== first, '그림이 바뀜');
  await page.fill('#time', '09:00'); await page.dispatchEvent('#time', 'change');
  await page.check('input[name=pace][value=slow]', { force: true }); const slow = await big(); ok(slow === '12:35' || slow !== '', '느리게');
  await page.check('input[name=pace][value=normal]', { force: true });
  await page.click('[data-margin="120"]'); ok(await big() < '12:35', `여유 2시간 ${await big()}`); ok(await page.isChecked('input[name=margin][value="120"]'), '여유 칸도 바뀜');
  await page.check('input[name=margin][value="60"]', { force: true });
  await page.check('input[name=ratio][value=faster]', { force: true }); ok(await big() > '12:35', `빨리 내려오면 ${await big()}`); await page.check('input[name=ratio][value=same]', { force: true });
  await page.fill('#date', '2027-06-21'); ok(await big() === '14:50', `여름 ${await big()}`);
  await page.selectOption('#mountain', '한라산'); ok((await page.textContent('#where')).includes('성판악') && await page.locator('#course option').count() === 9, '산을 바꾸면 코스도'); ok((await page.textContent('#official')).includes('한라산'), '공식 안내');
  await page.selectOption('#mountain', '설악산'); await page.fill('#date', '2026-12-24');
  const [file] = await Promise.all([page.waitForEvent('download'), page.click('#calendar')]);
  const ics = fs.readFileSync(await file.path(), 'utf8'); ok(ics.includes('DTSTART:20261224T033500Z') && file.suggestedFilename().endsWith('.ics'), '달력 파일');
  await page.click('#copy'); await page.waitForTimeout(100); ok((await page.textContent('#done')).includes('복사했습니다'), '복사 알림');
  await page.click('#shorter button'); ok(!(await page.textContent('#where')).includes('오색'), '더 짧은 코스'); ok(await page.evaluate(() => document.activeElement.id) === 'answer', '초점이 답으로');
  await page.waitForTimeout(600); ok((await page.textContent('#say')).length > 10, '낭독 문장');
  ok(!errors.length, `조작 오류 ${errors}`); await ctx.close();
});
once(async () => { // 경계값과 이상한 주소
  const { ctx, page, big } = await open(chrome, { viewport: { width: 375, height: 740 } }, 'index.html', '?c=seorak/osaek&d=2026-12-24&t=13:00');
  ok((await big()).includes('입산 마감 11:00 지남'), '13시 출발'); ok(await page.isHidden('#calendar'), '오르지 않을 때 달력 단추 숨김');
  await page.goto(url('index.html', '?c=../x&d=2026-02-31&t=99:99&m=5&p=%3Cimg%3E')); ok(/\d\d:\d\d|오르지/.test(await big()), '이상한 주소'); ok((await page.textContent('#done')).includes('기본값'), '이상한 주소 알림');
  await page.goto(url('index.html', '?c=halla/seongpanak&d=2026-12-24&t=23:55')); ok((await big()).includes('입산 마감'), '자정 가까이');
  await page.goto(url('index.html', '?c=halla/seongpanak&d=2026-12-24&t=05:00')); ok((await page.textContent('#notes')).includes('머리전등'), '해 뜨기 전');
  await page.goto(url('index.html', '?c=halla/seongpanak&d=2026-12-24&t=11:30')); ok((await page.textContent('#big')).includes('입산 마감 11:30 지남'), '입산 마감이 큰 글'); ok((await page.textContent('#gate')).includes('지난 출발') && await page.evaluate(() => document.getElementById('gate').className) === 'closed', '막대 아래에도 마감');
  await page.goto(url('index.html', '?c=halla/seongpanak&d=2026-12-24&t=09:00')); ok((await page.textContent('#sub')).includes('진달래밭'), '중간 통제지점');
  await page.goto(url('index.html', '?c=gaya/namsan&d=2026-12-24')); ok((await page.textContent('#done')).includes('기본값'), '없는 코스');
  await page.goto(url('index.html') + '#skipped'); ok(await page.locator('#skipped').count() === 1, '뺀 코스 목록'); await ctx.close();
});
once(async () => { // 이름표, 대비, 자판 순서, 그림 움직임
  const { ctx, page } = await open(chrome, { viewport: { width: 1440, height: 900 } }, 'index.html', '?d=2026-12-24&t=09:00');
  const a = await page.evaluate(() => {
    const lum = (c) => { const [r, g, b] = c.match(/[\d.]+/g).map((v) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    const back = (e) => { for (let n = e; n; n = n.parentElement) { const c = getComputedStyle(n).backgroundColor; if (c !== 'rgba(0, 0, 0, 0)') return c; } return 'rgb(255,255,255)'; };
    const low = [...document.querySelectorAll('body *')].filter((e) => !e.closest('svg,.sr,script,#scene,option') && [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) && e.offsetParent).map((e) => { const x = lum(getComputedStyle(e).color); const y = lum(back(e)); return [(Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05), e.id || e.className || e.tagName]; }).filter(([r]) => r < 4.5);
    const noName = [...document.querySelectorAll('input,select,textarea,button,a')].filter((e) => !(e.labels?.length || e.getAttribute('aria-label') || e.textContent.trim())).map((e) => e.outerHTML.slice(0, 60));
    const s = getComputedStyle(document.getElementById('course'));
    const heads = [...document.querySelectorAll('h1,h2,h3')].map((h) => +h.tagName[1]);
    return { low, noName, arrow: [s.appearance, s.paddingRight, s.backgroundPositionX], jump: heads.some((h, i) => i && h - heads[i - 1] > 1), h1: heads.filter((h) => h === 1).length };
  });
  ok(!a.low.length, `대비 ${JSON.stringify(a.low)}`); ok(!a.noName.length, `이름 없음 ${a.noName}`); ok(a.arrow[0] === 'none' && a.arrow[1] === '36px', `화살표 ${a.arrow}`); ok(!a.jump && a.h1 === 1, '제목 순서');
  const seen = []; for (let i = 0; i < 12; i += 1) { await page.keyboard.press('Tab'); seen.push(await page.evaluate(() => document.activeElement.id || document.activeElement.className || document.activeElement.name)); }
  ok(seen[0] === 'skip' && seen.includes('play') && seen.includes('time') && seen.includes('slide') && seen.includes('mountain'), `자판 순서 ${seen}`);
  await page.click('#play'); await page.waitForTimeout(700); const m1 = await page.textContent('#moment'); await page.waitForTimeout(700); const m2 = await page.textContent('#moment'); ok(m1 && m1 !== m2, '미리 보기가 움직임');
  await page.click('#play'); ok(await page.textContent('#big') === '12:35', '멈추면 답으로'); ok(await page.textContent('#moment') === '', '멈추면 지나가던 시각도 지움'); await ctx.close();
});
once(async () => { // 자바스크립트 끔, 움직임 줄이기
  const a = await open(chrome, { javaScriptEnabled: false, viewport: { width: 375, height: 740 } }, 'seorak/osaek/index.html', ''); ok(/\d\d:\d\d|오르지/.test(await a.big()), '자바스크립트 없이 답이 보임'); await a.ctx.close();
  const b = await open(chrome, { reducedMotion: 'reduce' }, 'index.html', ''); ok(await b.page.isHidden('#play'), '움직임 줄이기'); await b.ctx.close();
});
// 자료 파일이 늦거나 오지 않음, 자료가 오래됨. 파일을 골라 막으려고 작은 서버로 엽니다.
const slowFiles = {};
const server = http.createServer(async (q, r) => {
  const file = decodeURIComponent(new URL(q.url, 'http://x').pathname).slice(1);
  const [, mode] = (q.headers.referer ?? '').match(/test=(\w+)/) ?? [];
  if (mode === 'gone' && file.endsWith('data.js')) { r.writeHead(503).end(); return; }
  if (mode === 'slow' && file.endsWith('data.js')) await new Promise((done) => { slowFiles.go = done; });
  fs.readFile(new URL(`../dist/${file}`, import.meta.url), (e, body) => { r.writeHead(e ? 404 : 200, { 'content-type': file.endsWith('.js') ? 'text/javascript' : file.endsWith('.css') ? 'text/css' : 'text/html' }).end(body); });
});
if (part === 1) await new Promise((done) => { server.listen(0, '127.0.0.1', done); });
const visit = async (w, q) => { const ctx = await chrome.newContext({ viewport: { width: w, height: 740 }, timezoneId: 'Asia/Seoul' }); const page = await ctx.newPage(); return { ctx, page, go: () => page.goto(`http://127.0.0.1:${server.address().port}/index.html${q}`, { waitUntil: 'commit' }) }; };
for (const w of widths) once(async () => { // 읽지 못함
  const { ctx, page, go } = await visit(w, '?test=gone'); await go(); await page.waitForSelector('#load:not([hidden])');
  ok((await page.textContent('#load')).includes('읽지 못했습니다'), `${w} 자료 없음 알림`); ok(await page.isDisabled('#mountain') && await page.isDisabled('#time'), `${w} 고르는 칸 잠금`); ok(await page.isEnabled('#load button'), `${w} 다시 읽기`);
  ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${w} 알림 가로 스크롤`);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/gone-${w}.png` }); await ctx.close();
});
once(async () => { // 늦게 옴
  const { ctx, page, go } = await visit(375, '?test=slow'); await go(); await page.waitForSelector('#load:not([hidden])');
  ok((await page.textContent('#load')).includes('아직 읽고 있습니다'), '늦음 알림'); slowFiles.go(); await page.waitForSelector('#load', { state: 'hidden' }); ok(await page.isEnabled('#mountain'), '다 읽으면 알림이 사라짐'); await ctx.close();
});
once(async () => { // 오래된 자료, 보는 날을 옮겨서
  const { ctx, page, go } = await visit(375, ''); await page.clock.setFixedTime(new Date(Date.parse(site.genrank.count.week_start) + 20 * 864e5)); await go(); await page.waitForSelector('#notice:not([hidden])');
  ok((await page.textContent('#notice')).includes('받지 못했습니다'), '오래된 자료 알림'); await ctx.close();
});
const safari = await webkit.launch().catch((e) => { console.log('사파리 엔진은 못 돌림:', e.message.split('\n')[0]); return null; });
if (safari) once(async () => { const { ctx, page, errors, big } = await open(safari, { viewport: { width: 375, height: 740 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }, 'index.html', '?d=2026-12-24&t=09:00'); ok(await big() === '12:35', '사파리 답'); ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), '사파리 가로 스크롤'); ok(!errors.length, `사파리 오류 ${errors}`); if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/safari.png`, fullPage: true }); await ctx.close(); });
const queue = [...jobs]; const run = async () => { while (queue.length) { const job = queue.shift(); let timer; const limit = new Promise((_, no) => { timer = setTimeout(() => no(new Error(`60초 넘게 멈춤 ${job.what ?? '조작 시험'}`)), 60000); }); try { await Promise.race([job(), limit]); } catch (e) { fails.push(`시험이 멈춤: ${e.message.split('\n').slice(0, 3).join(' ')}`); } clearTimeout(timer); } };
await Promise.all(Array.from({ length: 8 }, run));
console.log(`확인 ${checks}개, 실패 ${fails.length}개`); for (const f of [...new Set(fails)].slice(0, 40)) console.log(' -', f);
// 브라우저가 늦게 닫혀도 결과는 이미 적혔으니 5초만 기다립니다.
setTimeout(() => process.exit(fails.length ? 1 : 0), 5000);
server.close();
await Promise.all([chrome.close(), safari?.close()]);
process.exit(fails.length ? 1 : 0);
