// 그 산에 가는 법: 늦어도 나설 시각, 돌아설 시각, 입산 마감, 비슷한 길 찾기, 보낼 문장, 일정 파일.
// 빌드할 때 첫 HTML에 넣고, 브라우저에서 값이 바뀌면 같은 함수로 다시 그립니다.
import { PACES, clock, span, dateLabel, legs, gateFor, makePlan, rounded, floor5, ceil5 } from '../lib/plan.mjs';
import { sunTimes } from '../lib/sun.mjs';
import { esc, out } from '../lib/words.mjs';

export const USUAL = { depart: 540, pace: 'normal', margin: 60, ratio: 'same' };

export function compute(data, s) {
  const course = data.courses.find((c) => c.id === s.course);
  const mountain = data.mountains.find((m) => m.name === course.mountain);
  const gate = gateFor(course, s.date);
  const plan = makePlan({ ...sunTimes(s.date, mountain.lat, mountain.lon), depart: s.depart, ...legs(course, s.pace, s.ratio), margin: s.margin, gate });
  return { course, mountain, gate, plan, r: rounded(plan) };
}

// 이번 토요일과 일요일. 일요일에 열면 다음 주말입니다.
export function weekend(today) {
  const day = 864e5;
  const now = Date.parse(today);
  const saturday = now + ((6 - new Date(now).getUTCDay() + 7) % 7) * day;
  return [saturday, saturday + day].map((t) => new Date(t).toISOString().slice(0, 10));
}

const dayTrip = (v) => v.r.latestDepart >= Math.max(v.gate?.open ?? 0, 0);
export const latestText = (v) => (dayTrip(v) ? clock(v.r.latestDepart) : '하루에 어려움');
const official = (c) => `${c.loop ? '다녀오는 데 모두' : '편도'} ${span(c.minutes)}`;
export const lengthText = (c) => `${c.loop ? '한 바퀴' : '편도'} ${c.km}km, ${span(c.minutes)}`;
const both = (c) => ({ km: c.loop ? c.km : c.km * 2, minutes: c.loop ? c.minutes : c.minutes * 2 }); // 다녀오는 길
export const coursesOf = (data, name) => data.courses.filter((c) => c.mountain === name).sort((a, b) => both(a).minutes - both(b).minutes || a.name.localeCompare(b.name, 'ko'));
export const officialLinks = (data, mountain) => [...mountain.links, ...(mountain.agency === 'jeju' ? [] : data.safety)];

// 코스 화면의 어두운 판. 늦어도 나설 시각과 그 길의 공식 자료를 적습니다.
export function goHtml(data, v, s) {
  const { course, mountain, gate, r } = v;
  const season = gate?.season === 'winter' ? '동절기' : '하절기';
  const gates = [
    gate?.close != null && `${clock(gate.close)} <small>${esc(gate.point)}${gate.mid ? ', 길 중간' : ''}, ${season}</small>`,
    gate?.check && `${clock(gate.check.close)} <small>${esc(gate.check.point)}, 길 중간, ${season}</small>`,
  ].filter(Boolean);
  const row = (name, value) => `<dt>${name}</dt><dd>${value}</dd>`;
  const links = officialLinks(data, mountain);
  const from = course.gate ? data.gates[course.gate.src] : null;
  return `<h2>${dateLabel(s.date)}, 늦어도 나설 시각</h2>`
    + `<p class="big${dayTrip(v) ? '' : ' none'}">${latestText(v)}</p>`
    + `<dl>${row('들머리', esc(course.from))}${row('가는 곳', esc(course.goal))}${row('걷는 시간', `${lengthText(course)}${course.level ? `<small>공단 난이도 ${course.level}</small>` : ''}`)}`
    + `${row('입산 마감', gates.join('') || '공식 표에 없음 <small>가기 전에 확인하세요</small>')}${row('해 지는 시각', clock(r.sunset))}</dl>`
    + `<p>${mountain.quiet ? '덜 알려진 길일 수 있습니다. ' : ''}눈, 산불 조심 기간, 공사로 닫히기도 하니 나서기 전에 ${links.map(([name, url]) => out(url, esc(name))).join(', ')}에서 확인하세요.</p>`
    + `<p>해 지기 ${span(s.margin)} 전까지 내려오고, 내려올 때는 ${s.ratio === 'same' || course.loop ? '오를 때만큼' : '오를 때의 0.8배가'} 걸린다고 셈했습니다. 쉬는 시간과 눈길은 넣지 않았습니다. 출처: ${out(course.id.startsWith('halla/') ? 'https://www.jeju.go.kr/hallasan/info/info/realtime.htm' : data.sources.knps.url, course.id.startsWith('halla/') ? '한라산국립공원관리소' : data.sources.knps.name)}${from ? `, ${out(from.url, esc(from.name))}` : ''}.</p>`;
}

// 늘 가던 길과 거리와 시간이 가장 가까운 길. 편도 코스는 두 배로 셈해 한 바퀴 코스와 견줍니다.
const gap = (a, b) => Math.abs(a.km - b.km) / b.km + Math.abs(a.minutes - b.minutes) / b.minutes;
export const likest = (courses, usual) => courses.map((course) => ({ course, gap: gap(both(course), both(usual)) })).sort((a, b) => a.gap - b.gap)[0];

// 두 길의 거리, 시간, 난이도가 얼마나 다른지. 같을 때만 같다고 적습니다.
export function compareParts({ course, gap: far }, usual) {
  const oneWay = !course.loop && !usual.loop;
  const [a, b] = oneWay ? [course, usual] : [both(course), both(usual)];
  const km = Math.round((a.km - b.km) * 10) / 10;
  const min = a.minutes - b.minutes;
  return {
    equal: !km && !min, far: far > 0.5, way: oneWay ? '편도로' : '다녀오는 길로',
    size: km || min
      ? [km ? `${Math.abs(km)}km ${km > 0 ? '길고' : '짧고'}` : '거리는 같고', min ? `${span(Math.abs(min))} ${min > 0 ? '더 걸립니다' : '덜 걸립니다'}` : '걷는 시간은 같습니다'].join(', ')
      : '거리와 걷는 시간이 같습니다',
    level: !course.level || !usual.level ? '난이도는 공단 자료에 한쪽만 있어 견주지 못했습니다.'
      : course.level === usual.level ? `공단 난이도는 둘 다 「${course.level}」입니다.`
        : `공단 난이도는 「${usual.level}」과 「${course.level}」으로 다릅니다.`,
  };
}
const FAR = '비슷한 길이 없어 가장 가까운 길을 골랐습니다.';
export function compareText(found, usual) {
  const { far, way, size, level } = compareParts(found, usual);
  return `${far ? `${FAR} ` : ''}${way} ${size}. ${level} 같은 길이라는 뜻은 아닙니다.`;
}

// 지난 마감. 들머리 마감이 먼저고, 없으면 길 중간 통제지점입니다.
function shut({ gate, plan }) {
  if (!plan.gateClosed) return null;
  return gate.close != null && plan.depart >= gate.close ? { point: gate.point, close: gate.close } : gate.check;
}

// 고른 시각에 나서면 언제 돌아서야 하는지. 계산 결과보다 지난 입산 마감이 먼저입니다.
export function answerText(v) {
  const { plan, r, course } = v;
  const early = dayTrip(v)
    ? `${course.goal}까지 다녀오려면 늦어도 ${clock(r.latestDepart)}에는 나서야 합니다.`
    : `이날 이 빠르기로는 ${course.goal}까지 다녀올 수 없습니다.`;
  const closed = shut(v);
  if (closed) {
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
  const row = (time, what, on) => `<li${on ? ' class="on"' : ''}><b>${time}</b><span>${what}</span></li>`;
  if (plan.kind === 'stay') {
    const closed = shut(v);
    return [
      ...(closed ? [[closed.close, `${esc(closed.point)} 입산 마감`, true]] : []),
      ...(dayTrip(v) ? [[r.latestDepart, `${esc(course.goal)}까지 가려면 늦어도 나설 시각`, !closed]] : []),
      [plan.depart, '고른 출발 시각'], [r.deadline, '산 아래에 있어야 할 시각'], [r.sunset, '해 짐'],
    ].sort((a, b) => a[0] - b[0]).map(([t, what, on]) => row(clock(t), what, on)).join('');
  }
  const pass = plan.check && !plan.stoppedAtCheck && plan.check.at < plan.turn;
  return row(clock(plan.depart), '출발')
    + (pass ? row(clock(ceil5(plan.check.at)), `${esc(plan.check.point)} 지나기 (마감 ${clock(plan.check.close)})`) : '')
    + (plan.kind === 'goal' ? row(clock(r.arrive), `${esc(course.goal)} 도착`) : '')
    + row(clock(r.turn), plan.kind === 'goal' ? '늦어도 돌아서기' : plan.stoppedAtCheck ? `${esc(plan.check.point)} 앞에서 돌아서기` : `길의 ${r.percent}%쯤에서 돌아서기`, true)
    + row(clock(r.back), '산 아래 도착') + row(clock(r.sunset), '해 짐');
}

export function notesHtml(data, v, s) {
  const { plan, gate, course } = v;
  const notes = [];
  if (plan.beforeSunrise) notes.push(`해 뜨는 시각은 ${clock(Math.round(plan.sunrise))}입니다. 어두울 때 나서니 머리전등이 필요합니다.`);
  if (plan.gateNotOpen) notes.push(`공식 표의 입산 시작은 ${clock(gate.open)}입니다. 그 전에는 들어갈 수 없습니다.`);
  if (gate) {
    const from = data.gates[course.gate.src];
    notes.push(`입산 마감은 ${gate.season === 'winter' ? '동절기' : '하절기'} 값입니다. 출처: ${out(from.url, esc(from.name))}(<span class="nb">${esc(from.asOf)}</span>). 날씨에 따라 더 일찍 닫힐 수 있습니다.`);
  }
  if (gate?.check) notes.push(`${esc(gate.check.point)}까지는 공식 시간으로 ${span(gate.check.reach)} 걸립니다.`);
  if (course.loop) notes.push('다녀오는 시간 전체만 적힌 코스라 절반을 가는 시간으로 봅니다.');
  const month = Number(s.date.slice(5, 7));
  if ((month >= 11 || month <= 3) && s.margin < 120) notes.push('겨울에는 산그늘이 먼저 지고 눈길에서 느려집니다. <button type="button" class="link" data-margin="120">여유를 2시간으로 바꾸기</button>');
  return notes.map((t) => `<li>${t}</li>`).join('');
}

export function sumHtml(v, s) {
  const { plan, r, course } = v;
  const pace = PACES.find((p) => p.key === s.pace);
  const base = `<p>공식 소요시간은 ${official(course)}입니다. ${course.loop ? '그 절반에' : '여기에'} 걷는 빠르기(${pace.label}, ${pace.factor}배)를 곱해 가는 데 ${span(plan.up)}, 내려오는 데 ${span(plan.down)}으로 봅니다.</p>`;
  const line = (text, time) => `<p class="sum">${text} = <b>${clock(Math.floor(time))}</b></p>`;
  if (plan.kind === 'goal') {
    return base + line(`해 지는 ${clock(r.sunset)} - 여유 ${span(plan.margin)} - 내려오는 ${span(plan.down)}`, plan.deadline - plan.down)
      + (plan.cappedByOfficial ? `<p>공식 표에서 이보다 이른 ${clock(plan.turn)}에 내려가라고 해서 그 시각을 씁니다.</p>` : '');
  }
  if (plan.stoppedAtCheck && plan.kind === 'partial') {
    return `${base}${line(`출발 ${clock(plan.depart)} + ${esc(plan.check.point)}까지 ${span(plan.check.up)}`, plan.check.at)}<p>공식 표의 마감 ${clock(plan.check.close)}보다 늦어 거기서 돌아섭니다.</p>`;
  }
  if (plan.kind === 'partial') return base + line(`해 지는 ${clock(r.sunset)} - 여유 ${span(plan.margin)} - 걸어온 만큼 내려오는 ${span(plan.fraction * plan.down)}`, plan.turn);
  return base + line(`해 지는 ${clock(r.sunset)} - 여유 ${span(plan.margin)}, 산 아래에 있어야 할 시각`, plan.deadline);
}

// 고른 값을 주소에 담아 다른 코스로 이어 갑니다.
export const query = (s) => new URLSearchParams({ d: s.date, t: clock(s.depart), p: s.pace, m: s.margin, ...(s.ratio === 'same' ? {} : { r: s.ratio }) }).toString();

export function shorterHtml(data, s, v, root) {
  const time = (w) => w.plan.up + w.plan.down;
  const all = data.courses.filter((c) => c.mountain === v.course.mountain && c.id !== v.course.id)
    .map((c) => compute(data, { ...s, course: c.id })).filter((w) => time(w) < time(v));
  if (!all.length) return `<p>여기 실은 ${v.course.mountain}의 길 가운데 이보다 짧은 길은 없습니다. <a href="${root}index.html#all">다른 산 보기</a></p>`;
  const list = all.filter((w) => w.plan.kind === 'goal').sort((a, b) => time(b) - time(a)).slice(0, 4);
  if (!list.length) return `<p>${clock(s.depart)}에 나서서 끝까지 다녀올 수 있는 더 짧은 코스가 이 산에는 없습니다. 더 일찍 나서거나 <a href="${root}index.html#all">다른 산</a>을 골라 보세요.</p>`;
  return `<ul class="courses">${list.map((w) => `<li><a href="${root}${w.course.id}/index.html?${esc(query(s))}">${esc(w.course.name)}</a><span>${esc(w.course.goal)}까지 다녀오는 데 ${span(time(w))}, 늦어도 ${clock(w.r.turn)}에 돌아서기</span></li>`).join('')}</ul>`;
}

export function monthsHtml(data, s) {
  return Array.from({ length: 12 }, (_, i) => {
    const v = compute(data, { ...s, date: `${s.date.slice(0, 4)}-${String(i + 1).padStart(2, '0')}-15` });
    const turn = dayTrip(v) ? clock(floor5(Math.min(v.plan.deadline - v.plan.down, v.gate?.leaveBy ?? Infinity))) : '-';
    return `<tr${i + 1 === Number(s.date.slice(5, 7)) ? ' class="on"' : ''}><th scope="row">${i + 1}월</th><td>${clock(v.r.sunset)}</td><td>${latestText(v)}</td><td>${turn}</td></tr>`;
  }).join('');
}

// 첫 화면의 길에 붙는 안전 정보. 나설 시각, 입산 마감, 해 지는 시각을 같은 크기로 나란히 적습니다.
export function safeHtml(data, v, s) {
  const { mountain, gate, r } = v;
  const season = gate?.season === 'winter' ? '동절기' : '하절기';
  const close = gate?.close != null ? [clock(gate.close), `${esc(gate.point)}${gate.mid ? ', 길 중간' : ''}, ${season}`]
    : gate?.check ? [clock(gate.check.close), `${esc(gate.check.point)}, 길 중간, ${season}`] : ['표에 없음', '가기 전에 확인하세요'];
  const row = (name, value, note, plain) => `<div><dt>${name}</dt><dd><b${plain ? ' class="none"' : ''}>${value}</b><small>${note}</small></dd></div>`;
  return `<dl>${row('늦어도 나설 시각', latestText(v), `해 지기 ${span(s.margin)} 전까지 내려오려면`, !dayTrip(v))}${row('입산 마감', ...close, !gate)}${row('해 지는 시각', clock(r.sunset), dateLabel(s.date))}</dl>`
    + `<p>들머리는 ${esc(v.course.from)}, 가는 곳은 ${esc(v.course.goal)}입니다. ${mountain.quiet ? '덜 알려진 길일 수 있습니다. ' : ''}눈, 산불 조심 기간, 공사로 닫히기도 하니 나서기 전에 ${officialLinks(data, mountain).map(([name, url]) => out(url, esc(name))).join(', ')}에서 확인하세요.</p>`;
}

// 대화방에 보낼 문장. 두 산의 편수에는 기간과 답의 수, 출처를 함께 적습니다.
export function friendText(data, found, usual, v, s, url) {
  const { course, mountain, gate } = v;
  const { equal } = compareParts(found, usual);
  const old = data.mountains.find((m) => m.name === usual.mountain);
  const close = gate?.close ?? gate?.check?.close;
  const go = dayTrip(v) ? `${dateLabel(s.date)} 늦어도 ${clock(v.r.latestDepart)}에는 나서야 하고` : `${dateLabel(s.date)}에는 하루에 다녀오기 어렵고`;
  return `이번에는 ${usual.mountain} ${usual.name} 대신 ${mountain.name} ${course.name} 어때? ${equal ? `거리도 걷는 시간도 똑같이 ${lengthText(course)}` : lengthText(course)}. `
    + `산을 물은 AI 답 ${data.answers}편 가운데 ${old.name} ${old.total}편, ${mountain.name} ${mountain.total}편이래(${data.period}, 출처: GenRank.com). `
    + `들머리는 ${course.from}. ${go}${close != null ? ` 입산 마감은 ${clock(close)}이야` : ' 입산 마감은 공식 안내에서 확인해야 해'}. 가기 전에 통제도 확인하자.${url ? `\n${url}` : ''}`;
}

// 가족에게 보낼 문장
export function familyText({ plan, r, course, mountain, ...v }, s, url) {
  const text = plan.kind === 'stay'
    ? `${dateLabel(s.date)} ${mountain.name} ${course.name}은 ${clock(s.depart)}에 나서면 늦어서 오르지 않으려고 합니다.${dayTrip({ r, ...v }) ? ` 가려면 늦어도 ${clock(r.latestDepart)}에는 나서야 합니다.` : ''}`
    : `${dateLabel(s.date)} ${mountain.name} ${course.name}에 ${clock(s.depart)} 출발합니다. 어디까지 갔든 ${clock(r.turn)}에는 돌아서서 ${clock(r.back)}까지 내려올 계획입니다. 해는 ${clock(r.sunset)}에 집니다. ${clock(r.sunset)}이 지나도 연락이 없으면 전화해 주세요. 전화를 안 받으면 119에 산과 코스 이름을 알려 주세요.`;
  return url ? `${text}\n${url}` : text;
}

// 일정 파일(RFC 5545). 시각은 세계 표준시로 적어 어느 휴대폰에서나 같은 때에 울립니다.
export function icsText(date, id, events, stamp) {
  const utc = (min) => new Date(Date.parse(`${date}T00:00:00+09:00`) + min * 6e4).toISOString().replace(/[-:]|\.\d{3}/g, '');
  const text = (t) => t.replace(/([\\;,])/g, '\\$1');
  const fold = (line) => { // 한 줄은 75바이트까지
    let folded = '';
    let size = 0;
    for (const ch of line) {
      const n = new TextEncoder().encode(ch).length;
      if (size + n > 73) { folded += '\r\n '; size = 1; }
      folded += ch;
      size += n;
    }
    return folded;
  };
  const event = ({ from, to, title, note, alarms }, i) => ['BEGIN:VEVENT', `UID:${date}-${id.replace('/', '-')}-${i}@turnback-time`, `DTSTAMP:${stamp}`, `DTSTART:${utc(from)}`, `DTEND:${utc(to)}`, `SUMMARY:${text(title)}`, `DESCRIPTION:${text(note)}`,
    ...alarms.flatMap(([before, say]) => ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${text(say)}`, `TRIGGER:-PT${before}M`, 'END:VALARM']), 'END:VEVENT'];
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//turnback-time//KO', 'CALSCALE:GREGORIAN', ...events.flatMap(event), 'END:VCALENDAR', ''].map(fold).join('\r\n');
}

// 첫 화면의 일정: 늦어도 나설 시각에 시작하고 한 시간 전에 울립니다.
export const leaveEvents = ({ course, mountain, gate, plan, r }) => [{
  from: r.latestDepart, to: r.latestDepart + Math.round(plan.up + plan.down), title: `${mountain.name} ${course.name}, 늦어도 ${clock(r.latestDepart)}에 나서기`,
  note: `들머리 ${course.from}. ${gate?.close != null ? `입산 마감 ${clock(gate.close)}. ` : ''}해 지는 시각 ${clock(r.sunset)}. 나서기 전에 통제 정보를 확인하세요.`, alarms: [[60, '한 시간 안에 나서야 합니다']],
}];
// 코스 화면의 일정: 돌아설 시각과 산 아래에 닿을 시각
export const turnEvents = ({ course, mountain, r }) => [
  { from: r.turn, to: r.turn + 10, title: `돌아서기 - ${mountain.name} ${course.name}`, note: `어디까지 갔든 지금 돌아서세요. 해는 ${clock(r.sunset)}에 집니다.`, alarms: [[20, '20분 뒤에는 돌아서야 합니다'], [0, '지금 돌아서세요']] },
  { from: r.back, to: r.back + 10, title: '산 아래 도착할 시각', note: '내려왔다고 가족에게 알려 주세요.', alarms: [[0, '내려왔으면 가족에게 알려 주세요']] },
];
