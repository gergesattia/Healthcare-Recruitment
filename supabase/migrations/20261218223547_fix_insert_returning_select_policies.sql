-- Fix SELECT policies on jobs and applications so INSERT ... RETURNING works
-- (evaluating row columns directly instead of re-selecting the row being inserted inside a function)

DROP POLICY IF EXISTS jobs_read_published_or_related ON public.jobs;
CREATE POLICY jobs_read_published_or_related ON public.jobs
  FOR SELECT TO anon, authenticated
  USING (
    (
      status = 'published'
      AND EXISTS (
        SELECT 1 FROM public.organizations o
        WHERE o.id = organization_id
          AND o.status = 'active'
          AND o.verification_status = 'approved'
      )
    )
    OR public.is_organization_member(organization_id)
    OR public.has_platform_role('admin')
  );

DROP POLICY IF EXISTS applications_read_related ON public.applications;
CREATE POLICY applications_read_related ON public.applications
  FOR SELECT TO authenticated
  USING (
    public.owns_profile(candidate_profile_id)
    OR EXISTS (
      SELECT 1 FROM public.jobs j
      WHERE j.id = job_id
        AND public.is_organization_member(j.organization_id)
    )
    OR public.has_platform_role('admin')
  );
