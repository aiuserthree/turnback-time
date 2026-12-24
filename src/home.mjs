// 첫 화면: 산 부르기, 덜 불린 산의 비슷한 길, 다녀온 산 표시
import { kstDay } from '../lib/words.mjs';
import { dayRadios, mineHtml, quietOnes, routeHtml } from './parts.mjs';
import { USUAL, icsText, latestText, leaveEvents, query, weekend } from './trip.mjs';
import { been, forgetCalled } from './keep.mjs';
import { fitMessage, pageUrl, wireSend } from './send.mjs';
import { startStage } from './stage.mjs';

export function startHome(data) {
  const $ = (id) => document.getElementById(id);
  // 예전 첫 화면의 주소(?c=산/코스&d=...)는 그 코스 화면으로 보냅니다.
  const asked = new URLSearchParams(location.search);
  const known = (id) => data.courses.some((c) => c.id === id);
  if (known(asked.get('c'))) {
    const id = asked.get('c');
    asked.delete('c');
    location.replace(`./${id}/index.html?${asked}`);
    return;
  }

  const days = weekend(kstDay());
  const state = { usual: known(asked.get('usual')) ? asked.get('usual') : document.body.dataset.usual, quiet: quietOnes(data)[0].name, date: days[0] };
  $('day').innerHTML = dayRadios(days, state.date);
  let v;
  let route;
  function draw() {
    route = routeHtml(data, state, (id) => pageUrl(`${id}/?${query({ ...USUAL, date: state.date })}`));
    v = route.v;
    for (const part of ['was', 'hinge', 'is', 'safe']) $(part).innerHTML = route[part];
    fitMessage(route.message);
    $('road').href = `./${v.course.id}/index.html?${query({ ...USUAL, date: state.date })}`;
    $('calendar').hidden = !latestText(v).includes(':');
    $('done').textContent = '';
    $('usual').value = state.usual;
    for (const input of document.querySelectorAll('.seg input')) input.checked = input.value === state[input.name];
  }
  $('usual').addEventListener('change', (e) => { state.usual = e.target.value; draw(); });
  for (const id of ['quiet', 'day']) $(id).addEventListener('change', (e) => { state[e.target.name] = e.target.value; draw(); });
  wireSend((stamp) => ({ name: `${v.mountain.name} ${state.date}.ics`, text: icsText(state.date, v.course.id, leaveEvents(v), stamp) }));

  const visited = been();
  for (const li of document.querySelectorAll('#peaks li')) li.classList.toggle('been', visited.includes(li.dataset.slug));

  draw();
  const { before } = startStage(data, {
    chosen: (m) => { // 스스로 고른 산이 자주 불린 산이면 그 산의 대표 코스를 「늘 가던 길」로 봅니다.
      if (m.quiet) state.quiet = m.name; else state.usual = m.main;
      draw();
    },
    heard: (m) => {
      if (!m.quiet) return { road: state.quiet };
      state.quiet = m.name;
      draw();
      return { found: route };
    },
  });

  // 지난번에 부른 산. 처음 온 사람에게는 보이지 않습니다.
  $('mine').hidden = !before.length;
  $('mine-list').innerHTML = mineHtml(before);
  $('forget').addEventListener('click', () => {
    forgetCalled();
    $('mine-list').innerHTML = '';
    $('forget').hidden = true;
    $('mine-say').textContent = '이 기기에서 지웠습니다.';
  });
}
