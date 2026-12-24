// 산 부르기. 첫 화면과 산 화면이 함께 씁니다. 부르기 → 메아리나 고요 → 덜 불린 산의 길.
import { eun } from '../lib/words.mjs';
import { UNIT, countEcho, echoTimes } from './timing.mjs';
import { LEAD, answerHtml, countHtml, leadFor, mountainOf, quietOnes, shareOf } from './parts.mjs';
import { layout, landscape, words, shout } from './scene.mjs';
import { score, wakeAudio } from './sound.mjs';
import { canListen, hearShout } from './mic.mjs';

const $ = (id) => document.getElementById(id);

// here: 산 화면이면 그 산의 이름. chosen: 부를 산이 바뀌었을 때, heard: 다 들었을 때 부르는 함수
export function startStage(data, { here = '', chosen = () => {}, heard = () => {} } = {}) {
  const stage = $('stage');
  const picture = $('picture');
  const quiet = quietOnes(data);
  const counts = Object.fromEntries(data.mountains.map((m) => [m.name, countEcho(data.ais, m)]));
  const called = new Set();
  let now = here || data.mountains[0].name;
  let sound = true;
  let timers = [];
  let hush = null; // 나고 있는 소리를 멈추는 함수
  let view = null;

  const show = (name) => { stage.dataset.state = name; };
  const later = (seconds, job) => timers.push(setTimeout(job, seconds * 1000));
  const say = (text) => { $('say').textContent = text; };
  const light = (selector, on = true) => picture.querySelectorAll(selector).forEach((el) => el.classList.toggle('on', on));

  // 메아리가 끝난 뒤 하늘에 적는 글. 숫자와 문장은 모두 자료에서 나옵니다.
  function writeAnswer(name) {
    const m = mountainOf(data, name);
    const { name: big, line } = answerHtml(data, m);
    $('lead').textContent = name;
    $('name').className = m.total ? '' : 'none';
    $('name').innerHTML = big;
    $('line').innerHTML = line;
  }
  function draw() {
    // 결과 글을 잠깐 넣어 하늘에 필요한 높이를 재고, 그 아래에 능선을 놓습니다. 그래야 부르는 동안 능선이 움직이지 않습니다.
    const box = stage.getBoundingClientRect();
    const top = Math.max(...[now, quiet[0].name].map((name) => { writeAnswer(name); return $('line').getBoundingClientRect().bottom - box.top + 6; }));
    view = layout({ W: Math.round(box.width), H: Math.round(box.height), top, ground: box.height - (box.width >= 900 ? 172 : 158) });
    picture.setAttribute('viewBox', `0 0 ${view.W} ${view.H}`);
    picture.innerHTML = landscape(view);
  }
  const putWords = () => { picture.querySelector('.words').innerHTML = words(view, now, data.ais, counts[now]) + shout(view, now); };
  function stop() {
    timers.forEach(clearTimeout);
    timers = [];
    hush?.();
    hush = null;
  }
  function idle() {
    stop();
    show('idle');
    $('lead').textContent = here ? leadFor(here) : LEAD;
    $('name').textContent = now;
    $('name').className = now.length > 3 ? 'long' : '';
    $('line').textContent = '';
    $('call').textContent = '불러 보기';
    $('pick').value = now;
    picture.querySelector('.words').innerHTML = '';
  }

  function call(power = 1) {
    stop();
    const times = echoTimes(counts[now]);
    putWords();
    show('calling');
    $('name').textContent = '';
    $('line').textContent = '';
    $('call').textContent = '건너뛰기';
    say(`${now}, 하고 불렀습니다.`);
    picture.querySelector('.shout').classList.add('go');
    const ctx = sound ? wakeAudio() : null;
    if (ctx) hush = score(ctx, times, { power });

    let n = 0;
    if (times.hushed) {
      // 능선마다 AI 이름이 켜졌다가 대답 없이 꺼집니다. 그다음은 비워 둡니다.
      later(0.9, () => show('asking'));
      for (const { ai, t } of times.asks) {
        later(t, () => light(`.ai[data-ai="${ai}"]`));
        later(t + 0.65, () => light(`.ai[data-ai="${ai}"]`, false));
      }
    } else {
      later(1, () => { show('echo'); $('name').innerHTML = '<b>0</b>'; $('lead').textContent = now; });
    }
    for (const { ai, k, t, share } of times.notes) {
      later(t, () => {
        light(`.ai[data-ai="${ai}"], .w[data-ai="${ai}"][data-k="${k}"]`);
        n += share * UNIT;
        if (times.hushed) picture.querySelector(`.ai[data-ai="${ai}"]`).classList.add('back'); // 이제 횟수도 보여 줍니다
        else $('name').innerHTML = `<b>${Math.round(n)}</b>`;
      });
    }
    later(times.end, finish);
  }

  // 첫 화면에서 자주 불린 산을 들었으면 덜 불린 산을 이어서 부르게 합니다.
  const nextOne = () => (here || mountainOf(data, now).quiet ? null : quiet.find((m) => !called.has(m.name)));
  function finish() {
    timers.forEach(clearTimeout);
    timers = [];
    const m = mountainOf(data, now);
    const { byAi, hushed } = counts[now];
    called.add(now);
    writeAnswer(now);
    show(hushed ? 'quiet' : 'heard');
    byAi.forEach((n, ai) => light(`[data-ai="${ai}"]`, n > 0 || !hushed));
    const road = heard(m) ?? now;
    const next = nextOne();
    $('call').textContent = next ? `${next.name}도 불러 보기` : `${road}의 길 보기`;
    say(`${m.total ? '' : '대답이 없습니다. '}${data.period}, ${shareOf(data, m)}. ${m.total ? data.ais.map((ai, i) => `${ai.short} ${byAi[i]}편`).join(', ') : ''}`);
    $('count').innerHTML = countHtml(data, m);
  }

  $('call').addEventListener('click', () => {
    const state = stage.dataset.state;
    if (state === 'idle') { call(); return; }
    if (state === 'heard' || state === 'quiet') {
      const next = nextOne();
      if (next) { now = next.name; $('pick').value = now; call(); return; }
      $('route').scrollIntoView();
      $('route').focus({ preventScroll: true });
      return;
    }
    hush?.();
    hush = null;
    finish();
  });
  $('pick').addEventListener('change', (e) => {
    const m = mountainOf(data, e.target.value);
    if (here) { location.href = `../${m.slug}/index.html`; return; }
    now = m.name;
    chosen(m);
    idle();
    $('count').innerHTML = countHtml(data, m);
  });
  $('sound').addEventListener('click', () => {
    sound = !sound;
    $('sound').setAttribute('aria-pressed', sound);
    $('sound').textContent = sound ? '소리 켜짐' : '소리 꺼짐';
    if (!sound) { hush?.(); hush = null; }
  });

  // 마이크
  let listening = null;
  function micBox(open) {
    listening?.abort();
    listening = null;
    $('mic-box').hidden = !open;
    $('mic').setAttribute('aria-expanded', open);
    $('mic-say').textContent = '';
    $('level').hidden = true;
    $('mic-on').disabled = false;
    (open ? $('mic-on') : $('mic')).focus({ preventScroll: true });
  }
  $('mic').hidden = !canListen();
  $('mic').addEventListener('click', () => micBox(true));
  $('mic-off').addEventListener('click', () => micBox(false));
  $('mic-box').addEventListener('keydown', (e) => { if (e.key === 'Escape') micBox(false); });
  $('mic-on').addEventListener('click', async () => {
    const mine = listening = new AbortController();
    const ctx = wakeAudio();
    $('mic-on').disabled = true;
    $('mic-say').textContent = '마이크를 켜는 중입니다.';
    try {
      const loud = await hearShout(ctx, (v) => {
        $('level').hidden = false;
        $('level').style.setProperty('--v', v);
        $('mic-say').textContent = `지금 「야호」 하고 불러 보세요. ${eun(now)} 뭐라고 할까요?`;
      }, mine.signal);
      if (mine.signal.aborted) return;
      if (loud) { micBox(false); $('call').focus({ preventScroll: true }); call(0.7 + loud * 0.3); return; }
      $('mic-say').textContent = '소리를 듣지 못했습니다. 다시 켜거나 단추로 불러 보세요.';
    } catch {
      if (mine.signal.aborted) return;
      $('mic-say').textContent = '마이크를 쓰지 못합니다. 단추로 불러도 메아리는 똑같습니다.';
    }
    $('mic-on').disabled = false;
  });

  draw();
  idle();
  let width = stage.clientWidth;
  new ResizeObserver(() => { // 휴대폰 주소 막대가 들고 날 때는 다시 그리지 않습니다.
    if (stage.clientWidth === width) return;
    width = stage.clientWidth;
    const done = ['heard', 'quiet'].includes(stage.dataset.state);
    stop();
    draw();
    if (done) { putWords(); finish(); } else idle();
  }).observe(stage);
}
