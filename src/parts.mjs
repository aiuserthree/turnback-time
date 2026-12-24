// 메아리와 길 추천의 글 조각. 빌드할 때 첫 HTML에 넣고, 브라우저에서 산이나 길을 바꾸면 같은 함수로 다시 그립니다.
import { dateLabel } from '../lib/plan.mjs';
import { categoryUrl, questionUrl } from '../lib/links.mjs';
import { esc, out, iga, eul, eun, shortDay } from '../lib/words.mjs';
import { UNIT } from './timing.mjs';
import { wall, wallRows } from './scene.mjs';
import { USUAL, compute, compareParts, coursesOf, friendText, lengthText, likest, safeHtml } from './trip.mjs';

export const mountainOf = (data, name) => data.mountains.find((m) => m.name === name);
export const quietOnes = (data) => data.mountains.filter((m) => m.quiet).reverse(); // 가장 덜 불린 산부터
export const LEAD = '<span>AI 답에 나온 횟수만큼 메아리가 돌아옵니다.</span> <span>대답이 드문 산에서 이번 주말 갈 길을 찾아보세요.</span>';
export const leadFor = (name) => `${eul(name)} 부르면 AI 답에 나온 횟수만큼 메아리가 돌아옵니다.`;
const source = (m) => out(m.page, '출처: GenRank.com');

// 「산을 물은 AI 답 289편 가운데 1편」. 편수는 늘 기간, 모든 답의 수와 함께 적습니다.
export const shareOf = (data, m) => `산을 물은 AI 답 ${data.answers}편${m.total ? ` 가운데 ${m.total}편` : `에 ${iga(m.name)} 없었습니다`}`;

// 메아리가 끝난 뒤 하늘에 적는 글. more는 이번 주 소식이나 지난번 부른 뒤의 편수처럼 덧붙일 한 문장입니다.
export function answerHtml(data, m, more = '') {
  return {
    name: m.total ? `<b>${m.total}</b><small>편이 불렀습니다</small>` : '대답이 없습니다',
    line: `${data.period}, ${shareOf(data, m)}. ${more || (m.only ? `${shortDay(m.only.week)} 주의 ${esc(m.only.ai)}입니다.` : m.total ? `메아리 하나가 답 ${UNIT}편입니다.` : '')} ${source(m)}`,
  };
}

// AI마다, 질문마다 몇 편인지와 세는 법
export function countHtml(data, m) {
  const rows = data.ais.flatMap((ai) => ai.names.map((name, i) => `<tr${i ? ' class="same"' : ''}><th scope="row">${esc(name)}${ai.names.length > 1 ? ` <small>${ai.short} 능선</small>` : ''}</th><td>${m.by[name] ?? 0}</td></tr>`)).join('');
  const asked = data.questions.map((q, i) => `<tr><th scope="row">${out(questionUrl(q.slug), esc(q.text))}</th><td>${m.asked[i]}</td></tr>`).join('');
  return `<p>${data.period}, ${shareOf(data, m)}. 가장 새 답은 ${shortDay(data.status.week)} 주에 잰 것입니다. ${source(m)}</p>`
    + (data.parks ? `<p>다르게 물으면 답도 달라집니다. 국립공원을 물은 「${out(questionUrl(data.parks.slug), esc(data.parks.text))}」의 답 ${data.parks.answers}편에서는 ${iga(m.name)} ${m.park}편에 나왔습니다. 이 답은 메아리에 더하지 않았습니다.</p>` : '')
    + (m.near ? `<p>산 이름 없이 ${m.name}의 명소만 말한 답이 ${m.near}편 더 있습니다. 이름을 부르지 않아 세지 않았습니다.</p>` : '')
    + `<details><summary>${m.name}, AI마다 질문마다 편수</summary><table><caption>AI마다 부른 답</caption><tbody>${rows}</tbody></table>`
    + `<table><caption>어느 질문의 답이었나</caption><tbody>${asked}</tbody></table></details>`;
}

// 가장 새 주의 소식 한 줄. 첫 화면에서 누르면 그 산을 부릅니다. 부를 산이 없으면 name이 비어 있습니다.
export function newsOf(data) {
  const { week, back, silent } = data.week;
  const when = `${shortDay(week)} 주`;
  const said = (name) => ({ name, more: `그 가운데 ${when}의 답이 ${mountainOf(data, name).weekly.at(-1)}편입니다.` });
  if (back?.length) return { ...said(back[0].name), text: `${when}, ${iga(back[0].name)} 다시 대답했습니다` };
  if (silent.length) return { ...said(silent[0].name), text: `${when}, ${eun(silent[0].name)} 대답이 없습니다` };
  return { name: '', more: '', text: `${when}, ${data.mountains.length}곳이 모두 대답했습니다` };
}

// 지난번 부른 뒤의 편수. 새 주가 들어왔을 때만 말합니다.
export const sinceText = ({ name, answers, n, whole }) => (n
  ? `${whole ? '지난번 부른 뒤, 최근' : '지난번 부른 뒤 새'} 답 ${answers}편 가운데 ${n}편이 ${eul(name)} 불렀습니다`
  : `${whole ? '지난번 부른 뒤, 최근' : '지난번 부른 뒤 새'} 답 ${answers}편에 ${iga(name)} 없었습니다`);

// 코스 화면 머리에 세우는 메아리. 이름 하나가 답 열 편입니다.
export const echoLine = (m) => `<p class="echoes" aria-hidden="true">${echoes(m.total).map((share) => `<span style="--e:${Math.sqrt(share).toFixed(2)}">${m.name}</span>`).join(' ')}</p>`;

// 이 기기에서 지난번에 부른 산과 그 뒤의 편수
export const mineHtml = (before) => before.map((x) => `<li><a href="./${x.slug}/index.html">${x.name}</a> <b>${x.answers ? `새 답 ${x.answers}편 중 ${x.n}편` : '새 답 없음'}</b><small>${shortDay(x.week)} 주까지 나온 답으로 불렀습니다</small></li>`).join('');

const echoes = (total) => Array.from({ length: Math.ceil(total / UNIT) }, (_, k) => Math.min(1, total / UNIT - k));
const lengthLine = (c) => `${lengthText(c)}${c.level ? `, 난이도 ${c.level}` : ''}`;

// 맞바꾸기: 늘 가던 길과 덜 불린 산의 비슷한 길. 걷는 만큼은 글로, 메아리는 같은 자로 그려 견줍니다.
export function routeHtml(data, { usual: usualId, quiet, date }, linkOf = () => '') {
  const usual = data.courses.find((c) => c.id === usualId);
  const found = likest(coursesOf(data, quiet), usual);
  const { course } = found;
  const s = { ...USUAL, course: course.id, date };
  const v = compute(data, s);
  const [old, now] = [mountainOf(data, usual.mountain), v.mountain];
  const c = compareParts(found, usual);
  const rows = Math.max(3, wallRows(old.name, echoes(old.total)), wallRows(now.name, echoes(now.total)));
  const count = (m) => `<p class="count">${out(m.page, `<b>${m.total}</b>편 <span>${iga(m.name)} 나온 AI 답</span><span class="sr">, GenRank.com에서 보기</span>`)}</p>`;
  return {
    v, s, usual,
    was: `<p class="len">${lengthLine(usual)}</p>${count(old)}${wall(old.name, echoes(old.total), rows)}`,
    is: `<h3>${now.name} ${esc(course.name)}</h3><p class="len">${lengthLine(course)}</p>${count(now)}${wall(now.name, echoes(now.total), rows)}`,
    hinge: `<p class="same">${c.equal ? '거리도 걷는 시간도 똑같습니다' : `${c.way} ${c.size}`}</p><p>${c.far ? '비슷한 길이 없어 가장 가까운 길을 골랐습니다. ' : ''}${c.level} 같은 길이라는 뜻은 아닙니다.</p>`,
    scale: `산을 물은 AI 답 ${data.answers}편(${data.period})을 셌습니다. 산 이름 하나가 답 ${UNIT}편이고, 남는 몫은 작은 글자입니다. ${out(categoryUrl, '출처: GenRank.com')}`,
    safe: safeHtml(data, v, s),
    message: friendText(data, found, usual, v, s, linkOf(course.id)),
    // 고요가 끝난 화면에 이어서 나오는 길
    found: `<p>${usual.mountain} ${esc(usual.name)} 대신</p><h2>${esc(course.name)}</h2><p class="same">${c.equal ? '똑같이 ' : ''}${lengthText(course)}</p>`
      + `<p>${c.far ? '비슷한 길이 없어 고른 가장 가까운 길. ' : ''}${c.equal ? '' : `${c.way} ${c.size}. `}${c.level}</p>`
      + `<p class="duel"><span>AI 답에 ${old.name}<b>${old.total}</b>편</span> <span>${now.name}<b>${now.total}</b>편</span></p>`,
    foundSay: `${usual.mountain} ${usual.name} 대신 ${now.name} ${course.name}. ${c.way} ${c.size}.`,
  };
}

export const dayRadios = (days, on) => days.map((d) => `<label><input type="radio" name="date" value="${d}"${d === on ? ' checked' : ''}>${dateLabel(d)}</label>`).join('');
