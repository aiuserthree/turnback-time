// 이 기기에만 적어 두는 것: 다녀온 산, 부른 산. 밖으로 보내지 않습니다. 저장을 막아 둔 브라우저에서는 없는 것으로 봅니다.
const BEEN = 'been';
const CALLED = 'mountain-called'; // { 산: 그때 가장 새 주 }
const load = (key, empty) => {
  try {
    const kept = JSON.parse(localStorage.getItem(key));
    return kept && Array.isArray(kept) === Array.isArray(empty) && typeof kept === 'object' ? kept : empty;
  } catch { return empty; }
};
const save = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* 저장을 막아 둔 브라우저 */ } };

export const been = () => load(BEEN, []);
export function toggleBeen(slug) {
  const list = been();
  const next = list.includes(slug) ? list.filter((x) => x !== slug) : [...list, slug];
  save(BEEN, next);
  return next.includes(slug);
}

export const calledBefore = () => load(CALLED, {});
export const keepCalled = (slug, week) => { const all = calledBefore(); delete all[slug]; save(CALLED, { ...all, [slug]: week }); };
export function forgetCalled() { try { localStorage.removeItem(CALLED); } catch { /* 저장을 막아 둔 브라우저 */ } }

// 지난번 부른 뒤에 새로 잰 주의 답과, 그 가운데 그 산이 나온 답. 마지막에 부른 산부터 돌려줍니다.
export function sinceCalled(data, called) {
  return Object.entries(called).reverse().flatMap(([slug, week]) => {
    const m = data.mountains.find((x) => x.slug === slug);
    if (!m || !/^\d{4}-\d\d-\d\d$/.test(week)) return [];
    const late = data.weeks.map((w, i) => ({ ...w, n: m.weekly[i] })).filter((w) => w.start > week);
    return [{ name: m.name, slug, week, answers: late.reduce((n, w) => n + w.answers, 0), n: late.reduce((n, w) => n + w.n, 0), whole: late.length === data.weeks.length }];
  });
}
