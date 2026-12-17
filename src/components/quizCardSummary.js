const formats = {
  ko: ['객관식', '주관식'], en: ['Multiple choice', 'Short answer'],
  ja: ['選択式', '記述式'], zh: ['选择题', '简答题'],
  es: ['Opción múltiple', 'Respuesta corta'], fr: ['QCM', 'Réponse courte'],
  vi: ['Trắc nghiệm', 'Trả lời ngắn'], de: ['Multiple Choice', 'Kurzantwort'],
  ru: ['Выбор ответа', 'Краткий ответ'], id: ['Pilihan ganda', 'Isian singkat'],
  pt: ['Múltipla escolha', 'Resposta curta'], hi: ['बहुविकल्पीय', 'लघु उत्तर'],
  tr: ['Çoktan seçmeli', 'Kısa cevap'], th: ['ปรนัย', 'ตอบสั้น'],
  ar: ['اختيار من متعدد', 'إجابة قصيرة'], bn: ['বহুনির্বাচনী', 'সংক্ষিপ্ত উত্তর'],
  it: ['Scelta multipla', 'Risposta breve'], pl: ['Test wyboru', 'Krótka odpowiedź'],
  nl: ['Meerkeuze', 'Kort antwoord'], cs: ['Výběr z možností', 'Krátká odpověď'],
};

export function quizFormat(quiz, lang) {
  if (!quiz) return '';
  const labels = formats[lang] || formats.en;
  const parts = [];
  if (quiz.choice_sample?.[0]?.question_type === 'multiple_choice') parts.push(labels[0]);
  if (quiz.text_sample?.[0]?.question_type === 'short_answer') parts.push(labels[1]);
  return parts.join(' · ');
}

export function quizDescription(quiz, lang) {
  if (!quiz) return '';
  const localized = quiz.description_translations?.[lang];
  const description = typeof localized === 'string' && localized.trim() ? localized :
    lang === quiz.original_language || !quiz.original_language ? quiz.description : '';
  return typeof description === 'string' ? description.trim() : '';
}

export function quizCardSummary(quiz, lang) {
  return [quizFormat(quiz, lang), quizDescription(quiz, lang)].filter(Boolean).join(' · ');
}
