-- 015: Per-lesson completion tracking for students (certificate eligibility).
-- One row per user+lesson; the composite PK makes toggling idempotent.
-- A course is "completed" when every lesson in the course has a row here
-- for the user. Deleting the row un-completes the lesson.
CREATE TABLE IF NOT EXISTS lesson_progress (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  lesson_id UUID NOT NULL REFERENCES module_lessons(id) ON DELETE CASCADE,
  completed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, lesson_id)
);

CREATE INDEX IF NOT EXISTS idx_lesson_progress_user ON lesson_progress (user_id);
