// data/를 읽어 dist/에 정적 화면을 만듭니다. 바깥 꾸러미를 쓰지 않습니다.
//   SITE_URL=https://... node scripts/build.mjs
// 시험에서는 ECHO_DATA로 다른 자료를, OUT_DIR로 다른 폴더를 씁니다.
import fs from 'node:fs/promises';
import { makeFacts } from '../lib/facts.mjs';
import { validDate } from '../lib/plan.mjs';
import { kstDay } from '../lib/words.mjs';
import { coursePage, homePage, mountainPage } from '../src/pages.mjs';

const root = new URL('../', import.meta.url);
const dist = new URL((process.env.OUT_DIR ?? 'dist').replace(/\/?$/, '/'), root);
const read = (path) => fs.readFile(new URL(path, root), 'utf8');
const json = async (path) => JSON.parse(await read(path));
const siteUrl = (process.env.SITE_URL ?? '').replace(/\/$/, '');
const date = validDate(process.env.BUILD_DATE) ? process.env.BUILD_DATE : kstDay();

const data = makeFacts({ echo: await json(process.env.ECHO_DATA ?? 'data/echo.json'), official: await json('data/courses.json'), hand: await json('data/hand/mountains.json') });
const ctx = { data: { ...data, today: date }, date, siteUrl, style: await read('src/style.css'), loader: await read('src/load.js') };

// 브라우저용 묶음: import 줄과 export 낱말만 떼어 이어 붙입니다. 파일로 열어도 돌게 하려는 것입니다.
const modules = ['lib/words', 'lib/links', 'lib/plan', 'lib/sun', 'src/timing', 'src/trip', 'src/parts', 'src/fresh', 'src/scene', 'src/sound', 'src/mic', 'src/keep', 'src/send', 'src/stage', 'src/home', 'src/mountain', 'src/course', 'src/app'];
const parts = await Promise.all(modules.map((name) => read(`${name}.mjs`)));
const script = `(() => {\n'use strict';\n${parts.map((p) => p.replace(/^import .*$/gm, '').replace(/^export /gm, '')).join('\n')}\n})();\n`;
new Function(script); // 문법이 깨졌으면 여기서 멈춥니다.

// 파일로 열 때는 index.html까지 적어야 열리고, 배포한 주소에서는 canonical과 같은 짧은 주소를 씁니다.
const write = async (path, text) => {
  const file = new URL(path, dist);
  await fs.mkdir(new URL('./', file), { recursive: true });
  await fs.writeFile(file, siteUrl ? text.replaceAll('/index.html', '/') : text);
};
await fs.rm(dist, { recursive: true, force: true });
await fs.cp(new URL('public/', root), dist, { recursive: true });
await write('assets/app.js', script);
await write('assets/data.js', `window.ECHO = ${JSON.stringify({ ...data, skipped: undefined, week: undefined, weeks: undefined })};\n`);
await write('index.html', homePage(ctx));
for (const m of data.mountains) await write(`${m.slug}/index.html`, mountainPage(ctx, m));
for (const c of data.courses) await write(`${c.id}/index.html`, coursePage(ctx, c));
if (siteUrl) {
  const paths = ['', ...data.mountains.map((m) => `${m.slug}/`), ...data.courses.map((c) => `${c.id}/`)];
  await write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${paths.map((p) => `<url><loc>${siteUrl}/${p}</loc><lastmod>${date}</lastmod></url>`).join('')}</urlset>\n`);
}
console.log(`dist/에 화면 ${1 + data.mountains.length + data.courses.length}장을 만들었습니다.`);
