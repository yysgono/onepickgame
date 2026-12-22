alter table public.quiz_questions
  drop constraint quiz_questions_type_answer_check,
  add constraint quiz_questions_type_answer_check check (
    (question_type = 'multiple_choice' and jsonb_typeof(options) = 'array'
     and jsonb_array_length(options) in (2, 4) and correct_index is not null
     and correct_index >= 0 and correct_index < jsonb_array_length(options))
    or (question_type = 'short_answer' and correct_index is null
        and jsonb_typeof(answers) = 'array' and jsonb_array_length(answers) >= 1)
  );
