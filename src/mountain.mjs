// 산 화면: 그 산 부르기, 보내기, 다녀온 산 표시
import { been, toggleBeen } from './keep.mjs';
import { wireSend } from './send.mjs';
import { startStage } from './stage.mjs';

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
  startStage(data, { here });
}
