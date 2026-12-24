// 산, 길, 해, 사람 그림. 크기와 시각을 받아 SVG 글을 돌려줍니다. 빌드와 브라우저가 함께 씁니다.
import { clock, floor5 } from '../lib/plan.mjs';
import { sunAltitude } from '../lib/sun.mjs';

const SIL = [[0, 0.87], [0.09, 0.80], [0.2, 0.765], [0.3, 0.685], [0.41, 0.645], [0.5, 0.565], [0.575, 0.55], [0.66, 0.455], [0.725, 0.545], [0.8, 0.585], [0.87, 0.66], [0.94, 0.675], [1, 0.735]];
const RIDGE = [[0.66, 0.455], [0.7, 0.56], [0.675, 0.66], [0.75, 0.77], [0.715, 0.88], [0.77, 1]];
const TRAIL = [[0.09, 0.945], [0.27, 0.915], [0.47, 0.875], [0.56, 0.83], [0.43, 0.79], [0.37, 0.755], [0.5, 0.715], [0.6, 0.68], [0.54, 0.64], [0.52, 0.615], [0.61, 0.59], [0.648, 0.555]];
const FAR = [[0, 0.64], [0.1, 0.585], [0.19, 0.62], [0.3, 0.53], [0.4, 0.6], [0.53, 0.52], [0.62, 0.56], [0.78, 0.5], [0.88, 0.555], [1, 0.51]];

const mix = (a, b, k) => `#${[0, 2, 4].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('')}`;
export const sceneTone = (altitude) => (altitude < 0 ? 'dark' : 'light');
const skyColor = (alt) => (alt < 0 ? '#2d3329' : alt > 15 ? '#dde2e4' : mix('dde2e4', 'b9c0b8', 1 - alt / 15));

export function renderScene({ W, H, plan, at, fraction, date, lat, lon, goal, clear = 0.38 * H }) {
  const px = ([x, y]) => [x * W, y * H];
  const pts = (list) => list.map((p) => px(p).map((v) => v.toFixed(1)).join(',')).join(' ');
  const alt = sunAltitude(date, at, lat, lon);
  const horizon = 0.7 * H;
  // 해는 큰 글 아래를 지납니다(좁은 화면). 넓은 화면에서는 큰 글 오른쪽을 지납니다. clear는 큰 글이 끝나는 높이.
  const wide = W >= 900;
  const x0 = wide ? 0.3 : 0.05;
  const noon = Math.max(1, sunAltitude(date, (plan.sunrise + plan.sunset) / 2, lat, lon));
  const rise = Math.min((noon / 78) ** 0.6 * 0.6 * H, horizon - (wide ? 40 : clear + 20));
  const sunXY = (t) => {
    const a = sunAltitude(date, t, lat, lon);
    const x = (x0 + (0.95 - x0) * ((t - plan.sunrise) / (plan.sunset - plan.sunrise))) * W;
    return [x, horizon - Math.sign(a) * (Math.abs(a) / noon) ** 0.6 * rise];
  };
  const arc = [];
  for (let t = plan.sunrise; t <= plan.sunset; t += 15) arc.push(sunXY(t).map((v) => v.toFixed(1)).join(','));

  // 길 위의 한 점
  const trail = TRAIL.map(px);
  const steps = trail.slice(1).map((p, i) => Math.hypot(p[0] - trail[i][0], p[1] - trail[i][1]));
  const total = steps.reduce((a, b) => a + b, 0);
  const cut = (f) => {
    let left = Math.max(0, Math.min(1, f)) * total;
    const done = [trail[0]];
    for (let i = 0; i < steps.length; i += 1) {
      if (left <= steps[i]) {
        const k = steps[i] ? left / steps[i] : 0;
        const p = [trail[i][0] + (trail[i + 1][0] - trail[i][0]) * k, trail[i][1] + (trail[i + 1][1] - trail[i][1]) * k];
        return { p, done: [...done, p], rest: [p, ...trail.slice(i + 1)] };
      }
      left -= steps[i];
      done.push(trail[i + 1]);
    }
    return { p: trail.at(-1), done, rest: [] };
  };
  const line = (list) => list.map((p) => p.map((v) => v.toFixed(1)).join(',')).join(' ');
  const stay = plan.kind === 'stay';
  const here = cut(fraction);
  const turn = cut(stay ? 0 : plan.fraction);
  const [sx, sy] = sunXY(at);
  const ink = alt < 0 ? '#e2ffcc' : '#2d3329';

  // 돌아설 곳 푯말
  const label = stay ? '여기서 멈추기' : `${clock(floor5(plan.turn))} 돌아서기`;
  const bw = label.length * 9.6 + 26;
  const [tx, ty] = turn.p;
  const bx = Math.max(8, Math.min(W - bw - 8, stay ? tx - 24 : tx - bw - (wide ? 8 : 14)));
  const by = ty - (stay ? 78 : wide ? 66 : 38);
  const pole = (tx - (wide || stay ? 15 : 20)).toFixed(1);
  const [gx, gy] = px(SIL[7]);
  const big = W > 700;
  const f = big ? 16 : 14;
  // 목적지 이름은 해나 푯말과 겹치지 않는 자리에 둡니다: 오른쪽, 해 너머 오른쪽, 왼쪽 차례.
  const r = big ? 24 : 16;
  const nameWidth = [...goal].reduce((n, ch) => n + (ch > '\u00ff' ? 0.95 : 0.55), 0) * f;
  const free = (x) => x >= 4 && x + nameWidth <= W - 4
    && !(x < sx + r + 3 && x + nameWidth > sx - r - 3 && gy - 24 < sy + r + 2 && gy - 5 > sy - r - 2)
    && !(x < bx + bw && x + nameWidth > bx && gy - 24 < by + 28 && gy - 5 > by);
  const nameX = [gx + 6, sx + r + 6, Math.min(gx - 6, sx - r - 5) - nameWidth].find(free) ?? gx + 6;
  const contour = [0.05, 0.1, 0.15, 0.2, 0.25].map((d) => `<polyline points="${pts(SIL.slice(0, 8).map(([x, y]) => [x, y + d * (1 + (1 - x) * 0.2)]).filter(([, y]) => y < 1))}"/>`).join('');

  return `<rect width="${W}" height="${H}" fill="${skyColor(alt)}"/>`
    + `<polyline points="${arc.join(' ')}" fill="none" stroke="#84907f" stroke-width="1.5" stroke-dasharray="2 6"/>`
    + `<circle cx="${sx.toFixed(1)}" cy="${sy.toFixed(1)}" r="${r}" fill="#e2ffcc" stroke="${ink}" stroke-width="1.5"/>`
    + `<polygon points="0,${H} ${pts(FAR)} ${W},${H}" fill="#84907f"/>`
    + `<polygon points="0,${H} ${pts(SIL)} ${W},${H}" fill="#161b13"/>`
    + `<polygon points="${pts(RIDGE)} ${W},${H} ${pts(SIL.slice(8).reverse())}" fill="#2d3329"/>`
    + `<g fill="none" stroke="#2d3329" stroke-width="1">${contour}</g>`
    + `<polyline points="${line(turn.rest)}" fill="none" stroke="#84907f" stroke-width="2" stroke-dasharray="2 6"/>`
    + `<polyline points="${line(turn.done)}" fill="none" stroke="#e2ffcc" stroke-width="${big ? 3 : 2.5}"/>`
    + `<g stroke="${ink}" stroke-width="1.5"><line x1="${gx}" y1="${gy}" x2="${gx}" y2="${gy - 20}"/></g>`
    + `<text data-goal x="${nameX.toFixed(1)}" y="${gy - 10}" font-size="${f}" font-weight="700" fill="${ink}">${goal}</text>`
    + `<text x="${W - (W >= 900 ? 67 : 12)}" y="${0.8 * H}" font-size="${f}" text-anchor="end" fill="#e2ffcc">${clock(Math.round(plan.sunset))} 해 짐</text>`
    + `<g><polyline points="${pole},${(by + 28).toFixed(1)} ${pole},${ty.toFixed(1)} ${tx.toFixed(1)},${ty.toFixed(1)}" fill="none" stroke="#e2ffcc" stroke-width="1.5"/>`
    + `<rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${bw}" height="28" fill="#e2ffcc" stroke="#161b13" stroke-width="1"/>`
    + `<text x="${(bx + bw / 2).toFixed(1)}" y="${(by + 19).toFixed(1)}" font-size="15" font-weight="700" text-anchor="middle" fill="#161b13">${label}</text></g>`
    + `<circle cx="${tx.toFixed(1)}" cy="${ty.toFixed(1)}" r="4" fill="#e2ffcc"/>`
    + `<g transform="translate(${here.p[0].toFixed(1)} ${here.p[1].toFixed(1)}) scale(${big ? 1.35 : 1.05})" fill="none" stroke="#e2ffcc" stroke-width="2" stroke-linecap="square">`
    + `<circle cx="0" cy="-25" r="3.6" fill="#161b13"/><path d="M0 -21 L-1 -10 L-5 0 M-1 -10 L5 -1 M-0.5 -18 L7 -13 M8 -17 L9 0 M-1 -20 L-6 -18 L-5 -11 L-1 -11"/></g>`;
}
