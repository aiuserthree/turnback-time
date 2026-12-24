// 메아리의 수와 시간표. 그림과 소리가 같은 시간표를 따라갑니다. 시간은 초입니다.
export const UNIT = 10; // 메아리 하나가 답 몇 편인지. 모든 산에 같습니다.
const CALL = 1.3; // 부르는 소리가 능선에 닿기까지

// 능선마다 답 수를 더하고 메아리로 나눕니다. 25편이면 1, 1, 0.5입니다. 1편도 0.1만큼 작게 울립니다.
export function countEcho(ais, { by, hushed }) {
  const byAi = ais.map((ai) => ai.names.reduce((n, name) => n + (by[name] ?? 0), 0));
  const shares = byAi.map((n) => Array.from({ length: Math.ceil(n / UNIT) }, (_, k) => Math.min(1, n / UNIT - k)));
  return { byAi, shares, hushed };
}

// brisk: 이미 한 번 들어 본 사람에게는 같은 차례를 더 짧게 들려줍니다.
export function echoTimes({ shares, hushed }, brisk = false) {
  const [far, again] = brisk ? [0.24, 0.42] : [0.38, 0.66];
  const notes = shares.flatMap((list, ai) => list.map((share, k) => ({ ai, k, share, t: CALL + ai * far + k * again })));
  if (!hushed) {
    notes.sort((a, b) => a.t - b.t);
    return { hushed, notes, asks: [], end: notes.at(-1).t + 1.1 };
  }
  // 능선마다 묻고 지나갑니다. 바람까지 멎고 한참 비워 둔 다음, 있는 메아리만 하나씩 돌아옵니다.
  const [each, windEnd, back] = brisk ? [0.2, 2.8, 3.4] : [0.44, 4.7, 5.8];
  const asks = shares.map((_, ai) => ({ ai, t: CALL + 0.1 + ai * each }));
  notes.forEach((note, i) => { note.t = back + i * (brisk ? 0.9 : 1.3); });
  return { hushed, notes, asks, windEnd, end: notes.length ? notes.at(-1).t + 1.3 : back + 0.2 };
}
