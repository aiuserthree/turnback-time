import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { sunTimes, sunAltitude } from '../lib/sun.mjs';
import { compute } from '../src/trip.mjs';
import { makePlan, rounded, clock, span, legs, gateFor, parseClock, validDate, floor5 } from '../lib/plan.mjs';

// 한국천문연구원 「월별 해/달 출몰시각」에 공개된 값. 2026-12-24에 봄. 날짜, 해 뜸, 해 짐.
const KASI = {
  서울: [37.566666, 126.983333, '20261201 0728 1714;20261211 0736 1714;20261221 0743 1717;20261231 0747 1723;20270301 0704 1825;20270311 0650 1835;20270321 0635 1844;20270331 0620 1853;20270601 0513 1947;20270611 0510 1953;20270621 0511 1957'],
  속초: [38.2, 128.6, '20261201 0723 1706;20261211 0732 1706;20261221 0738 1709;20261231 0742 1715;20270301 0659 1818;20270311 0644 1828;20270321 0629 1838;20270331 0613 1847;20270601 0504 1943;20270611 0502 1949;20270621 0503 1952'],
  남원: [35.416666, 127.383333, '20261201 0721 1718;20261211 0729 1718;20261221 0735 1721;20261231 0739 1727;20270301 0701 1825;20270311 0648 1834;20270321 0634 1842;20270331 0620 1851;20270601 0517 1940;20270611 0515 1945;20270621 0516 1949'],
  제주: [33.5, 126.533333, '20261201 0719 1726;20261211 0728 1726;20261221 0734 1730;20261231 0738 1736;20270301 0703 1830;20270311 0650 1838;20270321 0637 1846;20270331 0624 1853;20270601 0525 1938;20270611 0523 1944;20270621 0524 1947'],
};
test('해 뜨고 지는 시각이 천문연 값 44일과 1분 안에서 맞는다', () => {
  let worst = 0; let n = 0;
  for (const [lat, lon, list] of Object.values(KASI)) for (const row of list.split(';')) {
    const [d, up, down] = row.split(' ');
    const s = sunTimes(`${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}`, lat, lon);
    const m = (x) => +x.slice(0, 2) * 60 + +x.slice(2);
    worst = Math.max(worst, Math.abs(s.sunset - m(down)), Math.abs(s.sunrise - m(up))); n += 1;
  }
  assert.equal(n, 44);
  assert.ok(worst < 0.6, `가장 큰 차이 ${worst}분`);
});
test('해 지는 때 해의 높이는 -0.833도', () => {
  const { sunset } = sunTimes('2026-12-24', 38.12, 128.47);
  assert.ok(Math.abs(sunAltitude('2026-12-24', sunset, 38.12, 128.47) + 0.833) < 0.02);
});

const day = { sunrise: 460, sunset: 1030, margin: 60 };
test('목적지까지 갈 수 있으면 해 짐 - 여유 - 내려오는 시간', () => {
  const p = makePlan({ ...day, depart: 420, up: 240, down: 240 });
  assert.equal(p.kind, 'goal'); assert.equal(p.turn, 730); assert.equal(p.arrive, 660); assert.equal(p.back, 970);
});
test('못 가면 걸어온 만큼 내려와 마감에 닿는 때', () => {
  const p = makePlan({ ...day, depart: 540, up: 240, down: 240 });
  assert.equal(p.kind, 'partial'); assert.equal(p.turn, 755); assert.ok(Math.abs(p.back - p.deadline) < 1e-9); assert.equal(p.arrive, null);
});
test('딱 맞게 닿는 경계는 갈 수 있음, 1분 늦으면 못 감', () => {
  assert.equal(makePlan({ ...day, depart: 490, up: 240, down: 240 }).kind, 'goal');
  assert.equal(makePlan({ ...day, depart: 491, up: 240, down: 240 }).kind, 'partial');
});
test('늦은 출발, 해 진 뒤 출발, 자정 가까운 출발은 오르지 않음', () => {
  for (const depart of [760, 1029, 1100, 1435]) {
    const p = makePlan({ ...day, depart, up: 240, down: 240 });
    assert.equal(p.kind, 'stay', String(depart)); assert.ok(p.fraction >= 0 && p.fraction < 0.5); assert.ok(p.latestDepart === 490);
  }
});
test('입산 마감이 지난 출발은 오르지 않음, 마감 1분 전은 됨', () => {
  const gate = { open: 240, close: 660, leaveBy: null };
  assert.equal(makePlan({ ...day, depart: 660, up: 60, down: 60, gate }).kind, 'stay');
  assert.equal(makePlan({ ...day, depart: 659, up: 60, down: 60, gate }).kind, 'goal');
});
test('공식 하산 시각이 더 이르면 그 시각을 씀', () => {
  const p = makePlan({ ...day, depart: 300, up: 100, down: 60, gate: { open: 300, close: 690, leaveBy: 810 } });
  assert.equal(p.turn, 810); assert.equal(p.cappedByOfficial, true);
});
test('돌아설 시각은 이르게, 어떤 경우에도 내려오는 때가 마감을 넘지 않음', () => {
  for (let depart = 0; depart < 1440; depart += 7) for (const up of [30, 60, 312, 390]) for (const margin of [30, 60, 90, 120]) for (const k of [1, 0.8]) {
    const p = makePlan({ sunrise: 460, sunset: 1027.4, margin, depart, up, down: up * k });
    const r = rounded(p);
    if (p.kind === 'stay') continue;
    assert.ok(p.back <= p.deadline + 1e-6); assert.ok(r.turn <= p.turn + 1e-6); assert.ok(r.back <= p.deadline + 1e-6, `${depart} ${up} ${r.back} ${p.deadline}`); assert.ok(p.turn > depart);
  }
});
test('늦게 나설수록 돌아설 곳이 낮아지고, 여유가 클수록 이르게 돌아섬', () => {
  const at = (o) => makePlan({ ...day, depart: 560, up: 240, down: 240, ...o });
  assert.ok(at({ depart: 600 }).fraction < at({}).fraction);
  assert.ok(at({ margin: 120 }).turn < at({}).turn);
});
test('시각과 시간 글', () => {
  assert.equal(clock(0), '00:00'); assert.equal(clock(1439), '23:59'); assert.equal(clock(1445), '다음 날 00:05'); assert.equal(clock(-10), '전날 23:50');
  assert.equal(span(0), '0분'); assert.equal(span(60), '1시간'); assert.equal(span(95), '1시간 35분'); assert.equal(floor5(1030), 1030);
});
test('이상한 입력은 받지 않음', () => {
  for (const x of ['', '24:00', '9:7', 'abc', null, '12:60']) assert.equal(parseClock(x), null);
  for (const x of ['2026-02-30', '26-1-1', '', null, '1999-01-01']) assert.equal(validDate(x), false);
  assert.equal(validDate('2028-02-29'), true);
});
test('전체 시간만 적힌 코스는 절반씩, 0.8배를 골라도 공식 시간보다 짧아지지 않음', () => {
  assert.deepEqual(legs({ minutes: 480, loop: true }), { up: 240, down: 240, factor: 1 });
  assert.equal(legs({ minutes: 480, loop: true }, 'normal', 'faster').down, 240);
  assert.equal(legs({ minutes: 240, loop: false }, 'normal', 'faster').down, 192);
});
const json = (p) => JSON.parse(fs.readFileSync(new URL(`../data/${p}`, import.meta.url)));
const site = { ...json('courses.json'), mountains: json('hand/mountains.json').mountains };
const course = (id) => site.courses.find((c) => c.id === id);
test('달 구분: 표마다 다른 동절기', () => {
  const close = (id, date) => gateFor(course(id), date).close;
  // 한라산 10~3월, 4~9월
  for (const [d, m] of [['2026-10-01', 690], ['2027-03-31', 690], ['2027-04-01', 750], ['2027-09-30', 750]]) assert.equal(close('halla/seongpanak', d), m, d);
  // 국립공원 11~3월, 북한산은 12~2월
  for (const [d, m] of [['2026-10-31', 720], ['2026-11-01', 660], ['2027-03-31', 660], ['2027-04-01', 720]]) assert.equal(close('seorak/osaek', d), m, d);
  for (const [d, m] of [['2026-11-30', 1020], ['2026-12-01', 960], ['2027-02-28', 960], ['2027-03-01', 1020]]) assert.equal(close('bukhan/baegundae', d), m, d);
});
test('길 중간 통제지점: 마감과 같은 시각에 닿으면 못 지나감', () => {
  const gate = { open: 300, close: 690, leaveBy: 810, check: { point: '중간', reach: 180, close: 690 } };
  const far = { sunrise: 300, sunset: 1300, margin: 60, up: 300, down: 300, gate };
  const pass = makePlan({ ...far, depart: 509 }); assert.equal(pass.stoppedAtCheck, false); assert.equal(pass.kind, 'goal');
  const stop = makePlan({ ...far, depart: 510 }); assert.equal(stop.stoppedAtCheck, true); assert.equal(stop.kind, 'partial'); assert.equal(stop.turn, 690); assert.equal(stop.fraction, 0.6); assert.equal(stop.arrive, null);
  assert.ok(pass.latestDepart <= 509);
  assert.equal(makePlan({ ...far, depart: 480, factor: 1.3 }).stoppedAtCheck, true, '천천히 걸으면 중간에도 늦게 닿음');
  // 해가 먼저 모자라면 통제지점보다 앞에서 돌아섬
  const dusk = makePlan({ ...far, sunset: 900, depart: 520 }); assert.equal(dusk.stoppedAtCheck, false); assert.ok(dusk.fraction < 0.6);
  // 들머리 마감이 없어도 중간 마감이 지난 뒤 나서면 늦음
  assert.equal(makePlan({ ...far, gate: { open: null, close: null, leaveBy: null, check: gate.check }, depart: 690 }).gateClosed, true);
});
test('늦어도 나설 시각에 나서면 정말 다녀올 수 있고, 10분 늦으면 못 감 (모든 코스, 모든 달)', () => {
  for (const c of site.courses) for (let m = 1; m <= 12; m += 1) for (const pace of ['slow', 'normal', 'fast']) {
    const s = { course: c.id, date: `2027-${String(m).padStart(2, '0')}-15`, depart: 540, pace, margin: 60, ratio: 'same' };
    const { r, gate } = compute(site, s);
    if (r.latestDepart < (gate?.open ?? 0)) continue;
    assert.equal(compute(site, { ...s, depart: r.latestDepart }).plan.kind, 'goal', `${c.id} ${m}월 ${pace}`);
    assert.notEqual(compute(site, { ...s, depart: r.latestDepart + 10 }).plan.kind, 'goal', `${c.id} ${m}월 ${pace}`);
  }
});
