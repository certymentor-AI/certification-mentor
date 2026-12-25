BEGIN;
CREATE TABLE IF NOT EXISTS learner_records (
  learner text NOT NULL,
  certification text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('progress','exam-stats','memory')),
  revision integer NOT NULL CHECK (revision > 0),
  data jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (learner, certification, kind)
);
ALTER TABLE learner_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE learner_records FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS own_records ON learner_records;
CREATE POLICY own_records ON learner_records
  USING (learner = current_setting('app.learner', true))
  WITH CHECK (learner = current_setting('app.learner', true));
COMMIT;
