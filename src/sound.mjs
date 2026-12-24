// 소리 파일 없이 그 자리에서 만드는 「야호」, 메아리, 바람.
// score()는 어떤 오디오 문맥에도 그려지므로 시험에서는 OfflineAudioContext로 파형을 잽니다.
const STEPS = [0, 2, 4, 7, 9, 12]; // 앞 능선은 낮게, 뒤 능선은 높게 (반음)
const LOW = 165;

// 늘 같은 소리가 나도록 씨앗이 정해진 잡음을 씁니다.
function noise(ctx, seconds, shape = () => 1) {
  const buffer = ctx.createBuffer(2, Math.ceil(seconds * ctx.sampleRate), ctx.sampleRate);
  for (let c = 0; c < 2; c += 1) {
    const d = buffer.getChannelData(c);
    let seed = 7 + c;
    for (let i = 0; i < d.length; i += 1) {
      seed = (seed * 16807) % 2147483647;
      d[i] = (seed / 1073741824 - 1) * shape(i / d.length);
    }
  }
  return buffer;
}

// 두 음절 「야-호」. 톱니파를 입 모양(포먼트) 거르개 셋에 통과시킵니다.
function yaho(ctx, out, { t, pitch, gain, length, dull, pan }) {
  const mid = t + length * 0.45;
  const end = t + length;
  const voice = ctx.createGain();
  const lowpass = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: dull, Q: 0.3 });
  const side = new StereoPannerNode(ctx, { pan });
  voice.connect(lowpass).connect(side).connect(out);

  const g = voice.gain;
  g.setValueAtTime(0, t);
  g.linearRampToValueAtTime(gain, t + 0.07);
  g.setValueAtTime(gain, mid - 0.07);
  g.linearRampToValueAtTime(gain * 0.25, mid);
  g.linearRampToValueAtTime(gain * 0.9, mid + 0.09);
  g.setTargetAtTime(0, end - 0.22, 0.09);

  const osc = new OscillatorNode(ctx, { type: 'sawtooth' });
  osc.frequency.setValueAtTime(pitch * 0.88, t);
  osc.frequency.exponentialRampToValueAtTime(pitch, t + 0.12);
  osc.frequency.setValueAtTime(pitch, mid - 0.05);
  osc.frequency.exponentialRampToValueAtTime(pitch * 1.335, mid + 0.06);
  osc.frequency.setTargetAtTime(pitch * 1.27, end - 0.25, 0.12);
  // 입 모양: [이→아, 오], 세기
  for (const [i, a, o, level] of [[300, 760, 470, 2.2], [2200, 1250, 850, 1.3], [2900, 2600, 2500, 0.35]]) {
    const band = new BiquadFilterNode(ctx, { type: 'bandpass', Q: 6 });
    band.frequency.setValueAtTime(i, t);
    band.frequency.exponentialRampToValueAtTime(a, t + 0.13);
    band.frequency.setValueAtTime(a, mid - 0.06);
    band.frequency.exponentialRampToValueAtTime(o, mid + 0.05);
    osc.connect(band).connect(new GainNode(ctx, { gain: level })).connect(voice);
  }
  osc.connect(new GainNode(ctx, { gain: 0.12 })).connect(voice);
  osc.start(t);
  osc.stop(end + 0.5);
}

function windFor(ctx, out, from, to) {
  const source = new AudioBufferSourceNode(ctx, { buffer: noise(ctx, 5), loop: true });
  for (const [base, Q, level] of [[260, 0.7, 0.5], [720, 5, 0.32]]) {
    const band = new BiquadFilterNode(ctx, { type: 'bandpass', frequency: base, Q });
    const g = new GainNode(ctx, { gain: 0 });
    // 두 번 불고 잦아듭니다. 끝은 완전한 0입니다.
    const swell = [[0, 0], [0.16, 0.55], [0.3, 0.3], [0.52, 1], [0.7, 0.35], [0.86, 0.1], [1, 0]];
    for (const [k, v] of swell) {
      const at = from + (to - from) * k;
      if (k === 0) { g.gain.setValueAtTime(0, at); band.frequency.setValueAtTime(base * 0.8, at); }
      else { g.gain.linearRampToValueAtTime(level * v, at); band.frequency.linearRampToValueAtTime(base * (0.8 + v * 0.6), at); }
    }
    source.connect(band).connect(g).connect(out);
  }
  source.start(from);
  source.stop(to + 0.05);
}

export function score(ctx, times, { start = ctx.currentTime + 0.05, power = 1 } = {}) {
  const master = new GainNode(ctx, { gain: 0.8 });
  const guard = new DynamicsCompressorNode(ctx, { threshold: -14, ratio: 8, attack: 0.003, release: 0.2 });
  master.connect(guard).connect(new GainNode(ctx, { gain: 1.7 })).connect(ctx.destination);
  const valley = new ConvolverNode(ctx, { buffer: noise(ctx, 2.4, (k) => (1 - k) ** 3) });
  const wet = new GainNode(ctx, { gain: 0.5 });
  valley.connect(wet).connect(master);

  // 부르는 소리. 대답이 드문 산에서는 골짜기 울림을 주지 않아 소리가 그냥 사라집니다.
  yaho(ctx, master, { t: start, pitch: 233, gain: 0.5 * power, length: 0.95, dull: 5200, pan: 0.25 });
  for (const { ai, k, t, share } of times.notes) {
    const note = { t: start + t, pitch: LOW * 2 ** (STEPS[ai % 6] / 12), length: 0.8, dull: 3000 * 0.84 ** (ai + k), pan: (ai % 2 ? 1 : -1) * (0.2 + ai * 0.12) };
    const gain = 0.34 * 0.88 ** ai * 0.82 ** k * Math.sqrt(share);
    yaho(ctx, master, { ...note, gain });
    yaho(ctx, valley, { ...note, gain: gain * 0.5 });
  }
  if (times.hushed) windFor(ctx, master, start + 0.9, start + times.windEnd);
  return function stop() {
    master.gain.setTargetAtTime(0, ctx.currentTime, 0.06);
    setTimeout(() => guard.disconnect(), 500);
  };
}

// 아이폰은 누른 순간에 켜야 소리가 납니다. 그래서 단추 안에서만 부릅니다.
let shared = null;
export function wakeAudio() {
  const Audio = window.AudioContext ?? window.webkitAudioContext;
  if (!Audio) return null;
  shared ??= new Audio();
  if (shared.state !== 'running') shared.resume().catch(() => {});
  return shared;
}
