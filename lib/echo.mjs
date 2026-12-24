// 「메아리」 자료: 산마다, 주마다, AI마다 그 산이 나온 답을 셉니다.
// 답 글에서 산 이름을 찾은 값(said)을 화면에 쓰고, GenRank가 뽑은 이름 목록으로 센 값(listed)은 견주려고 함께 남깁니다.
// 답 원문은 저장하지 않고 찍지도 않습니다.
import fs from 'node:fs/promises';
import { QUESTIONS, GenRankError } from './genrank.mjs';
import { LANDMARKS, MAIN, OTHERS } from './names.mjs';
import { byNewest } from './weeks.mjs';

export const RULE = 2;
const PATH = 'data/echo.json';
const NOTE = '산 이름이 나온 답을 센 값입니다. 우리가 센 것이고 GenRank.com의 결과가 아닙니다. weeks[].said[산][AI]는 그 산이 나온 질문의 번호(questions의 차례, 0부터)라서 길이가 곧 횟수입니다. near는 산 이름 없이 그 산의 명소(봉우리, 절)만 나온 답이고 said에 넣지 않았습니다. listed는 GenRank가 뽑은 이름 목록으로 센 편수이며 견주는 데만 씁니다. reference는 산이 아니라 국립공원을 물은 질문이라 weeks에 더하지 않습니다. 이름이 나왔는지만 보므로 권했는지는 가리지 않습니다.';
// 화면을 읽어 찾은 참고 질문. 슬러그는 API로 찾아 data/echo.json에 적어 둡니다.
const REFERENCE = { text: '경관이 가장 빼어난 국립공원은?', categories: ['places-travel-parks', 'places-travel'] };

// 「설악은」, 「설악, 오대」는 세고 「설악면」, 「설악 IC」, 「주왕계곡」은 세지 않습니다.
const JOSA = '(?:은|는|이|가|을|를|의|과|와|도|에|에서|으로|로|보다|처럼|부터|까지|만)';
const shortRe = (s) => new RegExp(`(?<![가-힣])[남내외북]?${s}(?=$|${JOSA}{0,2}(?![가-힣]))(?!\\s*(?:IC|나들목|워터피아|면(?![가-힣])))`, 'g');
const RULES = [...MAIN, ...OTHERS].map((m) => ({
  ...m,
  full: new RegExp((m.full ?? new RegExp(`${m.name}(?!맥)`)).source, 'g'), // 태백산맥, 소백산맥은 산이 아님
  short: m.short ? shortRe(m.short) : null,
}));
const TRAIL = /^\s*(?:국립공원)?\s*(?:둘레길|자락길)/;

// 답 끝에 붙는 인용 글 제목은 AI가 한 말이 아니라 뺍니다. 번호로 시작하는 줄, 그리고 API가 준 인용 제목과 같은 글을 지웁니다.
// 짧은 제목(「설악산 국립공원」)은 본문의 말과 가릴 수 없어 두고 봅니다.
export function answerBody(text, citations = []) {
  let t = String(text ?? '').normalize('NFC').replace(/^\s*(?:[-*]\s*)?\[\d+\][:.]?\s.*$/gm, '');
  const titles = citations.map((c) => String(c?.title ?? '').normalize('NFC').trim()).filter((x) => x.length >= 15).sort((a, b) => b.length - a.length);
  for (const title of titles) t = t.replaceAll(title, ' ');
  return t.replace(/[*_`]/g, '');
}

// 글에 나온 산과, 어떻게 나왔는지: full(온 이름), short(짧은 이름만), trail(둘레길로만). other는 이름이 같은 다른 산이라 뺀 것
export function findMountains(t) {
  const out = {};
  for (const { name, full, short, elsewhere } of RULES) {
    const hits = [...t.matchAll(full)].map((m) => ({ from: m.index, to: m.index + m[0].length, how: 'full' }));
    if (short) hits.push(...[...t.matchAll(short)].map((m) => ({ from: m.index, to: m.index + m[0].length, how: 'short' })));
    const here = hits.filter(({ from, to }) => {
      if (!elsewhere) return true;
      const near = t.slice(Math.max(0, from - 40), to + 40);
      return !(elsewhere.there.test(near) && !elsewhere.here.test(near));
    });
    if (!here.length) { if (hits.length) out[name] = 'other'; continue; }
    const whole = here.filter((h) => h.how === 'full');
    if (!whole.length) out[name] = 'short';
    else out[name] = whole.every((h) => TRAIL.test(t.slice(h.to))) ? 'trail' : 'full';
  }
  return out;
}
export const saidIn = (text) => Object.entries(findMountains(text)).filter(([, how]) => how !== 'other').map(([name]) => name);

// 한 주를 셉니다. check는 규칙을 살피는 데 쓰는 이름과 수뿐이고 파일에는 남기지 않습니다.
export async function collectEcho(client, week, questions = QUESTIONS) {
  const row = { week_start: week, rule: RULE, answers: 0, models: [], missing: [], said: {}, near: {}, listed: {} };
  const check = [];
  for (const [i, { slug }] of questions.entries()) {
    let body;
    try {
      body = await client.results(slug, week);
    } catch (error) {
      if (error instanceof GenRankError && error.status === 404) { row.missing.push({ question: slug, reason: error.code }); continue; }
      throw error;
    }
    const nameOf = new Map((body.models ?? []).map((m) => [m.model_id, m.name]));
    const answered = new Set((body.responses ?? []).map((r) => r.model_id));
    for (const [id, name] of nameOf) if (!answered.has(id)) row.missing.push({ question: slug, model: name, reason: 'absent' });
    for (const r of body.responses ?? []) {
      const model = nameOf.get(r.model_id) ?? r.model_id;
      let m = row.models.find((x) => x.id === r.model_id);
      if (!m) row.models.push(m = { id: r.model_id, name: model, answers: 0 }); // 답이 0편인 AI도 0으로 남깁니다.
      if (r.status !== 'ok' || !r.response_text) { row.missing.push({ question: slug, model, reason: r.status === 'ok' ? 'empty' : r.status ?? 'empty' }); continue; }
      m.answers += 1;
      row.answers += 1;
      const text = answerBody(r.response_text, r.citations ?? []);
      const found = findMountains(text);
      const raw = findMountains(String(r.response_text).replace(/[*_`]/g, ''));
      const names = (r.entities ?? []).map((e) => String(e.name ?? ''));
      const listed = new Set(names.flatMap(saidIn));
      for (const { name } of RULES) {
        const how = found[name];
        const said = Boolean(how) && how !== 'other';
        if (said) ((row.said[name] ??= {})[model] ??= []).push(i);
        if (listed.has(name)) row.listed[name] = (row.listed[name] ?? 0) + 1;
        if (how && how !== 'full') check.push({ week, model, name, kind: how });
        if (!found[name] && raw[name] && raw[name] !== 'other') check.push({ week, model, name, kind: 'titleOnly' });
        if (said && !listed.has(name)) check.push({ week, model, name, kind: 'textOnly' });
        if (!said && listed.has(name)) check.push({ week, model, name, kind: 'listOnly' });
        if (!said && LANDMARKS[name]?.test(text)) ((row.near[name] ??= {})[model] ??= []).push(i);
      }
      for (const n of new Set(names)) if (/(?:산|악|봉)$/.test(n) && !saidIn(n).length) check.push({ week, model, name: n, kind: 'unknown' });
    }
  }
  return { row, check };
}

export async function findReference(client) {
  for (const key of REFERENCE.categories) {
    const body = await client.categoryQuestions(key).catch((error) => { if (error instanceof GenRankError && error.status === 404) return {}; throw error; });
    const q = (body.questions ?? []).find((x) => x.text?.trim() === REFERENCE.text);
    if (q) return { slug: q.slug, text: q.text };
  }
  return null;
}

const saveable = (row) => row.answers > 0;
// 없는 주만 받습니다. recount이면 옛 규칙으로 센 주도 다시 받습니다. 도중에 막히면 센 주까지만 넣고 까닭을 돌려줍니다.
export async function addWeeks(client, echo, weeks, { recount = false } = {}) {
  const check = [];
  const added = [];
  const have = (list, week) => list.some((w) => w.week_start === week && (!recount || w.rule === RULE));
  const put = (list, row) => byNewest([...list.filter((w) => w.week_start !== row.week_start), row]);
  let stopped = null;
  try {
    for (const week of weeks) {
      if (have(echo.weeks, week)) continue;
      const got = await collectEcho(client, week);
      if (!saveable(got.row)) continue;
      echo.weeks = put(echo.weeks, got.row);
      check.push(...got.check);
      added.push(week);
    }
    if (weeks.some((week) => !echo.reference || !have(echo.reference.weeks, week))) {
      echo.reference ??= await findReference(client).then((question) => question && { question, weeks: [] });
      for (const week of echo.reference ? weeks : []) {
        if (have(echo.reference.weeks, week)) continue;
        echo.reference.weeks = put(echo.reference.weeks, (await collectEcho(client, week, [echo.reference.question])).row);
      }
    }
  } catch (error) {
    stopped = error instanceof GenRankError ? error.message : error.name;
  }
  return { echo, added, check, stopped };
}

// 최근 n주를 합칩니다. 19곳은 0편이어도 나옵니다.
export function sumEcho(list, n = Infinity) {
  const weeks = byNewest(list).slice(0, n);
  if (!weeks.length) return null;
  const names = [...new Set([...MAIN.map((m) => m.name), ...weeks.flatMap((w) => Object.keys(w.said))])];
  const mountains = names.map((name) => {
    const by = {};
    for (const w of weeks) for (const [model, q] of Object.entries(w.said[name] ?? {})) by[model] = (by[model] ?? 0) + q.length;
    return {
      name, answers: Object.values(by).reduce((a, b) => a + b, 0), listed: weeks.reduce((a, w) => a + (w.listed[name] ?? 0), 0),
      near: weeks.reduce((a, w) => a + Object.values(w.near?.[name] ?? {}).flat().length, 0),
      weeks: weeks.filter((w) => w.said[name]).map((w) => w.week_start), models: by,
    };
  }).sort((a, b) => b.answers - a.answers || a.name.localeCompare(b.name, 'ko'));
  const models = {};
  for (const w of weeks) for (const m of w.models) models[m.name] = (models[m.name] ?? 0) + m.answers;
  return { from: weeks.at(-1).week_start, to: weeks[0].week_start, weeks: weeks.length, answers: weeks.reduce((a, w) => a + w.answers, 0), models, mountains };
}
// 이 산들 가운데 하나라도 나온 답의 수
export function anyOf(list, names) {
  let n = 0;
  for (const w of list) n += new Set(names.flatMap((name) => Object.entries(w.said[name] ?? {}).flatMap(([model, q]) => q.map((i) => `${model}/${i}`)))).size;
  return n;
}

// 공단 파일의 코스 수(뺀 코스도 셈)와 이 누리집에 실은 코스 수
export function courseCounts({ courses, skipped }) {
  const own = (name) => courses.filter((c) => c.mountain === name).length;
  const file = (name) => skipped.flatMap((s) => s.names).filter((n) => n.startsWith(`${name} `)).length + courses.filter((c) => c.mountain === name && !c.id.startsWith('halla/')).length;
  return MAIN.map(({ name }) => ({ name, courses: own(name), fileCourses: name === '한라산' ? null : file(name) })); // 한라산은 공단 파일에 없음
}

export const readEcho = (root) => fs.readFile(new URL(PATH, root), 'utf8').then(JSON.parse, (error) => { if (error.code === 'ENOENT') return { weeks: [], reference: null }; throw error; });
// 산마다 한 줄이 되게 적어, 바뀐 곳이 커밋에서 바로 보이게 합니다.
export async function saveEcho(root, echo, courses) {
  const out = { note: NOTE, questions: QUESTIONS, mountains: courseCounts(courses), others: OTHERS.map(({ name, park }) => ({ name, park })), weeks: echo.weeks, reference: echo.reference };
  const text = JSON.stringify(out, null, 1)
    .replace(/\[\s+((?:\d+,?\s*)+)\]/g, (_, list) => `[${list.replace(/\s+/g, '')}]`) // 숫자 목록
    .replace(/\{\n[^{}[\]]*\}/g, (s) => s.replace(/\s*\n\s*/g, ' ').replace(/^\{ | \}$/g, (x) => x.trim())) // 속이 단순한 묶음
    .replace(/\{\n(?:\s+"[^"]+": \[[\d,]+\],?\n)+\s*\}/g, (s) => s.replace(/\s*\n\s*/g, ' ').replace('{ ', '{').replace(' }', '}'));
  if (JSON.stringify(JSON.parse(text)) !== JSON.stringify(out)) throw new Error('echo.json을 적는 모양이 틀렸습니다.');
  await fs.writeFile(new URL(PATH, root), `${text}\n`);
}
