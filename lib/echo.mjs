// AI 답을 받아 산 이름이 나온 답을 셉니다. 화면에 나오는 편수는 모두 여기서 만든 data/echo.json에서 나옵니다.
// 답 원문은 저장하지 않고 찍지도 않습니다.
import fs from 'node:fs/promises';
import { QUESTIONS, GenRankError, completedWeeks } from './genrank.mjs';
import { LANDMARKS, MAIN, OTHERS } from './names.mjs';

export const RULE = 2; // 이름 찾는 규칙을 바꾸면 올립니다. 그러면 다음 갱신 때 앞 주도 다시 셉니다.
export const WEEKS = 8; // 화면에 쓰는 기간
const PATH = 'data/echo.json';
const NOTE = '산 이름이 나온 답을 센 값입니다. 우리가 센 것이고 GenRank.com의 결과가 아닙니다. weeks[].said[산][AI]는 그 산이 나온 질문의 번호(questions의 차례, 0부터)라서 길이가 곧 편수입니다. near는 산 이름 없이 그 산의 명소(봉우리, 절)만 나온 답이고 said에 넣지 않았습니다. listed는 GenRank가 뽑은 이름 목록으로 센 편수이며 견주는 데만 씁니다. reference는 산이 아니라 국립공원을 물은 질문이라 weeks에 더하지 않습니다. 이름이 나왔는지만 보므로 권했는지는 가리지 않습니다.';
const REFERENCE = { text: '경관이 가장 빼어난 국립공원은?', categories: ['places-travel-parks', 'places-travel'] };

// 「설악은」, 「설악, 오대」는 세고 「설악면」, 「설악 IC」, 「주왕계곡」은 세지 않습니다.
const JOSA = '(?:은|는|이|가|을|를|의|과|와|도|에|에서|으로|로|보다|처럼|부터|까지|만)';
const shortRe = (s) => `(?<![가-힣])[남내외북]?${s}(?=$|${JOSA}{0,2}(?![가-힣]))(?!\\s*(?:IC|나들목|워터피아|면(?![가-힣])))`;
const RULES = [...MAIN, ...OTHERS].map(({ name, full, short, elsewhere }) => ({
  name, elsewhere,
  find: new RegExp([full?.source ?? `${name}(?!맥)`, ...(short ? [shortRe(short)] : [])].join('|'), 'g'), // 태백산맥은 산이 아님
}));

// 답 끝에 붙는 인용 글 제목은 AI가 한 말이 아니라 뺍니다. 번호로 시작하는 줄, 그리고 API가 준 인용 제목과 같은 글을 지웁니다.
// 짧은 제목(「설악산 국립공원」)은 본문의 말과 가릴 수 없어 그대로 둡니다.
export function answerBody(text, citations = []) {
  let t = String(text ?? '').normalize('NFC').replace(/^\s*(?:[-*]\s*)?\[\d+\][:.]?\s.*$/gm, '');
  const titles = citations.map((c) => String(c?.title ?? '').normalize('NFC').trim()).filter((x) => x.length >= 15).sort((a, b) => b.length - a.length);
  for (const title of titles) t = t.replaceAll(title, ' ');
  return t.replace(/[*_`]/g, '');
}

// 글에 나온 산. 충남의 가야산처럼 이름이 같은 다른 산은 앞뒤 40자를 보고 뺍니다.
export const saidIn = (text) => RULES.filter(({ find, elsewhere }) => [...text.matchAll(find)].some((m) => {
  const around = text.slice(Math.max(0, m.index - 40), m.index + m[0].length + 40);
  return !(elsewhere?.there.test(around) && !elsewhere.here.test(around));
})).map(({ name }) => name);

// 한 주의 답을 받아 셉니다.
export async function countWeek(client, week, questions = QUESTIONS) {
  const row = { week_start: week, rule: RULE, answers: 0, models: [], missing: [], said: {}, near: {}, listed: {} };
  for (const [i, { slug }] of questions.entries()) {
    let body;
    try {
      body = await client.results(slug, week);
    } catch (error) {
      if (!(error instanceof GenRankError && error.status === 404)) throw error;
      row.missing.push({ question: slug, reason: error.code });
      continue;
    }
    const nameOf = new Map((body.models ?? []).map((m) => [m.model_id, m.name]));
    const responses = body.responses ?? [];
    for (const [id, model] of nameOf) if (!responses.some((r) => r.model_id === id)) row.missing.push({ question: slug, model, reason: 'absent' });
    for (const r of responses) {
      const model = nameOf.get(r.model_id) ?? r.model_id;
      let ai = row.models.find((m) => m.id === r.model_id);
      if (!ai) row.models.push(ai = { id: r.model_id, name: model, answers: 0 }); // 답이 0편인 AI도 0으로 남깁니다.
      if (r.status !== 'ok' || !r.response_text) { row.missing.push({ question: slug, model, reason: r.status === 'ok' ? 'empty' : r.status ?? 'empty' }); continue; }
      ai.answers += 1;
      row.answers += 1;
      const text = answerBody(r.response_text, r.citations ?? []);
      const said = saidIn(text);
      for (const name of said) ((row.said[name] ??= {})[model] ??= []).push(i);
      for (const [name, places] of Object.entries(LANDMARKS)) if (!said.includes(name) && places.test(text)) ((row.near[name] ??= {})[model] ??= []).push(i);
      for (const name of new Set((r.entities ?? []).flatMap((e) => saidIn(String(e.name ?? ''))))) row.listed[name] = (row.listed[name] ?? 0) + 1;
    }
  }
  return row;
}

async function findReference(client) {
  for (const key of REFERENCE.categories) {
    const body = await client.categoryQuestions(key).catch((error) => { if (error.status === 404) return {}; throw error; });
    const q = (body.questions ?? []).find((x) => x.text?.trim() === REFERENCE.text);
    if (q) return { question: { slug: q.slug, text: q.text }, weeks: [] };
  }
  return null;
}

export const byNewest = (list) => [...list].sort((a, b) => (a.week_start < b.week_start ? 1 : -1));
const has = (list, week) => list.some((w) => w.week_start === week && w.rule === RULE);
const put = (list, row) => byNewest([...list.filter((w) => w.week_start !== row.week_start), row]);

// 측정이 끝난 주 가운데 아직 세지 않은 주만 받아 더합니다.
// 도중에 막히면 센 주까지만 남기고, 새 주를 못 받은 까닭(problem)을 적습니다. 그 까닭은 화면 맨 위에 나옵니다.
export async function refresh(client, echo, now = new Date()) {
  const next = { questions: QUESTIONS, weeks: echo.weeks, reference: echo.reference, status: { ...echo.status, checked_at: now.toISOString(), problem: null } };
  let newest;
  let stopped = null;
  try {
    const weeks = completedWeeks(await client.runs(WEEKS + 1)).slice(0, WEEKS);
    [newest] = weeks;
    if (!newest) throw new GenRankError(404, 'NO_COMPLETED_WEEK');
    for (const week of weeks) {
      if (has(next.weeks, week)) continue;
      const row = await countWeek(client, week);
      if (!row.answers) continue; // 답이 모두 빈 주는 넣지 않고 다음에 다시 봅니다.
      next.weeks = put(next.weeks, row);
      next.status.fetched_at = now.toISOString();
    }
    next.reference ??= await findReference(client);
    for (const week of next.reference ? weeks : []) {
      if (!has(next.reference.weeks, week)) next.reference = { ...next.reference, weeks: put(next.reference.weeks, await countWeek(client, week, [next.reference.question])) };
    }
  } catch (error) {
    stopped = error instanceof GenRankError ? error.code : 'UNKNOWN';
  }
  if (!newest || !has(next.weeks, newest)) next.status.problem = stopped ?? 'NO_ANSWERS';
  return { echo: next, stopped };
}

export const readEcho = (root) => fs.readFile(new URL(PATH, root), 'utf8')
  .then(JSON.parse, (error) => { if (error.code === 'ENOENT') return { status: {}, weeks: [], reference: null }; throw error; });

// 산마다 한 줄이 되게 적어, 바뀐 곳이 커밋에서 바로 보이게 합니다.
export async function saveEcho(root, { status, weeks, reference }) {
  const out = { note: NOTE, status, questions: QUESTIONS, weeks, reference };
  const text = JSON.stringify(out, null, 1)
    .replace(/\[\s+((?:\d+,?\s*)+)\]/g, (_, list) => `[${list.replace(/\s+/g, '')}]`)
    .replace(/\{\n[^{}[\]]*\}/g, (s) => s.replace(/\s*\n\s*/g, ' ').replace(/^\{ | \}$/g, (x) => x.trim()))
    .replace(/\{\n(?:\s+"[^"]+": \[[\d,]+\],?\n)+\s*\}/g, (s) => s.replace(/\s*\n\s*/g, ' ').replace('{ ', '{').replace(' }', '}'));
  if (JSON.stringify(JSON.parse(text)) !== JSON.stringify(out)) throw new Error('echo.json을 적는 모양이 틀렸습니다.');
  await fs.writeFile(new URL(PATH, root), `${text}\n`);
}
