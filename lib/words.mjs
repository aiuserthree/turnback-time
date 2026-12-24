// 글을 만들 때 쓰는 작은 것들. 빌드와 브라우저가 함께 씁니다.
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const out = (url, text) => `<a href="${url}" target="_blank" rel="noopener">${text}</a>`;

const last = (word) => (word.charCodeAt(word.length - 1) - 0xac00) % 28 > 0; // 받침이 있는지
export const iga = (word) => word + (last(word) ? '이' : '가');
export const eun = (word) => word + (last(word) ? '은' : '는');
export const eul = (word) => word + (last(word) ? '을' : '를');
export const gwa = (list) => list.reduce((text, word) => (text ? `${text}${last(text) ? '과' : '와'} ${word}` : word), '');

export const kstDay = (when = new Date()) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(new Date(when));
export const shortDay = (date) => `${Number(date.slice(5, 7))}월 ${Number(date.slice(8))}일`;
// 이른 주부터 늘어놓은 주의 이름. 사이에 빠진 주가 있으면 끝 주도 함께 적습니다.
export function period(weeks) {
  const [from, to] = [weeks[0], weeks.at(-1)];
  if (from === to) return `${shortDay(from)} 주`;
  const whole = (Date.parse(to) - Date.parse(from)) / 6048e5 + 1 === weeks.length;
  return whole ? `${shortDay(from)} 주부터 ${weeks.length}주` : `${shortDay(from)} 주와 ${shortDay(to)} 주 사이의 ${weeks.length}주`;
}
