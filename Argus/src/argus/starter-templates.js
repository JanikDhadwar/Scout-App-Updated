import templates from '../../config/season.json' with { type: 'json' };

export const starterTemplates = templates;

export function copyStarterTemplate(template, workspaceId) {
  const questions = structuredClone(template.questions);
  const ids = new Map(questions.map(question => [question.id, crypto.randomUUID()]));
  for (const question of questions) {
    question.id = ids.get(question.id);
    if (question.review_greater_than) question.review_greater_than = ids.get(question.review_greater_than);
    for (const rule of question.visibility?.rules || []) {
      rule.questionId = ids.get(rule.questionId);
    }
  }
  return {
    id: crypto.randomUUID(), team_id: workspaceId, kind: template.kind,
    title: template.title, guidance_mode: template.guidance_mode,
    template_origin: { id: template.id, version: template.version },
    allow_team_select: true, questions
  };
}
