// 링크를 보냈을 때 뜨는 그림(public/og)과 README 그림(docs)을 만듭니다. Playwright가 있는 컴퓨터에서 손으로 돌립니다.
//   PLAYWRIGHT_DIR=/어디/node_modules node scripts/images.mjs
import { createRequire } from 'node:module';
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
const doc = async ([name, query]) => {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  await p.goto(page('index.html') + query); await p.waitForTimeout(300);
  await p.screenshot({ path: out(`docs/${name}.png`) }); await p.close();
};
await Promise.all([
  ...[['home', '?c=seorak/osaek&d=2026-12-24&t=09:00'], ['seorak', '?c=seorak/osaek&d=2026-12-24&t=09:00'], ['jiri', '?c=jiri/jungsanri&d=2026-12-24&t=08:00'], ['halla', '?c=halla/seongpanak&d=2026-12-24&t=06:30']].map(og),
  ...[['turn', '?c=seorak/osaek&d=2026-12-24&t=09:00'], ['stay', '?c=seorak/osaek&d=2026-12-24&t=13:00']].map(doc),
]);
await browser.close();
