CREATE OR REPLACE FUNCTION public.has_platform_role(required_role text)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles ur
    JOIN public.roles r ON r.id = ur.role_id
    WHERE ur.user_id = auth.uid() AND r.name = required_role
  );
$$;

CREATE OR REPLACE FUNCTION public.is_organization_member(target_organization uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.organization_members om
    WHERE om.organization_id = target_organization
      AND om.user_id = auth.uid()
      AND om.status = 'active'
  );
$$;

CREATE OR REPLACE FUNCTION public.is_verified_employer()
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT public.has_platform_role('employer') AND EXISTS (
    SELECT 1
    FROM public.organization_members om
    JOIN public.organizations o ON o.id = om.organization_id
    WHERE om.user_id = auth.uid()
      AND om.status = 'active'
      AND o.status = 'active'
      AND o.verification_status = 'approved'
  );
$$;

CREATE OR REPLACE FUNCTION public.owns_profile(target_profile uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.job_seeker_profiles p
    WHERE p.id = target_profile AND p.user_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.can_view_profile(target_profile uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.job_seeker_profiles p
    WHERE p.id = target_profile
      AND (
        p.user_id = auth.uid()
        OR p.profile_visibility = 'public'
        OR (p.profile_visibility = 'employers_only' AND public.is_verified_employer())
      )
  );
$$;

CREATE OR REPLACE FUNCTION public.can_view_job(target_job uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.jobs j
    JOIN public.organizations o ON o.id = j.organization_id
    WHERE j.id = target_job
      AND (
        (j.status = 'published' AND o.status = 'active' AND o.verification_status = 'approved')
        OR public.is_organization_member(j.organization_id)
        OR public.has_platform_role('admin')
      )
  );
$$;

CREATE OR REPLACE FUNCTION public.can_view_application(target_application uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.applications a
    JOIN public.job_seeker_profiles p ON p.id = a.candidate_profile_id
    JOIN public.jobs j ON j.id = a.job_id
    WHERE a.id = target_application
      AND (
        p.user_id = auth.uid()
        OR public.is_organization_member(j.organization_id)
        OR public.has_platform_role('admin')
      )
  );
$$;

CREATE OR REPLACE FUNCTION public.can_access_conversation(target_conversation uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.conversation_participants cp
    WHERE cp.conversation_id = target_conversation AND cp.user_id = auth.uid()
  );
$$;

GRANT EXECUTE ON FUNCTION public.has_platform_role(text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_organization_member(uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_verified_employer() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.owns_profile(uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.can_view_profile(uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.can_view_job(uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.can_view_application(uuid) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.can_access_conversation(uuid) TO anon, authenticated;

DO $$
DECLARE table_name text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'users', 'roles', 'user_roles', 'cities', 'specialties', 'skills', 'organization_types',
    'job_seeker_profiles', 'preferred_locations', 'preferred_employment_types',
    'professional_specialties', 'education', 'work_experiences', 'profile_skills',
    'professional_documents', 'organizations', 'organization_members', 'organization_branches',
    'verification_requests', 'verification_documents', 'jobs', 'job_required_skills',
    'saved_jobs', 'applications', 'application_status_history', 'interviews', 'job_offers',
    'saved_candidates', 'candidate_invitations', 'conversations', 'conversation_participants',
    'messages', 'notifications', 'notification_preferences', 'reports', 'reviews', 'audit_logs'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', table_name);
  END LOOP;
END
$$;

GRANT SELECT ON public.roles, public.cities, public.specialties, public.skills,
  public.organization_types TO anon, authenticated;

CREATE POLICY roles_read ON public.roles FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY cities_read ON public.cities FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY specialties_read ON public.specialties FOR SELECT TO anon, authenticated USING (is_active);
CREATE POLICY skills_read ON public.skills FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY organization_types_read ON public.organization_types
  FOR SELECT TO anon, authenticated USING (true);

GRANT SELECT, UPDATE (preferred_language) ON public.users TO authenticated;
CREATE POLICY users_read_self_or_admin ON public.users
  FOR SELECT TO authenticated
  USING (id = auth.uid() OR public.has_platform_role('admin'));
CREATE POLICY users_update_language ON public.users
  FOR UPDATE TO authenticated
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

GRANT SELECT ON public.user_roles TO authenticated;
CREATE POLICY user_roles_read_self_or_admin ON public.user_roles
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_platform_role('admin'));

GRANT SELECT, INSERT, UPDATE ON public.job_seeker_profiles TO authenticated;
CREATE POLICY profiles_read_visible ON public.job_seeker_profiles
  FOR SELECT TO anon, authenticated
  USING (
    user_id = auth.uid()
    OR profile_visibility = 'public'
    OR (profile_visibility = 'employers_only' AND public.is_verified_employer())
  );
CREATE POLICY profiles_insert_self ON public.job_seeker_profiles
  FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY profiles_update_self ON public.job_seeker_profiles
  FOR UPDATE TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

GRANT SELECT, INSERT, UPDATE, DELETE ON public.preferred_locations,
  public.preferred_employment_types, public.professional_specialties,
  public.education, public.work_experiences, public.profile_skills TO authenticated;
CREATE POLICY preferred_locations_owner ON public.preferred_locations
  FOR ALL TO authenticated USING (public.owns_profile(profile_id))
  WITH CHECK (public.owns_profile(profile_id));
CREATE POLICY preferred_employment_owner ON public.preferred_employment_types
  FOR ALL TO authenticated USING (public.owns_profile(profile_id))
  WITH CHECK (public.owns_profile(profile_id));
CREATE POLICY professional_specialties_visible ON public.professional_specialties
  FOR SELECT TO anon, authenticated USING (public.can_view_profile(profile_id));
CREATE POLICY professional_specialties_owner_write ON public.professional_specialties
  FOR ALL TO authenticated USING (public.owns_profile(profile_id))
  WITH CHECK (public.owns_profile(profile_id));
CREATE POLICY education_visible ON public.education
  FOR SELECT TO anon, authenticated USING (public.can_view_profile(profile_id));
CREATE POLICY education_owner_write ON public.education
  FOR ALL TO authenticated USING (public.owns_profile(profile_id))
  WITH CHECK (public.owns_profile(profile_id));
CREATE POLICY work_experiences_visible ON public.work_experiences
  FOR SELECT TO anon, authenticated USING (public.can_view_profile(profile_id));
CREATE POLICY work_experiences_owner_write ON public.work_experiences
  FOR ALL TO authenticated USING (public.owns_profile(profile_id))
  WITH CHECK (public.owns_profile(profile_id));
CREATE POLICY profile_skills_visible ON public.profile_skills
  FOR SELECT TO anon, authenticated USING (public.can_view_profile(profile_id));
CREATE POLICY profile_skills_owner_write ON public.profile_skills
  FOR ALL TO authenticated USING (public.owns_profile(profile_id))
  WITH CHECK (public.owns_profile(profile_id));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.professional_documents TO authenticated;
CREATE POLICY professional_documents_owner ON public.professional_documents
  FOR ALL TO authenticated USING (public.owns_profile(profile_id))
  WITH CHECK (public.owns_profile(profile_id));

GRANT SELECT ON public.organizations, public.organization_branches TO anon, authenticated;
CREATE POLICY organizations_read_verified_or_member ON public.organizations
  FOR SELECT TO anon, authenticated
  USING (
    (status = 'active' AND verification_status = 'approved')
    OR public.is_organization_member(id)
    OR public.has_platform_role('admin')
  );
CREATE POLICY branches_read_verified_or_member ON public.organization_branches
  FOR SELECT TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.organizations o
      WHERE o.id = organization_id AND o.status = 'active' AND o.verification_status = 'approved'
    )
    OR public.is_organization_member(organization_id)
    OR public.has_platform_role('admin')
  );

GRANT SELECT ON public.organization_members TO authenticated;
CREATE POLICY organization_members_read_related ON public.organization_members
  FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR public.is_organization_member(organization_id)
    OR public.has_platform_role('admin')
  );

GRANT SELECT, INSERT, UPDATE ON public.verification_requests TO authenticated;
GRANT SELECT, INSERT ON public.verification_documents TO authenticated;
CREATE POLICY verification_requests_read_related ON public.verification_requests
  FOR SELECT TO authenticated
  USING (
    public.is_organization_member(organization_id)
    OR public.has_platform_role('admin')
  );
CREATE POLICY verification_requests_submit_related ON public.verification_requests
  FOR INSERT TO authenticated
  WITH CHECK (submitted_by = auth.uid() AND public.is_organization_member(organization_id));
CREATE POLICY verification_requests_admin_update ON public.verification_requests
  FOR UPDATE TO authenticated
  USING (public.has_platform_role('admin'))
  WITH CHECK (public.has_platform_role('admin'));
CREATE POLICY verification_documents_read_related ON public.verification_documents
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.verification_requests vr
      WHERE vr.id = request_id
        AND (public.is_organization_member(vr.organization_id) OR public.has_platform_role('admin'))
    )
  );
CREATE POLICY verification_documents_upload_related ON public.verification_documents
  FOR INSERT TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.verification_requests vr
      WHERE vr.id = request_id AND public.is_organization_member(vr.organization_id)
    )
  );

GRANT SELECT, INSERT, UPDATE, DELETE ON public.jobs TO authenticated;
GRANT SELECT ON public.jobs TO anon;
CREATE POLICY jobs_read_published_or_related ON public.jobs
  FOR SELECT TO anon, authenticated USING (public.can_view_job(id));
CREATE POLICY jobs_insert_org_member ON public.jobs
  FOR INSERT TO authenticated
  WITH CHECK (
    created_by = auth.uid()
    AND public.is_organization_member(organization_id)
    AND (status <> 'published' OR EXISTS (
      SELECT 1 FROM public.organizations o
      WHERE o.id = organization_id AND o.status = 'active' AND o.verification_status = 'approved'
    ))
  );
CREATE POLICY jobs_update_org_member ON public.jobs
  FOR UPDATE TO authenticated
  USING (public.is_organization_member(organization_id))
  WITH CHECK (
    public.is_organization_member(organization_id)
    AND (status <> 'published' OR EXISTS (
      SELECT 1 FROM public.organizations o
      WHERE o.id = organization_id AND o.status = 'active' AND o.verification_status = 'approved'
    ))
  );
CREATE POLICY jobs_delete_org_member ON public.jobs
  FOR DELETE TO authenticated USING (public.is_organization_member(organization_id));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.job_required_skills TO authenticated;
GRANT SELECT ON public.job_required_skills TO anon;
CREATE POLICY job_skills_read_visible ON public.job_required_skills
  FOR SELECT TO anon, authenticated USING (public.can_view_job(job_id));
CREATE POLICY job_skills_manage_related ON public.job_required_skills
  FOR ALL TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.jobs j
    WHERE j.id = job_id AND public.is_organization_member(j.organization_id)
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.jobs j
    WHERE j.id = job_id AND public.is_organization_member(j.organization_id)
  ));

GRANT SELECT, INSERT, DELETE ON public.saved_jobs TO authenticated;
CREATE POLICY saved_jobs_owner ON public.saved_jobs
  FOR ALL TO authenticated USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

GRANT SELECT, INSERT ON public.applications TO authenticated;
CREATE POLICY applications_read_related ON public.applications
  FOR SELECT TO authenticated USING (public.can_view_application(id));
CREATE POLICY applications_submit_self ON public.applications
  FOR INSERT TO authenticated
  WITH CHECK (
    status = 'applied'
    AND public.owns_profile(candidate_profile_id)
    AND public.can_view_job(job_id)
    AND EXISTS (
      SELECT 1 FROM public.professional_documents d
      WHERE d.id = cv_document_id
        AND d.profile_id = candidate_profile_id
        AND d.document_type = 'cv'
        AND d.deleted_at IS NULL
    )
  );

GRANT SELECT ON public.application_status_history, public.interviews, public.job_offers TO authenticated;
CREATE POLICY application_history_read_related ON public.application_status_history
  FOR SELECT TO authenticated USING (public.can_view_application(application_id));
CREATE POLICY interviews_read_related ON public.interviews
  FOR SELECT TO authenticated USING (public.can_view_application(application_id));
CREATE POLICY job_offers_read_related ON public.job_offers
  FOR SELECT TO authenticated USING (public.can_view_application(application_id));

GRANT SELECT, INSERT, DELETE ON public.saved_candidates TO authenticated;
CREATE POLICY saved_candidates_related ON public.saved_candidates
  FOR ALL TO authenticated
  USING (public.is_organization_member(organization_id))
  WITH CHECK (public.is_organization_member(organization_id) AND saved_by = auth.uid());

GRANT SELECT, INSERT ON public.candidate_invitations TO authenticated;
GRANT UPDATE (status) ON public.candidate_invitations TO authenticated;
CREATE POLICY candidate_invitations_read_related ON public.candidate_invitations
  FOR SELECT TO authenticated
  USING (
    public.owns_profile(candidate_profile_id)
    OR invited_by = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.jobs j
      WHERE j.id = job_id AND public.is_organization_member(j.organization_id)
    )
  );
CREATE POLICY candidate_invitations_create_by_employer ON public.candidate_invitations
  FOR INSERT TO authenticated
  WITH CHECK (
    invited_by = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.jobs j
      WHERE j.id = job_id AND public.is_organization_member(j.organization_id)
    )
  );
CREATE POLICY candidate_invitations_respond_self ON public.candidate_invitations
  FOR UPDATE TO authenticated
  USING (public.owns_profile(candidate_profile_id))
  WITH CHECK (public.owns_profile(candidate_profile_id));

GRANT SELECT ON public.conversations, public.conversation_participants TO authenticated;
CREATE POLICY conversations_read_participant ON public.conversations
  FOR SELECT TO authenticated USING (public.can_access_conversation(id));
CREATE POLICY participants_read_self ON public.conversation_participants
  FOR SELECT TO authenticated USING (user_id = auth.uid());

GRANT SELECT, INSERT ON public.messages TO authenticated;
CREATE POLICY messages_read_participant ON public.messages
  FOR SELECT TO authenticated USING (public.can_access_conversation(conversation_id));
CREATE POLICY messages_send_as_participant ON public.messages
  FOR INSERT TO authenticated
  WITH CHECK (
    sender_id = auth.uid()
    AND public.can_access_conversation(conversation_id)
    AND (content IS NOT NULL OR attachment_key IS NOT NULL)
  );

GRANT SELECT, UPDATE (is_read) ON public.notifications TO authenticated;
CREATE POLICY notifications_read_self ON public.notifications
  FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE POLICY notifications_update_self ON public.notifications
  FOR UPDATE TO authenticated USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

GRANT SELECT, INSERT, UPDATE ON public.notification_preferences TO authenticated;
CREATE POLICY notification_preferences_self ON public.notification_preferences
  FOR ALL TO authenticated USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

GRANT SELECT, INSERT, UPDATE ON public.reports TO authenticated;
CREATE POLICY reports_read_reporter_or_admin ON public.reports
  FOR SELECT TO authenticated USING (reported_by = auth.uid() OR public.has_platform_role('admin'));
CREATE POLICY reports_create_self ON public.reports
  FOR INSERT TO authenticated WITH CHECK (reported_by = auth.uid());
CREATE POLICY reports_admin_update ON public.reports
  FOR UPDATE TO authenticated USING (public.has_platform_role('admin'))
  WITH CHECK (public.has_platform_role('admin'));

GRANT SELECT, INSERT, UPDATE ON public.reviews TO authenticated;
GRANT SELECT ON public.reviews TO anon;
CREATE POLICY reviews_read_approved ON public.reviews
  FOR SELECT TO anon, authenticated
  USING (moderation_status = 'approved' OR reviewer_id = auth.uid() OR public.has_platform_role('admin'));
CREATE POLICY reviews_create_self ON public.reviews
  FOR INSERT TO authenticated WITH CHECK (reviewer_id = auth.uid());
CREATE POLICY reviews_moderate_admin ON public.reviews
  FOR UPDATE TO authenticated USING (public.has_platform_role('admin'))
  WITH CHECK (public.has_platform_role('admin'));

GRANT SELECT ON public.audit_logs TO authenticated;
CREATE POLICY audit_logs_admin_read ON public.audit_logs
  FOR SELECT TO authenticated USING (public.has_platform_role('admin'));

INSERT INTO storage.buckets (id, name, public)
VALUES ('medlink-private-documents', 'medlink-private-documents', false)
ON CONFLICT (id) DO UPDATE SET public = false;

CREATE POLICY medlink_private_documents_owner_read ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'medlink-private-documents'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );
CREATE POLICY medlink_private_documents_owner_insert ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'medlink-private-documents'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );
CREATE POLICY medlink_private_documents_owner_delete ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'medlink-private-documents'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );
