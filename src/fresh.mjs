// 자료가 언제 것인지, 받지 못했으면 왜 그런지 알리는 글. 빌드할 때 첫 HTML에 넣고 브라우저가 오늘 날짜로 다시 씁니다.
import { updateLogUrl } from '../lib/links.mjs';
import { shortDate } from './view.mjs';

export const kstDay = (when = new Date()) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(new Date(when));
const checkedDay = (genrank) => kstDay(genrank.checked_at ?? genrank.fetched_at);

const REASONS = {
  TIMEOUT: '20초 안에 응답이 오지 않았습니다', NETWORK: '연결이 되지 않았습니다',
  RATE_LIMITED: '요청이 몰렸습니다', QUOTA_EXCEEDED: '부를 수 있는 횟수를 다 썼습니다',
  NO_COMPLETED_WEEK: '측정이 끝난 주가 없었습니다', NO_ANSWERS: '새 주의 답이 비어 있었습니다',
};

// 맨 위에 띄우는 알림. 알릴 일이 없으면 빈 글입니다.
export function noticeText(genrank, today) {
  if (genrank.sample) return 'AI 추천 순위는 아직 예시입니다. 코스와 입산 마감은 공식 자료입니다.';
  const keep = `AI 순위와 답은 ${shortDate(genrank.count.week_start)} 주 값을 보여 줍니다. 돌아설 시각 셈에는 영향이 없습니다.`;
  if (genrank.problem) return `${shortDate(checkedDay(genrank))}에 GenRank.com에서 새 값을 받지 못했습니다. ${REASONS[genrank.problem] ?? 'GenRank.com이 오류를 돌려주었습니다'}. ${keep}`;
  // 한 주는 일요일에 시작하고 다음 월요일에 새 주를 받으니, 16일이 넘으면 갱신이 멈춘 것입니다.
  const age = (Date.parse(today) - Date.parse(genrank.count.week_start)) / 864e5;
  return age > 16 ? `새 주의 값을 아직 받지 못했습니다. ${keep}` : '';
}

// 갱신은 매주 월요일(.github/workflows/weekly.yml). 오늘 이미 확인했으면 다음 주 월요일입니다.
export function nextCheck(checked, today) {
  const day = new Date(`${today}T00:00:00Z`);
  if (checked >= today) day.setUTCDate(day.getUTCDate() + 1);
  while (day.getUTCDay() !== 1) day.setUTCDate(day.getUTCDate() + 1);
  return day.toISOString().slice(0, 10);
}

// GenRank 숫자를 보여 주는 곳마다 붙는 갱신 안내
export function freshHtml(genrank, today) {
  if (genrank.sample) return '';
  const got = kstDay(genrank.fetched_at);
  const checked = checkedDay(genrank);
  return `${genrank.count.week_start} 주 값을 ${shortDate(got)}에 받았습니다.${checked > got ? ` 마지막 확인은 ${shortDate(checked)}입니다.` : ''} 매주 월요일 10시쯤 새 주가 나왔는지 다시 봅니다. 다음은 ${shortDate(nextCheck(checked, today))}입니다. <a href="${updateLogUrl}" target="_blank" rel="noopener">갱신 기록</a>`;
}
