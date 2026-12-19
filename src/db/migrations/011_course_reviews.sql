-- 011: Course student reviews
-- Public-facing review strip on each course page; managed from the admin panel.
CREATE TABLE IF NOT EXISTS course_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  course_id UUID NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  student_name TEXT NOT NULL,
  rating INT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  text TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_course_reviews_course_id ON course_reviews(course_id);

-- Seed 3 sample reviews per existing course (title-based, so it no-ops if titles differ).
INSERT INTO course_reviews (course_id, student_name, rating, text)
SELECT id, 'Giulia Romano', 5, 'Corso eccezionale: moduli chiari, esercizi pratici e un metodo che ho applicato subito al lavoro. Consigliatissimo!' FROM courses WHERE title = 'Team Building for success'
UNION ALL SELECT id, 'Marco Bianchi', 5, 'Il team ha seguito il percorso insieme e i risultati si sono visti: più comunicazione, più efficienza, meno attriti. Grazie Elevate Hub!' FROM courses WHERE title = 'Team Building for success'
UNION ALL SELECT id, 'Elena Conti', 4, 'Formazione ben strutturata, con esempi concreti e materiali riutilizzabili. Un vero valore aggiunto per il nostro reparto.' FROM courses WHERE title = 'Team Building for success'
UNION ALL SELECT id, 'Alessandro Ferrari', 5, 'La guida più completa sulla vendita multicanale che abbia mai seguito: strategie chiare, casi reali e applicabili da subito.' FROM courses WHERE title = 'The Definitive Guide to Sales into Multicanality'
UNION ALL SELECT id, 'Sara Moretti', 5, 'Ho ampliato le opportunità commerciali del mio negozio seguendo i moduli su online e offline. Ottimo investimento per la mia attività.' FROM courses WHERE title = 'The Definitive Guide to Sales into Multicanality'
UNION ALL SELECT id, 'Luca Greco', 4, 'Prezioso sia per chi inizia sia per chi vuole riorganizzare le vendite. La parte pratica e la consulenza finale hanno fatto la differenza.' FROM courses WHERE title = 'The Definitive Guide to Sales into Multicanality';
