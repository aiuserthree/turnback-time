// 코스 화면: 날짜, 나설 시각, 빠르기, 여유를 바꾸면 늦어도 나설 시각과 돌아설 시각이 따라 바뀝니다.
import { PACES, MARGINS, DOWN_RATIOS, clock, parseClock, validDate, dateLabel } from '../lib/plan.mjs';
import { kstDay } from '../lib/words.mjs';
import { USUAL, answerText, compute, familyText, gateLine, goHtml, icsText, latestText, monthsHtml, notesHtml, query, shorterHtml, stepsHtml, sumHtml, turnEvents, weekend } from './trip.mjs';
import { fitMessage, pageUrl, wireSend } from './send.mjs';

export function startCourse(data, course) {
  const $ = (id) => document.getElementById(id);
  const state = { ...USUAL, course, date: weekend(kstDay())[0] };
  const root = '../../';

  // 주소에 담긴 값 읽기. 이상한 값은 버리고 알려 줍니다.
  let ignored = false;
  for (const [key, value] of new URLSearchParams(location.search)) {
    if (key === 'd' && validDate(value)) state.date = value;
    else if (key === 't' && parseClock(value) != null) state.depart = parseClock(value);
    else if (key === 'p' && PACES.some((p) => p.key === value)) state.pace = value;
    else if (key === 'm' && MARGINS.includes(Number(value))) state.margin = Number(value);
    else if (key === 'r' && DOWN_RATIOS.some((r) => r.key === value)) state.ratio = value;
    else if ('dtpmr'.includes(key)) ignored = true;
  }

  let v;
  let sayTimer = 0;
  function draw({ first = false } = {}) {
    v = compute(data, state);
    const a = answerText(v);
    const g = gateLine(v);
    $('go').innerHTML = goHtml(data, v, state);
    $('label').textContent = a.label;
    $('big').textContent = a.big;
    $('turn').className = `${a.stay ? 'stay' : ''}${a.closed ? ' closed' : ''}`;
    $('sub').textContent = a.sub;
    $('gate').textContent = g.text;
    $('gate').className = g.closed ? 'closed' : '';
    const slide = $('slide');
    const k = (g.at - slide.min) / (slide.max - slide.min);
    $('mark').hidden = g.at == null || k < 0 || k > 1;
    $('mark').style.setProperty('--k', k);
    slide.value = state.depart;
    slide.setAttribute('aria-valuetext', `${clock(state.depart)} 출발`);
    $('time').value = clock(state.depart);
    $('date').value = state.date;
    for (const name of ['pace', 'margin', 'ratio']) for (const input of document.getElementsByName(name)) input.checked = input.value === String(state[name]);
    $('steps').innerHTML = stepsHtml(v);
    $('notes').innerHTML = notesHtml(data, v, state);
    $('sum').innerHTML = sumHtml(v, state);
    $('shorter').innerHTML = shorterHtml(data, state, v, root);
    $('months').innerHTML = monthsHtml(data, state);
    $('calendar').hidden = v.plan.kind === 'stay';
    fitMessage(familyText(v, state, pageUrl(`${course}/?${query(state)}`)));
    clearTimeout(sayTimer);
    if (first) return;
    sayTimer = setTimeout(() => { $('say').textContent = `${dateLabel(state.date)}, 늦어도 나설 시각 ${latestText(v)}. ${clock(state.depart)}에 나서면 ${a.label} ${a.big}. ${a.sub}`; }, 500);
    try { history.replaceState(null, '', `?${query(state)}`); } catch { /* 파일로 열면 주소를 못 바꾸는 브라우저가 있습니다 */ }
  }

  const tell = (text) => { $('done').textContent = text; };
  $('date').addEventListener('change', (e) => { if (validDate(e.target.value)) { state.date = e.target.value; tell(''); } else tell('날짜를 읽지 못해 앞서 고른 날짜로 두었습니다.'); draw(); });
  $('time').addEventListener('change', (e) => { state.depart = parseClock(e.target.value) ?? state.depart; draw(); });
  $('slide').addEventListener('input', (e) => { state.depart = Number(e.target.value); draw(); });
  for (const name of ['pace', 'margin', 'ratio']) for (const input of document.getElementsByName(name)) input.addEventListener('change', () => { state[name] = name === 'margin' ? Number(input.value) : input.value; draw(); });
  $('notes').addEventListener('click', (e) => {
    if (!e.target.dataset.margin) return;
    state.margin = Number(e.target.dataset.margin);
    draw();
    document.querySelector('input[name=margin]:checked').focus();
  });
  wireSend((stamp) => ({ name: `${v.mountain.name} ${state.date}.ics`, text: icsText(state.date, course, turnEvents(v), stamp) }));
  draw({ first: true });
  if (ignored) tell('주소에 담긴 값 가운데 읽지 못한 것이 있어 기본값으로 두었습니다.');
}
