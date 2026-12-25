// 산 부르기. 첫 화면과 산 화면이 함께 씁니다. 부르기 → 메아리나 고요 → 그 화면에 이어서 덜 불린 산의 길.
import { eun } from '../lib/words.mjs';
import { UNIT, countEcho, echoTimes } from './timing.mjs';
import { LEAD, answerHtml, countHtml, leadFor, mountainOf, newsOf, quietOnes, shareOf, sinceText } from './parts.mjs';
import { layout, landscape, words, shout } from './scene.mjs';
import { score, wakeAudio } from './sound.mjs';
import { canListen, hearShout } from './mic.mjs';
import { calledBefore, keepCalled, sinceCalled } from './keep.mjs';
import { sendText } from './send.mjs';

const $ = (id) => document.getElementById(id);
const SKIP = '화면을 눌러도 건너뜁니다.';

// here: 산 화면이면 그 산의 이름. chosen: 부를 산을 스스로 골랐을 때, heard: 다 들었을 때 부르는 함수.
// heard는 덜 불린 산이면 그 산의 길(routeHtml)을, 아니면 지금 골라 둔 덜 불린 산의 이름을 돌려줍니다.
export function startStage(data, { here = '', chosen = () => {}, heard = () => ({}), seeUrl = () => '#route' } = {}) {
  const stage = $('stage');
  const picture = $('picture');
  const quiet = quietOnes(data);
  const counts = Object.fromEntries(data.mountains.map((m) => [m.name, countEcho(data.ais, m)]));
  const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const called = new Set();
  const before = sinceCalled(data, calledBefore()); // 지난번에 부른 산. 두 번째부터는 기다림을 줄입니다.
  const since = before.find((x) => x.answers);
  const heardKinds = new Set(before.length ? [true, false] : []);
  let now = here || data.mountains[0].name;
  let more = ''; // 결과 글에 덧붙일 한 문장
  let route = null; // 지금 화면에 이어 붙인 길
  let sound = true;
  let timers = [];
  let hush = null; // 나고 있는 소리를 멈추는 함수
  let view = null;
  let began = 0;

  const show = (name) => { stage.dataset.state = name; };
  const waiting = () => ['calling', 'asking', 'echo'].includes(stage.dataset.state);
  const later = (seconds, job) => timers.push(setTimeout(job, seconds * 1000));
  const say = (text) => { $('say').textContent = text; };
  const light = (selector, on = true) => picture.querySelectorAll(selector).forEach((el) => el.classList.toggle('on', on));

  // 첫 화면의 소식 한 줄: 지난번에 부른 산에 새 답이 있으면 그 이야기, 없으면 가장 새 주의 소식
  const news = here ? null : since ? { name: since.name, text: sinceText(since) } : newsOf(data);
  if (news) $('news').textContent = news.text;
  const moreFor = (name) => {
    const old = before.find((x) => x.name === name && x.answers);
    return old ? `${sinceText(old)}.` : '';
  };

  // 메아리가 끝난 뒤 하늘에 적는 글. 숫자와 문장은 모두 자료에서 나옵니다.
  function writeAnswer(name) {
    const m = mountainOf(data, name);
    const { name: big, line } = answerHtml(data, m, name === now ? more : '');
    $('lead').textContent = name;
    $('name').className = m.total ? 'sum-up' : 'none';
    $('name').innerHTML = big;
    $('line').innerHTML = line;
  }
  function writeIdle() {
    $('lead').innerHTML = here ? leadFor(here) : LEAD;
    $('name').textContent = now;
    $('name').className = now.length > 3 ? 'long' : '';
    $('line').textContent = '';
  }
  // 하늘 글과 바닥에 필요한 높이를 재고 그 사이에 능선을 놓습니다. 길이 나오면 바닥이 올라오고, 앞서 있던 그림은 스러집니다.
  function draw() {
    stage.style.minHeight = '';
    const from = stage.getBoundingClientRect().top;
    const bottom = (id) => $(id).getBoundingClientRect().bottom - from;
    let top;
    if (route) { writeAnswer(now); top = bottom('line') + 6; } else {
      top = Math.max(...[now, quiet[0].name].map((name) => { writeAnswer(name); return bottom('line') + 6; }));
      writeIdle();
      if (news && !stage.hasAttribute('data-road')) top = Math.max(top, bottom('news'));
    }
    const wide = stage.clientWidth >= 900;
    const low = route ? $('ground').offsetHeight + 24 : wide ? 172 : 158;
    if (route) stage.style.minHeight = `${Math.ceil(Math.max(600, top + 156 + low))}px`; // 낮은 화면에서는 능선이 설 만큼 아래로 늘립니다.
    const box = stage.getBoundingClientRect();
    view = layout({ W: Math.round(box.width), H: Math.round(box.height), top, ground: box.height - low });
    if (picture.innerHTML.includes('front') && !still && route) {
      const was = picture.cloneNode(true);
      was.removeAttribute('id');
      was.classList.add('was');
      was.querySelector('.shout')?.remove(); // 베낀 그림에서 외침이 다시 나오지 않게 합니다.
      was.addEventListener('animationend', (e) => { if (e.target === was) was.remove(); });
      picture.after(was);
    }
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
  // 길을 접고 부르기 전의 바닥으로 돌아갑니다.
  function fold() {
    route = null;
    stage.removeAttribute('data-road');
    $('found').hidden = true;
    $('call').hidden = false;
    $('again').hidden = true;
    $('to-road').hidden = false;
    for (const old of stage.querySelectorAll('.was')) old.remove();
    draw();
  }
  function idle(extra = '') {
    stop();
    more = moreFor(now) || extra;
    show('idle');
    fold();
    $('call').textContent = '불러 보기';
    $('pick').value = now;
  }

  function call(power = 1) {
    stop();
    if (route) idle();
    began = performance.now();
    const { hushed } = counts[now];
    const times = echoTimes(counts[now], heardKinds.has(hushed));
    stage.style.setProperty('--hush', times.windEnd ?? 0);
    putWords();
    show('calling');
    $('name').textContent = '';
    $('line').textContent = '';
    $('call').textContent = '건너뛰기';
    $('unit').textContent = SKIP;
    say(`${now}, 하고 불렀습니다.`);
    picture.querySelector('.shout').classList.add('go');
    const ctx = sound ? wakeAudio() : null;
    if (ctx) hush = score(ctx, times, { power });

    let n = 0;
    if (hushed) {
      // 능선마다 AI 이름이 켜졌다가 대답 없이 꺼집니다. 그다음은 비워 둡니다.
      later(0.9, () => show('asking'));
      for (const { ai, t } of times.asks) {
        later(t, () => light(`.ai[data-ai="${ai}"]`));
        later(t + 0.65, () => light(`.ai[data-ai="${ai}"]`, false));
      }
    } else {
      later(1, () => { show('echo'); $('unit').textContent = `메아리 하나가 답 ${UNIT}편. ${SKIP}`; $('name').className = 'sum-up'; $('name').innerHTML = '<b>0</b>'; $('lead').textContent = now; });
    }
    for (const { ai, k, t, share } of times.notes) {
      later(t, () => {
        light(`.ai[data-ai="${ai}"], .w[data-ai="${ai}"][data-k="${k}"]`);
        n += share * UNIT;
        if (hushed) picture.querySelector(`.ai[data-ai="${ai}"]`).classList.add('back'); // 이제 횟수도 보여 줍니다
        else $('name').innerHTML = `<b>${Math.round(n)}</b>`;
      });
    }
    later(times.end, () => finish(0.7));
  }

  const lightAll = () => counts[now].byAi.forEach((n, ai) => light(`[data-ai="${ai}"]`, n > 0 || !counts[now].hushed));
  // 첫 화면에서 자주 불린 산을 들었으면 덜 불린 산을 이어서 부르게 합니다.
  const nextOne = () => (here || mountainOf(data, now).quiet ? null : quiet.find((m) => !called.has(m.name)));
  // wait초 뒤에 길을 이어 붙입니다. 건너뛰었으면 바로 붙입니다.
  function finish(wait = 0) {
    timers.forEach(clearTimeout);
    timers = [];
    const m = mountainOf(data, now);
    const { byAi, hushed } = counts[now];
    called.add(now);
    heardKinds.add(hushed);
    keepCalled(m.slug, data.status.week);
    writeAnswer(now);
    show(hushed ? 'quiet' : 'heard');
    lightAll();
    const { road = now, found = null } = heard(m) ?? {};
    const next = nextOne();
    $('call').textContent = next ? `${next.name}도 불러 보기` : `${road}의 길 보기`;
    say(`${m.total ? '' : '대답이 없습니다. '}${data.period}, ${shareOf(data, m)}. ${m.total ? `${data.ais.map((ai, i) => `${ai.short} ${byAi[i]}편`).join(', ')}. ` : ''}${found ? found.foundSay : ''}`);
    $('count').innerHTML = countHtml(data, m);
    if (!found) return;
    if (wait) later(wait, () => unfold(found)); else unfold(found);
  }
  // 답이 온 화면에 갈 길을 이어 붙입니다.
  function unfold(found) {
    const held = document.activeElement === $('call');
    route = found;
    $('found-text').innerHTML = found.found;
    $('see').href = seeUrl(found);
    $('send').textContent = '이 길 보내기';
    stage.dataset.road = '';
    $('found').hidden = false;
    $('call').hidden = true;
    $('to-road').hidden = true;
    $('again').hidden = false;
    draw();
    putWords();
    lightAll();
    if (held) $('see').focus({ preventScroll: true });
  }

  function skip() {
    if (performance.now() - began < 350) return; // 두 번 톡톡 누른 것은 건너뛰기로 보지 않습니다.
    hush?.();
    hush = null;
    finish();
  }
  stage.addEventListener('click', (e) => { if (waiting() && !e.target.closest('button,a,select,label,#mic-box')) skip(); });
  $('call').addEventListener('click', () => {
    if (waiting()) { skip(); return; }
    if (stage.dataset.state === 'idle') { call(); return; }
    const next = nextOne();
    if (next) { now = next.name; idle(); call(); return; }
    $('route').scrollIntoView();
    $('route').focus({ preventScroll: true });
  });
  $('again').addEventListener('click', () => { call(); $('call').focus({ preventScroll: true }); });
  $('send').addEventListener('click', async () => { const text = await sendText(route.message); if (text) { $('send').textContent = text; say(text); } });
  $('pick').addEventListener('change', (e) => {
    const m = mountainOf(data, e.target.value);
    if (here) { location.href = `../${m.slug}/index.html`; return; }
    now = m.name;
    chosen(m);
    idle();
    $('count').innerHTML = countHtml(data, m);
  });
  $('news')?.addEventListener('click', () => {
    if (!news.name) { $('now').scrollIntoView(); return; }
    now = news.name;
    idle(news.more);
    call();
    $('call').focus({ preventScroll: true });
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
      if (loud) { micBox(false); call(0.7 + loud * 0.3); $('call').focus({ preventScroll: true }); return; }
      $('mic-say').textContent = '소리를 듣지 못했습니다. 다시 켜거나 단추로 불러 보세요.';
    } catch {
      if (mine.signal.aborted) return;
      $('mic-say').textContent = '마이크를 쓰지 못합니다. 단추로 불러도 메아리는 똑같습니다.';
    }
    $('mic-on').disabled = false;
  });

  idle();
  let width = stage.clientWidth;
  new ResizeObserver(() => { // 휴대폰 주소 막대가 들고 날 때는 다시 그리지 않습니다.
    if (stage.clientWidth === width) return;
    width = stage.clientWidth;
    const state = stage.dataset.state;
    if (!['heard', 'quiet'].includes(state)) { idle(); return; }
    stop();
    const open = route;
    fold();
    show(state);
    if (open) { route = open; stage.dataset.road = ''; $('found').hidden = false; $('call').hidden = true; $('to-road').hidden = true; $('again').hidden = false; draw(); } else writeAnswer(now);
    putWords();
    lightAll();
  }).observe(stage);
  return { before };
}
