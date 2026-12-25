// 능선 여섯 줄과 그 위에 서는 글자 메아리. 능선 하나가 AI 하나입니다(앞이 첫째, 뒤가 여섯째).
// 크기를 받아 SVG 글을 돌려주기만 합니다. 언제 나타날지는 app.mjs가 정합니다.

// 왼쪽에서 오른쪽으로 스물다섯 점의 높이(0~9). 앞 능선부터.
const HEIGHTS = [
  '4555433344555432123445543',
  '3344565443334456655443345',
  '5543234456765432345677654',
  '2345654334567654334556765',
  '4432345676543456787654345',
  '1111112222233457987654565',
];
const GROUND = '3333333333333445678887654';

// top은 하늘 글이 끝나는 높이, ground는 앞 언덕의 높이입니다.
export function layout({ W, H, top, ground }) {
  const wide = W >= 900;
  const pad = wide ? 67 : Math.max(16, Math.min(W * 0.05, 67));
  const scale = wide ? 1.5 : 1.15; // 사람 크기
  const low = ground - 52 * scale; // 첫 능선은 사람 머리 위에 있어 글자가 가리지 않습니다.
  const room = low - top;
  const sizes = [0.16, 0.135, 0.11, 0.09, 0.075, 0.06].map((k, i) => Math.max(14 - (i > 4 ? 1 : 0), Math.min(room * k, 58 - i * 7)));
  const at = (heights, base, amp) => [...heights].map((h) => base - (Number(h) / 9) * amp);
  // 뒤에서 앞으로 놓습니다. 앞 능선은 그 위에 설 글자만큼 늘 아래에 있습니다.
  // 넓은 화면에서는 가장 먼 봉우리가 하늘 글의 오른쪽 빈 곳으로 솟습니다.
  const tall = wide ? top * 0.8 : room * 0.11;
  const ridges = [at(HEIGHTS[5], top + sizes[5] + (wide ? tall * 0.24 : tall) + 6, tall)];
  for (let i = 4; i >= 0; i -= 1) {
    const base = top + room * (wide ? [1, 0.81, 0.63, 0.46, 0.3] : [0.98, 0.82, 0.66, 0.52, 0.39])[i];
    const above = ridges[0];
    ridges.unshift(at(HEIGHTS[i], base, room * (wide ? 0.13 : 0.075)).map((y, p) => Math.max(y, above[p] + sizes[i] + 8)));
  }
  const x = W * (wide ? 0.82 : 0.84);
  const front = at(GROUND, ground + 26, 34);
  return { W, H, pad, wide, scale, sizes, ridges, front, me: { x, y: yAt(front, W, x) } };
}

function yAt(ys, W, x) {
  const p = Math.max(0, Math.min(23.999, (x / W) * 24));
  const i = Math.floor(p);
  return ys[i] + (ys[i + 1] - ys[i]) * (p - i);
}

const f = (n) => n.toFixed(1);
const shape = (ys, { W, H }) => `M0 ${H}${ys.map((y, i) => `L${f((i / 24) * W)} ${f(y)}`).join('')}L${W} ${H}Z`;

// 글자를 한 자씩 능선에 세웁니다. 글자마다 제 발밑의 높이를 따라갑니다.
const EM = 0.94;
function stand(text, x, size, ys, W, attrs, cls = 'w') {
  const xs = [...text].map((_, i) => x + i * size * EM);
  const feet = xs.map((left) => Math.min(...[0, 0.5, 0.9].map((k) => yAt(ys, W, left + size * k))) - size * 0.1);
  return `<text class="${cls}" font-size="${f(size)}" x="${xs.map(f).join(' ')}" y="${feet.map(f).join(' ')}" ${attrs}>${text}</text>`;
}

// 두 산을 같은 자로 견주는 그림. 이름 하나가 답 열 편이고, 크기는 산이 달라도 같습니다.
// 가까운 능선부터 채우고, 남는 몫은 가장 먼 능선에 작게 섭니다.
// 글자는 본문 폭(W) 안에 서고, 능선만 양옆으로 bleed만큼 더 그려 화면 끝까지 닿습니다.
const WALL = { W: 351, bleed: 48, size: 38, step: 46, gap: 0.3 };
const perRow = (name) => Math.max(1, Math.floor((WALL.W + WALL.size * WALL.gap) / ((name.length * EM + WALL.gap) * WALL.size)));
export const wallRows = (name, shares) => Math.ceil(shares.length / perRow(name));
export function wall(name, shares, rows) {
  const { size, step, gap, bleed } = WALL;
  const W = WALL.W + bleed * 2;
  const H = 46 + rows * step;
  const per = perRow(name);
  return `<svg class="wall" viewBox="${bleed} 0 ${WALL.W} ${H}" style="--rows:${rows}" aria-hidden="true">${Array.from({ length: rows }, (_, i) => rows - 1 - i).map((r) => {
    const base = H - 20 - r * step;
    const ys = [...HEIGHTS[r % 6]].map((h) => base - ((Number(h) - 4) / 9) * 16);
    let x = bleed;
    return `<path class="ridge r${Math.min(5, r + 1)}" d="${shape(ys, { W, H })}"/>${shares.slice(r * per, (r + 1) * per).map((share) => {
      const em = Math.max(13, size * Math.sqrt(share));
      const word = stand(name, x, em, ys, W, '', em < 16 ? 'e least' : 'e');
      x += (name.length * EM + gap) * em;
      return word;
    }).join('')}`;
  }).join('')}</svg>`;
}

// 코스 화면 머리에 까는 능선 띠
export function band(W, H) {
  const L = layout({ W, H, top: H * 0.12, ground: H - 34 });
  return `${[5, 4, 3, 2, 1, 0].map((i) => `<path class="ridge r${i}" d="${shape(L.ridges[i], L)}"/>`).join('')}<path class="front" d="${shape(L.front, L)}"/>`;
}

export function landscape(L) {
  const wind = [0.12, 0.7, 0.3, 0.86, 0.46, 0.6, 0.22].map((k, i) => {
    const y = L.ridges[5][0] + (L.front[0] - L.ridges[5][0]) * k;
    return `<path style="--i:${i}" d="M${-L.W * 0.3} ${f(y)}q${L.W * 0.2} -14 ${L.W * 0.4} 0t${L.W * 0.4} 0t${L.W * 0.4} 0t${L.W * 0.4} 0"/>`;
  }).join('');
  const { x, y } = L.me;
  return [5, 4, 3, 2, 1, 0].map((i) => `<path class="ridge r${i}" d="${shape(L.ridges[i], L)}"/>`).join('')
    + `<g class="wind">${wind}</g><g class="words"></g><path class="front" d="${shape(L.front, L)}"/>`
    // 배낭을 메고 두 손을 입에 모은 사람. 능선을 보고 왼쪽으로 부릅니다.
    + `<g class="me" transform="translate(${f(x)} ${f(y + 1)}) scale(${L.scale})"><path d="M-3 -21L-7 0H-3.4L0.4 -13L3 0H6.6L4 -21Z"/><path d="M-4 -36Q0 -39 4 -36L5 -20H-4Z"/><path d="M4.4 -36H10V-21H4.6Z"/><circle cx="-1.6" cy="-43" r="4.6"/><path d="M-5.6 -47.4L3.6 -46L2.8 -43.6L-8 -45Z"/>`
    + '<path class="arms up" d="M0 -33L-7 -31L-9.4 -39.6"/><path class="arms down" d="M-1 -34L-4.6 -26L-4 -17"/></g>';
}

// 능선마다 AI 이름과 메아리 글자. 되풀이될수록 작아지며 오른쪽으로 멀어집니다.
export function words(L, name, ais, counts) {
  const shrink = (k) => Math.max(0.5, 0.86 ** k);
  return ais.map((ai, i) => {
    const ys = L.ridges[i];
    const n = counts.byAi[i];
    const shares = counts.shares[i];
    const small = L.wide ? 15 : 13;
    const labelWidth = [...`${ai.short} ${n}`].reduce((sum, ch) => sum + (ch > '\u00ff' ? 0.95 : 0.6), 0) * small;
    const foot = Math.min(...[0, 0.25, 0.5, 0.75, 1].map((k) => yAt(ys, L.W, L.pad + labelWidth * k))) - 4;
    let out = `<text class="ai" data-ai="${i}" font-size="${small}" x="${f(L.pad)}" y="${f(foot)}">${ai.short} <tspan>${n}</tspan></text>`;
    let x = L.pad + (L.wide ? 150 + i * 36 + (i > 4 ? 130 : 0) : labelWidth + 10); // 넓은 화면에서는 먼 능선일수록 오른쪽에서 대답합니다.
    const space = L.wide ? 2.6 : 0.3;
    const end = L.W - 10;
    const ems = shares.map((_, k) => shrink(k) * (name.length * EM + space)).reduce((a, b) => a + b, -space);
    const first = Math.min(L.sizes[i], (end - x) / ems);
    for (const [k, share] of shares.entries()) {
      // 글자의 넓이가 답 수를 따라갑니다. 한 편이면 가장 작은 글자입니다.
      const size = Math.max(L.wide ? 16 : 13, first * shrink(k) * Math.sqrt(share));
      const width = name.length * EM * size;
      if (x + width > end + 4) break; // 자리가 모자라면 글자는 여기까지, 횟수는 이름 옆 숫자가 말합니다.
      out += stand(name, x, size, ys, L.W, `data-ai="${i}" data-k="${k}"`);
      x += width + space * size;
    }
    return out;
  }).join('');
}

// 부르는 글자가 입에서 나와 가장 먼 봉우리로 작아지며 날아갑니다.
export function shout(L, name) {
  const far = L.ridges[5];
  const peak = far.indexOf(Math.min(...far));
  const size = L.wide ? 96 : 60;
  const x = L.me.x - 24;
  const y = L.me.y - 40 * L.scale;
  return `<text class="shout" x="${f(x)}" y="${f(y)}" font-size="${size}" text-anchor="end" style="--dx:${f((peak / 24) * L.W - x)}px;--dy:${f(far[peak] - y)}px;transform-origin:${f(x)}px ${f(y)}px">${name}</text>`;
}
