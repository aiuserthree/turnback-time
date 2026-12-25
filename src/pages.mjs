// 화면 세 가지(첫 화면, 산, 코스)의 첫 HTML. 자바스크립트가 꺼져도 편수와 길은 여기 적힌 대로 읽힙니다.
import { PACES, MARGINS, DOWN_RATIOS, clock, span } from '../lib/plan.mjs';
import { categoryUrl, questionUrl } from '../lib/links.mjs';
import { esc, eul, eun, gwa, iga, out, shortDay } from '../lib/words.mjs';
import { halfFact } from '../lib/facts.mjs';
import { freshHtml, noticeText } from './fresh.mjs';
import { LEAD, countHtml, dayRadios, echoLine, leadFor, mountainOf, newsOf, quietOnes, routeHtml, shareOf } from './parts.mjs';
import { band, landscape, layout } from './scene.mjs';
import { UNIT } from './timing.mjs';
import { USUAL, answerText, compareText, compute, coursesOf, familyText, gateLine, goHtml, latestText, lengthText, likest, monthsHtml, notesHtml, officialLinks, query, shorterHtml, stepsHtml, sumHtml, weekend } from './trip.mjs';

const NAME = '대답 없는 산';
const ICON = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' fill='%23dde2e4'/%3E%3Cpath d='M0 26L12 9L20 19L25 14L32 24V32H0z' fill='%23161b13'/%3E%3C/svg%3E";
const DEFAULT_USUAL = 'bukhan/baegundae'; // 처음에 놓아 두는 「늘 가던 길」. 북한산이 가장 덜 불린 산에 들면 가장 많이 불린 산의 대표 코스를 씁니다.

const usualFor = (data) => {
  const course = data.courses.find((c) => c.id === DEFAULT_USUAL);
  return course && !mountainOf(data, course.mountain).quiet ? course.id : data.mountains[0].main;
};

const day = (text) => esc(text).replace(/\d{4}-\d\d-\d\d/g, '<span class="nb">$&</span>'); // 날짜가 줄 끝에서 쪼개지지 않게

// 화면마다 다른 것(제목, 설명, 그림, 주소)을 받아 문서 한 장을 만듭니다.
function doc({ data, date, siteUrl, style, loader }, { title, desc, path, image, imageAlt, attrs, body }) {
  const root = path ? '../'.repeat(path.split('/').length - 1) : './';
  const notice = noticeText(data.status, date);
  const url = siteUrl ? `${siteUrl}/${path}` : '';
  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta name="theme-color" content="#dde2e4">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${NAME}">
<meta property="og:locale" content="ko_KR">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${siteUrl ? `${siteUrl}/` : root}og/${image}.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${esc(imageAlt)}">
<meta name="twitter:card" content="summary_large_image">
${url ? `<link rel="canonical" href="${url}">\n<meta property="og:url" content="${url}">\n` : ''}<link rel="icon" href="${ICON}">
<style>
${style}</style>
</head>
<body data-root="${root}" data-site="${esc(siteUrl)}" ${attrs}>
<a class="skip" href="#route">길로 건너뛰기</a>
<p class="alert" id="notice" role="status"${notice ? '' : ' hidden'}>${notice}</p>
<p class="alert" id="load" role="status" hidden></p>
${body(root)}
<footer><p>${out(categoryUrl, '출처: GenRank.com')} (${data.period}), ${out(data.sources.knps.url, data.sources.knps.name)} (${day(data.sources.knps.asOf)})</p>
<p>편수는 저희가 센 것이고 GenRank.com의 결과가 아닙니다. 답은 각 AI가 만든 것입니다. 현장 안내와 통제가 먼저입니다. 위급하면 119에 전화하세요.</p></footer>
<script>${loader}</script>
<script src="${root}assets/data.js"></script>
<script src="${root}assets/app.js"></script>
</body>
</html>
`;
}

function stageHtml(data, m, { root, here }) {
  const quietest = quietOnes(data)[0];
  const fact = [m, ...(here ? [] : [quietest])].map((x) => `${eun(x.name)} ${x.total}편`).join(', ');
  return `<section id="stage" data-state="idle" aria-label="산 부르기">
  <svg id="picture" viewBox="0 0 390 844" preserveAspectRatio="xMidYMax slice" aria-hidden="true">${landscape(layout({ W: 390, H: 844, top: 300, ground: 686 }))}</svg>
  <header>
    ${here ? `<a class="mark" href="${root}index.html">${NAME}</a>` : `<p class="mark">${NAME}</p>`}
    <button id="sound" type="button" aria-pressed="true">소리 켜짐</button>
  </header>
  <div id="sky">
    <h1 id="lead">${here ? leadFor(m.name) : LEAD}</h1>
    <p id="name"${m.name.length > 3 ? ' class="long"' : ''}>${m.name}</p>
    <p id="line"></p>
    ${here ? '' : `<button id="news" type="button">${newsOf(data).text}</button>`}
    <noscript><style>#news{display:none!important}</style><p>${data.period}, 산을 물은 AI 답 ${data.answers}편 가운데 ${fact}에 이름이 나왔습니다. 메아리를 들으려면 자바스크립트를 켜 주세요. <a href="#route">길 보기</a></p><style>#ground>*{display:none!important}</style></noscript>
  </div>
  <div id="ground">
    <div id="found" hidden>
      <div id="found-text"></div>
      <div class="acts"><a id="see" href="#route">${here ? '이 길 자세히' : '두 길 견주기'}</a><button id="send" type="button">이 길 보내기</button></div>
    </div>
    <button id="call" type="button">불러 보기</button>
    <p id="unit"></p>
    <div class="more">
      <label for="pick">부를 산</label>
      <select id="pick">${data.mountains.map((x) => `<option${x === m ? ' selected' : ''}>${x.name}</option>`).join('')}</select>
      <button id="mic" class="plain" type="button" aria-expanded="false" aria-controls="mic-box">직접 외치기</button>
      <a id="to-road" class="plain" href="#route">길부터 보기</a>
      <button id="again" class="plain" type="button" hidden>다시 듣기</button>
    </div>
  </div>
  <div id="mic-box" role="dialog" aria-labelledby="mic-title" hidden>
    <h2 id="mic-title">마이크로 「야호」를 부르려면</h2>
    <p>언제, 얼마나 크게 불렀는지 알아야 메아리를 돌려보낼 수 있어서 마이크가 필요합니다. 소리는 이 기기 안에서 크기만 재고, 저장하거나 보내지 않습니다. 부르고 나면 마이크를 바로 끕니다.</p>
    <div id="level" hidden><i></i></div>
    <p id="mic-say" role="status"></p>
    <div class="acts">
      <button id="mic-on" class="btn full" type="button">마이크 켜기</button>
      <button id="mic-off" class="btn" type="button">단추로 부를게요</button>
    </div>
  </div>
  <p id="say" class="sr" role="status"></p>
</section>`;
}

const sendHtml = (label, message, calendar) => `<div class="todo">
    <label for="message">${label}</label>
    <textarea id="message" rows="3" readonly>${esc(message)}</textarea>
    <div class="acts">
      <button id="copy" class="btn full" type="button">문장 복사</button>
      <button id="share" class="btn" type="button" hidden>보내기</button>
      ${calendar ? '<button id="calendar" class="btn" type="button">일정에 담기</button>' : ''}
    </div>
    <p id="done" role="status"></p>
  </div>`;

// 새 주에 다시 불린 산, 대답이 없는 산, 더 조용해진 산
function weekHtml(data, root) {
  const { week, answers, weeks, back, silent, quieter, steady } = data.week;
  const link = (name) => `<a href="${root}${mountainOf(data, name).slug}/index.html">${name}</a>`;
  const since = (last, tail) => (last ? `${shortDay(last)} 주 뒤로 ${tail}` : `${weeks}주 동안 ${tail === '처음' ? '처음' : '줄곧'}`);
  const list = (items, empty) => (items.length ? `<ul>${items.map(([name, big, small]) => `<li>${link(name)} <b>${big}</b><small>${small}</small></li>`).join('')}</ul>` : `<p>${empty}</p>`);
  const when = `${shortDay(week)} 주`;
  const title = back?.length ? `${when},<br>${iga(gwa(back.slice(0, 3).map((x) => x.name)))}${back.length > 3 ? ` 다른 ${back.length - 3}곳과 함께` : ''} 다시 대답했습니다`
    : silent.length ? `${when},<br>대답이 없는 산은 ${silent.length}곳입니다` : `${when},<br>${data.mountains.length}곳이 모두 대답했습니다`;
  return `<section id="now"><h2>${title}</h2>
<p>${when}에 산을 물은 AI 답은 ${answers}편입니다. ${out(categoryUrl, '출처: GenRank.com')}</p>
<div class="cols three">
<div><h3>다시 불린 산</h3>${back ? list(back.map((x) => [x.name, `${x.n}편`, since(x.last, '처음')]), '지난주에 없다가 새로 나온 산은 없습니다.') : '<p>지난주와 이번 주에 모두 잰 AI가 없어 견줄 수 없습니다.</p>'}</div>
<div><h3>대답이 없는 산</h3>${list(silent.map((x) => [x.name, '0편', since(x.last, '없음')]), '이번 주에는 이름이 나오지 않은 산이 없습니다.')}</div>
<div><h3>더 조용해진 산</h3>${quieter ? list(quieter.map((x) => [x.name, `${x.late.answers}편 중 ${x.late.n}편`, `앞 4주에는 ${x.early.answers}편 중 ${x.early.n}편`]), '앞 4주보다 뚜렷이 줄어든 산은 없습니다.') : '<p>8주 동안 줄곧 잰 AI가 없거나 주가 모자라 견줄 수 없습니다.</p>'}</div>
</div>
${quieter ? `<p class="from">더 조용해진 산은 최근 4주와 그 앞 4주를 견준 것입니다. 주마다 재는 AI가 달라, 8주 내내 답이 있던 AI ${steady}곳의 답만 셌습니다. 답 백 편에 몇 편 차이라 우연일 수도 있습니다.</p>` : ''}
<p class="from fresh">${freshHtml(data.status, data.today)}</p>
<div id="mine" hidden><h3>지난번에 부른 산</h3><ul id="mine-list"></ul><p>부른 산과 그때의 주는 이 기기에만 적어 두고 밖으로 보내지 않습니다. <button id="forget" class="link" type="button">지우기</button> <span id="mine-say" role="status"></span></p></div></section>`;
}

// 산마다 몇 편이 불렀나. 글자의 크기가 편수를 따라갑니다.
function peaksHtml(data, root) {
  const { mountains, answers } = data;
  const filed = mountains.filter((m) => m.file);
  const most = [...filed].sort((a, b) => b.file - a.file)[0];
  const quietest = quietOnes(data)[0];
  const half = halfFact(mountains);
  const percent = (a, b) => `${Math.round((a / b) * 100)}%`;
  return `<section id="all"><h2>${most.total === quietest.total ? `코스가 가장 많은 ${iga(most.name)}<br>가장 덜 불렸습니다` : `코스가 가장 많은 ${eun(most.name)}<br>${answers}편 가운데 ${most.total}편`}</h2>
<div class="text"><p>국립공원공단 파일에 ${most.name}국립공원 코스는 <b>${most.file}개</b>로, 여기 실은 산 가운데 가장 많습니다. ${data.period}, 산을 물은 AI 답 ${answers}편 가운데 ${iga(most.name)} 나온 것은 <b>${most.total}편</b>입니다.${most.note ? ` ${most.note}` : ''}</p>
<p>덜 불린 ${half.mountains}곳에 공단 코스 ${half.allCourses}개 가운데 ${half.courses}개(${percent(half.courses, half.allCourses)})가 있습니다. 그 산들이 불린 것은 모두 ${half.allSaid}번 가운데 ${half.said}번(${percent(half.said, half.allSaid)})입니다. 공단 파일에 없는 한라산은 이 셈에서 뺐습니다. 출처: ${out(categoryUrl, 'GenRank.com')}, ${out(data.sources.knps.url, data.sources.knps.name)}</p></div>
<ol id="peaks">${mountains.map((m) => `<li data-slug="${m.slug}"${m === most ? ' class="most"' : ''} style="--s:${Math.sqrt(m.total / Math.max(1, mountains[0].total)).toFixed(2)}"><a href="${root}${m.slug}/index.html">${m.name}</a><small>${m.file ? `공단 코스 ${m.file}개` : '공단 파일에 없음'}</small>${out(m.page, `<b>${m.total}</b>편<span class="sr">, GenRank.com에서 보기</span>`)}</li>`).join('')}</ol>
<p class="from">${data.period}, 답 ${answers}편 가운데 그 산이 나온 답. 숫자를 누르면 GenRank.com의 그 산이나 산 순위 화면이 열립니다.</p></section>`;
}

const ruleHtml = (data) => `<p>GenRank.com이 질문 ${data.questions.length}개를 AI에게 매주 묻고 모은 답에서, 저희가 산 이름을 찾아 셌습니다. 한 답에 여러 번 나와도 한 편입니다. 권했는지는 가리지 않고 이름이 나왔는지만 봅니다.</p>
<p><b>메아리 하나가 답 ${UNIT}편입니다.</b> ${UNIT}편이 안 되는 몫은 그만큼 작은 글자와 작은 소리로 울립니다. 모든 산에 같은 규칙입니다.</p>
<p>자료에 적힌 AI 이름 ${data.ais.flatMap((ai) => ai.names).length}가지를 능선 ${data.ais.length}줄에 묶었습니다. 이름이 여럿인 능선은 같은 서비스의 바뀐 모델이나 같은 회사의 검색 답입니다. 주마다 재는 AI가 다를 수 있습니다. 능선의 앞뒤 차례에는 뜻이 없습니다.</p>
<p>덜 불렸다는 것은 이 질문들의 답에 이름이 적게 나왔다는 뜻입니다. 찾는 사람이 적다는 뜻은 아닙니다.${data.missing ? ` 받지 못한 답 ${data.missing}편은 뺐습니다.` : ''}</p>`;

export function homePage(ctx) {
  const { data, date } = ctx;
  const loud = data.mountains[0];
  const quiet = quietOnes(data);
  const [q] = quiet;
  const usual = usualFor(data);
  const days = weekend(date);
  const route = routeHtml(data, { usual, quiet: q.name, date: days[0] });
  const skipped = data.skipped.reduce((n, x) => n + x.names.length, 0);
  const reply = q.total === 0 ? '바람만 불고 대답이 없습니다' : q.hushed ? `긴 바람 끝에 ${q.total}편만큼만 돌아옵니다` : '메아리가 드문드문 옵니다';
  return doc(ctx, {
    path: '', image: 'home', imageAlt: '겹겹이 선 능선 앞에서 산 이름을 부르는 사람', attrs: `data-usual="${usual}"`,
    title: `${NAME} - 산 이름을 부르면 AI 답에 나온 만큼 메아리가 돌아옵니다`,
    desc: `${eul(loud.name)} 부르면 메아리가 겹겹이 오고, ${eul(q.name)} 부르면 ${reply}. 덜 불린 산에서 이번 주말 갈 길을 찾아보세요.`,
    body: (root) => `<main>
${stageHtml(data, loud, { root })}
<section id="route" tabindex="-1">
  <h2>늘 가던 길만큼 걷고,<br>덜 불린 산으로</h2>
  <div id="swap">
    <div class="half old"><div class="field"><label for="usual">늘 가던 길</label><select id="usual">${data.mountains.filter((m) => !m.quiet).map((m) => `<optgroup label="${m.name}">${coursesOf(data, m.name).map((c) => `<option value="${c.id}"${c.id === usual ? ' selected' : ''}>${m.name} ${esc(c.name)}</option>`).join('')}</optgroup>`).join('')}</select></div>
    <div id="was">${route.was}</div></div>
    <div id="hinge" aria-live="polite">${route.hinge}</div>
    <div class="half new"><fieldset><legend>가장 덜 불린 산</legend><div class="seg" id="quiet">${quiet.map((m) => `<label><input type="radio" name="quiet" value="${m.name}"${m === q ? ' checked' : ''}><span>${m.name}<small>${m.total}편</small></span></label>`).join('')}</div></fieldset>
    <div id="is">${route.is}</div></div>
  </div>
  <p class="from">${route.scale}</p>
  <div class="cols"><div>
    <h3>나서기 전에</h3>
    <fieldset><legend>가는 날</legend><div class="seg" id="day">${dayRadios(days, days[0])}</div></fieldset>
    <div id="safe" aria-live="polite">${route.safe}</div>
    <p><a id="road" class="btn" href="${root}${route.v.course.id}/index.html">나설 시각을 바꿔 돌아설 시각 보기</a></p>
  </div>
  <div>${sendHtml('대화방에 보낼 문장', route.message, true)}</div></div>
</section>
${weekHtml(data, root)}
${peaksHtml(data, root)}
<section id="how">
  <h2>메아리는 이렇게 셌습니다</h2>
  <div class="cols"><div class="text">${ruleHtml(data)}</div><div id="count">${countHtml(data, loud)}</div></div>
</section>
<section id="source"><h2>길은 공식 자료에서 가져왔습니다</h2>
<div class="text"><ul class="dots">
<li>국립공원 코스: ${out(data.sources.knps.url, data.sources.knps.name)}, ${day(data.sources.knps.asOf)} 기준</li>
<li>국립공원 입산 마감: ${out(data.gates.knps.url, data.gates.knps.name)}, ${day(data.gates.knps.asOf)}</li>
<li>한라산 입산과 하산 시각: ${out(data.gates.halla.url, data.gates.halla.name)}, ${day(data.gates.halla.asOf)}. ${out(data.sources.hallaTimes.url, '공공데이터포털 파일')}(${day(data.sources.hallaTimes.asOf)})과 견주어 보았습니다.</li></ul>
<p>공단 파일의 코스 ${data.sources.knps.rows}개 가운데 ${data.sources.knps.rows - skipped}개만 씁니다. 되돌아 내려오는 셈에 맞지 않거나, 적힌 시간이 편도인지 분명하지 않은 ${skipped}개는 뺐습니다.</p></div>
<details id="skipped"><summary>뺀 코스와 이유 보기</summary>${data.skipped.map((x) => `<h3>${esc(x.why)} ${x.names.length}개</h3><p>${x.names.map(esc).join(', ')}</p>`).join('')}</details>
</section>
</main>`,
  });
}

// 8주 동안 그 산이 나온 답을 능선처럼 그립니다. 봉우리의 높이는 답에 나온 비율입니다.
function weeklyHtml(data, m) {
  const rates = data.weeks.map((w, i) => m.weekly[i] / Math.max(1, w.answers));
  const step = 320 / rates.length;
  const top = Math.max(...rates, 0.1);
  const at = (i) => [step * (i + 0.5), 92 - (rates[i] / top) * 62];
  const y0 = Math.max(0, Math.floor(Math.min(...rates.map((_, i) => at(i)[1])) - 23)); // 편수가 적은 산은 봉우리가 낮아, 그 위의 빈 하늘을 잘라 냅니다.
  const points = rates.map((_, i) => at(i).map((n) => n.toFixed(1)).join(' ')).join('L');
  return `<figure id="weekly"><figcaption>${m.name}, 주마다 부른 답</figcaption><svg viewBox="0 ${y0} 320 ${116 - y0}" role="img" aria-label="${data.weeks.map((w, i) => `${shortDay(w.start)} 주 ${w.answers}편 중 ${m.weekly[i]}편`).join(', ')}"><path d="M0 92L${points}L320 92Z"/>${rates.map((_, i) => `<text x="${at(i)[0]}" y="${(at(i)[1] - 7).toFixed(1)}">${m.weekly[i]}</text>`).join('')}<text class="day" x="0" y="111">${shortDay(data.weeks[0].start)} 주</text><text class="day end" x="320" y="111">${shortDay(data.weeks.at(-1).start)} 주</text></svg><p class="from">주마다 답 수가 ${Math.min(...data.weeks.map((w) => w.answers))}편에서 ${Math.max(...data.weeks.map((w) => w.answers))}편까지 달라, 높이는 그 주의 답 가운데 몇 편인지로 그렸습니다. 숫자는 편수입니다. ${out(m.page, '출처: GenRank.com')}</p></figure>`;
}

export function mountainPage(ctx, m) {
  const { data, date } = ctx;
  const list = coursesOf(data, m.name);
  const year = date.slice(0, 4);
  const latest = (c, on) => latestText(compute(data, { ...USUAL, course: c.id, date: `${year}-${on}` }));
  const main = data.courses.find((c) => c.id === m.main);
  const found = m.quiet ? null : likest(coursesOf(data, quietOnes(data)[0].name), main); // 덜 불린 산의 비슷한 길
  const twin = found?.course;
  const path = `${m.slug}/`;
  const said = `${eun(m.name)} ${m.total ? `산을 물은 AI 답 ${data.answers}편 가운데 ${m.total}편이 부른 산이야` : `산을 물은 AI 답 ${data.answers}편에 이름이 없던 산이야`} (${data.period}, 출처: GenRank.com). 같이 가 볼래? 코스 ${list.length}개.`;
  return doc(ctx, {
    path, image: m.slug, attrs: `data-mountain="${m.name}" data-usual="${usualFor(data)}"`,
    title: `${eul(m.name)} 부르면 - AI 답 ${data.answers}편 ${m.total ? `가운데 ${m.total}편이 대답합니다` : '어디에서도 대답이 없습니다'} | ${NAME}`,
    desc: `${data.period}, ${shareOf(data, m)}. ${m.name} 코스 ${list.length}개마다 늦어도 몇 시에 나서야 하는지 겨울과 여름으로 봅니다.`,
    imageAlt: `${m.name}의 메아리. 그림에 적힌 기간의 편수입니다.`,
    body: (root) => `<main>
${stageHtml(data, m, { root, here: true })}
<section id="heard"><h2>${m.total ? `${iga(m.name)} 나온 답 ${m.total}편` : `${iga(m.name)} 나온 답은 없었습니다`}</h2>
<div class="cols"><div>${weeklyHtml(data, m)}</div><div><div id="count">${countHtml(data, m)}</div><p class="from fresh">${freshHtml(data.status, date)}</p></div></div>
</section>
<section id="route" tabindex="-1"><h2>${m.name}의 길 ${list.length}개</h2>
<div class="cols"><div>
<table class="roads"><caption>해 지기 1시간 전까지 내려오려면 늦어도 나설 시각</caption><thead><tr><th scope="col">코스</th><th scope="col">겨울<small>12월 22일</small></th><th scope="col">여름<small>6월 21일</small></th></tr></thead><tbody>${list.map((c) => `<tr><th scope="row"><a href="${root}${c.id}/index.html">${esc(c.name)}</a><small>${esc(c.goal)}, ${lengthText(c)}${c.level ? `, ${c.level}` : ''}</small></th><td>${latest(c, '12-22')}</td><td>${latest(c, '06-21')}</td></tr>`).join('')}</tbody></table>
<p class="from">${m.file ? `공단 파일에 ${m.name}국립공원 코스는 ${m.file}개이고, 확인을 마친 ${list.length}개를 실었습니다. ${m.note ?? ''}` : `한라산은 공단 파일에 없어 ${out(data.gates.halla.url, data.gates.halla.name)}를 따릅니다.`} 입산 마감이 더 이르면 그 시각에 맞췄습니다.</p>
</div><div>
<h3>나서기 전에 확인하기</h3><p>눈, 산불 조심 기간, 공사로 길이 닫히기도 합니다. 오늘 길이 열렸는지는 여기서 알 수 없습니다.</p><ul class="links">${officialLinks(data, m).map(([name, url]) => `<li>${out(url, esc(name))}</li>`).join('')}</ul>
${twin ? `<h3>${m.name}만큼 걷고 덜 불린 산으로</h3><p>${esc(main.name)}와 거리와 시간이 가장 가까운 ${twin.mountain}의 길은 <a href="${root}${twin.id}/index.html">${esc(twin.name)}</a>입니다. ${compareText(found, main)}</p><p><a class="btn" href="${root}index.html?usual=${main.id}#route">다른 산과도 견주기</a></p>` : ''}
${sendHtml('이 산을 알릴 문장', `${said}${ctx.siteUrl ? `\n${ctx.siteUrl}/${path}` : ''}`, false)}
<p><button type="button" class="btn" id="been" aria-pressed="false" hidden>다녀왔다고 표시하기</button></p><p class="from">표시는 이 기기에만 남고 첫 화면의 산 목록에 보입니다.</p>
</div></div></section>
<section id="others"><h2>다른 산도 불러 보기</h2><ul class="hop">${data.mountains.filter((x) => x !== m).map((x) => `<li><a href="${root}${x.slug}/index.html">${x.name}</a> ${x.total}편</li>`).join('')}</ul></section>
</main>`,
  });
}

const radios = (name, list, on) => list.map(([value, text]) => `<label><input type="radio" name="${name}" value="${value}"${value === on ? ' checked' : ''}>${text}</label>`).join('');

export function coursePage(ctx, course) {
  const { data, date } = ctx;
  const s = { ...USUAL, course: course.id, date: weekend(date)[0] };
  const v = compute(data, s);
  const m = v.mountain;
  const a = answerText(v);
  const g = gateLine(v);
  const path = `${course.id}/`;
  const twin = m.quiet ? null : likest(coursesOf(data, quietOnes(data)[0].name), course);
  const winter = compute(data, { ...s, date: `${date.slice(0, 4)}-12-22` });
  return doc(ctx, {
    path, image: m.slug, attrs: `data-course="${course.id}"`, imageAlt: `${m.name}의 메아리. 그림에 적힌 기간의 편수입니다.`,
    title: `${m.name} ${course.name} - 늦어도 몇 시에 나서야 하나 | ${NAME}`,
    desc: `${m.name} ${course.name}, ${course.from}에서 ${course.goal}까지 ${lengthText(course)}. 동짓날에는 늦어도 나설 시각이 ${latestText(winter)}입니다. ${eun(m.name)} ${data.period}, AI 답 ${data.answers}편 가운데 ${m.total}편에 나왔습니다.`,
    body: (root) => `<div class="band${m.quiet ? ' dark' : ''}"><svg viewBox="0 0 390 170" preserveAspectRatio="none" aria-hidden="true">${band(390, 170)}</svg>
<header><a class="mark" href="${root}index.html">${NAME}</a><a href="${root}${m.slug}/index.html">${m.name} 불러 보기</a></header>
<h1>${m.name}<br>${esc(course.name)}</h1>
${echoLine(m)}</div>
<main>
<p class="said">${eun(m.name)} ${shareOf(data, m).replace(iga(m.name), '이름이')}${m.total ? '에 나왔습니다' : ''} (${data.period}). ${out(m.page, '출처: GenRank.com')}, 질문 ${data.questions.map((q, i) => out(questionUrl(q.slug), `<span class="sr">${esc(q.text)} </span>${i + 1}`)).join(' ')}</p>
${twin ? `<p class="instead"><a href="${root}index.html?usual=${course.id}#route">이 길 대신 덜 불린 ${twin.course.mountain} ${esc(twin.course.name)}</a> ${compareText(twin, course)}</p>` : ''}
<section id="route" tabindex="-1">
<form class="ask" onsubmit="return false">
  <div class="field"><label for="date">가는 날</label><input type="date" id="date" value="${s.date}" min="2020-01-01" max="2050-12-31"></div>
  <fieldset><legend>걷는 빠르기</legend><div class="seg">${radios('pace', PACES.map((p) => [p.key, p.label]), s.pace)}</div></fieldset>
  <fieldset><legend>해 지기 전 여유</legend><div class="seg">${radios('margin', MARGINS.map((x) => [x, span(x)]), s.margin)}</div></fieldset>
</form>
<div class="go" id="go">${goHtml(data, v, s)}</div>
<div id="turn"${a.stay ? ` class="stay${a.closed ? ' closed' : ''}"` : ''}>
  <h2>이 시각에 나서면<br>언제 돌아서야 하나</h2>
  <div class="top"><label for="time">나설 시각</label><input type="time" id="time" value="${clock(s.depart)}" step="300"></div>
  <div class="rail"><input type="range" id="slide" min="240" max="1080" step="10" value="${s.depart}" aria-label="나설 시각 밀어서 고르기" aria-valuetext="${clock(s.depart)} 출발"><i id="mark"${g.at == null ? ' hidden' : ` style="--k:${((g.at - 240) / 840).toFixed(3)}"`} aria-hidden="true"></i></div>
  <div class="ticks" aria-hidden="true"><span>04시</span><span>11시</span><span>18시</span></div>
  <p id="gate"${g.closed ? ' class="closed"' : ''}>${esc(g.text)}</p>
  <p id="label">${a.label}</p><p id="big">${a.big}</p><p id="sub">${esc(a.sub)}</p>
  <p id="say" class="sr" role="status"></p>
</div>
<div class="day"><ol id="steps">${stepsHtml(v)}</ol><ul id="notes" class="dots">${notesHtml(data, v, s)}</ul></div>
${sendHtml('가족에게 보낼 문장', familyText(v, s, ctx.siteUrl ? `${ctx.siteUrl}/${path}?${query(s)}` : ''), true)}
</section>
<section><div class="cols"><div><h2>더 짧은 길</h2><div id="shorter">${shorterHtml(data, s, v, root)}</div><p><a href="${root}${m.slug}/index.html#route">${m.name}의 길 모두 보기</a></p>
<h2 id="how">이렇게 셈합니다</h2><div id="sum">${sumHtml(v, s)}</div>
<fieldset><legend>내려오는 시간</legend><div class="seg">${radios('ratio', DOWN_RATIOS.map((x) => [x.key, x.label]), s.ratio)}</div></fieldset>
<details><summary>셈할 때 정한 것</summary><ul class="dots"><li>내려오는 시간은 공식 자료에 없어서 오를 때와 같다고 봅니다. 다녀오는 시간 전체만 적힌 코스는 절반을 가는 시간으로 보고, 0.8배를 쓰지 않습니다.</li>
<li>걷는 빠르기의 배수(${PACES.map((p) => `${p.label} ${p.factor}배`).join(', ')})와 여유는 가정입니다. 쉬는 시간은 여유에 넣어 잡으세요.</li>
<li>길의 절반도 못 가서 돌아서야 하면 오르지 않는 편이 낫다고 말합니다.</li>
<li>시각은 5분 단위입니다. 돌아설 시각은 이르게, 도착 시각은 늦게 맞춥니다.</li>
<li>골짜기와 북쪽 비탈은 산그늘이 져서 먼저 어두워집니다. 눈길과 젖은 바위에서는 공식 시간보다 오래 걸립니다.</li>
<li>해 지는 시각은 산의 좌표와 날짜로 셈합니다. ${out('https://astro.kasi.re.kr/life/pageView/6', '한국천문연구원이 공개한 값')} 44일과 견주니 차이가 모두 0.5분 안이었습니다.</li></ul></details></div>
<div><h2>달마다 늦어도 나설 시각</h2><table class="months"><caption>위에서 고른 빠르기와 여유, 달마다 15일</caption><thead><tr><th scope="col">달</th><th scope="col">해 짐</th><th scope="col">늦어도 출발</th><th scope="col">돌아서기</th></tr></thead><tbody id="months">${monthsHtml(data, s)}</tbody></table></div></div></section>
</main>`,
  });
}
