// 주마다 센 값을 data/weeks.json에 쌓고 합칩니다. README의 표도 같은 값으로 고칩니다.
import fs from 'node:fs/promises';

const KEYS = ['answers', 'sunset', 'descend', 'closing', 'missing'];
export const byNewest = (list) => [...list].sort((a, b) => (a.week_start < b.week_start ? 1 : -1));
export const weekRow = (week, { total, missing, hits }) => ({ week_start: week, ...total, missing: missing.length, hits });

export function sumWeeks(list) {
  if (!list.length) return null;
  const sorted = byNewest(list);
  const total = Object.fromEntries(KEYS.map((k) => [k, sorted.reduce((n, w) => n + (w[k] ?? 0), 0)]));
  return { ...total, weeks: sorted.length, from: sorted.at(-1).week_start, to: sorted[0].week_start };
}

export const readWeeks = (root) => fs.readFile(new URL('data/weeks.json', root), 'utf8').then((t) => JSON.parse(t).weeks, () => []);
export async function saveWeeks(root, list) {
  await fs.writeFile(new URL('data/weeks.json', root), `${JSON.stringify({ weeks: byNewest(list) }, null, 1)}\n`);
  const readme = new URL('README.md', root);
  const text = await fs.readFile(readme, 'utf8').catch(() => null);
  if (text) await fs.writeFile(readme, fillReadme(text, list));
}

export function fillReadme(text, list) {
  const sum = sumWeeks(list);
  if (!sum) return text;
  const row = (name, w) => `| ${name} | ${w.answers} | ${w.sunset} | ${w.descend} | ${w.closing} |`;
  const lead = `${sum.from} 주부터 ${sum.to} 주까지 ${sum.weeks}주 동안 나온 답 **${sum.answers}편** 가운데, 몇 시까지 내려오라고 말한 답은 **${sum.descend}편**, 해 지는 때를 말한 답은 ${sum.sunset}편, 입산 마감이나 통제를 말한 답은 ${sum.closing}편입니다.`;
  const table = [lead, '', '| 주(일요일 시작) | 답 | 해 지는 때 | 내려올 시각 | 입산 마감이나 통제 |', '| --- | --- | --- | --- | --- |',
    ...byNewest(list).map((w) => row(w.week_start, w)), row(`**모두 ${sum.weeks}주**`, sum)].join('\n');
  return text.replace(/(<!-- weeks -->\n)[\s\S]*?(<!-- \/weeks -->)/, (_, a, b) => `${a}${table}\n${b}`);
}

// README의 「마지막 갱신」 줄
export function fillUpdated(text, genrank) {
  if (genrank.sample) return text;
  const day = (iso) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(new Date(iso));
  const line = `마지막으로 받은 날은 **${day(genrank.fetched_at)}**(${genrank.count.week_start} 주 값), 마지막으로 확인한 날은 **${day(genrank.checked_at ?? genrank.fetched_at)}**입니다.`;
  return text.replace(/(<!-- updated -->\n)[\s\S]*?(<!-- \/updated -->)/, (_, a, b) => `${a}${line}\n${b}`);
}
