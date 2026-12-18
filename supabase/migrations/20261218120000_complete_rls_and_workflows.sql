-- Complete RLS policies, RPC workflows, storage access, and notification triggers
-- for MedLink Egypt (runs on top of 20261217150000_initial_schema.sql and 20261217150100_row_level_security.sql)

-- 1. Harden auth user triggers (avoid empty-string phone collisions & create notification prefs)
CREATE OR REPLACE FUNCTION public.handle_new_auth_user() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE requested_role text;
BEGIN
  requested_role := CASE
    WHEN NEW.raw_user_meta_data ->> 'role' IN ('job_seeker', 'employer')
      THEN NEW.raw_user_meta_data ->> 'role'
    ELSE 'job_seeker'
  END;

  INSERT INTO public.users (
    id, email, phone, email_verified_at, phone_verified_at, status, preferred_language
  )
  VALUES (
    NEW.id,
    NEW.email,
    NULLIF(btrim(coalesce(NEW.phone, '')), ''),
    NEW.email_confirmed_at,
    NEW.phone_confirmed_at,
    CASE WHEN NEW.email_confirmed_at IS NOT NULL OR NEW.phone_confirmed_at IS NOT NULL
      THEN 'active'::public.user_status ELSE 'pending'::public.user_status END,
    CASE WHEN NEW.raw_user_meta_data ->> 'preferred_language' = 'en' THEN 'en' ELSE 'ar' END
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.user_roles (user_id, role_id)
  SELECT NEW.id, id FROM public.roles WHERE name = requested_role
  ON CONFLICT DO NOTHING;

  INSERT INTO public.notification_preferences (user_id)
  VALUES (NEW.id)
  ON CONFLICT DO NOTHING;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.sync_auth_user_account() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  UPDATE public.users
  SET email = NEW.email,
      phone = NULLIF(btrim(coalesce(NEW.phone, '')), ''),
      email_verified_at = NEW.email_confirmed_at,
      phone_verified_at = NEW.phone_confirmed_at,
      status = CASE
        WHEN status = 'pending'
          AND (NEW.email_confirmed_at IS NOT NULL OR NEW.phone_confirmed_at IS NOT NULL)
          THEN 'active'::public.user_status
        ELSE status
      END
  WHERE id = NEW.id;
  RETURN NEW;
END;
$$;

-- Helper: allow authenticated users to ensure their public.users + user_roles row exists
-- (useful if an auth user was created before triggers existed)
CREATE OR REPLACE FUNCTION public.ensure_user_account(requested_role text DEFAULT 'job_seeker', lang text DEFAULT 'ar')
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  uid uuid := auth.uid();
  auth_rec record;
  final_role text;
BEGIN
  IF uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT id, email, phone, email_confirmed_at, phone_confirmed_at, raw_user_meta_data
  INTO auth_rec FROM auth.users WHERE id = uid;

  final_role := CASE
    WHEN requested_role IN ('job_seeker', 'employer') THEN requested_role
    WHEN auth_rec.raw_user_meta_data ->> 'role' IN ('job_seeker', 'employer') THEN auth_rec.raw_user_meta_data ->> 'role'
    ELSE 'job_seeker'
  END;

  INSERT INTO public.users (id, email, phone, email_verified_at, phone_verified_at, status, preferred_language)
  VALUES (
    uid,
    auth_rec.email,
    NULLIF(btrim(coalesce(auth_rec.phone, '')), ''),
    auth_rec.email_confirmed_at,
    auth_rec.phone_confirmed_at,
    CASE WHEN auth_rec.email_confirmed_at IS NOT NULL OR auth_rec.phone_confirmed_at IS NOT NULL
      THEN 'active'::public.user_status ELSE 'pending'::public.user_status END,
    CASE WHEN lang = 'en' THEN 'en' ELSE 'ar' END
  )
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.user_roles (user_id, role_id)
  SELECT uid, id FROM public.roles WHERE name = final_role
  ON CONFLICT DO NOTHING;

  INSERT INTO public.notification_preferences (user_id)
  VALUES (uid)
  ON CONFLICT DO NOTHING;
END;
$$;
REVOKE ALL ON FUNCTION public.ensure_user_account(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ensure_user_account(text, text) TO authenticated;

-- Backfill any auth.users created before triggers existed
INSERT INTO public.users (id, email, phone, email_verified_at, phone_verified_at, status, preferred_language)
SELECT
  au.id,
  au.email,
  NULLIF(btrim(coalesce(au.phone, '')), ''),
  au.email_confirmed_at,
  au.phone_confirmed_at,
  CASE WHEN au.email_confirmed_at IS NOT NULL OR au.phone_confirmed_at IS NOT NULL
    THEN 'active'::public.user_status ELSE 'pending'::public.user_status END,
  CASE WHEN au.raw_user_meta_data ->> 'preferred_language' = 'en' THEN 'en' ELSE 'ar' END
FROM auth.users au
WHERE NOT EXISTS (SELECT 1 FROM public.users pu WHERE pu.id = au.id)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.user_roles (user_id, role_id)
SELECT
  au.id,
  r.id
FROM auth.users au
JOIN public.roles r ON r.name = CASE
  WHEN au.raw_user_meta_data ->> 'role' IN ('job_seeker', 'employer') THEN au.raw_user_meta_data ->> 'role'
  ELSE 'job_seeker'
END
ON CONFLICT DO NOTHING;

INSERT INTO public.notification_preferences (user_id)
SELECT id FROM public.users
ON CONFLICT DO NOTHING;

-- 2. Users admin management (suspend / reactivate) & self-deactivation
GRANT UPDATE (preferred_language, status, deletion_requested_at) ON public.users TO authenticated;
DROP POLICY IF EXISTS users_admin_update ON public.users;
CREATE POLICY users_admin_update ON public.users
  FOR UPDATE TO authenticated
  USING (public.has_platform_role('admin'))
  WITH CHECK (public.has_platform_role('admin'));

-- 3. Skills & Specialties management
GRANT INSERT ON public.skills TO authenticated;
DROP POLICY IF EXISTS skills_insert_authenticated ON public.skills;
CREATE POLICY skills_insert_authenticated ON public.skills
  FOR INSERT TO authenticated WITH CHECK (char_length(btrim(name)) > 0);

INSERT INTO public.skills (name) VALUES
  ('ICU Care'), ('Mechanical Ventilation'), ('ACLS / BLS'), ('Hemodynamic Monitoring'),
  ('Point-of-Care Ultrasound'), ('Clinical Pharmacy'), ('IV Admixture'), ('Oncology Pharmacy'),
  ('NICU Care'), ('Pediatric Nursing'), ('Emergency Triage'), ('PCR Diagnostics'),
  ('Hematology'), ('Patient Counseling'), ('Infection Control')
ON CONFLICT (name) DO NOTHING;

GRANT INSERT, UPDATE ON public.specialties TO authenticated;
DROP POLICY IF EXISTS specialties_admin_write ON public.specialties;
CREATE POLICY specialties_admin_write ON public.specialties
  FOR ALL TO authenticated
  USING (public.has_platform_role('admin'))
  WITH CHECK (public.has_platform_role('admin'));

-- 4. Organizations, Members, Branches & Verification Workflows
GRANT UPDATE (name, description, website, email, phone, logo_key, organization_type_id, verification_status, status)
  ON public.organizations TO authenticated;

DROP POLICY IF EXISTS organizations_member_update ON public.organizations;
CREATE POLICY organizations_member_update ON public.organizations
  FOR UPDATE TO authenticated
  USING (public.is_organization_member(id) OR public.has_platform_role('admin'))
  WITH CHECK (public.is_organization_member(id) OR public.has_platform_role('admin'));

GRANT INSERT, UPDATE, DELETE ON public.organization_branches TO authenticated;
DROP POLICY IF EXISTS branches_manage_member ON public.organization_branches;
CREATE POLICY branches_manage_member ON public.organization_branches
  FOR ALL TO authenticated
  USING (public.is_organization_member(organization_id) OR public.has_platform_role('admin'))
  WITH CHECK (public.is_organization_member(organization_id) OR public.has_platform_role('admin'));

GRANT INSERT, UPDATE, DELETE ON public.organization_members TO authenticated;
DROP POLICY IF EXISTS org_members_manage_owner ON public.organization_members;
CREATE POLICY org_members_manage_owner ON public.organization_members
  FOR ALL TO authenticated
  USING (public.is_organization_member(organization_id) OR public.has_platform_role('admin'))
  WITH CHECK (public.is_organization_member(organization_id) OR public.has_platform_role('admin'));

CREATE OR REPLACE FUNCTION public.create_organization_with_owner(
  org_name text,
  org_type_id bigint,
  org_description text DEFAULT NULL,
  org_email text DEFAULT NULL,
  org_phone text DEFAULT NULL,
  org_website text DEFAULT NULL,
  branch_name text DEFAULT NULL,
  branch_city_id bigint DEFAULT NULL,
  branch_address text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  uid uuid := auth.uid();
  new_org_id uuid;
  base_slug text;
  final_slug text;
BEGIN
  IF uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  IF btrim(coalesce(org_name, '')) = '' THEN
    RAISE EXCEPTION 'Organization name is required';
  END IF;

  -- Ensure employer role is present (supports dual-role accounts)
  INSERT INTO public.user_roles (user_id, role_id)
  SELECT uid, id FROM public.roles WHERE name = 'employer'
  ON CONFLICT DO NOTHING;

  base_slug := lower(regexp_replace(btrim(org_name), '[^a-zA-Z0-9]+', '-', 'g'));
  base_slug := trim(both '-' FROM base_slug);
  IF base_slug = '' THEN base_slug := 'org'; END IF;
  final_slug := base_slug || '-' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 6);

  INSERT INTO public.organizations (
    name, slug, organization_type_id, description, email, phone, website, verification_status, status
  )
  VALUES (
    btrim(org_name), final_slug, org_type_id, NULLIF(btrim(coalesce(org_description, '')), ''),
    NULLIF(btrim(coalesce(org_email, '')), ''), NULLIF(btrim(coalesce(org_phone, '')), ''),
    NULLIF(btrim(coalesce(org_website, '')), ''), 'unverified', 'active'
  )
  RETURNING id INTO new_org_id;

  INSERT INTO public.organization_members (organization_id, user_id, member_role, status)
  VALUES (new_org_id, uid, 'owner', 'active');

  IF branch_city_id IS NOT NULL THEN
    INSERT INTO public.organization_branches (organization_id, name, city_id, address, phone)
    VALUES (
      new_org_id,
      COALESCE(NULLIF(btrim(coalesce(branch_name, '')), ''), 'Main Branch'),
      branch_city_id,
      NULLIF(btrim(coalesce(branch_address, '')), ''),
      NULLIF(btrim(coalesce(org_phone, '')), '')
    );
  END IF;

  INSERT INTO public.audit_logs (actor_id, action, entity_type, entity_id, metadata)
  VALUES (uid, 'create_organization', 'organization', new_org_id, jsonb_build_object('name', btrim(org_name)));

  RETURN new_org_id;
END;
$$;
REVOKE ALL ON FUNCTION public.create_organization_with_owner(text, bigint, text, text, text, text, text, bigint, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_organization_with_owner(text, bigint, text, text, text, text, text, bigint, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.submit_organization_verification(
  target_org_id uuid,
  doc_storage_key text DEFAULT NULL,
  doc_filename text DEFAULT NULL,
  notes text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  uid uuid := auth.uid();
  req_id uuid;
BEGIN
  IF uid IS NULL OR NOT public.is_organization_member(target_org_id) THEN
    RAISE EXCEPTION 'Only an active organization member can submit verification';
  END IF;

  INSERT INTO public.verification_requests (organization_id, submitted_by, status, review_notes)
  VALUES (target_org_id, uid, 'pending', NULLIF(btrim(coalesce(notes, '')), ''))
  RETURNING id INTO req_id;

  IF NULLIF(btrim(coalesce(doc_storage_key, '')), '') IS NOT NULL THEN
    INSERT INTO public.verification_documents (request_id, storage_key, original_filename)
    VALUES (req_id, doc_storage_key, COALESCE(NULLIF(btrim(coalesce(doc_filename, '')), ''), 'license.pdf'));
  END IF;

  UPDATE public.organizations
  SET verification_status = 'pending'
  WHERE id = target_org_id;

  RETURN req_id;
END;
$$;
REVOKE ALL ON FUNCTION public.submit_organization_verification(uuid, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_organization_verification(uuid, text, text, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.review_verification_request(
  target_request_id uuid,
  decision text,
  notes text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  uid uuid := auth.uid();
  req_row record;
  org_name text;
  next_state public.verification_state;
BEGIN
  IF uid IS NULL OR NOT public.has_platform_role('admin') THEN
    RAISE EXCEPTION 'Administrator role required';
  END IF;
  IF decision NOT IN ('approved', 'rejected') THEN
    RAISE EXCEPTION 'Decision must be approved or rejected';
  END IF;

  SELECT * INTO req_row FROM public.verification_requests WHERE id = target_request_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Verification request not found';
  END IF;

  next_state := decision::public.verification_state;

  UPDATE public.verification_requests
  SET status = next_state,
      reviewed_by = uid,
      review_notes = COALESCE(NULLIF(btrim(coalesce(notes, '')), ''), review_notes),
      reviewed_at = now()
  WHERE id = target_request_id;

  UPDATE public.organizations
  SET verification_status = next_state
  WHERE id = req_row.organization_id
  RETURNING name INTO org_name;

  INSERT INTO public.notifications (user_id, title, body, notification_type, reference_id)
  VALUES (
    req_row.submitted_by,
    CASE WHEN decision = 'approved' THEN 'Organization Verified' ELSE 'Verification Rejected' END,
    CASE WHEN decision = 'approved'
      THEN format('"%s" has been verified and can now publish vacancies.', org_name)
      ELSE format('Verification for "%s" was rejected. %s', org_name, coalesce(notes, ''))
    END,
    'org_verification',
    req_row.organization_id
  );

  INSERT INTO public.audit_logs (actor_id, action, entity_type, entity_id, metadata)
  VALUES (uid, 'review_verification_' || decision, 'organization', req_row.organization_id, jsonb_build_object('request_id', target_request_id, 'notes', notes));
END;
$$;
REVOKE ALL ON FUNCTION public.review_verification_request(uuid, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.review_verification_request(uuid, text, text) TO authenticated;

-- 5. Applications, Interviews, Job Offers (Employer & Candidate updates)
GRANT UPDATE (status) ON public.applications TO authenticated;
DROP POLICY IF EXISTS applications_employer_update ON public.applications;
CREATE POLICY applications_employer_update ON public.applications
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.jobs j
      WHERE j.id = job_id AND public.is_organization_member(j.organization_id)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.jobs j
      WHERE j.id = job_id AND public.is_organization_member(j.organization_id)
    )
  );

DROP POLICY IF EXISTS applications_candidate_update ON public.applications;
CREATE POLICY applications_candidate_update ON public.applications
  FOR UPDATE TO authenticated
  USING (public.owns_profile(candidate_profile_id))
  WITH CHECK (
    public.owns_profile(candidate_profile_id)
    AND status IN ('withdrawn', 'offer_accepted', 'offer_declined')
  );

GRANT INSERT, UPDATE ON public.interviews TO authenticated;
DROP POLICY IF EXISTS interviews_employer_write ON public.interviews;
CREATE POLICY interviews_employer_write ON public.interviews
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.applications a
      JOIN public.jobs j ON j.id = a.job_id
      WHERE a.id = application_id AND public.is_organization_member(j.organization_id)
    )
  )
  WITH CHECK (
    scheduled_by = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.applications a
      JOIN public.jobs j ON j.id = a.job_id
      WHERE a.id = application_id AND public.is_organization_member(j.organization_id)
    )
  );

DROP POLICY IF EXISTS interviews_candidate_respond ON public.interviews;
CREATE POLICY interviews_candidate_respond ON public.interviews
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.applications a
      WHERE a.id = application_id AND public.owns_profile(a.candidate_profile_id)
    )
  )
  WITH CHECK (candidate_response IN ('accepted', 'declined'));

GRANT INSERT, UPDATE ON public.job_offers TO authenticated;
DROP POLICY IF EXISTS job_offers_employer_write ON public.job_offers;
CREATE POLICY job_offers_employer_write ON public.job_offers
  FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.applications a
      JOIN public.jobs j ON j.id = a.job_id
      WHERE a.id = application_id AND public.is_organization_member(j.organization_id)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.applications a
      JOIN public.jobs j ON j.id = a.job_id
      WHERE a.id = application_id AND public.is_organization_member(j.organization_id)
    )
  );

DROP POLICY IF EXISTS job_offers_candidate_respond ON public.job_offers;
CREATE POLICY job_offers_candidate_respond ON public.job_offers
  FOR UPDATE TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.applications a
      WHERE a.id = application_id AND public.owns_profile(a.candidate_profile_id)
    )
  )
  WITH CHECK (status IN ('accepted', 'declined'));

-- 6. Messaging: open recruitment conversation RPC
CREATE OR REPLACE FUNCTION public.open_recruitment_conversation(
  target_application_id uuid DEFAULT NULL,
  target_invitation_id uuid DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  uid uuid := auth.uid();
  conv_id uuid;
  cand_uid uuid;
  emp_uid uuid;
  org_id uuid;
BEGIN
  IF uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF target_application_id IS NOT NULL THEN
    SELECT id INTO conv_id FROM public.conversations WHERE application_id = target_application_id LIMIT 1;
    IF conv_id IS NOT NULL THEN RETURN conv_id; END IF;

    SELECT p.user_id, j.created_by, j.organization_id
    INTO cand_uid, emp_uid, org_id
    FROM public.applications a
    JOIN public.job_seeker_profiles p ON p.id = a.candidate_profile_id
    JOIN public.jobs j ON j.id = a.job_id
    WHERE a.id = target_application_id;

    IF cand_uid IS NULL THEN RAISE EXCEPTION 'Application not found'; END IF;
    IF uid <> cand_uid AND NOT public.is_organization_member(org_id) THEN
      RAISE EXCEPTION 'Not authorized for this conversation';
    END IF;

    INSERT INTO public.conversations (application_id) VALUES (target_application_id) RETURNING id INTO conv_id;
    INSERT INTO public.conversation_participants (conversation_id, user_id) VALUES (conv_id, cand_uid), (conv_id, emp_uid)
    ON CONFLICT DO NOTHING;
    IF uid <> cand_uid AND uid <> emp_uid THEN
      INSERT INTO public.conversation_participants (conversation_id, user_id) VALUES (conv_id, uid) ON CONFLICT DO NOTHING;
    END IF;
    RETURN conv_id;
  ELSIF target_invitation_id IS NOT NULL THEN
    SELECT id INTO conv_id FROM public.conversations WHERE invitation_id = target_invitation_id LIMIT 1;
    IF conv_id IS NOT NULL THEN RETURN conv_id; END IF;

    SELECT p.user_id, ci.invited_by, j.organization_id
    INTO cand_uid, emp_uid, org_id
    FROM public.candidate_invitations ci
    JOIN public.job_seeker_profiles p ON p.id = ci.candidate_profile_id
    JOIN public.jobs j ON j.id = ci.job_id
    WHERE ci.id = target_invitation_id;

    IF cand_uid IS NULL THEN RAISE EXCEPTION 'Invitation not found'; END IF;
    IF uid <> cand_uid AND NOT public.is_organization_member(org_id) THEN
      RAISE EXCEPTION 'Not authorized for this conversation';
    END IF;

    INSERT INTO public.conversations (invitation_id) VALUES (target_invitation_id) RETURNING id INTO conv_id;
    INSERT INTO public.conversation_participants (conversation_id, user_id) VALUES (conv_id, cand_uid), (conv_id, emp_uid)
    ON CONFLICT DO NOTHING;
    RETURN conv_id;
  ELSE
    RAISE EXCEPTION 'Provide target_application_id or target_invitation_id';
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.open_recruitment_conversation(uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.open_recruitment_conversation(uuid, uuid) TO authenticated;

-- 7. Automatic in-app notification triggers
CREATE OR REPLACE FUNCTION public.notify_on_application_events() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  job_title text;
  emp_uid uuid;
  cand_uid uuid;
BEGIN
  SELECT j.title, j.created_by, p.user_id
  INTO job_title, emp_uid, cand_uid
  FROM public.jobs j
  JOIN public.job_seeker_profiles p ON p.id = NEW.candidate_profile_id
  WHERE j.id = NEW.job_id;

  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.notifications (user_id, title, body, notification_type, reference_id)
    VALUES (emp_uid, 'New application received', format('A candidate applied for "%s".', job_title), 'application_received', NEW.id);
  ELSIF TG_OP = 'UPDATE' AND NEW.status IS DISTINCT FROM OLD.status THEN
    IF NEW.status IN ('withdrawn', 'offer_accepted', 'offer_declined') THEN
      INSERT INTO public.notifications (user_id, title, body, notification_type, reference_id)
      VALUES (emp_uid, 'Candidate updated application', format('Application for "%s" is now "%s".', job_title, replace(NEW.status::text, '_', ' ')), 'application_status', NEW.id);
    ELSE
      INSERT INTO public.notifications (user_id, title, body, notification_type, reference_id)
      VALUES (cand_uid, 'Application status updated', format('Your application for "%s" is now "%s".', job_title, replace(NEW.status::text, '_', ' ')), 'application_status', NEW.id);
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_notify_application_events ON public.applications;
CREATE TRIGGER trg_notify_application_events
  AFTER INSERT OR UPDATE OF status ON public.applications
  FOR EACH ROW EXECUTE FUNCTION public.notify_on_application_events();

CREATE OR REPLACE FUNCTION public.notify_on_invitation_created() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  job_title text;
  cand_uid uuid;
BEGIN
  SELECT j.title INTO job_title FROM public.jobs j WHERE j.id = NEW.job_id;
  SELECT p.user_id INTO cand_uid FROM public.job_seeker_profiles p WHERE p.id = NEW.candidate_profile_id;
  IF cand_uid IS NOT NULL THEN
    INSERT INTO public.notifications (user_id, title, body, notification_type, reference_id)
    VALUES (cand_uid, 'Invitation to apply', format('You were invited to apply for "%s".', job_title), 'invitation', NEW.id);
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_notify_invitation_created ON public.candidate_invitations;
CREATE TRIGGER trg_notify_invitation_created
  AFTER INSERT ON public.candidate_invitations
  FOR EACH ROW EXECUTE FUNCTION public.notify_on_invitation_created();

CREATE OR REPLACE FUNCTION public.notify_on_message_created() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE rec record;
BEGIN
  UPDATE public.conversations SET updated_at = now() WHERE id = NEW.conversation_id;
  FOR rec IN
    SELECT user_id FROM public.conversation_participants
    WHERE conversation_id = NEW.conversation_id AND user_id <> NEW.sender_id
  LOOP
    INSERT INTO public.notifications (user_id, title, body, notification_type, reference_id)
    VALUES (rec.user_id, 'New message', left(coalesce(NEW.content, 'Attachment received'), 120), 'message', NEW.conversation_id);
  END LOOP;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_notify_message_created ON public.messages;
CREATE TRIGGER trg_notify_message_created
  AFTER INSERT ON public.messages
  FOR EACH ROW EXECUTE FUNCTION public.notify_on_message_created();

-- 8. Storage read policies for Employers (applicant CVs) and Admins (verification docs)
DROP POLICY IF EXISTS medlink_private_documents_employer_read ON storage.objects;
CREATE POLICY medlink_private_documents_employer_read ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'medlink-private-documents'
    AND (
      public.has_platform_role('admin')
      OR EXISTS (
        SELECT 1
        FROM public.professional_documents d
        JOIN public.applications a ON a.cv_document_id = d.id
        JOIN public.jobs j ON j.id = a.job_id
        WHERE d.storage_key = name
          AND public.is_organization_member(j.organization_id)
      )
      OR EXISTS (
        SELECT 1
        FROM public.messages m
        JOIN public.conversation_participants cp ON cp.conversation_id = m.conversation_id
        WHERE m.attachment_key = name
          AND cp.user_id = auth.uid()
      )
    )
  );
