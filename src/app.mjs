// 브라우저에서 맨 먼저 도는 곳. 화면의 종류는 body의 data 속성이 말합니다.
import { kstDay } from '../lib/words.mjs';
import { freshHtml, noticeText } from './fresh.mjs';
import { startHome } from './home.mjs';
import { startMountain } from './mountain.mjs';
import { startCourse } from './course.mjs';

const { mountain, course } = document.body.dataset;
if (course) startCourse(window.ECHO, course);
else if (mountain) startMountain(window.ECHO, mountain);
else startHome(window.ECHO);

// 화면을 만든 날이 아니라 보는 날로 자료가 오래됐는지 봅니다.
const notice = document.getElementById('notice');
notice.textContent = noticeText(window.ECHO.status, kstDay());
notice.hidden = !notice.textContent;
for (const box of document.querySelectorAll('.fresh')) box.innerHTML = freshHtml(window.ECHO.status, kstDay());
window.pageReady();
