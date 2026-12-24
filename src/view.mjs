// 화면에 넣는 글 조각. 빌드할 때 첫 HTML에 넣고, 브라우저에서 값이 바뀌면 같은 함수로 다시 그립니다.
import { PACES, clock, span, dateLabel, legs, gateFor, makePlan, rounded, floor5, ceil5 } from '../lib/plan.mjs';
import { sunTimes } from '../lib/sun.mjs';
import { mountainUrl, questionUrl } from '../lib/links.mjs';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const eul = (word) => ((word.charCodeAt(word.length - 1) - 0xac00) % 28 ? '을' : '를');
export const shortDate = (iso) => { const [, m, d] = iso.split('-').map(Number); return `${m}월 ${d}일`; };
export const EXAMPLE = '<span class="ex">예시</span>';

export function compute(site, s) {
  const course = site.courses.find((c) => c.id === s.course);
  const mountain = site.mountains.find((m) => m.name === course.mountain);
  const sun = sunTimes(s.date, mountain.lat, mountain.lon);
  const leg = legs(course, s.pace, s.ratio);
  const gate = gateFor(course, s.date);
  const plan = makePlan({ ...sun, depart: s.depart, ...leg, margin: s.margin, gate });
  return { course, mountain, gate, plan, r: rounded(plan) };
}

const dayTrip = (v) => v.r.latestDepart >= Math.max(v.gate?.open ?? 0, 0);
export const official = (c) => `${c.loop ? '다녀오는 데 모두' : '편도'} ${span(c.minutes)}`;
export const facts = (c) => `${c.from ? `${c.from}에서 ` : ''}${c.goal}, ${c.km}km. 공식 소요시간 ${official(c)}`;
const total = (c) => (c.loop ? c.minutes : c.minutes * 2);
const byTotal = (a, b) => total(a) - total(b) || a.name.localeCompare(b.name, 'ko');
export const coursesOf = (site, name) => site.courses.filter((c) => c.mountain === name).sort(byTotal);
// 산의 대표 코스. 따로 정하지 않은 산은 자료의 첫 코스
export const mainCourse = (site, m) => site.courses.find((c) => c.id === `${m.slug}/${m.main}`) ?? site.courses.find((c) => c.mountain === m.name);
export const courseOptions = (site, name, on) => coursesOf(site, name).map((c) => `<option value="${c.id}"${c.id === on ? ' selected' : ''}>${esc(c.name)} - ${span(total(c))}</option>`).join('');
export function mountainOptions(site, on) {
  const { answers } = site.genrank.count;
  const option = (m) => `<option value="${esc(m.name)}"${m.name === on ? ' selected' : ''}>${esc(m.name)}${m.said ? ` - AI 답 ${answers.length}편 중 ${m.said}편` : ''}</option>`;
  const named = site.mountains.filter((m) => m.said);
  const rest = site.mountains.filter((m) => !m.said);
  return `${named.length ? `<optgroup label="AI 답에 나온 산">${named.map(option).join('')}</optgroup>` : ''}${rest.length ? `<optgroup label="그 밖의 산">${rest.map(option).join('')}</optgroup>` : ''}`;
}

// 지난 마감. 들머리 마감이 먼저고, 없으면 길 중간 통제지점입니다.
function shut(v) {
  const { gate, plan } = v;
  if (!plan.gateClosed) return null;
  return gate.close != null && plan.depart >= gate.close ? { point: gate.point, close: gate.close } : gate.check;
}

export function answerText(v) {
  const { plan, r, course } = v;
  const early = dayTrip(v)
    ? `${course.goal}까지 다녀오려면 늦어도 ${clock(r.latestDepart)}에는 나서야 합니다.`
    : `이날 이 빠르기로는 ${course.goal}까지 다녀올 수 없습니다.`;
  const closed = shut(v);
  if (closed) {
    // 계산 결과보다 입산 마감이 먼저입니다.
    return {
      label: `${clock(plan.depart)} 출발은 늦었습니다`, big: `입산 마감 ${clock(closed.close)} 지남`, stay: true, closed: true,
      sub: `공식 표의 입산 마감(${closed.point})이 지난 출발이라 오르지 않는 편이 낫습니다. ${early}`,
    };
  }
  if (plan.kind === 'goal') {
    return {
      label: '늦어도 이때 돌아서기', big: clock(r.turn),
      sub: `${course.goal}까지 ${clock(r.arrive)}쯤 닿습니다. 더 머물고 싶어도 ${clock(r.turn)}에는 내려오기 시작하세요.${plan.cappedByOfficial ? ' 공식 표에서 내려가라고 한 시각에 맞췄습니다.' : ''}`,
    };
  }
  const blocked = plan.stoppedAtCheck ? `${plan.check.point}에 마감 ${clock(plan.check.close)} 전에 닿지 못합니다. ` : '';
  if (plan.kind === 'partial') {
    return {
      label: '늦어도 이때 돌아서기', big: clock(r.turn),
      sub: blocked
        ? `${blocked}${course.goal}까지는 못 가고 거기서 돌아서야 합니다. 산 아래에는 ${clock(r.back)}쯤 닿습니다. ${early}`
        : `${course.goal}까지는 못 갑니다. 길의 ${r.percent}%쯤에서 돌아서야 ${clock(r.back)}까지 내려옵니다. ${early}`,
    };
  }
  const why = blocked || (plan.turn <= plan.depart ? '나설 때 이미 돌아설 시각이 지났습니다. ' : '길의 절반도 못 가서 돌아서야 합니다. ');
  return { label: `${clock(plan.depart)} 출발은 늦었습니다`, big: '오르지 않는 편이 낫습니다', stay: true, sub: `${why}${early}` };
}

// 출발 시각 바로 아래에 늘 보이는 입산 마감 한 줄
export function gateLine(v) {
  const { gate, plan } = v;
  const closed = shut(v);
  if (closed) return { closed: true, at: closed.close, text: `${closed.point} 입산 마감 ${clock(closed.close)}이 지난 출발입니다.` };
  if (gate?.close == null && !gate?.check) return { closed: false, at: null, text: '이 코스의 입산 마감은 공식 안내에서 확인하세요.' };
  const parts = [];
  if (gate.close != null) parts.push(`입산 마감 ${clock(gate.close)} (${gate.point}${gate.mid ? ', 길 중간' : ''})`);
  if (gate.check) parts.push(`길 중간 ${gate.check.point} 마감 ${clock(gate.check.close)}, 이 출발로는 ${clock(ceil5(plan.check.at))}쯤 닿음`);
  return { closed: false, at: gate.close ?? gate.check.close, text: parts.join('. ') };
}

export function stepsHtml(v) {
  const { plan, r, course } = v;
  const row = (time, what, cls = '') => `<li${cls ? ` class="${cls}"` : ''}><b>${time}</b><span>${what}</span></li>`;
  if (plan.kind === 'stay') {
    const closed = shut(v);
    return [
      ...(closed ? [[closed.close, `${esc(closed.point)} 입산 마감`, 'on']] : []),
      ...(dayTrip(v) ? [[r.latestDepart, `${esc(course.goal)}까지 가려면 늦어도 나설 시각`, closed ? '' : 'on']] : []),
      [plan.depart, '고른 출발 시각'], [r.deadline, '산 아래에 있어야 할 시각'], [r.sunset, '해 짐'],
    ].sort((a, b) => a[0] - b[0]).map(([t, what, cls]) => row(clock(t), what, cls)).join('');
  }
  const pass = plan.check && !plan.stoppedAtCheck && plan.check.at < plan.turn;
  return row(clock(plan.depart), '출발')
    + (pass ? row(clock(ceil5(plan.check.at)), `${esc(plan.check.point)} 지나기 (마감 ${clock(plan.check.close)})`) : '')
    + (plan.kind === 'goal' ? row(clock(r.arrive), `${esc(course.goal)} 도착`) : '')
    + row(clock(r.turn), plan.kind === 'goal' ? '늦어도 돌아서기' : plan.stoppedAtCheck ? `${esc(plan.check.point)} 앞에서 돌아서기` : `길의 ${r.percent}%쯤에서 돌아서기`, 'on')
    + row(clock(r.back), '산 아래 도착') + row(clock(r.sunset), '해 짐');
}

export function notesHtml(site, v, s) {
  const { plan, gate, course } = v;
  const out = [];
  if (plan.beforeSunrise) out.push(`해 뜨는 시각은 ${clock(Math.round(plan.sunrise))}입니다. 어두울 때 나서니 머리전등이 필요합니다.`);
  if (plan.gateNotOpen) out.push(`공식 표의 입산 시작은 ${clock(gate.open)}입니다. 그 전에는 들어갈 수 없습니다.`);
  if (gate) {
    const from = site.gates[course.gate.src];
    out.push(`입산 마감은 ${gate.season === 'winter' ? '동절기' : '하절기'} 값입니다. 출처: <a href="${from.url}" target="_blank" rel="noopener">${esc(from.name)}</a>(${esc(from.asOf)}). 날씨에 따라 더 일찍 닫힐 수 있습니다.`);
  }
  if (gate?.check) out.push(`${esc(gate.check.point)}까지는 공식 시간으로 ${span(gate.check.reach)} 걸립니다.`);
  if (course.loop) out.push('다녀오는 시간 전체만 적힌 코스라 절반을 가는 시간으로 봅니다.');
  const month = Number(s.date.slice(5, 7));
  if ((month >= 11 || month <= 3) && s.margin < 120) out.push('겨울에는 산그늘이 먼저 지고 눈길에서 느려집니다. <button type="button" class="link" data-margin="120">여유를 2시간으로 바꾸기</button>');
  return out.map((t) => `<li>${t}</li>`).join('');
}

export function sumHtml(v, s) {
  const { plan, r, course } = v;
  const pace = PACES.find((p) => p.key === s.pace);
  const base = `<p>공식 소요시간은 ${official(course)}입니다. ${course.loop ? '그 절반에' : '여기에'} 걷는 빠르기(${pace.label}, ${pace.factor}배)를 곱해 가는 데 ${span(plan.up)}, 내려오는 데 ${span(plan.down)}으로 봅니다.</p>`;
  if (plan.kind === 'goal') {
    return `${base}<p class="sum">해 지는 ${clock(r.sunset)} - 여유 ${span(plan.margin)} - 내려오는 ${span(plan.down)} = <b>${clock(Math.floor(plan.deadline - plan.down))}</b></p>${plan.cappedByOfficial ? `<p>공식 표에서 이보다 이른 ${clock(plan.turn)}에 내려가라고 해서 그 시각을 씁니다.</p>` : ''}`;
  }
  if (plan.kind === 'partial') {
    if (plan.stoppedAtCheck) return `${base}<p class="sum">출발 ${clock(plan.depart)} + ${esc(plan.check.point)}까지 ${span(plan.check.up)} = <b>${clock(Math.floor(plan.check.at))}</b></p><p>공식 표의 마감 ${clock(plan.check.close)}보다 늦어 거기서 돌아섭니다.</p>`;
    return `${base}<p class="sum">해 지는 ${clock(r.sunset)} - 여유 ${span(plan.margin)} - 걸어온 만큼 내려오는 ${span(plan.fraction * plan.down)} = <b>${clock(Math.floor(plan.turn))}</b></p>`;
  }
  return `${base}<p class="sum">해 지는 ${clock(r.sunset)} - 여유 ${span(plan.margin)} = 산 아래에 있어야 할 <b>${clock(Math.floor(plan.deadline))}</b></p>`;
}

export function shorterHtml(site, s, v) {
  const list = site.courses
    .filter((c) => c.mountain === v.course.mountain && c.id !== v.course.id)
    .map((c) => ({ c, w: compute(site, { ...s, course: c.id }) }))
    .filter(({ w }) => w.plan.kind === 'goal' && w.plan.up + w.plan.down < v.plan.up + v.plan.down)
    .sort((a, b) => (b.w.plan.up + b.w.plan.down) - (a.w.plan.up + a.w.plan.down))
    .slice(0, 4);
  if (!list.length) return `<p>${clock(s.depart)}에 나서서 끝까지 다녀올 수 있는 더 짧은 코스가 이 산에는 없습니다. 더 일찍 나서거나 <a href="#all">다른 산</a>을 골라 보세요.</p>`;
  return `<ul class="courses">${list.map(({ c, w }) => `<li><button type="button" data-course="${c.id}"><b>${esc(c.name)}</b><span>${esc(c.goal)}까지 다녀오는 데 ${span(w.plan.up + w.plan.down)}, 늦어도 ${clock(w.r.turn)}에 돌아서기</span></button></li>`).join('')}</ul>`;
}

export function monthsHtml(site, s) {
  const year = Number(s.date.slice(0, 4));
  const rows = Array.from({ length: 12 }, (_, i) => {
    const date = `${year}-${String(i + 1).padStart(2, '0')}-15`;
    const v = compute(site, { ...s, date });
    const now = i + 1 === Number(s.date.slice(5, 7));
    return `<tr${now ? ' class="now"' : ''}><th scope="row">${i + 1}월</th><td>${clock(v.r.sunset)}</td><td>${dayTrip(v) ? clock(v.r.latestDepart) : '하루에 어려움'}</td><td>${dayTrip(v) ? clock(floor5(Math.min(v.plan.deadline - v.plan.down, v.gate?.leaveBy ?? Infinity))) : '-'}</td></tr>`;
  }).join('');
  return rows;
}

export function officialHtml(site, v) {
  const links = [...v.mountain.official, ...(v.mountain.agency === 'jeju' ? [] : site.officialKnps)];
  return links.map(([name, url]) => `<li><a href="${url}" target="_blank" rel="noopener">${esc(name)}</a></li>`).join('');
}

// GenRank 숫자 옆에 붙이는 출처. 그 숫자가 나온 산 순위, 산, 질문 화면으로 바로 갑니다.
export function sourceHtml({ ranking, count }, { mountain, questions = true } = {}) {
  const link = (url, text) => `<a href="${url}" target="_blank" rel="noopener">${text}</a>`;
  const parts = [link(ranking.url, 'GenRank.com 산 순위')];
  if (ranking.ranks[mountain]) parts.push(link(mountainUrl(mountain), esc(mountain)));
  if (questions) parts.push(`질문 ${count.questions.map((q, i) => link(questionUrl(q.slug), `<span class="sr">${esc(q.text)} </span>${i + 1}`)).join(' ')}`);
  return `<span class="from">출처: ${parts.join(', ')}</span>`;
}

export function rankHtml(site, v) {
  const { ranking, count, sample } = site.genrank;
  const { name } = v.mountain;
  const rank = ranking.ranks[name];
  const said = count.answers.filter((a) => a.mountains.includes(name)).length;
  const place = rank ? `AI가 권한 산 ${rank}위` : Object.keys(ranking.ranks).length ? 'AI가 권한 산 50위 안에는 없음' : '순위에 여기 실린 산이 없음';
  return `${place}${sample ? ` ${EXAMPLE}` : ''}, AI 답 ${count.answers.length}편 가운데 ${said}편에 나옴 (${ranking.week_start} 주)<br>${sourceHtml(site.genrank, { mountain: name })}`;
}

export function mountainCountHtml(site, v) {
  const { count } = site.genrank;
  const said = count.answers.filter((a) => a.mountains.includes(v.mountain.name));
  const name = `${esc(v.mountain.name)}${eul(v.mountain.name)}`;
  const n = said.filter((a) => a.descend).length;
  const what = said.length ? `${said.length}편이고, 그 가운데 내려올 시각을 말한 답은 <b>${n}편</b>입니다.` : '없었습니다.';
  return `${shortDate(count.week_start)} 주에 ${name} 말한 답은 ${what}<br>${sourceHtml(site.genrank, { mountain: v.mountain.name })}`;
}

// AI 순위에 있는 산마다, 고른 날짜와 빠르기로 대표 코스를 다녀오려면 늦어도 몇 시에 나서야 하는지
export function ranked(site, s) {
  const { ranks } = site.genrank.ranking;
  return site.mountains.filter((m) => ranks[m.name])
    .map((m) => ({ m, rank: ranks[m.name], v: compute(site, { ...s, course: mainCourse(site, m).id }) }))
    .map((x) => ({ ...x, last: dayTrip(x.v) ? x.v.r.latestDepart : null }))
    .sort((a, b) => a.rank - b.rank);
}
export function rankedHtml(site, s, root = './') {
  const { ranking } = site.genrank;
  const list = ranked(site, s);
  // 순위가 빈 채로 와도 여기로 옵니다.
  if (!list.length) return `<p class="lead">${ranking.week_start} 주 순위에서 여기 실린 산을 찾지 못했습니다. 산과 코스는 위에서 그대로 고를 수 있습니다.</p><p>${sourceHtml(site.genrank, { questions: false })}</p>`;
  const late = list.filter((x) => x.last == null || x.last < 540).length;
  const lead = late
    ? `<p class="lead"><b>${list.length}곳 가운데 ${late}곳</b>은 ${dateLabel(s.date)} 아침 9시에 나서면 대표 코스의 목적지까지 다녀올 수 없습니다.</p>`
    : `<p class="lead">${dateLabel(s.date)}에는 <b>${list.length}곳 모두</b> 아침 9시에 나서도 대표 코스의 목적지까지 다녀올 수 있습니다.</p>`;
  const rows = list.map(({ m, rank, v, last }) => `<tr><td><a href="${mountainUrl(m.name)}" target="_blank" rel="noopener" aria-label="GenRank.com ${esc(m.name)} ${rank}위">${rank}위</a></td><th scope="row"><a href="${root}${m.slug}/index.html">${esc(m.name)}</a><small>${esc(v.course.name)}</small></th><td class="t${last != null && last < 540 ? ' early' : ''}">${last == null ? '하루에 어려움' : clock(last)}</td></tr>`).join('');
  return `${lead}<table id="rt"><caption class="sr">AI가 권한 산과 늦어도 나설 시각</caption><thead><tr><th scope="col"><a href="${ranking.url}" target="_blank" rel="noopener"><span class="sr">GenRank.com 산 </span>AI 순위</a></th><th scope="col">산</th><th scope="col">늦어도 출발</th></tr></thead><tbody>${rows}</tbody></table>`;
}

export function shareText(v, s, url) {
  const { plan, r, course, mountain } = v;
  if (plan.kind === 'stay') return `${dateLabel(s.date)} ${mountain.name} ${course.name}은 ${clock(s.depart)}에 나서면 늦어서 오르지 않으려고 합니다.${dayTrip(v) ? ` 가려면 늦어도 ${clock(r.latestDepart)}에는 나서야 합니다.` : ''}${url ? `\n${url}` : ''}`;
  return `${dateLabel(s.date)} ${mountain.name} ${course.name}에 ${clock(s.depart)} 출발합니다. 어디까지 갔든 ${clock(r.turn)}에는 돌아서서 ${clock(r.back)}까지 내려올 계획입니다. 해는 ${clock(r.sunset)}에 집니다. ${clock(r.sunset)}이 지나도 연락이 없으면 전화해 주세요. 전화를 안 받으면 119에 산과 코스 이름을 알려 주세요.${url ? `\n${url}` : ''}`;
}

// 달력 파일(RFC 5545). 시각은 세계 표준시로 적어 어느 휴대폰에서나 같은 때에 울립니다.
export function icsText(v, s, stamp) {
  const { r, course, mountain } = v;
  const [y, m, d] = s.date.split('-').map(Number);
  const utc = (min) => new Date(Date.UTC(y, m - 1, d, 0, min) - 9 * 36e5).toISOString().replace(/[-:]|\.\d{3}/g, '');
  const text = (t) => t.replace(/([\\;,])/g, '\\$1').replace(/\n/g, '\\n');
  const fold = (line) => {
    const out = [];
    let cur = '';
    let size = 0;
    for (const ch of line) {
      const n = new TextEncoder().encode(ch).length;
      if (size + n > 73) { out.push(cur); cur = ' '; size = 1; }
      cur += ch; size += n;
    }
    return [...out, cur].join('\r\n');
  };
  const alarm = (before, say) => ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${text(say)}`, `TRIGGER:${before ? `-PT${before}M` : 'PT0M'}`, 'END:VALARM'];
  const event = (id, from, to, title, note, alarms) => ['BEGIN:VEVENT', `UID:${s.date}-${course.id.replace('/', '-')}-${id}@turnback`, `DTSTAMP:${stamp}`, `DTSTART:${utc(from)}`, `DTEND:${utc(to)}`, `SUMMARY:${text(title)}`, `DESCRIPTION:${text(note)}`, ...alarms.flat(), 'END:VEVENT'];
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//turnback//KO', 'CALSCALE:GREGORIAN',
    ...event('turn', r.turn, r.turn + 10, `돌아서기 - ${mountain.name} ${course.name}`, `어디까지 갔든 지금 돌아서세요. 해는 ${clock(r.sunset)}에 집니다.`, [alarm(20, '20분 뒤에는 돌아서야 합니다'), alarm(0, '지금 돌아서세요')]),
    ...event('back', r.back, r.back + 10, '산 아래 도착할 시각', '내려왔다고 가족에게 알려 주세요.', [alarm(0, '내려왔으면 가족에게 알려 주세요')]),
    'END:VCALENDAR', '',
  ].map(fold).join('\r\n');
}

// 제목은 센 값을 따라갑니다. AI가 시각을 자주 말하게 되면 「거의」라고 쓰지 않습니다.
export function countTitle({ answers, descend }) {
  const k = answers ? descend / answers : 1;
  if (k <= 0.1) return 'AI는 산을 골라 주지만 내려올 시각은 거의 말하지 않습니다';
  if (k <= 1 / 3) return 'AI는 산을 골라 주지만 내려올 시각은 드물게 말합니다';
  return 'AI가 산을 골라 주면 내려올 시각도 확인하세요';
}
