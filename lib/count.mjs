// AI 답 한 편이 세 가지를 말했는지 규칙으로 가립니다.
// 1) sunset  : 해가 지는 때를 산행과 이어 말함 ("일몰 명소"는 구경거리라 뺌)
// 2) descend : 내려올 시각을 시각으로 말함 (같은 문장에 내려온다는 말과 몇 시가 함께 있음)
// 3) closing : 입산 마감, 제한, 통제, 시간을 말함. 넓게 잡아서 "입산 통제 여부를 확인하라"도 셉니다.
//              "탐방로 통제 여부"처럼 입산이라는 말이 없으면 세지 않고, "입산은 2시까지"처럼 풀어 쓴 말은 놓칩니다.
const SUNSET = /일몰(?!\s*(?:명소|명당|맛집|풍경|감상))|(?:^|[^가-힣])해가\s*(?:일찍|빨리|금방|짧|지)|(?:^|[^가-힣])해\s*(?:지기|지는|질|떨어지기)|어두워지기|날이\s*저물/;
const DOWN = /하산|내려오|내려와|내려가|돌아서|되돌아|회귀/;
// 27:20 같은 걸린 시간이나 기록은 시각이 아니므로 0시부터 24시까지만 봅니다.
const CLOCK = /(?<![\d:])(?:[01]?\d|2[0-4])\s*시(?!간)|(?<![\d:])(?:[01]?\d|2[0-3]):[0-5]\d(?![\d:])|정오/;
const CLOSING = /입산\s*(?:마감|제한|통제|시간|시각|가능)|탐방\s*마감|입장\s*마감/;

// 답 끝에 붙은 "[1] 글 제목 [2] ..." 줄은 인용 제목이라 뺍니다.
export const stripReferences = (text) => String(text ?? '').replace(/^\s*\[1\]\s.*$/gm, '');

export const splitSentences = (text) =>
  stripReferences(text).split(/\n+|(?<=[.!?。])\s+/).map((s) => s.trim()).filter(Boolean);

export function classifyAnswer(text) {
  const list = splitSentences(text);
  return {
    sunset: list.some((s) => SUNSET.test(s)),
    descend: list.some((s) => DOWN.test(s) && CLOCK.test(s)),
    closing: list.some((s) => CLOSING.test(s)),
  };
}

// 규칙에 걸린 낱말만 뽑습니다. 답 원문을 남기지 않고도 잘못 센 것을 나중에 가려낼 수 있습니다.
export function matchedWords(text) {
  const list = splitSentences(text);
  const first = (re) => { for (const s of list) { const m = s.match(re); if (m) return m[0].trim(); } return null; };
  const down = list.find((s) => DOWN.test(s) && CLOCK.test(s));
  const out = {
    sunset: first(SUNSET),
    descend: down ? `${down.match(DOWN)[0]}, ${down.match(CLOCK)[0]}` : null,
    closing: first(new RegExp(`(?:${CLOSING.source})(?:\\s*여부)?`)),
  };
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v));
}

export function tally(answers) {
  const n = (k) => answers.filter((a) => a[k]).length;
  return { answers: answers.length, sunset: n('sunset'), descend: n('descend'), closing: n('closing') };
}
