import { PACES, MARGINS, DOWN_RATIOS, clock, parseClock, validDate, dateLabel } from '../lib/plan.mjs';
import { sunAltitude } from '../lib/sun.mjs';
import { renderScene, sceneTone } from './scene.mjs';
import { kstDay, noticeText, freshHtml } from './fresh.mjs';
import { esc, compute, answerText, gateLine, facts, courseOptions, stepsHtml, notesHtml, sumHtml, shorterHtml, monthsHtml, officialHtml, rankHtml, rankedHtml, mainCourse, mountainCountHtml, shareText, icsText } from './view.mjs';

const site = window.TURNBACK;
const $ = (id) => document.getElementById(id);
const root = document.body.dataset.root;
const state = { course: document.body.dataset.course, date: kstDay(), depart: 540, pace: 'normal', margin: 60, ratio: 'same' };

// 주소에 담긴 값 읽기. 이상한 값은 버리고 알려 줍니다.
const query = new URLSearchParams(location.search);
let ignored = 0;
const take = (key, ok, set) => { if (query.has(key)) { const x = ok(query.get(key)); if (x == null) ignored += 1; else set(x); } };
take('c', (x) => (site.courses.some((c) => c.id === x) ? x : null), (x) => { state.course = x; });
take('d', (x) => (validDate(x) ? x : null), (x) => { state.date = x; });
take('t', parseClock, (x) => { state.depart = x; });
take('p', (x) => (PACES.some((p) => p.key === x) ? x : null), (x) => { state.pace = x; });
take('m', (x) => (MARGINS.includes(Number(x)) ? Number(x) : null), (x) => { state.margin = x; });
take('r', (x) => (DOWN_RATIOS.some((p) => p.key === x) ? x : null), (x) => { state.ratio = x; });

let view;
let playing = 0;
let sayTimer = 0;

function draw(at, fraction) {
  const box = $('scene');
  const W = Math.max(280, Math.round(box.clientWidth));
  const H = Math.round(box.clientHeight);
  const clear = $('big').getBoundingClientRect().bottom - box.getBoundingClientRect().top;
  const svg = $('picture');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.innerHTML = renderScene({ W, H, clear, plan: view.plan, at, fraction, date: state.date, lat: view.mountain.lat, lon: view.mountain.lon, goal: esc(view.course.goal) });
  box.dataset.tone = sceneTone(sunAltitude(state.date, at, view.mountain.lat, view.mountain.lon));
}

const fit = () => { const box = $('message'); box.style.height = 'auto'; box.style.height = `${box.scrollHeight + 2}px`; };
const rest = () => (view.plan.kind === 'stay' ? [view.plan.depart, 0] : [view.plan.turn, view.plan.fraction]);

function params() {
  return new URLSearchParams({ d: state.date, t: clock(state.depart), p: state.pace, m: state.margin, ...(state.ratio === 'same' ? {} : { r: state.ratio }) });
}
function shareUrl() {
  const base = document.body.dataset.site || (location.protocol.startsWith('http') ? new URL(root, location.href).href : '');
  return base ? `${base.replace(/\/$/, '')}/${state.course}/?${params()}` : '';
}

function fillCourses() {
  const mountain = site.courses.find((c) => c.id === state.course).mountain;
  $('mountain').value = mountain;
  $('course').innerHTML = courseOptions(site, mountain, state.course);
  $('course').value = state.course;
}

// 출발 시각 막대 위에 입산 마감 자리를 표시합니다.
function showGate(g) {
  $('gate').textContent = g.text;
  $('gate').className = g.closed ? 'closed' : '';
  const slide = $('slide');
  const k = (g.at - slide.min) / (slide.max - slide.min);
  $('mark').hidden = g.at == null || k < 0 || k > 1;
  $('mark').style.setProperty('--k', k);
}

function update({ quiet = false } = {}) {
  cancelAnimationFrame(playing); playing = 0; $('play').textContent = '하루 미리 보기'; $('moment').textContent = '';
  view = compute(site, state);
  const a = answerText(view);
  $('where').textContent = `${view.mountain.name} ${view.course.name}`;
  $('label').textContent = a.label;
  $('big').textContent = a.big;
  $('scene').dataset.kind = view.plan.kind;
  $('scene').toggleAttribute('data-closed', Boolean(a.closed));
  showGate(gateLine(view));
  $('sub').textContent = a.sub;
  $('steps').innerHTML = stepsHtml(view);
  $('notes').innerHTML = notesHtml(site, view, state);
  $('sum').innerHTML = sumHtml(view, state);
  $('shorter').innerHTML = shorterHtml(site, state, view);
  $('months').innerHTML = monthsHtml(site, state);
  $('official').innerHTML = officialHtml(site, view);
  $('rank').innerHTML = rankHtml(site, view);
  if ($('ranked')) $('ranked').innerHTML = rankedHtml(site, state, root);
  $('mountain-count').innerHTML = mountainCountHtml(site, view);
  $('message').value = shareText(view, state, shareUrl());
  fit();
  $('calendar').hidden = view.plan.kind === 'stay';
  $('date').value = state.date;
  $('time').value = clock(state.depart);
  $('slide').value = state.depart;
  $('slide').setAttribute('aria-valuetext', `${clock(state.depart)} 출발`);
  $('course-facts').textContent = facts(view.course);
  for (const [name, value] of [['pace', state.pace], ['margin', state.margin], ['ratio', state.ratio]]) {
    for (const input of document.getElementsByName(name)) input.checked = input.value === String(value);
  }
  $('picture').setAttribute('aria-label', `산길 그림. ${dateLabel(state.date)} ${clock(state.depart)} 출발. ${a.label} ${a.big}. 해 지는 시각 ${clock(view.r.sunset)}.`);
  draw(...rest());
  clearTimeout(sayTimer);
  if (!quiet) {
    sayTimer = setTimeout(() => { $('say').textContent = `${a.label} ${a.big}. ${a.sub}`; }, 500);
    try { history.replaceState(null, '', `?${new URLSearchParams({ c: state.course, ...Object.fromEntries(params()) })}`); } catch { /* 파일로 열면 주소를 못 바꾸는 브라우저가 있습니다 */ }
  }
}

function play() {
  if (playing) { update({ quiet: true }); return; }
  const { plan } = view;
  const from = Math.min(plan.depart, plan.sunrise + 30);
  const to = plan.sunset + 25;
  const began = performance.now();
  const top = plan.kind === 'stay' ? 0 : plan.fraction;
  // 목적지에 일찍 닿으면 돌아설 시각까지 거기서 쉽니다.
  const where = (t) => {
    if (!top || t <= plan.depart) return 0;
    if (t <= plan.turn) return Math.min(top, (t - plan.depart) / plan.up);
    return Math.max(0, top - (t - plan.turn) / plan.down);
  };
  $('play').textContent = '멈추기';
  const frame = (now) => {
    const k = Math.min(1, (now - began) / 8000);
    const t = from + (to - from) * k;
    draw(t, where(t));
    $('moment').textContent = clock(Math.floor(t));
    if (k < 1) playing = requestAnimationFrame(frame);
    else { playing = 0; $('play').textContent = '다시 보기'; }
  };
  playing = requestAnimationFrame(frame);
}

// 산을 바꾸면 그 산의 대표 코스부터 보여 줍니다.
const tell = (text) => { $('done').textContent = text; };

$('mountain').addEventListener('change', (e) => { state.course = mainCourse(site, site.mountains.find((m) => m.name === e.target.value)).id; fillCourses(); update(); });
$('course').addEventListener('change', (e) => { state.course = e.target.value; update(); });
$('date').addEventListener('change', (e) => {
  if (validDate(e.target.value)) { state.date = e.target.value; tell(''); update(); } else { e.target.value = state.date; tell('날짜를 읽지 못해 앞서 고른 날짜로 두었습니다.'); }
});
$('time').addEventListener('change', (e) => { const t = parseClock(e.target.value); if (t != null) state.depart = t; update(); });
$('slide').addEventListener('input', (e) => { state.depart = Number(e.target.value); update(); });
document.addEventListener('change', (e) => {
  if (e.target.name === 'pace' || e.target.name === 'ratio') { state[e.target.name] = e.target.value; update(); }
  if (e.target.name === 'margin') { state.margin = Number(e.target.value); update(); }
});
document.addEventListener('click', (e) => {
  const button = e.target.closest('button');
  if (button?.dataset.course) { state.course = button.dataset.course; fillCourses(); update(); $('answer').focus(); }
  if (button?.dataset.margin) { state.margin = Number(button.dataset.margin); update(); document.querySelector('input[name=margin]:checked').focus(); }
});
$('play').addEventListener('click', play);
$('calendar').addEventListener('click', () => {
  const stamp = new Date().toISOString().replace(/[-:]|\.\d{3}/g, '');
  const url = URL.createObjectURL(new Blob([icsText(view, state, stamp)], { type: 'text/calendar;charset=utf-8' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: `turnback-${state.date}.ics` });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  tell('달력 파일을 만들었습니다. 열어서 달력에 추가하면 20분 전과 그 시각에 알려 줍니다.');
});
async function copy() {
  const box = $('message');
  try { await navigator.clipboard.writeText(box.value); tell('문장을 복사했습니다.'); } catch {
    box.focus(); box.select();
    tell(document.execCommand?.('copy') ? '문장을 복사했습니다.' : '자동으로 복사하지 못했습니다. 골라 둔 글을 길게 눌러 복사하세요.');
  }
}
$('copy').addEventListener('click', copy);
$('share').addEventListener('click', async () => {
  if (!navigator.share) { await copy(); return; }
  try { await navigator.share({ text: $('message').value }); } catch (error) { if (error.name !== 'AbortError') await copy(); }
});

if (matchMedia('(prefers-reduced-motion: reduce)').matches) $('play').hidden = true;
fillCourses();
update({ quiet: true });
if (ignored) tell('주소에 담긴 값 가운데 읽지 못한 것이 있어 기본값으로 두었습니다.');
// 화면을 만든 날이 아니라 보는 날로 자료가 오래됐는지 봅니다.
$('notice').textContent = noticeText(site.genrank, kstDay());
$('notice').hidden = !$('notice').textContent;
for (const box of document.querySelectorAll('.fresh')) box.innerHTML = freshHtml(site.genrank, kstDay());
let width = innerWidth;
addEventListener('resize', () => { if (innerWidth !== width) { width = innerWidth; fit(); if (!playing) draw(...rest()); } });
window.turnbackReady();
