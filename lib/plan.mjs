// 돌아설 시각 계산. 시각은 모두 그날 0시부터 센 분입니다.
export const PACES = [
  { key: 'slow', label: '천천히', factor: 1.3 },
  { key: 'normal', label: '공식 시간대로', factor: 1 },
  { key: 'fast', label: '빠르게', factor: 0.85 },
];
export const MARGINS = [30, 60, 90, 120];
export const DOWN_RATIOS = [
  { key: 'same', label: '오를 때와 같게', factor: 1 },
  { key: 'faster', label: '오를 때의 0.8배', factor: 0.8 },
];
export const HALFWAY = 0.5; // 이만큼도 못 가면 오르지 않는 편이 낫다고 말합니다.

export const floor5 = (m) => Math.floor(m / 5 + 1e-9) * 5;
export const ceil5 = (m) => Math.ceil(m / 5 - 1e-9) * 5;

// 공식 소요시간을 오르는 시간과 내려오는 시간으로 나눕니다.
//  편도: 적힌 시간이 오르는 시간.
//  다녀오는 시간 전체가 적힌 코스(loop): 절반을 가는 시간, 절반을 오는 시간으로 봅니다.
//  이때는 「내려올 때 0.8배」를 쓰지 않습니다. 공식 시간보다 짧아지기 때문입니다.
export function legs(course, paceKey = 'normal', ratioKey = 'same') {
  const pace = PACES.find((p) => p.key === paceKey) ?? PACES[1];
  const ratio = course.loop ? DOWN_RATIOS[0] : DOWN_RATIOS.find((r) => r.key === ratioKey) ?? DOWN_RATIOS[0];
  const oneWay = course.loop ? course.minutes / 2 : course.minutes;
  return { up: oneWay * pace.factor, down: oneWay * pace.factor * ratio.factor, factor: pace.factor };
}

// 공식 표마다 동절기로 치는 달이 다릅니다.
export const WINTER = { knps: [11, 12, 1, 2, 3], far: [12, 1, 2], halla: [10, 11, 12, 1, 2, 3] };

// 그 달의 입산 시작, 입산 마감, 목적지에서 내려가라고 한 시각, 길 중간에서 지나야 하는 시각을 고릅니다.
export function gateFor(course, date) {
  const g = course.gate;
  if (!g) return null;
  const season = WINTER[g.months].includes(Number(date.slice(5, 7))) ? 'winter' : 'summer';
  const [open = null, close = null, leaveBy = null] = g[season] ?? [];
  return {
    season, point: g.point ?? null, mid: Boolean(g.mid), open, close, leaveBy,
    check: g.check ? { point: g.check.point, reach: g.check.reach, close: g.check[season] } : null,
  };
}

export function makePlan({ sunrise, sunset, depart, up, down, margin, gate = null, factor = 1 }) {
  const deadline = sunset - margin;
  const leaveBy = gate?.leaveBy ?? Infinity;
  const latestAtGoal = Math.min(deadline - down, leaveBy);
  const arrive = depart + up;
  const check = gate?.check ? { ...gate.check, up: gate.check.reach * factor, at: depart + gate.check.reach * factor } : null;
  const late = check != null && check.at >= check.close; // 중간 통제지점에 마감 전에 못 닿음
  const reaches = !late && arrive <= latestAtGoal;
  let turn = latestAtGoal;
  let fraction = 1;
  if (!reaches) {
    // 목적지까지 못 갑니다. 지금까지 걸은 만큼 되돌아 내려와 마감에 닿는 때를 찾습니다.
    turn = Math.min(depart + (deadline - depart) / (1 + down / up), leaveBy);
    fraction = Math.max(0, Math.min(0.99, (turn - depart) / up));
  }
  // 해가 넉넉해도 중간 통제지점을 못 지나면 거기서 돌아섭니다.
  const stoppedAtCheck = late && fraction >= check.up / up;
  if (stoppedAtCheck) { fraction = check.up / up; turn = check.at; }
  const gateClosed = (gate?.close != null && depart >= gate.close) || (check != null && depart >= check.close);
  const gateNotOpen = gate?.open != null && depart < gate.open;
  const kind = gateClosed || fraction < HALFWAY ? 'stay' : reaches ? 'goal' : 'partial';
  const latestDepart = Math.min(latestAtGoal - up, gate?.close != null ? gate.close - 1 : Infinity, check ? check.close - check.up - 1 : Infinity);
  return {
    kind, sunrise, sunset, depart, up, down, margin, deadline, turn, fraction, check,
    arrive: reaches ? arrive : null,
    back: turn + fraction * down,
    cappedByOfficial: reaches && leaveBy < deadline - down,
    gateClosed, gateNotOpen, stoppedAtCheck,
    beforeSunrise: depart < sunrise,
    latestDepart,
  };
}

// 화면에 쓰는 값은 5분 단위입니다. 돌아설 시각은 이르게, 도착 시각은 늦게 맞춥니다.
export function rounded(plan) {
  return {
    turn: floor5(plan.turn),
    arrive: plan.arrive == null ? null : ceil5(plan.arrive),
    back: Math.min(ceil5(plan.back), Math.max(floor5(plan.deadline), floor5(plan.back))),
    deadline: floor5(plan.deadline),
    latestDepart: floor5(plan.latestDepart),
    percent: Math.floor(plan.fraction * 20 + 1e-9) * 5,
    sunset: Math.round(plan.sunset),
    sunrise: Math.round(plan.sunrise),
  };
}

export function clock(minutes) {
  const day = Math.floor(minutes / 1440);
  const m = Math.round(minutes - day * 1440);
  const text = `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  return day > 0 ? `다음 날 ${text}` : day < 0 ? `전날 ${text}` : text;
}

export function span(minutes) {
  const m = Math.round(minutes);
  const h = Math.floor(m / 60);
  return [h ? `${h}시간` : '', m % 60 || !h ? `${m % 60}분` : ''].filter(Boolean).join(' ');
}

export function parseClock(text) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(text ?? ''));
  if (!m || +m[1] > 23 || +m[2] > 59) return null;
  return +m[1] * 60 + +m[2];
}

export function validDate(text) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(text ?? ''))) return false;
  const d = new Date(`${text}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === text && +text.slice(0, 4) >= 2020 && +text.slice(0, 4) <= 2050;
}

export function dateLabel(date) {
  const d = new Date(`${date}T00:00:00Z`);
  return `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일(${'일월화수목금토'[d.getUTCDay()]})`;
}
