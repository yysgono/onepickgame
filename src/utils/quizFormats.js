export function quizFormat(rows) {
  if (!rows?.length) return "standard";
  if (rows[0].outline) {
    const mode = rows[0].ox_mode;
    return (mode === "both" || mode === "ox") && rows.every(row => row.ox_valid && row.ox_mode === mode)
      ? mode : "standard";
  }
  const first = rows[0].answer_match_options?.ox?.mode;
  if (first !== "both" && first !== "ox") return "standard";
  return rows.every(row => {
    const ox = row.answer_match_options?.ox;
    return ox?.mode === first && [0, 1].includes(ox.correctIndex) &&
      Object.values(ox.statements || {}).some(text => typeof text === "string" && text.trim());
  }) ? first : "standard";
}

export function oxQuestion(question, baseLanguage) {
  const { statements, correctIndex } = question.answer_match_options.ox;
  return {
    ...question, question_type: "multiple_choice", auto_choices: false,
    question_text: statements[baseLanguage] || Object.values(statements)[0],
    question_translations: statements, options: ["O", "X"],
    options_translations: {}, correct_index: correctIndex,
  };
}

export function resizeChoices(question, size) {
  const indices = Array.from({ length: size }, (_, i) => i);
  if (question.correctIndex >= size) indices[0] = question.correctIndex;
  const resize = options => indices.map(index => options?.[index] || "");
  return {
    options: resize(question.options), correctIndex: Math.max(0, indices.indexOf(question.correctIndex)),
    autoChoices: false, translations: Object.fromEntries(Object.entries(question.translations || {})
      .map(([language, value]) => [language, { ...value, options: resize(value.options) }])),
  };
}
