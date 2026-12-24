// 매주 갱신(scripts/update.mjs)을 처음부터 끝까지 돌려 봅니다. 저장소를 임시 폴더에 복사하고, API는 가짜로 답하게 합니다.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = (dir, file) => fs.readFileSync(path.join(dir, file), 'utf8');
const weeksOf = (dir) => JSON.parse(read(dir, 'data/echo.json')).weeks;
const [newest] = weeksOf(root);
const nextWeek = new Date(Date.parse(newest.week_start) + 7 * 864e5).toISOString().slice(0, 10);
const run = (start) => ({ week_start: start, status: 'completed', language: 'ko' });

// answer는 가짜 API입니다. 글로 바꿔 넘기므로 바깥 값을 쓰지 않습니다.
function update(t, answer, body) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'update-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  for (const name of ['lib', 'src', 'public', 'scripts', 'data', 'README.md', 'package.json']) fs.cpSync(path.join(root, name), path.join(dir, name), { recursive: true });
  fs.writeFileSync(path.join(dir, 'fake.mjs'), `const body = ${JSON.stringify(body)};\nglobalThis.fetch = async (url) => { const [out, status] = (${answer})(url.pathname, body); return new Response(JSON.stringify(out), { status: status ?? 200 }); };\n`);
  const log = execFileSync(process.execPath, ['--import', './fake.mjs', 'scripts/update.mjs'], { cwd: dir, encoding: 'utf8', env: { ...process.env, GENRANK_API_KEY: 'test-key', GENRANK_RPM: '1000000', GITHUB_ACTIONS: '' } });
  assert.doesNotMatch(log, /test-key/);
  return { dir, log };
}

test('새 주가 없으면 한 번만 부르고 끝까지 돌며, 센 값은 그대로', (t) => {
  const { dir, log } = update(t, '(p, body) => [body]', { runs: weeksOf(root).slice(0, 8).map((w) => run(w.week_start)) });
  assert.match(log, /1번 불렀습니다/); assert.deepEqual(weeksOf(dir), weeksOf(root));
  assert.match(read(dir, 'README.md'), new RegExp(`${newest.week_start} 주까지`));
});
test('새 주가 있으면 자료와 README의 숫자가 함께 바뀜', (t) => {
  const { dir } = update(t, "(p, body) => [p.endsWith('/runs') ? body.runs : body.answers]", {
    runs: { runs: [run(nextWeek), run(newest.week_start)] },
    answers: { models: [{ model_id: 'a', name: 'GPT-6 Luna' }], responses: [{ model_id: 'a', status: 'ok', response_text: '월악산이 좋습니다.' }] },
  });
  assert.equal(weeksOf(dir)[0].week_start, nextWeek); assert.equal(weeksOf(dir)[0].said['월악산']['GPT-6 Luna'].length, 5);
  assert.match(read(dir, 'README.md'), new RegExp(`가장 새 주 ${nextWeek}`));
  // 받은 자료로 화면까지 만들어, 문장의 산과 숫자가 새 자료와 같은지 봅니다.
  execFileSync(process.execPath, ['scripts/build.mjs'], { cwd: dir, env: { ...process.env, SITE_URL: 'https://example.com', OUT_DIR: 'dist' } });
  const data = JSON.parse(read(dir, 'dist/assets/data.js').replace(/^window\.ECHO = |;\s*$/g, ''));
  const text = read(dir, 'dist/index.html').replace(/<(style|script)[\s\S]*?<\/\1>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  const quiet = data.mountains.at(-1); const [month, day] = nextWeek.split('-').slice(1).map(Number);
  assert.equal(data.weeks.at(-1).start, nextWeek); assert.equal(data.weeks.length, 8); assert.equal(data.week.week, nextWeek);
  assert.match(text, new RegExp(`${month}월 ${day}일 주, \\S+ (다시 대답했습니다|대답이 없습니다)`), '첫 화면의 소식');
  if (data.week.back?.length) assert.ok(text.includes(`${month}월 ${day}일 주, ${data.week.back[0].name}`), '다시 대답한 산');
  assert.ok(text.includes(`산을 물은 AI 답 ${data.answers}편(${data.period})을 셌습니다`), '맞바꾸기의 기간과 분모');
  assert.match(text, new RegExp(`${quiet.name} ${quiet.total}편이래\\(${data.period}, 출처: GenRank.com\\)`), '보낼 문장'); assert.match(text, new RegExp(`${quiet.total} 편 ${quiet.name}[이가] 나온 AI 답`));
  assert.ok(quiet.name !== '월악산' || quiet.total >= 5, '5편을 더한 월악산');
});
test('API가 막혀도 멈추지 않고 까닭을 남김', (t) => {
  const { dir, log } = update(t, "() => [{ code: 'UNAUTHORIZED' }, 401]", null);
  assert.match(log, /다 받지 못했습니다: UNAUTHORIZED/); assert.deepEqual(weeksOf(dir), weeksOf(root));
  assert.equal(JSON.parse(read(dir, 'data/echo.json')).status.problem, 'UNAUTHORIZED');
});
