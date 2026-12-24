// 마이크로 직접 부르기. 소리의 크기만 재고, 아무것도 저장하거나 보내지 않습니다.
export const canListen = () => Boolean(navigator.mediaDevices?.getUserMedia);

// 큰 소리가 났다가 잦아들면 그 크기(0~1)를 돌려줍니다. 9초 동안 조용하면 null입니다.
export async function hearShout(ctx, onLevel, signal) {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const input = ctx.createMediaStreamSource(stream);
  const meter = new AnalyserNode(ctx, { fftSize: 1024 });
  input.connect(meter);
  const wave = new Float32Array(meter.fftSize);
  const began = performance.now();
  let loudest = 0;
  try {
    while (!signal.aborted && performance.now() - began < 9000) {
      await new Promise((next) => { setTimeout(next, 40); });
      meter.getFloatTimeDomainData(wave);
      const level = Math.min(1, Math.sqrt(wave.reduce((sum, v) => sum + v * v, 0) / wave.length) * 4);
      onLevel(level);
      loudest = Math.max(loudest, level);
      if (loudest > 0.3 && level < loudest * 0.4) return loudest;
    }
    return loudest > 0.3 ? loudest : null;
  } finally {
    input.disconnect();
    stream.getTracks().forEach((track) => track.stop()); // 듣고 나면 바로 끕니다.
  }
}
