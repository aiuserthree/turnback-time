// 매주 월요일에 GitHub Actions가 돌립니다. 새 주의 답을 받아 data/echo.json에 더하고 README의 숫자를 고칩니다.
//   GENRANK_API_KEY   없으면 받지 않고, 가진 자료로 README만 다시 씁니다.
//   GENRANK_RPM       1분에 부를 수. 적지 않으면 10
import fs from 'node:fs/promises';
import { readEcho, refresh, saveEcho } from '../lib/echo.mjs';
import { makeFacts } from '../lib/facts.mjs';
import { createClient } from '../lib/genrank.mjs';
import { fillReadme } from '../lib/readme.mjs';

const root = new URL('../', import.meta.url);
const json = async (path) => JSON.parse(await fs.readFile(new URL(path, root), 'utf8'));
let echo = await readEcho(root);

if (process.env.GENRANK_API_KEY) {
  const client = createClient({ key: process.env.GENRANK_API_KEY, perMinute: Number(process.env.GENRANK_RPM) || 10, log: console.log });
  const next = await refresh(client, echo);
  echo = next.echo;
  if (echo.weeks.length) await saveEcho(root, echo);
  // 받지 못해도 앞서 센 값으로 화면은 그대로 나오고, 까닭은 화면 맨 위에 적힙니다.
  const trouble = next.stopped ?? echo.status.problem;
  if (trouble) console.log(`${process.env.GITHUB_ACTIONS ? '::warning::' : ''}GenRank 답을 다 받지 못했습니다: ${trouble}. 빠진 주는 다음에 다시 받습니다.`);
  console.log(`GenRank API를 ${client.calls()}번 불렀습니다.`);
} else console.log('GENRANK_API_KEY가 없어 가진 자료를 그대로 씁니다.');

const data = makeFacts({ echo, official: await json('data/courses.json'), hand: await json('data/hand/mountains.json') });
const readme = new URL('README.md', root);
await fs.writeFile(readme, fillReadme(await fs.readFile(readme, 'utf8'), data));
console.log(`${data.period}, 답 ${data.answers}편. 가장 많이 불린 산 ${data.mountains[0].name} ${data.mountains[0].total}편, 가장 덜 불린 산 ${data.mountains.at(-1).name} ${data.mountains.at(-1).total}편.`);
