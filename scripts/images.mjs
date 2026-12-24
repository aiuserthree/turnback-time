// 링크를 보냈을 때 뜨는 그림(public/og)과 README 그림(docs)을 만듭니다. Playwright가 있는 컴퓨터에서 필요할 때 돌립니다. 매주 갱신에는 들어 있지 않습니다.
//   npm run build && PLAYWRIGHT_DIR=/어디/node_modules node scripts/images.mjs
// 그림에는 기간과 답의 수를 함께 적어, 새 주가 더해진 뒤에도 틀린 말이 되지 않게 합니다.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import { makeFacts } from '../lib/facts.mjs';
import { shareOf } from '../src/parts.mjs';
import { landscape, layout, words } from '../src/scene.mjs';
import { countEcho } from '../src/timing.mjs';

const { chromium } = createRequire(`${process.env.PLAYWRIGHT_DIR ?? new URL('../node_modules', import.meta.url).pathname}/`)('playwright');
const dist = (p) => new URL(`../dist/${p}`, import.meta.url);
const out = (p) => decodeURIComponent(new URL(`../${p}`, import.meta.url).pathname);
fs.mkdirSync(out('docs'), { recursive: true });
const json = (p) => JSON.parse(fs.readFileSync(new URL(`../${p}`, import.meta.url)));
const data = makeFacts({ echo: json('data/echo.json'), official: json('data/courses.json'), hand: json('data/hand/mountains.json') });
const style = fs.readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
const browser = await chromium.launch({ channel: 'chrome' }).catch(() => chromium.launch());

// 산마다 메아리가 다 돌아온 모습. 첫 화면의 그림은 부르기 전의 모습입니다.
async function og(m) {
  const L = layout({ W: 1200, H: 630, top: 252, ground: 596 });
  const [big, line] = m
    ? [`${m.name} ${m.total ? `<b>${m.total}</b><small>편이 불렀습니다</small>` : '<small>대답이 없습니다</small>'}`, `${data.period}, ${shareOf(data, m)}<br>출처: GenRank.com`]
    : ['대답 없는 산', '산 이름을 부르면 AI 답에 나온 만큼 메아리가 돌아옵니다'];
  const p = await browser.newPage({ viewport: { width: 1200, height: 630 }, reducedMotion: 'reduce' });
  await p.setContent(`<!doctype html><html lang="ko"><style>${style}
    #stage{height:630px}#sky{padding:20px 60px}#name,#name.long{font-size:118px;line-height:1.1;margin:0}#line{font-size:24px;line-height:1.4;max-width:none;font-weight:600;margin-top:2px}
    .w,.ai{opacity:1!important;transform:none!important}.ai{font-size:18px}</style>
    <section id="stage" data-state="${m?.hushed ? 'quiet' : 'heard'}"><svg id="picture" viewBox="0 0 1200 630">${landscape(L)}</svg><div id="sky"><p id="name">${big}</p><p id="line">${line}</p></div></section>`);
  if (m) await p.evaluate((html) => { document.querySelector('.words').innerHTML = html; }, words(L, m.name, data.ais, countEcho(data.ais, m)));
  await p.waitForTimeout(200);
  await p.screenshot({ path: out(`public/og/${m?.slug ?? 'home'}.png`) });
  await p.close();
}

async function docs() {
  const until = (state) => p.waitForFunction((s) => document.getElementById('stage').dataset.state === s, state);
  const p = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, timezoneId: 'Asia/Seoul' });
  const shot = async (name) => { await p.mouse.move(0, 0); await p.waitForTimeout(200); await p.screenshot({ path: out(`docs/${name}.png`) }); };
  await p.goto(dist('index.html').href);
  await shot('call');
  await p.click('#call');
  await until('heard');
  await p.waitForTimeout(900);
  await shot('echo');
  await p.click('#call');
  await until('quiet');
  await p.waitForSelector('#stage[data-road]');
  await p.waitForTimeout(1900);
  await shot('quiet');
  await p.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; document.getElementById('swap').scrollIntoView(); scrollBy(0, -16); });
  await p.waitForTimeout(400);
  await shot('road');
  await p.close();
}
await Promise.all([null, ...data.mountains].map(og).concat(docs()));
await browser.close();
