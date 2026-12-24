// data/site.json을 읽어 dist/에 정적 화면을 만듭니다. 바깥 꾸러미를 쓰지 않습니다.
//   SITE_URL=https://... node scripts/build.mjs
// 시험에서는 SITE_DATA로 다른 자료를, OUT_DIR로 다른 폴더를 씁니다.
import fs from 'node:fs/promises';
import { PACES, MARGINS, DOWN_RATIOS, clock, span, dateLabel, validDate } from '../lib/plan.mjs';
import { sunAltitude } from '../lib/sun.mjs';
import { questionUrl } from '../lib/links.mjs';
import { renderScene, sceneTone } from '../src/scene.mjs';
import * as V from '../src/view.mjs';
import { kstDay, noticeText, freshHtml } from '../src/fresh.mjs';
import { byNewest, readWeeks, sumWeeks } from '../lib/weeks.mjs';

const root = new URL('../', import.meta.url);
const out = new URL(process.env.OUT_DIR ?? 'dist/', root);
const read = (p) => fs.readFile(new URL(p, root), 'utf8');
const site = JSON.parse(await read(process.env.SITE_DATA ?? 'data/site.json'));
const SITE_URL = (process.env.SITE_URL ?? '').replace(/\/$/, '');
const date = validDate(process.env.BUILD_DATE) ? process.env.BUILD_DATE : kstDay();
const { esc, EXAMPLE } = V;
const { count, ranking } = site.genrank;
const monthDay = V.shortDate;
const weeks = byNewest(await readWeeks(root));
// 여러 주를 센 값이 없으면 이번 주 값만 보여 줍니다.
const sum = sumWeeks(weeks) ?? { ...count.total, missing: 0, weeks: 1, from: count.week_start, to: count.week_start };
const skippedCount = site.skipped.reduce((n, x) => n + x.names.length, 0);
const hasImage = new Set((await fs.readdir(new URL('public/og/', root))).map((f) => f.replace('.png', '')));

// 브라우저용 묶음: import 줄과 export 낱말만 떼어 이어 붙입니다. 파일로 열어도 돌게 하려는 것입니다.
const parts = await Promise.all(['lib/plan.mjs', 'lib/sun.mjs', 'lib/links.mjs', 'src/scene.mjs', 'src/view.mjs', 'src/fresh.mjs', 'src/app.mjs'].map(read));
const script = `(()=>{'use strict';\n${parts.map((p) => p.replace(/^import .*$/gm, '').replace(/^export /gm, '')).join('\n')}\n})();\n`;
new Function(script); // 문법이 깨졌으면 여기서 멈춥니다.
const loader = await read('src/load.js');
// 파일로 열 때는 index.html까지 적어야 열리고, 배포한 주소에서는 canonical과 같은 짧은 주소를 씁니다.
const live = (text) => (SITE_URL ? text.replaceAll('/index.html', '/') : text);

const ICON = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' fill='%23dde2e4'/%3E%3Ccircle cx='23' cy='10' r='4' fill='%23e2ffcc' stroke='%232d3329'/%3E%3Cpath d='M0 32L14 10L32 32z' fill='%23161b13'/%3E%3C/svg%3E";
const radios = (name, list, on) => list.map(([value, text]) => `<label><input type="radio" name="${name}" value="${value}"${value === on ? ' checked' : ''}><span>${text}</span></label>`).join('');
const link = (url, text) => `<a href="${url}" target="_blank" rel="noopener">${text}</a>`;

const notice = noticeText(site.genrank, date);
const noticeHtml = `<p class="trial" id="notice" role="status"${notice ? '' : ' hidden'}>${notice}</p>`;
const fresh = `<p class="fresh">${freshHtml(site.genrank, date)}</p>`;

function countTable() {
  if (!count.answers.length) return '<p>이번 주 답을 아직 받지 못했습니다.</p>';
  const cell = (q, m) => {
    const a = count.answers.find((x) => x.question === q.slug && x.model === m);
    if (!a) return '<td>답 없음</td>';
    const said = [a.sunset && '해', a.descend && '시각', a.closing && '마감'].filter(Boolean).join(', ');
    return said ? `<td class="yes">${said}</td>` : '<td><span aria-hidden="true">-</span><span class="sr">말하지 않음</span></td>';
  };
  return `<table class="fix"><caption>${monthDay(count.week_start)} 주의 답마다 무엇을 말했나 (해: 해 지는 때, 시각: 내려올 시각, 마감: 입산 마감이나 통제)</caption><thead><tr><th scope="col"><span class="sr">AI</span></th>${count.questions.map((q, i) => `<th scope="col">${link(questionUrl(q.slug), `<span class="sr">${esc(q.text)} </span>${i + 1}`)}</th>`).join('')}</tr></thead><tbody>${count.models.map((m) => `<tr><th scope="row">${esc(m)}</th>${count.questions.map((q) => cell(q, m)).join('')}</tr>`).join('')}</tbody></table><ol class="qs">${count.questions.map((q) => `<li>${link(questionUrl(q.slug), esc(q.text))}</li>`).join('')}</ol>`;
}

function weekTable() {
  if (weeks.length < 2) return '';
  const shown = weeks.slice(0, 8);
  return `<table class="fix wk"><caption>주마다 센 값${weeks.length > 8 ? ' (최근 8주)' : ''}</caption><thead><tr><th scope="col">주</th><th scope="col">답</th><th scope="col">해 지는 때</th><th scope="col">내려올 시각</th><th scope="col">마감이나 통제</th></tr></thead><tbody>${shown.map((w) => `<tr><th scope="row">${monthDay(w.week_start)}</th><td>${w.answers}</td><td>${w.sunset}</td><td>${w.descend}</td><td>${w.closing}</td></tr>`).join('')}</tbody></table>`;
}
// 12월 6일 주부터 GenRank가 재는 AI가 8곳에서 6곳으로 줄었습니다(API 문서의 바뀐 내용 2.9.2).
const panelNote = sum.from < '2026-12-06' ? '주마다 답 수가 다른 것은 GenRank.com이 12월 6일 주부터 재는 AI를 8곳에서 6곳으로 줄였기 때문입니다. ' : '';
const missingNote = sum.missing ? `받지 못한 답 ${sum.missing}편은 뺐습니다. ` : '';

function page({ course, home }) {
  const s = { course: course.id, date, depart: 540, pace: 'normal', margin: 60, ratio: 'same' };
  const v = V.compute(site, s);
  const a = V.answerText(v);
  const g = V.gateLine(v);
  const rel = home ? './' : '../../';
  const path = home ? '/' : `/${course.id}/`;
  const title = home ? '돌아설 시각 - 해 지기 전에 산에서 내려오려면 몇 시에 돌아서야 하나' : `${course.mountain} ${course.name} 돌아설 시각 - 해 지기 전에 ${course.goal}에서 내려오기`;
  const winter = V.compute(site, { ...s, date: `${date.slice(0, 4)}-12-22` });
  const lastStart = winter.r.latestDepart >= (winter.gate?.open ?? 0) ? `동지 무렵에는 늦어도 ${clock(winter.r.latestDepart)}에 나서야 ${course.goal}까지 다녀옵니다.` : '';
  const desc = home
    ? `AI가 권한 산과 코스, 날짜, 출발 시각을 고르면 해 지는 시각에서 거꾸로 셈해 늦어도 몇 시에 돌아서야 하는지 알려 줍니다.`
    : `${course.mountain} ${course.name}(${course.km ?? '-'}km)의 돌아설 시각을 날짜와 출발 시각에 맞춰 셈합니다. ${lastStart}`;
  const image = `${SITE_URL ? `${SITE_URL}/` : rel}og/${!home && hasImage.has(v.mountain.slug) ? v.mountain.slug : 'home'}.png`;
  const at = v.plan.kind === 'stay' ? v.plan.depart : v.plan.turn;
  const size = { W: 390, H: 420 };
  const scene = renderScene({ ...size, plan: v.plan, at, fraction: v.plan.kind === 'stay' ? 0 : v.plan.fraction, date, lat: v.mountain.lat, lon: v.mountain.lon, goal: esc(course.goal) });
  const week = count.week_start;
  const ex = (on) => (on ? ` ${EXAMPLE}` : '');
  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta name="theme-color" content="#dde2e4">
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${image}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:site_name" content="돌아설 시각">
<meta property="og:locale" content="ko_KR">
<meta name="twitter:card" content="summary_large_image">
${SITE_URL ? `<link rel="canonical" href="${SITE_URL}${path}">\n<meta property="og:url" content="${SITE_URL}${path}">\n` : ''}<link rel="icon" href="${ICON}">
<link rel="stylesheet" href="${rel}assets/style.css">
</head>
<body data-root="${rel}" data-course="${course.id}" data-site="${esc(SITE_URL)}">
<a class="skip" href="#answer">답으로 바로 가기</a>
${noticeHtml}
<header><a class="mark" href="${rel}${home ? '' : 'index.html'}">돌아설 시각<small>해 지기 전에 산에서 내려오기</small></a><a class="btn" href="#how">셈하는 법</a></header>
<main>
<div id="scene" data-kind="${v.plan.kind}"${a.closed ? ' data-closed' : ''} data-tone="${sceneTone(sunAltitude(date, at, v.mountain.lat, v.mountain.lon))}">
<svg id="picture" viewBox="0 0 ${size.W} ${size.H}" preserveAspectRatio="xMidYMax slice" role="img" aria-label="산길 그림. ${dateLabel(date)} 09:00 출발. ${a.label} ${a.big}.">${scene}</svg>
<div id="answer" tabindex="-1"><h1 id="where">${esc(`${course.mountain} ${course.name}`)}</h1><p id="label">${a.label}</p><p id="big">${a.big}</p></div>
<span id="moment" aria-hidden="true"></span><button type="button" class="btn" id="play">하루 미리 보기</button>
</div>
<p class="trial" id="load" role="status" data-at="${dateLabel(date)} 09:00" hidden></p>
<p class="sr" id="say" aria-live="polite"></p>
<div class="tool">
<div class="depart"><div class="top"><label for="time">출발 시각</label><input type="time" id="time" value="09:00" step="300"></div>
<div class="rail"><input type="range" id="slide" min="240" max="1080" step="10" value="540" aria-label="출발 시각 밀어서 고르기" aria-valuetext="09:00 출발"><i id="mark"${g.at == null ? ' hidden' : ` style="--k:${(g.at - 240) / 840}"`} aria-hidden="true"></i></div>
<div class="ticks" aria-hidden="true"><span>04시</span><span>11시</span><span>18시</span></div>
<p id="gate"${g.closed ? ' class="closed"' : ''}>${esc(g.text)}</p></div>
<p id="sub">${esc(a.sub)}</p>
<form class="form" onsubmit="return false">
<div class="field wide"><label for="mountain">산</label><select id="mountain">${V.mountainOptions(site, course.mountain)}</select><small id="rank">${V.rankHtml(site, v)}</small></div>
<div class="field wide"><label for="course">코스 (다녀오는 시간)</label><select id="course">${V.courseOptions(site, course.mountain, course.id)}</select><small id="course-facts">${esc(V.facts(course))}</small><a class="more" href="#all">산 ${site.mountains.length}곳 코스 ${site.courses.length}개 모두 보기</a></div>
<div class="field wide"><label for="date">날짜</label><input type="date" id="date" value="${date}" min="2020-01-01" max="2050-12-31"></div>
<fieldset class="wide"><legend>걷는 빠르기</legend><div class="seg">${radios('pace', PACES.map((p) => [p.key, p.label]), 'normal')}</div></fieldset>
<fieldset class="wide"><legend>해 지기 전 여유</legend><div class="seg">${radios('margin', MARGINS.map((x) => [x, span(x)]), 60)}</div></fieldset>
</form>
<div class="detail"><ol id="steps">${V.stepsHtml(v)}</ol><ul id="notes" class="dots">${V.notesHtml(site, v, s)}</ul></div>
</div>
<section class="dark"><h2>떠나기 전에 챙기기</h2><div class="cols"><div>
<p>돌아설 시각을 달력에 담고, 집에 있는 사람에게도 보내 두세요.</p>
<div class="acts"><button type="button" class="btn" id="calendar">달력에 알림 담기</button><button type="button" class="btn" id="share">가족에게 보내기</button><button type="button" class="btn" id="copy">문장 복사</button></div>
<p id="done" role="status"></p>
<div class="memo"><label class="sr" for="message">가족에게 보낼 문장</label><textarea id="message" readonly>${esc(V.shareText(v, s, SITE_URL ? `${SITE_URL}/${course.id}/` : ''))}</textarea></div></div>
<div><h3 class="first">같은 시각에 나서도 되는 더 짧은 코스</h3><div id="shorter">${V.shorterHtml(site, s, v)}</div>
<h3 style="margin-top:40px">통제되었는지는 공식 안내에서</h3><p>날씨나 산불로 길이 닫히는지는 여기서 알 수 없습니다. 떠나는 날 아침에 확인하세요.</p><ul id="official" class="list">${V.officialHtml(site, v)}</ul></div></div>
</section>
${home ? `<section id="now"><h2>AI가 권한 산, 늦어도 몇 시에 나서야 하나</h2>
<p>위에서 고른 날짜와 빠르기, 여유로 산마다 대표 코스를 셈했습니다. 순위는 AI가 얼마나 자주, 먼저 말했는지이고 산이 쉽거나 좋다는 뜻이 아닙니다.</p>
<div id="ranked">${V.rankedHtml(site, s, rel)}</div>
<p class="src">순위 ${ranking.week_start} 주${ex(site.sample.genrank)}, 출처: ${link(ranking.url, 'GenRank.com 산 순위')}. 순위를 누르면 그 산의 GenRank.com 화면이 열립니다. 빠진 순위는 코스 이름이거나 우리 자료에 없는 산입니다. 시각은 공식 코스 자료와 해 지는 시각으로 우리가 셈했습니다.</p>${fresh}</section>
` : ''}<section class="line"><h2>${V.countTitle(sum)}</h2><div class="cols"><div>
<p>GenRank.com은 산을 묻는 질문 ${count.questions.length}개를 매주 여러 AI에게 묻습니다. ${sum.weeks > 1 ? `${monthDay(sum.from)} 주부터 ${monthDay(sum.to)} 주까지 ${sum.weeks}주 동안` : `${monthDay(sum.to)} 주에`} 나온 답 <b>${sum.answers}편</b>을 같은 규칙으로 셌습니다.</p>
<ul class="count"><li><b>${sum.sunset}<i>편</i></b><span>해가 언제 지는지, 일찍 진다고 말한 답</span></li><li><b>${sum.descend}<i>편</i></b><span>몇 시까지 내려오라고 말한 답</span></li><li><b>${sum.closing}<i>편</i></b><span>입산 마감이나 통제, 입산 시간을 말한 답</span></li></ul>
<p class="src">${sum.from} 주${sum.weeks > 1 ? `부터 ${sum.to} 주까지` : ''} 잰 답. ${V.sourceHtml(site.genrank)}</p>
${weekTable()}
<p class="src">${panelNote}${missingNote}정해 둔 낱말로 가리는 규칙이라 「입산 통제 여부를 확인하세요」 같은 말도 셉니다. 센 값은 이 화면이 낸 것이고 GenRank.com의 결과가 아닙니다.</p>
<p id="mountain-count">${V.mountainCountHtml(site, v)}</p>
</div><div>${countTable()}
<p class="src">${week} 주에 잰 답. ${V.sourceHtml(site.genrank)}. 답은 각 AI가 만든 것이고 GenRank.com의 의견이 아닙니다.</p>${fresh}</div></div>
</section>
<section class="line"><h2>달마다 늦어도 몇 시에 나서야 하나</h2>
<p>위에서 고른 코스와 빠르기, 여유로 셈했습니다. 날짜는 달마다 15일입니다.</p>
<div style="margin-top:16px"><table id="mt"><thead><tr><th scope="col"><span class="sr">달</span></th><th scope="col">해 짐</th><th scope="col">늦어도 출발</th><th scope="col">늦어도 돌아서기</th></tr></thead><tbody id="months">${V.monthsHtml(site, s)}</tbody></table></div>
</section>
<section class="line" id="how"><h2>이렇게 셈합니다</h2><div class="cols"><div>
<div id="sum">${V.sumHtml(v, s)}</div>
<h3>가정한 것</h3><ul class="dots">
<li>내려오는 시간은 공식 자료에 따로 없습니다. 그래서 오를 때와 같다고 봅니다.</li>
<li>다녀오는 시간 전체만 적힌 코스는 절반을 가는 시간으로 봅니다. 이런 코스에는 「오를 때의 0.8배」를 쓰지 않습니다.</li>
<li>길 중간에 통제지점이 있으면 거기 닿는 시각도 마감과 견줍니다.</li>
<li>걷는 빠르기의 배수(${PACES.map((p) => `${p.label} ${p.factor}배`).join(', ')})와 여유 시간은 직접 고르는 값입니다. 쉬는 시간은 여유에 넣어 잡으세요.</li>
<li>길의 절반도 못 가서 돌아서야 하면 오르지 않는 편이 낫다고 말합니다.</li>
<li>돌아설 시각은 5분 단위로 이르게, 도착 시각은 늦게 맞춥니다.</li></ul>
<fieldset style="margin-top:24px"><legend>내려오는 시간</legend><div class="seg" style="max-width:420px">${radios('ratio', DOWN_RATIOS.map((x) => [x.key, x.label]), 'same')}</div></fieldset></div>
<div><h3 style="margin-top:0">더 일찍 돌아서야 하는 때</h3><ul class="dots">
<li>골짜기와 북쪽 비탈은 산그늘이 져서 해 지는 시각보다 먼저 어두워집니다.</li>
<li>눈길, 얼음길, 젖은 바위에서는 공식 시간보다 오래 걸립니다.</li>
<li>함께 가는 사람 가운데 가장 느린 사람에게 맞추세요.</li>
<li>이 화면은 계획을 돕는 계산기입니다. 현장 안내와 통제가 먼저입니다. 위급하면 119에 전화하세요.</li></ul>
<h3>해 지는 시각</h3><p>산의 좌표와 날짜로 셈합니다. 서울, 속초, 남원, 제주의 44일을 ${link('https://astro.kasi.re.kr/life/pageView/6', '한국천문연구원이 공개한 값')}과 견주니 차이가 모두 0.5분 안이었습니다. 산이 가려 해가 먼저 넘어가는 것은 셈에 없습니다.</p></div></div>
</section>
<section class="line"><h2>자료</h2><ul class="dots">
<li>AI의 산 추천과 답: ${V.sourceHtml(site.genrank)}, 순위 ${ranking.week_start} 주${ex(site.sample.genrank)}, 답 세기 ${sum.weeks > 1 ? `${sum.from} 주부터 ${sum.to} 주까지` : `${week} 주`}</li>
<li>국립공원 코스: ${link(site.sources.knps.url, esc(site.sources.knps.name))}, ${site.sources.knps.asOf} 기준</li>
<li>국립공원 입산 마감: ${link(site.gates.knps.url, esc(site.gates.knps.name))}, ${esc(site.gates.knps.asOf)}</li>
<li>한라산 입산과 하산 시각: ${link(site.gates.halla.url, esc(site.gates.halla.name))}, ${esc(site.gates.halla.asOf)}. ${link(site.sources.hallaTimes.url, '공공데이터포털 파일')}(${site.sources.hallaTimes.asOf})과 견주어 보았습니다.</li>
<li>한라산 소요시간: ${link('https://www.jeju.go.kr/hallasan/info/info/realtime.htm', '한라산국립공원관리소')}</li></ul>
<p style="margin-top:16px">국립공원공단 파일의 코스 ${site.sources.knps.rows}개 가운데 ${site.sources.knps.rows - skippedCount}개만 씁니다. 되돌아 내려오는 셈에 맞지 않거나, 적힌 시간이 편도인지 분명하지 않은 ${skippedCount}개는 뺐습니다.</p>
${home ? `<details id="skipped"><summary>뺀 코스와 이유 보기</summary>${site.skipped.map((x) => `<h3>${esc(x.why)} ${x.names.length}개</h3><p>${x.names.map(esc).join(', ')}</p>`).join('')}</details>` : `<p><a href="${rel}index.html#skipped">뺀 코스와 이유 보기</a></p>`}
</section>
<section class="line" id="all"><h2>산과 코스 모두 보기</h2>
<p>산을 누르면 코스마다 겨울과 여름에 늦어도 몇 시에 나서야 하는지 견줍니다. 아래 칸을 펼치면 코스마다 따로 열리는 주소가 있습니다.</p>
<ul class="hop">${site.mountains.map((x) => `<li><a href="${rel}${x.slug}/index.html">${esc(x.name)} 코스 ${V.coursesOf(site, x.name).length}개</a></li>`).join('')}</ul>
${site.mountains.map((x) => `<details${x.name === course.mountain ? ' open' : ''}><summary>${esc(x.name)} <span>${V.coursesOf(site, x.name).length}개</span></summary><ul class="list many">${V.coursesOf(site, x.name).map((c) => `<li><a href="${rel}${c.id}/index.html">${esc(c.name)}</a><span>${esc(c.goal)}, ${c.km}km, ${V.official(c)}</span></li>`).join('')}</ul></details>`).join('')}</section>
</main>
<footer>출처: ${link('https://www.genrank.com/ko-kr', 'GenRank.com')}. 고른 값은 이 화면 밖으로 보내지 않습니다. ${dateLabel(date)}에 만든 화면입니다.</footer>
<noscript><p class="trial">자바스크립트가 꺼져 있어 값을 바꿀 수 없습니다. 위에 보이는 것은 ${dateLabel(date)} 09:00 출발로 셈한 값입니다.</p></noscript>
<script>${loader}</script>
<script src="${rel}assets/data.js"></script>
<script src="${rel}assets/app.js"></script>
</body>
</html>
`;
}

// 산마다 따로 여는 화면. 겨울과 여름에 늦어도 나설 시각을 코스별로 견줍니다.
function mountainPage(m) {
  const list = V.coursesOf(site, m.name);
  const at = (c, day) => { const v = V.compute(site, { course: c.id, date: day, depart: 540, pace: 'normal', margin: 60, ratio: 'same' }); return v.r.latestDepart >= Math.max(v.gate?.open ?? 0, 0) ? clock(v.r.latestDepart) : '하루에 어려움'; };
  const y = date.slice(0, 4);
  const main = V.mainCourse(site, m);
  const v = V.compute(site, { course: main.id, date, depart: 540, pace: 'normal', margin: 60, ratio: 'same' });
  const title = `${m.name} 등산, 늦어도 몇 시에 나서야 하나 - 코스 ${list.length}개`;
  const desc = `${m.name} 코스 ${list.length}개를 해 지기 1시간 전까지 내려오려면 늦어도 몇 시에 나서야 하는지 겨울과 여름으로 견줍니다. ${main.goal}까지는 12월 22일에 ${at(main, `${y}-12-22`)}, 6월 21일에 ${at(main, `${y}-06-21`)}입니다.`;
  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<meta name="theme-color" content="#dde2e4">
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${SITE_URL ? `${SITE_URL}/` : '../'}og/${hasImage.has(m.slug) ? m.slug : 'home'}.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:site_name" content="돌아설 시각">
<meta property="og:locale" content="ko_KR">
<meta name="twitter:card" content="summary_large_image">
${SITE_URL ? `<link rel="canonical" href="${SITE_URL}/${m.slug}/">\n<meta property="og:url" content="${SITE_URL}/${m.slug}/">\n` : ''}<link rel="icon" href="${ICON}">
<link rel="stylesheet" href="../assets/style.css">
</head>
<body>
${noticeHtml}
<header><a class="mark" href="../index.html">돌아설 시각<small>해 지기 전에 산에서 내려오기</small></a><a class="btn" href="../index.html#how">셈하는 법</a></header>
<main><section class="line"><h1 class="h2">${esc(m.name)}, 늦어도 몇 시에 나서야 하나</h1>
<p>코스 끝까지 갔다가 해 지기 1시간 전에 산 아래로 내려오는 때에서 거꾸로 셈했습니다. 입산 마감이 더 이르면 그 시각에 맞췄습니다. 코스를 누르면 날짜와 출발 시각을 바꿔 볼 수 있습니다.</p>
<table class="mts"><thead><tr><th scope="col">코스</th><th scope="col">겨울<br>12월 22일</th><th scope="col">여름<br>6월 21일</th></tr></thead><tbody>${list.map((c) => `<tr><th scope="row"><a href="../${c.id}/index.html">${esc(c.name)}</a><small>${esc(c.goal)}, ${V.official(c)}</small></th><td>${at(c, `${y}-12-22`)}</td><td>${at(c, `${y}-06-21`)}</td></tr>`).join('')}</tbody></table>
<h2 class="h3">AI의 답에서 ${esc(m.name)}</h2><p>${V.rankHtml(site, v)}</p><p>${V.mountainCountHtml(site, v)}</p>${fresh}
<h2 class="h3">통제되었는지는 공식 안내에서</h2><ul class="list">${V.officialHtml(site, v)}</ul></section>
<section class="line"><h2>다른 산</h2><ul class="hop">${site.mountains.filter((x) => x !== m).map((x) => `<li><a href="../${x.slug}/index.html">${esc(x.name)}</a></li>`).join('')}</ul></section></main>
<footer>출처: ${link('https://www.genrank.com/ko-kr', 'GenRank.com')}, 국립공원공단, 한라산국립공원관리소. ${dateLabel(date)}에 만든 화면입니다. 현장 안내와 통제가 먼저입니다.</footer>
</body>
</html>
`;
}

await fs.rm(out, { recursive: true, force: true });
await fs.mkdir(new URL('assets/', out), { recursive: true });
await fs.writeFile(new URL('assets/app.js', out), live(script));
// 화면마다 되풀이하지 않게 자료는 한 파일로 둡니다.
const slim = { officialKnps: site.officialKnps, gates: site.gates, mountains: site.mountains, courses: site.courses, genrank: { ...site.genrank, count: { week_start: count.week_start, questions: count.questions, answers: count.answers.map(({ mountains, descend }) => ({ mountains, descend })) } } };
await fs.writeFile(new URL('assets/data.js', out), `window.TURNBACK=${JSON.stringify(slim)};\n`);
await fs.writeFile(new URL('assets/style.css', out), await read('src/style.css'));
await fs.cp(new URL('public/', root), out, { recursive: true });
await fs.writeFile(new URL('index.html', out), live(page({ course: site.courses.find((c) => c.id === 'seorak/osaek') ?? site.courses[0], home: true })));
for (const course of site.courses) {
  await fs.mkdir(new URL(`${course.id}/`, out), { recursive: true });
  await fs.writeFile(new URL(`${course.id}/index.html`, out), live(page({ course })));
}
for (const m of site.mountains) await fs.writeFile(new URL(`${m.slug}/index.html`, out), live(mountainPage(m)));
if (SITE_URL) {
  await fs.writeFile(new URL('sitemap.xml', out), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${['', ...site.mountains.map((m) => `${m.slug}/`), ...site.courses.map((c) => `${c.id}/`)].map((p) => `<url><loc>${SITE_URL}/${p}</loc><lastmod>${date}</lastmod></url>`).join('')}</urlset>\n`);
}
console.log(`dist/에 화면 ${1 + site.mountains.length + site.courses.length}장을 만들었습니다.`);
