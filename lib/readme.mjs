// README의 숫자를 자료에서 채웁니다. <!-- 이름 -->과 <!-- /이름 --> 사이만 바꿉니다.
import { halfFact } from './facts.mjs';
import { questionUrl } from './links.mjs';
import { eun, kstDay } from './words.mjs';

const saidText = (m) => (m.total ? `**${m.total}편**` : '**0편**');

function parts(data) {
  const { mountains, answers, period, status, parks, week } = data;
  const [loud] = mountains;
  const quiet = mountains.at(-1);
  const most = mountains.filter((m) => m.file).sort((a, b) => b.file - a.file)[0];
  const half = halfFact(mountains);
  const names = (list) => (list.length ? list.map((x) => x.name).join(', ') : '없음');
  return {
    facts: [
      `${period}(가장 새 주 ${status.week}), 산을 물은 질문 ${data.questions.length}개에 AI가 한 답 **${answers}편** 가운데 ${eun(loud.name)} ${saidText(loud)}, ${eun(quiet.name)} ${saidText(quiet)}에 나왔습니다.`,
      '',
      `- 가장 많이 불린 세 산(${data.top.names.join(', ')}) 가운데 하나라도 나온 답은 ${answers}편 가운데 ${data.top.answers}편입니다.`,
      `- 국립공원공단 파일에 코스가 가장 많은 곳은 ${most.name}국립공원입니다. ${most.file}개인데 답에는 ${most.total}편 나왔습니다.${most.note ? ` ${most.note}` : ''}`,
      `- 덜 불린 ${half.mountains}곳에 공단 코스 ${half.allCourses}개 가운데 ${half.courses}개가 있습니다. 그 산들이 불린 것은 ${half.allSaid}번 가운데 ${half.said}번입니다. 공단 파일에 없는 한라산은 뺐습니다.`,
      parks ? `- 다르게 물으면 답도 다릅니다. 「[${parks.text}](${questionUrl(parks.slug)})」의 답 ${parks.answers}편에서는 ${eun(quiet.name)} ${quiet.park}편입니다. 이 답은 더하지 않았습니다.` : null,
      `- ${week.week} 주의 답 ${week.answers}편에서 다시 불린 산: ${week.back ? names(week.back) : '견줄 수 없음'}. 이름이 없던 산: ${names(week.silent)}.`,
    ].filter((line) => line !== null).join('\n'),
    ridges: ['| 능선 | 자료에 적힌 이름 |', '| --- | --- |', ...data.ais.map((ai) => `| ${ai.short} | ${ai.names.join(', ')} |`)].join('\n'),
    updated: `마지막으로 새 주를 받은 날은 **${kstDay(status.fetched_at)}**(${status.week} 주까지), 마지막으로 확인한 날은 **${kstDay(status.checked_at)}**입니다.`,
  };
}

export const fillReadme = (text, data) => Object.entries(parts(data))
  .reduce((all, [name, body]) => all.replace(new RegExp(`(<!-- ${name} -->)[\\s\\S]*?(<!-- /${name} -->)`), (_, open, close) => `${open}\n${body}\n${close}`), text);
