// 한 주의 답을 읽어 "말했는지 아닌지"만 남깁니다. 답 원문은 저장하지 않습니다.
import { classifyAnswer, matchedWords, stripReferences, tally } from './count.mjs';
import { QUESTIONS, GenRankError } from './genrank.mjs';

export async function collectWeek(client, week, mountainNames) {
  const answers = [];
  const models = [];
  const missing = [];
  const hits = [];
  for (const { slug } of QUESTIONS) {
    let body;
    try {
      body = await client.results(slug, week);
    } catch (error) {
      if (error instanceof GenRankError && error.status === 404) { missing.push({ question: slug, reason: error.code }); continue; }
      throw error;
    }
    const nameOf = new Map((body.models ?? []).map((m) => [m.model_id, m.name]));
    for (const r of body.responses ?? []) {
      const model = nameOf.get(r.model_id) ?? r.model_id;
      if (r.status !== 'ok' || !r.response_text) { missing.push({ question: slug, model, reason: r.status ?? 'empty' }); continue; }
      if (!models.includes(model)) models.push(model);
      const text = stripReferences(r.response_text);
      const words = matchedWords(text);
      if (Object.keys(words).length) hits.push({ question: slug, model, ...words });
      answers.push({ question: slug, model, ...classifyAnswer(text), mountains: mountainNames.filter((m) => text.includes(m)) });
    }
  }
  return { week_start: week, questions: QUESTIONS, models, answers, missing, hits, total: tally(answers) };
}
