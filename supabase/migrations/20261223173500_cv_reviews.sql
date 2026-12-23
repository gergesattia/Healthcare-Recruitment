-- Monthly ATS CV Review table (strictly 1 review per user per calendar month UTC)
CREATE TABLE IF NOT EXISTS public.cv_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  review_month DATE NOT NULL,
  cv_filename TEXT,
  job_description TEXT,
  is_cv BOOLEAN NOT NULL DEFAULT true,
  total_score INTEGER NOT NULL DEFAULT 0 CHECK (total_score >= 0 AND total_score <= 100),
  result JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT cv_reviews_one_per_month UNIQUE (user_id, review_month),
  CONSTRAINT cv_reviews_month_start CHECK (review_month = date_trunc('month', review_month)::date)
);

CREATE INDEX IF NOT EXISTS cv_reviews_user_created_idx
  ON public.cv_reviews (user_id, created_at DESC);

ALTER TABLE public.cv_reviews ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.cv_reviews FROM anon;
REVOKE UPDATE, DELETE ON TABLE public.cv_reviews FROM authenticated;
GRANT SELECT, INSERT ON TABLE public.cv_reviews TO authenticated;

DROP POLICY IF EXISTS "Users can view their own cv reviews" ON public.cv_reviews;
CREATE POLICY "Users can view their own cv reviews"
  ON public.cv_reviews
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can insert one cv review per month" ON public.cv_reviews;
CREATE POLICY "Users can insert one cv review per month"
  ON public.cv_reviews
  FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT auth.uid()) = user_id
    AND review_month = date_trunc('month', now() at time zone 'utc')::date
  );
