import { SUPPORT_SYSTEM_PROMPT } from '../knowledge.js';
export async function answerSupport(llm, question) {
  const out = await llm('support', [{ role: 'system', content: SUPPORT_SYSTEM_PROMPT }, { role: 'user', content: question }]);
  if (out.includes('[[INCONNU]]')) return { answered: false, escalate: true, text: null };
  return { answered: true, escalate: false, text: out, ai_generated: true };
}
