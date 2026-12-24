// 화면 검수. Playwright가 있는 컴퓨터에서만 손으로 돌립니다. 배포에는 쓰지 않습니다.
//   PLAYWRIGHT_DIR=/어디/node_modules node test/ui.check.mjs
// 배포할 때와 같은 주소 앞부분(/turnback-time/)으로 만든 화면과, 파일로 여는 화면을 따로 만들어 봅니다.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { makeFacts } from '../lib/facts.mjs';

const { chromium, webkit } = createRequire(`${process.env.PLAYWRIGHT_DIR ?? new URL('../node_modules', import.meta.url).pathname}/`)('playwright');
const root = new URL('../', import.meta.url);
const json = (p) => JSON.parse(fs.readFileSync(new URL(`data/${p}`, root)));
const data = makeFacts({ echo: json('echo.json'), official: json('courses.json'), hand: json('hand/mountains.json') });
const quiet = data.mountains.at(-1);
const WIDTHS = [[320, 640], [360, 740], [390, 844], [768, 1024], [1024, 768], [1440, 900]];
const fails = [];
let checks = 0;
const ok = (cond, what) => { checks += 1; if (!cond) fails.push(what); };

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'echo-ui-'));
const build = (name, env) => execFileSync(process.execPath, ['scripts/build.mjs'], { cwd: root, env: { ...process.env, ...env, OUT_DIR: `${pathToFileURL(path.join(tmp, name)).href}/` } });
build('file', { SITE_URL: '' });

// 배포한 곳처럼 /turnback-time/ 아래에서만 파일을 주는 서버. 주소에 test=gone이나 test=slow를 붙이면 자료 파일을 막거나 늦춥니다.
const held = {};
const types = { '.js': 'text/javascript', '.png': 'image/png', '.xml': 'application/xml' };
const server = http.createServer(async (q, r) => {
  let file = decodeURIComponent(new URL(q.url, 'http://x').pathname);
  if (!file.startsWith('/turnback-time/')) { r.writeHead(404).end(); return; }
  file = path.join(tmp, 'site', file.slice(15), file.endsWith('/') ? 'index.html' : '');
  const [, mode] = (q.headers.referer ?? '').match(/test=(\w+)/) ?? [];
  if (mode === 'gone' && file.endsWith('data.js')) { r.writeHead(503).end(); return; }
  if (mode === 'slow' && file.endsWith('data.js')) await new Promise((go) => { held.go = go; });
  fs.readFile(file, (e, body) => { r.writeHead(e ? 404 : 200, { 'content-type': types[path.extname(file)] ?? 'text/html' }).end(body); });
});
await new Promise((go) => { server.listen(0, '127.0.0.1', go); });
const site = `http://127.0.0.1:${server.address().port}/turnback-time`;
build('site', { SITE_URL: site });

const chrome = await chromium.launch({ channel: 'chrome', args: ['--mute-audio', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'] }).catch(() => chromium.launch());
async function open(p, [width, height] = [390, 844], opts = {}, browser = chrome) {
  const ctx = await browser.newContext({ locale: 'ko-KR', timezoneId: 'Asia/Seoul', viewport: { width, height }, ...opts });
  const page = await ctx.newPage();
  page.setDefaultTimeout(20000);
  const errors = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('request', (r) => { if (!r.url().startsWith(site) && !/^(file|data|blob):/.test(r.url())) errors.push(`바깥 요청 ${r.url()}`); });
  await page.goto(p.startsWith('file:') ? p : `${site}/${p}`);
  const state = (name) => page.waitForFunction((s) => document.getElementById('stage').dataset.state === s, name);
  const close = async (what) => { ok(!errors.length, `${what} 오류 ${[...new Set(errors)]}`); await ctx.close(); };
  return { ctx, page, state, close };
}

// 한 화면에서 재는 것: 가로 넘침, 작은 글, 글과 글의 겹침, 누를 곳의 높이
const measure = () => {
  const all = (s) => [...document.querySelectorAll(s)];
  const seen = (e) => !e.closest('.sr,.skip,script,noscript,style,option,[hidden]') && e.getClientRects().length;
  const hit = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
  // 눈에 보이는 글이 차지하는 자리. 낭독에만 쓰는 글(.sr)은 뺍니다.
  const text = (e) => {
    const walk = document.createTreeWalker(e, NodeFilter.SHOW_TEXT, (n) => (n.data.trim() && !n.parentElement.closest('.sr') ? 1 : 3)); const range = document.createRange(); const box = { left: 1e9, top: 1e9, right: -1e9, bottom: -1e9 };
    while (walk.nextNode()) { range.selectNodeContents(walk.currentNode); const r = range.getBoundingClientRect(); box.left = Math.min(box.left, r.left); box.top = Math.min(box.top, r.top); box.right = Math.max(box.right, r.right); box.bottom = Math.max(box.bottom, r.bottom); }
    return box;
  };
  const sizes = all('body *').filter((e) => seen(e) && !e.closest('svg') && [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim())).map((e) => parseFloat(getComputedStyle(e).fontSize));
  const wide = all('main *,footer *,.band *,.alert').filter((e) => seen(e) && !e.closest('svg,details:not([open])') && e.getBoundingClientRect().right > innerWidth + 1).map((e) => e.id || e.className || e.tagName);
  const tall = all('button,select,.btn,.seg label,input[type=date],input[type=time]').filter(seen).filter((e) => !e.matches('.link')).map((e) => Math.round(e.getBoundingClientRect().height));
  // 글끼리 겹침: 같은 줄에 놓인 이웃 글과 큰 글, 그리고 능선에 선 글자
  const pile = [];
  const boxes = all('h1,h2,h3,p,dt,dd,th,td,label,legend,button,summary,figcaption,caption,li:not(:has(p))').filter((e) => seen(e) && !e.closest('#stage,details:not([open])') && e.textContent.trim()).map((e) => [e, text(e)]);
  boxes.forEach(([a, ra], i) => boxes.slice(i + 1, i + 12).forEach(([b, rb]) => { if (!a.contains(b) && !b.contains(a) && hit({ ...ra, top: ra.top + 5, bottom: ra.bottom - 5 }, rb)) pile.push(`${a.textContent.slice(0, 14)} / ${b.textContent.slice(0, 14)}`); }));
  if (document.getElementById('stage')) {
    const words = all('.w').map((e) => [e, e.getBoundingClientRect()]);
    const names = all('.ai').map((e) => [e, e.getBoundingClientRect()]);
    const line = document.getElementById('line');
    if (words.some(([, r]) => r.right > innerWidth + 1 || r.left < 0)) pile.push('능선 글자가 화면 밖');
    if (line.textContent && [...words, ...names].some(([, r]) => hit(r, text(line)))) pile.push('능선 글자와 결과 글');
    for (const [, n] of names) if (words.some(([, r]) => hit({ ...n.toJSON(), top: n.top + 4 }, r))) pile.push('능선 글자와 AI 이름');
    if (document.getElementById('call').getBoundingClientRect().bottom > innerHeight && innerHeight >= 600) pile.push('부르기 단추가 첫 화면 밖');
  }
  const mark = document.getElementById('mark');
  if (mark && !mark.hidden && mark.getBoundingClientRect().top - 18 < document.getElementById('time').getBoundingClientRect().bottom) pile.push('마감 표시와 시각 칸');
  return { scroll: Math.max(0, document.documentElement.scrollWidth - innerWidth), font: Math.min(...sizes), wide, tall: Math.min(...tall), pile: [...new Set(pile)], bad: /NaN|undefined|null|Infinity/.test(document.body.innerText) };
};
const table = Object.fromEntries(WIDTHS.map(([w]) => [w, { pages: 0, scroll: 0, font: 99, tall: 99, pile: 0 }]));
async function look(page, w, what, fresh) {
  const r = await page.evaluate(measure);
  const t = table[w];
  t.pages += fresh ? 1 : 0; t.scroll = Math.max(t.scroll, r.scroll); t.font = Math.min(t.font, r.font); t.tall = Math.min(t.tall, r.tall); t.pile += r.pile.length + r.wide.length;
  const at = `${what} ${w}px`;
  ok(!r.scroll, `${at} 가로 스크롤 ${r.scroll}`); ok(!r.wide.length, `${at} 넘침 ${r.wide.slice(0, 4)}`); ok(!r.pile.length, `${at} 겹침 ${r.pile.slice(0, 4)}`);
  ok(r.font >= 13, `${at} 작은 글 ${r.font}`); ok(r.tall >= 40, `${at} 누를 곳 ${r.tall}`); ok(!r.bad, `${at} 깨진 글`);
}

const jobs = [];
for (const [w, h] of WIDTHS) {
  // 첫 화면: 산 19곳을 모두 불러 봄
  jobs.push(async () => {
    const { page, close } = await open('', [w, h], { reducedMotion: 'reduce' });
    await look(page, w, '첫 화면', true);
    for (const m of data.mountains) {
      await page.selectOption('#pick', m.name); await look(page, w, `부르기 전 ${m.name}`);
      await page.click('#call'); await page.click('#call'); await page.waitForTimeout(30); await look(page, w, `부른 뒤 ${m.name}`);
      const sky = await page.textContent('#sky'); ok(m.total ? sky.includes(`${m.total}편이 불렀습니다`) : sky.includes('대답이 없습니다'), `${m.name} 편수`);
    }
    await page.click('#skipped summary'); await look(page, w, '뺀 코스 펼침'); await close(`첫 화면 ${w}px`);
  });
  for (let part = 0; part < 2; part += 1) jobs.push(async () => {
    const { page, close } = await open('', [w, h], { reducedMotion: 'reduce' });
    for (const m of data.mountains.filter((_, i) => i % 2 === part)) {
      await page.goto(`${site}/${m.slug}/`); await look(page, w, m.slug, true);
      await page.click('#call'); await page.click('#call'); await page.waitForTimeout(30); await look(page, w, `${m.slug} 부른 뒤`);
      ok(await page.locator('.roads tbody tr').count() === data.courses.filter((c) => c.mountain === m.name).length, `${m.slug} 코스 수`);
    }
    await close(`산 화면 ${w}px`);
  });
}
for (let part = 0; part < 6; part += 1) jobs.push(async () => {
  const { page, close } = await open('', [390, 844]);
  for (const c of data.courses.filter((_, i) => i % 6 === part)) {
    await page.goto(`${site}/${c.id}/`);
    for (const [w, h] of WIDTHS) {
      await page.setViewportSize({ width: w, height: h }); await look(page, w, c.id, true);
      if (w === 320 || w === 1440) for (const [d, t] of [['2026-12-22', '06:00'], ['2027-06-21', '14:00'], ['2026-12-22', '23:50']]) { await page.fill('#date', d); await page.fill('#time', t); await page.dispatchEvent('#time', 'change'); await look(page, w, `${c.id} ${d} ${t}`); }
    }
  }
  await close('코스 화면');
});

jobs.push(async () => { // 움직이는 채로 처음부터 끝까지, 자판만으로
  const { page, state, close } = await open('');
  const seen = [];
  for (let i = 0; i < 6; i += 1) { await page.keyboard.press('Tab'); seen.push(await page.evaluate(() => document.activeElement.id || document.activeElement.className)); }
  ok(seen.slice(0, 5).join() === 'skip,sound,call,pick,mic', `자판 순서 ${seen}`);
  await page.focus('#call'); await page.keyboard.press('Enter'); await state('echo'); await state('heard');
  const said = await page.textContent('#say'); ok(said.includes(`${data.answers}편 가운데 ${data.mountains[0].total}편`), `낭독 ${said}`);
  ok((await page.textContent('#call')).includes(quiet.name), '덜 불린 산을 이어 부르게 함');
  await page.keyboard.press('Enter'); await state('asking'); await state('quiet');
  ok(await page.locator('.w.on').count() === (quiet.total ? 1 : 0), '돌아온 메아리의 수');
  await page.keyboard.press('Enter'); ok(await page.evaluate(() => document.activeElement.id) === 'route', '초점이 길로');
  await close('자판');
});
jobs.push(async () => { // 길 조합 모두
  const { page, close } = await open('');
  const values = (s) => page.$$eval(s, (l) => l.map((x) => x.value));
  for (const usual of await values('#usual option')) for (const q of await values('#quiet input')) {
    await page.selectOption('#usual', usual); await page.check(`input[value="${q}"]`);
    const [big, text, message, scroll] = await page.evaluate(() => [document.querySelector('.big').textContent, document.getElementById('route').innerText, document.getElementById('message').value, document.documentElement.scrollWidth]);
    ok((/^\d\d:\d\d$/.test(big) || big === '하루에 어려움') && !/NaN|undefined|null/.test(text + message) && message.includes(q) && scroll <= 390, `길 ${usual} ${q} ${big}`);
  }
  await close('길 조합');
});
jobs.push(async () => { // 길에서 코스 화면으로, 일정 파일, 복사, 다녀온 산
  const { page, close } = await open('?usual=seorak/osaek', [390, 844], { acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'] });
  ok(await page.inputValue('#usual') === 'seorak/osaek', '주소에 담은 늘 가던 길');
  const [file] = await Promise.all([page.waitForEvent('download'), page.click('#calendar')]); ok(fs.readFileSync(await file.path(), 'utf8').includes('늦어도'), '일정 파일');
  await page.click('#copy'); await page.waitForTimeout(100); const copied = await page.evaluate(() => navigator.clipboard.readText()); ok(copied.includes('설악산 대신') && copied.includes(`${site}/${quiet.slug}/`), `복사 ${copied}`);
  const late = await page.textContent('#go .big'); await page.click('#road'); await page.waitForSelector('#turn'); ok(await page.textContent('#go .big') === late, '두 화면의 나설 시각이 같음');
  await page.goto(`${site}/${quiet.slug}/`); await page.click('#been'); ok((await page.textContent('#been')).includes('다녀온'), '다녀온 산 표시'); await page.goto(`${site}/`); ok(await page.locator('#peaks .been').count() === 1, '첫 화면에도 표시');
  await page.goto(`${site}/${quiet.slug}/`); await Promise.all([page.waitForURL(`**/${data.mountains[0].slug}/**`), page.selectOption('#pick', data.mountains[0].name)]); ok((await page.textContent('#name')) === data.mountains[0].name, '산 화면에서 다른 산 고르기');
  await close('이어 가기');
});
jobs.push(async () => { // 코스 화면: 바꾸면 따라 바뀌는가
  const { page, close } = await open('seorak/osaek/?d=2026-12-24&t=09:00', [390, 844], { acceptDownloads: true });
  const big = () => page.textContent('#big');
  ok(await big() === '12:35', `기본 답 ${await big()}`); ok(await page.textContent('#go .big') === '08:10', '늦어도 나설 시각');
  await page.focus('#slide'); await page.keyboard.press('ArrowLeft'); ok(await page.inputValue('#time') === '08:50', '화살표로 시각'); await page.fill('#time', '09:00'); await page.dispatchEvent('#time', 'change');
  await page.click('[data-margin="120"]'); ok(await big() < '12:35' && await page.isChecked('input[name=margin][value="120"]'), '여유 2시간'); ok(await page.textContent('#go .big') < '08:10', '여유를 늘리면 더 일찍'); await page.check('input[name=margin][value="60"]');
  await page.check('input[name=ratio][value=faster]'); ok(await big() > '12:35', '빨리 내려오면'); await page.check('input[name=ratio][value=same]');
  await page.fill('#date', '2027-06-21'); ok(await big() === '14:50', `여름 ${await big()}`); await page.fill('#date', '2026-12-24');
  const [file] = await Promise.all([page.waitForEvent('download'), page.click('#calendar')]); ok(fs.readFileSync(await file.path(), 'utf8').includes('DTSTART:20261224T033500Z') && file.suggestedFilename().endsWith('.ics'), '일정 파일');
  await page.waitForTimeout(600); ok((await page.textContent('#say')).includes('돌아서기'), '낭독'); ok(page.url().includes('d=2026-12-24&t=09%3A00'), `주소에 값 ${page.url()}`);
  await page.click('#shorter a'); await page.waitForSelector('#turn'); ok(page.url().includes('d=2026-12-24'), '더 짧은 코스로 값이 이어짐');
  await close('코스 조작');
});
jobs.push(async () => { // 예전 주소, 경계값, 이상한 값
  const { page, close } = await open('?c=seorak/osaek&d=2026-12-24&t=13:00'); await page.waitForURL('**/seorak/osaek/**'); const big = () => page.textContent('#big');
  ok((await big()).includes('입산 마감 11:00 지남') && await page.isHidden('#calendar'), `예전 첫 화면 주소, 13시 출발 ${await big()}`);
  await page.goto(`${site}/seorak/osaek/?d=2026-02-31&t=99:99&m=5&p=%3Cimg%3E`); ok(/\d\d:\d\d|오르지/.test(await big()) && (await page.textContent('#done')).includes('기본값'), '이상한 값');
  await page.goto(`${site}/halla/seongpanak/?d=2026-12-24&t=05:00`); ok((await page.textContent('#notes')).includes('머리전등'), '해 뜨기 전');
  await page.goto(`${site}/halla/seongpanak/?d=2026-12-24&t=11:30`); ok((await big()).includes('입산 마감 11:30 지남') && (await page.textContent('#gate')).includes('지난 출발'), '마감이 지난 출발');
  await page.goto(`${site}/halla/seongpanak/?d=2026-12-24&t=09:00`); ok((await page.textContent('#sub')).includes('진달래밭'), '중간 통제지점');
  await page.goto(`${site}/?c=../x&usual=%3Cimg%3E`); ok(await page.isVisible('#stage') && await page.inputValue('#usual') !== '', '없는 코스'); await close('예전 주소');
});
for (const p of ['', `${quiet.slug}/`, 'seorak/osaek/']) jobs.push(async () => { // 이름표, 대비, 제목 순서, 셀렉트 화살표
  const { page, close } = await open(p, [1440, 900]);
  const a = await page.evaluate(() => {
    const lum = (c) => { const [r, g, b] = c.match(/[\d.]+/g).map((v) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    const back = (e) => { for (let n = e; n; n = n.parentElement) { const c = getComputedStyle(n).backgroundColor; if (c !== 'rgba(0, 0, 0, 0)') return c; } return 'rgb(255,255,255)'; };
    const low = [...document.querySelectorAll('body *')].filter((e) => !e.closest('svg,.sr,script,option,#ground,noscript,.skip') && [...e.childNodes].some((n) => n.nodeType === 3 && n.data.trim()) && e.offsetParent).map((e) => { const [x, y] = [lum(getComputedStyle(e).color), lum(back(e))]; return [(Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05), e.id || e.className || e.tagName]; }).filter(([r]) => r < 4.5);
    const noName = [...document.querySelectorAll('input,select,textarea,button,a')].filter((e) => !(e.labels?.length || e.getAttribute('aria-label') || e.textContent.trim())).map((e) => e.outerHTML.slice(0, 60));
    const heads = [...document.querySelectorAll('h1,h2,h3')].map((h) => Number(h.tagName[1]));
    const arrows = [...document.querySelectorAll('select')].map((e) => { const s = getComputedStyle(e); return s.appearance === 'none' && parseFloat(s.paddingRight) >= 34 && s.backgroundPosition.includes('13px'); });
    return { low, noName, arrows, jump: heads.some((h, i) => i && h - heads[i - 1] > 1) };
  });
  ok(!a.low.length, `${p} 대비 ${JSON.stringify(a.low)}`); ok(!a.noName.length, `${p} 이름 없음 ${a.noName}`); ok(a.arrows.every(Boolean), `${p} 셀렉트 화살표`); ok(!a.jump, `${p} 제목 순서`); await close(p);
});
jobs.push(async () => { // 움직임 줄이기
  const { page, state, close } = await open('', [390, 844], { reducedMotion: 'reduce' }); await page.click('#call'); await state('heard');
  const still = await page.evaluate(() => [...document.querySelectorAll('.w')].every((e) => getComputedStyle(e).transform === 'none') && getComputedStyle(document.querySelector('.shout')).display === 'none'); ok(still, '움직임 줄이기'); await close('움직임 줄이기');
});
jobs.push(async () => { // 자바스크립트 끔
  const { page, close } = await open('', [390, 844], { javaScriptEnabled: false });
  ok((await page.locator('#stage noscript').innerText()).includes(`${quiet.name}`), '첫 화면의 핵심 사실'); ok(await page.isHidden('#call'), '눌러도 안 되는 단추는 숨김'); ok((await page.locator('#peaks').innerText()).includes(quiet.name) && /\d\d:\d\d/.test(await page.locator('#go .big').innerText()), '산 목록과 길');
  await page.goto(`${site}/${quiet.slug}/`); ok((await page.locator('#heard').innerText()).includes(`${quiet.total}편`), '산 화면의 편수'); await page.goto(`${site}/seorak/osaek/`); ok(/\d\d:\d\d|오르지/.test(await page.locator('#big').innerText()), '코스 화면의 답'); await close('자바스크립트 끔');
});
for (const allow of [true, false]) jobs.push(async () => { // 마이크: 허락(시험용 장치는 삑 소리를 냄), 거절
  const { page, close } = await open('', [390, 844], { permissions: allow ? ['microphone'] : [] });
  if (!allow) await page.evaluate(() => { navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('no', 'NotAllowedError')); });
  await page.click('#mic'); await look(page, 390, '마이크 안내'); await page.click('#mic-on');
  if (allow) await page.waitForFunction(() => document.getElementById('stage').dataset.state !== 'idle'); else ok((await page.textContent('#mic-say')).includes('단추로 불러도'), '마이크 거절');
  await close('마이크');
});
jobs.push(async () => { // 소리의 크기: 자주 불린 산은 꽉 차고, 덜 불린 산은 한참 조용함
  const { page, close } = await open(''); const src = await (await fetch(`${site}/assets/app.js`)).text();
  const cut = (from, to) => src.slice(src.indexOf(from), src.indexOf(to));
  const level = await page.evaluate(async ([sound, timing, names]) => {
    const { score, echoTimes, countEcho } = new Function(`${timing}\n${sound}\nreturn { score, echoTimes, countEcho };`)();
    return Promise.all(names.map(async (name) => {
      const times = echoTimes(countEcho(window.ECHO.ais, window.ECHO.mountains.find((m) => m.name === name))); const sec = Math.ceil(times.end) + 2; const ctx = new OfflineAudioContext(2, sec * 24000, 24000); score(ctx, times, { start: 0.05 });
      const wave = (await ctx.startRendering()).getChannelData(0); let peak = 0; for (const x of wave) peak = Math.max(peak, Math.abs(x));
      const rms = (a, b) => Math.sqrt(wave.slice(a * 24000, b * 24000).reduce((n, x) => n + x * x, 0) / ((b - a) * 24000)); return { peak, still: rms(6, 6.9), busy: rms(2, 5) };
    }));
  }, [cut('const STEPS', 'let shared'), cut('const UNIT', '// 그 산에 가는 법'), [data.mountains[0].name, quiet.name]]);
  ok(level.every((x) => x.peak > 0.05 && x.peak <= 1), `소리 크기 ${JSON.stringify(level)}`); ok(level[1].still < level[0].busy / 20, `고요 ${JSON.stringify(level)}`); await close('소리');
});
for (const [w, h] of WIDTHS) jobs.push(async () => { // 자료 파일을 읽지 못함
  const ctx = await chrome.newContext({ viewport: { width: w, height: h } }); const page = await ctx.newPage(); await page.goto(`${site}/?test=gone`); await page.waitForSelector('#load:not([hidden])');
  ok((await page.textContent('#load')).includes('읽지 못했습니다') && await page.isDisabled('#call') && await page.isDisabled('#usual') && await page.isEnabled('#load button'), `${w} 읽지 못함 알림`); ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${w} 알림 가로 스크롤`); await ctx.close();
});
jobs.push(async () => { // 늦게 옴
  const ctx = await chrome.newContext(); const page = await ctx.newPage(); await page.goto(`${site}/?test=slow`, { waitUntil: 'commit' }); await page.waitForSelector('#load:not([hidden])'); ok((await page.textContent('#load')).includes('아직 읽고 있습니다'), '늦음 알림'); held.go(); await page.waitForSelector('#load', { state: 'hidden' }); await page.click('#call'); ok(await page.getAttribute('#stage', 'data-state') !== 'idle', '다 읽으면 부를 수 있음'); await ctx.close();
});
for (const p of ['', `${quiet.slug}/`, 'seorak/osaek/']) jobs.push(async () => { // 오래된 자료: 보는 날을 옮겨서
  const ctx = await chrome.newContext({ timezoneId: 'Asia/Seoul', viewport: { width: 390, height: 844 } }); const page = await ctx.newPage(); await page.clock.setFixedTime(new Date(Date.parse(data.status.week) + 20 * 864e5)); await page.goto(`${site}/${p}`); await page.waitForSelector('#notice:not([hidden])'); ok((await page.textContent('#notice')).includes('받지 못했습니다'), `${p} 오래된 자료 알림`); await ctx.close();
});
jobs.push(async () => { // 파일로 열기, 화면 안 링크가 모두 있는 파일로 감
  const home = pathToFileURL(path.join(tmp, 'file', 'index.html')).href; const { page, close } = await open(home); const links = new Set();
  for (const p of ['', `${quiet.slug}/`, 'seorak/osaek/']) { await page.goto(new URL(`${p}index.html`, home).href); for (const a of await page.$$eval('a[href]', (l) => l.map((x) => x.href))) if (a.startsWith('file:')) links.add(a.split(/[?#]/)[0]); }
  for (const a of links) ok(fs.existsSync(new URL(a)), `없는 화면 ${a}`); await page.goto(home); await page.click('#call'); ok(await page.getAttribute('#stage', 'data-state') === 'calling', '파일로 열어도 부름'); await close('파일');
});
const safari = await webkit.launch().catch(() => { console.log('사파리 엔진은 이 컴퓨터에 없어 건너뜁니다.'); return null; });
if (safari) jobs.push(async () => { const { page, state, close } = await open('', [390, 844], { isMobile: true, hasTouch: true, reducedMotion: 'reduce' }, safari); await page.click('#call'); await state('heard'); ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), '사파리 가로 스크롤'); await close('사파리'); });

const queue = [...jobs];
const began = Date.now();
await Promise.all(Array.from({ length: 10 }, async () => {
  while (queue.length) {
    const job = queue.shift(); let timer;
    try { await Promise.race([job(), new Promise((_, no) => { timer = setTimeout(() => no(new Error('90초 넘게 멈춤')), 90000); })]); } catch (e) { fails.push(`시험이 멈춤: ${String(job).slice(0, 90)} ${e.message.split('\n').slice(0, 3).join(' ')}`); }
    clearTimeout(timer);
  }
}));
console.log('| 폭 | 연 화면 | 가로로 넘친 폭 | 겹치거나 잘린 글 | 가장 작은 글 | 가장 낮은 단추 |\n| --- | --- | --- | --- | --- | --- |');
for (const [w, t] of Object.entries(table)) console.log(`| ${w}px | ${t.pages}장 | ${t.scroll}px | ${t.pile}곳 | ${t.font}px | ${t.tall}px |`);
console.log(`확인 ${checks}개, 실패 ${fails.length}개, ${Math.round((Date.now() - began) / 1000)}초`);
for (const f of [...new Set(fails)].slice(0, 40)) console.log(' -', f);
setTimeout(() => process.exit(fails.length ? 1 : 0), 5000); // 브라우저가 늦게 닫혀도 결과는 이미 적혔습니다.
server.close();
await Promise.all([chrome.close(), safari?.close()]);
fs.rmSync(tmp, { recursive: true, force: true });
process.exit(fails.length ? 1 : 0);
