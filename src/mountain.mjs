// 산 화면: 그 산 부르기, 보내기, 다녀온 산 표시
import { kstDay } from '../lib/words.mjs';
import { been, toggleBeen } from './keep.mjs';
import { routeHtml } from './parts.mjs';
import { pageUrl, wireSend } from './send.mjs';
import { startStage } from './stage.mjs';
import { USUAL, query, weekend } from './trip.mjs';

export function startMountain(data, here) {
  const { slug } = data.mountains.find((m) => m.name === here);
  const button = document.getElementById('been');
  const mark = (on) => {
    button.setAttribute('aria-pressed', on);
    button.textContent = on ? '다녀온 산입니다' : '다녀왔다고 표시하기';
  };
  mark(been().includes(slug));
  button.hidden = false;
  button.addEventListener('click', () => mark(toggleBeen(slug)));
  wireSend();
  const [date] = weekend(kstDay());
  const { usual } = document.body.dataset;
  const link = (id) => `${id}/?${query({ ...USUAL, date })}`;
  startStage(data, {
    here,
    heard: (m) => (m.quiet ? { found: routeHtml(data, { usual, quiet: here, date }, (id) => pageUrl(link(id))) } : {}),
    seeUrl: (route) => `../${link(route.v.course.id).replace('/?', '/index.html?')}`,
  });
}
