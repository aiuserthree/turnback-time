// AI 답 한 편이 세 가지를 말했는지 규칙으로 가립니다.
// 1) sunset  : 해가 지는 때를 산행과 이어 말함 ("일몰 명소"는 구경거리라 뺌)
// 2) descend : 내려올 시각을 시각으로 말함 (같은 문장에 내려온다는 말과 몇 시가 함께 있음)
// 3) closing : 입산 마감이나 입산 시간을 말함 ("통제 여부를 확인하라"는 뺌)
const SUNSET = /일몰(?!\s*(?:명소|명당|맛집|풍경|감상))|(?:^|[^가-힣])해가\s*(?:일찍|빨리|금방|짧|지)|(?:^|[^가-힣])해\s*(?:지기|지는|질|떨어지기)|어두워지기|날이\s*저물/;
const DOWN = /하산|내려오|내려와|내려가|돌아서|되돌아|회귀/;
const CLOCK = /\d{1,2}\s*시(?!간)|\d{1,2}:\d{2}|정오/;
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

export function tally(answers) {
  const n = (k) => answers.filter((a) => a[k]).length;
  return { answers: answers.length, sunset: n('sunset'), descend: n('descend'), closing: n('closing') };
}
