// 메아리와 길 추천의 글 조각. 빌드할 때 첫 HTML에 넣고, 브라우저에서 산이나 길을 바꾸면 같은 함수로 다시 그립니다.
import { dateLabel } from '../lib/plan.mjs';
import { categoryUrl, questionUrl } from '../lib/links.mjs';
import { esc, out, iga, eul, shortDay } from '../lib/words.mjs';
import { UNIT } from './timing.mjs';
import { USUAL, compute, coursesOf, compareText, friendText, goHtml, lengthText, likest } from './trip.mjs';

export const mountainOf = (data, name) => data.mountains.find((m) => m.name === name);
export const quietOnes = (data) => data.mountains.filter((m) => m.quiet).reverse(); // 가장 덜 불린 산부터
export const LEAD = 'AI 답에 나온 횟수만큼 메아리가 돌아옵니다. 대답이 드문 산에서 이번 주말 갈 길을 찾아보세요.';
export const leadFor = (name) => `${eul(name)} 부르면 AI 답에 나온 횟수만큼 메아리가 돌아옵니다.`;
const source = (m) => out(m.page, '출처: GenRank.com');

// 「산을 물은 AI 답 289편 가운데 1편」. 편수는 늘 기간, 모든 답의 수와 함께 적습니다.
export const shareOf = (data, m) => `산을 물은 AI 답 ${data.answers}편${m.total ? ` 가운데 ${m.total}편` : `에 ${iga(m.name)} 없었습니다`}`;

// 메아리가 끝난 뒤 하늘에 적는 글
export function answerHtml(data, m) {
  return {
    name: m.total ? `<b>${m.total}</b><small>편이 불렀습니다</small>` : '대답이 없습니다',
    line: `${data.period}, ${shareOf(data, m)}. ${m.only ? `${shortDay(m.only.week)} 주의 ${esc(m.only.ai)}입니다.` : m.total ? `메아리 하나가 답 ${UNIT}편입니다.` : ''} ${source(m)}`,
  };
}

// AI마다, 질문마다 몇 편인지와 세는 법
export function countHtml(data, m) {
  const rows = data.ais.flatMap((ai) => ai.names.map((name, i) => `<tr${i ? ' class="same"' : ''}><th scope="row">${esc(name)}${ai.names.length > 1 ? ` <small>${ai.short} 능선</small>` : ''}</th><td>${m.by[name] ?? 0}</td></tr>`)).join('');
  const asked = data.questions.map((q, i) => `<tr><th scope="row">${out(questionUrl(q.slug), esc(q.text))}</th><td>${m.asked[i]}</td></tr>`).join('');
  return `<table><caption>${m.name}, AI마다 부른 답</caption><tbody>${rows}</tbody></table>`
    + `<table><caption>${m.name}, 어느 질문의 답이었나</caption><tbody>${asked}</tbody></table>`
    + `<p class="from">${data.period}, ${shareOf(data, m)}. 가장 새 답은 ${shortDay(data.status.week)} 주에 잰 것입니다. ${source(m)}</p>`
    + (data.parks ? `<p>다르게 물으면 답도 달라집니다. 국립공원을 물은 「${out(questionUrl(data.parks.slug), esc(data.parks.text))}」의 답 ${data.parks.answers}편에서는 ${iga(m.name)} ${m.park}편에 나왔습니다. 이 답은 메아리에 더하지 않았습니다.</p>` : '')
    + (m.near ? `<p>산 이름 없이 ${m.name}의 명소만 말한 답이 ${m.near}편 더 있습니다. 이름을 부르지 않아 세지 않았습니다.</p>` : '');
}

// 늘 가던 길과 덜 불린 산의 비슷한 길
export function routeHtml(data, { usual: usualId, quiet, date }, linkOf = () => '') {
  const usual = data.courses.find((c) => c.id === usualId);
  const found = likest(coursesOf(data, quiet), usual);
  const s = { ...USUAL, course: found.course.id, date };
  const v = compute(data, s);
  const longest = Math.max(usual.km, found.course.km);
  const walk = (c, cls) => {
    const m = mountainOf(data, c.mountain);
    return `<div class="walk ${cls}"><p>${c.mountain} ${esc(c.name)}<span>${out(m.page, `AI 답 ${data.answers}편 중 ${m.total}편`)}</span></p><i style="--k:${(c.km / longest).toFixed(3)}"></i><small>${lengthText(c)}${c.level ? `, 난이도 ${c.level}` : ''}</small></div>`;
  };
  return {
    v, s, usual,
    pair: walk(usual, 'old') + walk(found.course, 'new'),
    alike: `${compareText(found, usual)} <small>AI 답은 ${data.period} 동안 모은 것입니다. ${out(categoryUrl, '출처: GenRank.com')}</small>`,
    go: goHtml(data, v, s),
    message: friendText(v, usual, s, linkOf(found.course.id)),
  };
}

export const dayRadios = (days, on) => days.map((d) => `<label><input type="radio" name="date" value="${d}"${d === on ? ' checked' : ''}>${dateLabel(d)}</label>`).join('');
