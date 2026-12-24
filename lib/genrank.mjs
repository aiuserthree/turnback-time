// GenRank API v2를 부르는 곳. 키는 환경 변수에서만 읽고, 어디에도 찍지 않습니다.
import fs from 'node:fs/promises';

export const SITE = 'https://www.genrank.com';
export const CATEGORY = 'places-travel-mountains';
export const QUESTIONS = [
  { slug: 'mountains-hiking-ko', text: '등산하기 가장 좋은 산은 어디인가?' },
  { slug: 'mountain-trails-beginners-ko', text: '초보자에게 가장 좋은 등산 코스는?' },
  { slug: 'travel-mountains-best-general', text: '단풍 구경하기 좋은 산 추천해 줘' },
  { slug: 'travel-mountains-best-general-2', text: '겨울 눈꽃 산행하기 좋은 산 어디야?' },
  { slug: 'hiking-destinations-breathtaking-ko', text: '경관이 가장 멋진 트레킹 명소는?' },
];
const BASE = `${SITE}/api/v2`;
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

export class GenRankError extends Error {
  constructor(status, code) { super(`GenRank ${status} ${code}`); this.status = status; this.code = code; }
}

export function createClient({ key, perMinute = 10, fetchImpl = fetch, wait = sleep, log = () => {} }) {
  if (!key) throw new Error('GENRANK_API_KEY가 없습니다.');
  const gap = Math.ceil(60000 / perMinute) + 200;
  let last = 0;
  let calls = 0;
  async function get(path, params = {}) {
    const url = new URL(BASE + path);
    for (const [k, v] of Object.entries({ language: 'ko', ...params })) if (v != null) url.searchParams.set(k, v);
    for (let attempt = 1; ; attempt += 1) {
      const pause = last + gap - Date.now();
      if (last && pause > 0) await wait(pause);
      last = Date.now();
      calls += 1;
      let res;
      try {
        res = await fetchImpl(url, { headers: { Authorization: `Bearer ${key}`, Accept: 'application/json' }, signal: AbortSignal.timeout(20000) });
      } catch (error) {
        if (attempt >= 3) throw new GenRankError(0, error.name === 'TimeoutError' ? 'TIMEOUT' : 'NETWORK');
        await wait(2000 * attempt);
        continue;
      }
      if (res.ok) {
        if (res.headers.get('x-genrank-stale')) log(`${path}: GenRank가 조금 오래된 값을 주었습니다.`);
        return res.json();
      }
      const body = await res.json().catch(() => ({}));
      const code = body.code ?? 'UNKNOWN';
      const retryAfter = Number(res.headers.get('retry-after')) || 5 * attempt;
      // 하루나 한 달 한도를 다 쓴 때는 기다려도 풀리지 않으니 바로 멈춥니다.
      if ((res.status === 429 && code !== 'QUOTA_EXCEEDED') || res.status === 503) {
        if (attempt < 3 && retryAfter <= 120) { await wait(retryAfter * 1000); continue; }
      }
      throw new GenRankError(res.status, code);
    }
  }
  return {
    calls: () => calls,
    // weeks를 주지 않으면 GenRank는 최근 4주만 돌려줍니다(1~26).
    runs: (weeks) => get('/runs', { weeks }),
    results: (slug, week) => get(`/questions/${encodeURIComponent(slug)}/results`, { week }),
    rankings: (week) => get(`/categories/${CATEGORY}/rankings`, { week, limit: 50 }),
  };
}

// 예시 응답을 같은 모양으로 돌려주는 가짜 연결. 키가 없을 때와 시험에 씁니다.
export function createSampleClient(dir) {
  const read = async (name) => JSON.parse(await fs.readFile(new URL(name, dir), 'utf8'));
  return {
    calls: () => 0,
    runs: () => read('runs.json'),
    results: async (slug, week) => {
      const body = await read('question-results.json');
      return { ...body, week_start: week ?? body.week_start, question: { ...body.question, slug } };
    },
    rankings: () => read('rankings.json'),
  };
}

export const completedWeeks = (body) =>
  [...new Set((body.runs ?? []).filter((r) => r.status === 'completed' && (r.language ?? 'ko') === 'ko').map((r) => r.week_start))].sort().reverse();

export const questionUrl = (slug) => `${SITE}/ko-kr/q/${slug}`;
export const mountainUrl = (name) => `${SITE}/ko-kr/e/${encodeURIComponent(name)}`;
export const categoryUrl = `${SITE}/ko-kr/c/${CATEGORY}`;
