// 링크를 보냈을 때 뜨는 그림(public/og)과 README 그림(docs)을 만듭니다. Playwright가 있는 컴퓨터에서 손으로 돌립니다.
//   PLAYWRIGHT_DIR=/어디/node_modules node scripts/images.mjs
import { createRequire } from 'node:module';
import fs from 'node:fs';
import { compute, mainCourse } from '../src/view.mjs';
import { clock } from '../lib/plan.mjs';
const { chromium } = createRequire(`${process.env.PLAYWRIGHT_DIR ?? new URL('../node_modules', import.meta.url).pathname}/`)('playwright');
const page = (p) => new URL(`../dist/${p}`, import.meta.url).href;
const out = (p) => decodeURIComponent(new URL(`../${p}`, import.meta.url).pathname);
const browser = await chromium.launch({ channel: 'chrome' }).catch(() => chromium.launch());
const og = async ([name, query]) => {
  const p = await browser.newPage({ viewport: { width: 1199, height: 630 }, reducedMotion: 'reduce' });
  await p.goto(page('index.html') + query);
  await p.addStyleTag({ content: 'body>*:not(main){display:none!important}#scene{height:630px!important;border:0!important}#answer{padding-top:36px!important}#answer h1{font-size:32px!important}#label{font-size:26px!important}' });
  await p.evaluate(() => { document.getElementById('label').textContent = `예: 12월 24일 ${document.getElementById('time').value}에 나서면 늦어도 이때 돌아서기`; });
  await p.setViewportSize({ width: 1200, height: 630 });
  await p.waitForTimeout(400);
  await p.screenshot({ path: out(`public/og/${name}.png`) }); await p.close();
};
const doc = async ([name, query, target]) => {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  await p.goto(page('index.html') + query); if (target) await p.evaluate((id) => { document.documentElement.style.scrollBehavior = 'auto'; scrollTo(0, document.getElementById(id).getBoundingClientRect().top + scrollY + 50); }, target);
  await p.waitForTimeout(300);
  await p.screenshot({ path: out(`docs/${name}.png`) }); await p.close();
};
// 산마다 그림 한 장. 9시에 나서면 끝까지 못 가는 산은 늦어도 나설 시각으로 그립니다.
const site = JSON.parse(fs.readFileSync(new URL('../data/site.json', import.meta.url)));
const mountains = site.mountains.map((m) => {
  const course = mainCourse(site, m).id;
  const { r } = compute(site, { course, date: '2026-12-24', depart: 540, pace: 'normal', margin: 60, ratio: 'same' });
  return [m.slug, `?c=${course}&d=2026-12-24&t=${clock(m.slug === 'seorak' ? 540 : Math.min(540, r.latestDepart))}`];
});
await Promise.all([
  ...[['home', '?c=seorak/osaek&d=2026-12-24&t=09:00'], ...mountains].map(og),
  ...[['turn', '?c=seorak/osaek&d=2026-12-24&t=09:00'], ['stay', '?c=seorak/osaek&d=2026-12-24&t=13:00'], ['now', '?d=2026-12-24', 'now']].map(doc),
]);
await browser.close();
