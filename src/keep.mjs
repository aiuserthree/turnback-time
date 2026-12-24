// 다녀온 산. 이 기기에만 적어 둡니다.
const KEY = 'been';
export function been() {
  try { return JSON.parse(localStorage.getItem(KEY)) ?? []; } catch { return []; }
}
export function toggleBeen(slug) {
  const list = been();
  const next = list.includes(slug) ? list.filter((x) => x !== slug) : [...list, slug];
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* 저장을 막아 둔 브라우저 */ }
  return next.includes(slug);
}
