// README의 「휴대폰 화면」에 넣을 폭 390px 화면을 찍고 표를 채웁니다. Playwright가 있는 컴퓨터에서 손으로 돌립니다.
//   npm run build && PLAYWRIGHT_DIR=/어디/node_modules npm run phone
import { createRequire } from 'node:module';
import fs from 'node:fs/promises';
const { chromium } = createRequire(`${process.env.PLAYWRIGHT_DIR ?? new URL('../node_modules', import.meta.url).pathname}/`)('playwright');

const root = new URL('../', import.meta.url);
const shots = [
  ['phone-1', '첫 화면', 'index.html'],
  ['phone-2', 'AI가 권한 산마다 늦어도 출발', 'index.html', '#now'],
  ['phone-3', '산마다 따로 열리는 화면', 'seorak/index.html'],
];
await fs.mkdir(new URL('docs/', root), { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' }).catch(() => chromium.launch());
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
for (const [name, , file, target] of shots) {
  const page = await context.newPage();
  await page.goto(new URL(`dist/${file}`, root).href);
  if (target) await page.evaluate((to) => document.querySelector(to).scrollIntoView(), target);
  await page.screenshot({ path: decodeURIComponent(new URL(`docs/${name}.png`, root).pathname) });
}
await browser.close();

const row = (cells) => `| ${cells.join(' | ')} |`;
const table = [row(shots.map(([, title]) => title)), row(shots.map(() => '---')), row(shots.map(([name, title]) => `![폭 390px: ${title}](docs/${name}.png)`))].join('\n');
const readme = new URL('README.md', root);
const text = await fs.readFile(readme, 'utf8');
await fs.writeFile(readme, text.replace(/(<!-- phone -->\n)[\s\S]*?(<!-- \/phone -->)/, (_, a, b) => `${a}${table}\n${b}`));
