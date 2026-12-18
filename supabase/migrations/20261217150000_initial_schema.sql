-- Healthcare Recruitment Platform: PostgreSQL 14+ schema (from SRS v1.0)
CREATE EXTENSION IF NOT EXISTS citext;
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TYPE user_status AS ENUM ('pending','active','suspended','deactivated','deleted');
CREATE TYPE verification_state AS ENUM ('unverified','pending','approved','rejected');
CREATE TYPE member_role AS ENUM ('owner','manager','recruiter');
CREATE TYPE employment_type AS ENUM ('full_time','part_time','contract','temporary','internship','locum');
CREATE TYPE job_status AS ENUM ('draft','pending_review','published','paused','closed','expired','rejected');
CREATE TYPE application_status AS ENUM ('applied','under_review','shortlisted','interview_scheduled',
  'interview_completed','offer_sent','offer_accepted','offer_declined','hired','rejected','withdrawn');
CREATE TYPE response_status AS ENUM ('pending','accepted','declined','expired','cancelled');
CREATE TYPE document_type AS ENUM ('cv','degree','professional_license','training_certificate','experience_certificate');
CREATE TYPE moderation_state AS ENUM ('pending','approved','removed');

-- Accounts ------------------------------------------------------------
CREATE TABLE users (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email citext UNIQUE,
  phone varchar(20) UNIQUE,
  status user_status NOT NULL DEFAULT 'pending',
  email_verified_at timestamptz,
  phone_verified_at timestamptz,
  preferred_language varchar(5) NOT NULL DEFAULT 'ar' CHECK (preferred_language IN ('ar','en')),
  deletion_requested_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (email IS NOT NULL OR phone IS NOT NULL)
);

-- Supabase Auth owns credentials; this trigger mirrors non-secret account fields.
CREATE FUNCTION public.handle_new_auth_user() RETURNS trigger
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
    NEW.phone,
    NEW.email_confirmed_at,
    NEW.phone_confirmed_at,
    CASE WHEN NEW.email_confirmed_at IS NOT NULL OR NEW.phone_confirmed_at IS NOT NULL
      THEN 'active'::public.user_status ELSE 'pending'::public.user_status END,
    CASE WHEN NEW.raw_user_meta_data ->> 'preferred_language' = 'en' THEN 'en' ELSE 'ar' END
  );

  INSERT INTO public.user_roles (user_id, role_id)
  SELECT NEW.id, id FROM public.roles WHERE name = requested_role
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

CREATE FUNCTION public.sync_auth_user_account() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  UPDATE public.users
  SET email = NEW.email,
      phone = NEW.phone,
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

CREATE TRIGGER on_auth_user_updated
  AFTER UPDATE OF email, phone, email_confirmed_at, phone_confirmed_at ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.sync_auth_user_account();

CREATE TABLE roles (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name varchar(50) NOT NULL UNIQUE
);
CREATE TABLE user_roles (
  user_id uuid REFERENCES users ON DELETE CASCADE,
  role_id bigint REFERENCES roles,
  PRIMARY KEY (user_id, role_id)
);

-- Lookups ---------------------------------------------------------------
CREATE TABLE cities (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name_ar varchar(150) NOT NULL,
  name_en varchar(150) NOT NULL,
  country_code char(2) NOT NULL DEFAULT 'EG',
  UNIQUE (country_code, name_en)
);
CREATE TABLE specialties (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  parent_id bigint REFERENCES specialties,
  name_ar varchar(150) NOT NULL,
  name_en varchar(150) NOT NULL UNIQUE,
  is_active boolean NOT NULL DEFAULT true
);
CREATE TABLE skills (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name citext NOT NULL UNIQUE
);
CREATE TABLE organization_types (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name varchar(100) NOT NULL UNIQUE,
  description text
);

-- Job seeker profiles ---------------------------------------------------
CREATE TABLE job_seeker_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES users ON DELETE CASCADE,
  first_name varchar(100) NOT NULL,
  last_name varchar(100) NOT NULL,
  headline varchar(255),
  bio text,
  date_of_birth date,
  gender varchar(30),
  city_id bigint REFERENCES cities,
  address text,
  profile_image_key text,
  expected_salary_min numeric(12,2) CHECK (expected_salary_min >= 0),
  expected_salary_max numeric(12,2),
  salary_currency char(3) NOT NULL DEFAULT 'EGP',
  availability_status varchar(30) NOT NULL DEFAULT 'open'
    CHECK (availability_status IN ('immediately','within_notice','open','not_available')),
  profile_visibility varchar(30) NOT NULL DEFAULT 'private'
    CHECK (profile_visibility IN ('public','employers_only','private')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (expected_salary_max >= expected_salary_min)
);
CREATE TABLE preferred_locations (
  profile_id uuid REFERENCES job_seeker_profiles ON DELETE CASCADE,
  city_id bigint REFERENCES cities,
  PRIMARY KEY (profile_id, city_id)
);
CREATE TABLE preferred_employment_types (
  profile_id uuid REFERENCES job_seeker_profiles ON DELETE CASCADE,
  employment_type employment_type,
  PRIMARY KEY (profile_id, employment_type)
);
CREATE TABLE professional_specialties (
  profile_id uuid REFERENCES job_seeker_profiles ON DELETE CASCADE,
  specialty_id bigint REFERENCES specialties,
  is_primary boolean NOT NULL DEFAULT false,
  PRIMARY KEY (profile_id, specialty_id)
);
CREATE UNIQUE INDEX one_primary_specialty ON professional_specialties (profile_id) WHERE is_primary;
CREATE TABLE education (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid NOT NULL REFERENCES job_seeker_profiles ON DELETE CASCADE,
  institution varchar(255) NOT NULL,
  degree varchar(150) NOT NULL,
  field_of_study varchar(150),
  graduation_year int CHECK (graduation_year BETWEEN 1950 AND 2100)
);
CREATE TABLE work_experiences (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid NOT NULL REFERENCES job_seeker_profiles ON DELETE CASCADE,
  employer_name varchar(255) NOT NULL,
  job_title varchar(150) NOT NULL,
  description text,
  start_date date NOT NULL,
  end_date date,
  is_current boolean NOT NULL DEFAULT false,
  CHECK (end_date >= start_date),
  CHECK (NOT is_current OR end_date IS NULL)
);
CREATE TABLE profile_skills (
  profile_id uuid REFERENCES job_seeker_profiles ON DELETE CASCADE,
  skill_id bigint REFERENCES skills,
  PRIMARY KEY (profile_id, skill_id)
);
CREATE TABLE professional_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid NOT NULL REFERENCES job_seeker_profiles ON DELETE CASCADE,
  document_type document_type NOT NULL,
  storage_key text NOT NULL,  -- private object key; serve via signed URLs
  original_filename varchar(255) NOT NULL,
  verification_status verification_state NOT NULL DEFAULT 'unverified',
  uploaded_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz,
  UNIQUE (id, profile_id)
);

-- Organizations ---------------------------------------------------------
CREATE TABLE organizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(255) NOT NULL,
  slug varchar(255) NOT NULL UNIQUE,
  organization_type_id bigint NOT NULL REFERENCES organization_types,
  description text,
  logo_key text,
  website text,
  email citext,
  phone varchar(30),
  verification_status verification_state NOT NULL DEFAULT 'unverified',
  status varchar(30) NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended','deleted')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE organization_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  member_role member_role NOT NULL,
  status varchar(30) NOT NULL DEFAULT 'active' CHECK (status IN ('invited','active','removed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, user_id)
);
CREATE TABLE organization_branches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations ON DELETE CASCADE,
  name varchar(255) NOT NULL,
  city_id bigint NOT NULL REFERENCES cities,
  address text,
  latitude numeric(9,6) CHECK (latitude BETWEEN -90 AND 90),
  longitude numeric(9,6) CHECK (longitude BETWEEN -180 AND 180),
  phone varchar(30),
  UNIQUE (id, organization_id)
);
CREATE TABLE verification_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations ON DELETE CASCADE,
  submitted_by uuid NOT NULL REFERENCES users,
  status verification_state NOT NULL DEFAULT 'pending',
  reviewed_by uuid REFERENCES users,
  review_notes text,
  submitted_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz
);
CREATE UNIQUE INDEX one_pending_verification ON verification_requests (organization_id) WHERE status = 'pending';
CREATE TABLE verification_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id uuid NOT NULL REFERENCES verification_requests ON DELETE CASCADE,
  storage_key text NOT NULL,
  original_filename varchar(255) NOT NULL,
  uploaded_at timestamptz NOT NULL DEFAULT now()
);

-- Jobs ------------------------------------------------------------------
CREATE TABLE jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations,
  branch_id uuid,
  created_by uuid NOT NULL REFERENCES users,
  -- content fields may be empty while the job is a draft
  specialty_id bigint REFERENCES specialties,
  title varchar(255),
  description text,
  requirements text,
  benefits text,
  employment_type employment_type,
  experience_min int CHECK (experience_min >= 0),
  experience_max int,
  salary_min numeric(12,2) CHECK (salary_min >= 0),
  salary_max numeric(12,2),
  salary_negotiable boolean NOT NULL DEFAULT false,
  salary_currency char(3) NOT NULL DEFAULT 'EGP',
  vacancies int CHECK (vacancies > 0),
  location_city_id bigint REFERENCES cities,
  application_deadline timestamptz,
  status job_status NOT NULL DEFAULT 'draft',
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  search_vector tsvector GENERATED ALWAYS AS (
    setweight(to_tsvector('simple', coalesce(title,'')), 'A') ||
    setweight(to_tsvector('simple', coalesce(description,'')), 'B') ||
    setweight(to_tsvector('simple', coalesce(requirements,'')), 'C')) STORED,
  FOREIGN KEY (branch_id, organization_id) REFERENCES organization_branches (id, organization_id),
  CHECK (experience_max >= experience_min),
  CHECK (salary_max >= salary_min),
  CHECK (status IN ('draft','closed','rejected') OR
    (num_nulls(specialty_id, title, description, requirements, employment_type,
               experience_min, vacancies, location_city_id) = 0
     AND (salary_negotiable OR num_nulls(salary_min, salary_max) = 0)))
);
CREATE TABLE job_required_skills (
  job_id uuid REFERENCES jobs ON DELETE CASCADE,
  skill_id bigint REFERENCES skills,
  is_required boolean NOT NULL DEFAULT true,
  PRIMARY KEY (job_id, skill_id)
);
CREATE TABLE saved_jobs (
  user_id uuid REFERENCES users ON DELETE CASCADE,
  job_id uuid REFERENCES jobs ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, job_id)
);

-- Recruitment -----------------------------------------------------------
CREATE TABLE applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id uuid NOT NULL REFERENCES jobs,
  candidate_profile_id uuid NOT NULL REFERENCES job_seeker_profiles,
  cv_document_id uuid NOT NULL,
  cover_letter text,
  status application_status NOT NULL DEFAULT 'applied',
  applied_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  -- the CV must belong to the applicant
  FOREIGN KEY (cv_document_id, candidate_profile_id) REFERENCES professional_documents (id, profile_id)
);
-- block duplicate ACTIVE applications, but allow reapplying after withdrawal or rejection
CREATE UNIQUE INDEX one_active_application ON applications (job_id, candidate_profile_id)
  WHERE status NOT IN ('withdrawn','rejected');
CREATE TABLE application_status_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id uuid NOT NULL REFERENCES applications ON DELETE CASCADE,
  previous_status application_status,
  new_status application_status NOT NULL,
  changed_by uuid REFERENCES users,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE interviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id uuid NOT NULL REFERENCES applications ON DELETE CASCADE,
  scheduled_by uuid NOT NULL REFERENCES users,
  interview_type varchar(30) NOT NULL CHECK (interview_type IN ('in_person','phone','video')),
  scheduled_at timestamptz NOT NULL,
  duration_minutes int NOT NULL DEFAULT 30 CHECK (duration_minutes > 0),
  location text,
  meeting_url text,
  candidate_response response_status NOT NULL DEFAULT 'pending',
  status varchar(30) NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled','completed','cancelled','no_show'))
);
CREATE TABLE job_offers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  application_id uuid NOT NULL REFERENCES applications ON DELETE CASCADE,
  salary numeric(12,2) CHECK (salary >= 0),
  currency char(3) NOT NULL DEFAULT 'EGP',
  employment_type employment_type NOT NULL,
  start_date date,
  expires_at timestamptz,
  status response_status NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX one_open_offer ON job_offers (application_id) WHERE status = 'pending';
CREATE TABLE saved_candidates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations ON DELETE CASCADE,
  profile_id uuid NOT NULL REFERENCES job_seeker_profiles ON DELETE CASCADE,
  saved_by uuid NOT NULL REFERENCES users,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, profile_id)
);
CREATE TABLE candidate_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id uuid NOT NULL REFERENCES jobs ON DELETE CASCADE,
  candidate_profile_id uuid NOT NULL REFERENCES job_seeker_profiles ON DELETE CASCADE,
  invited_by uuid NOT NULL REFERENCES users,
  status response_status NOT NULL DEFAULT 'pending',
  message text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (job_id, candidate_profile_id)
);

-- Messaging and notifications -------------------------------------------
CREATE TABLE conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- why these people are allowed to talk
  application_id uuid REFERENCES applications,
  invitation_id uuid REFERENCES candidate_invitations,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE conversation_participants (
  conversation_id uuid REFERENCES conversations ON DELETE CASCADE,
  user_id uuid REFERENCES users,
  joined_at timestamptz NOT NULL DEFAULT now(),
  last_read_at timestamptz,
  PRIMARY KEY (conversation_id, user_id)
);
CREATE TABLE messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL,
  sender_id uuid NOT NULL,
  content text,
  attachment_key text,
  created_at timestamptz NOT NULL DEFAULT now(),
  -- only participants can send
  FOREIGN KEY (conversation_id, sender_id) REFERENCES conversation_participants,
  CHECK (content IS NOT NULL OR attachment_key IS NOT NULL)
);
CREATE TABLE notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  title varchar(255) NOT NULL,
  body text,
  notification_type varchar(50) NOT NULL,
  reference_id uuid,
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE notification_preferences (
  user_id uuid PRIMARY KEY REFERENCES users ON DELETE CASCADE,
  in_app_enabled boolean NOT NULL DEFAULT true,
  email_enabled boolean NOT NULL DEFAULT true,
  job_alerts_enabled boolean NOT NULL DEFAULT true,
  message_alerts_enabled boolean NOT NULL DEFAULT true
);

-- Moderation and audit ----------------------------------------------------
CREATE TABLE reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reported_by uuid NOT NULL REFERENCES users,
  target_type varchar(30) NOT NULL CHECK (target_type IN ('user','organization','job','message','review')),
  target_id uuid NOT NULL,
  reason varchar(100) NOT NULL,
  description text,
  status varchar(30) NOT NULL DEFAULT 'open' CHECK (status IN ('open','in_review','resolved','dismissed')),
  reviewed_by uuid REFERENCES users,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES organizations,
  reviewer_id uuid NOT NULL REFERENCES users,
  application_id uuid REFERENCES applications,  -- proof of relationship, when on-platform
  rating smallint NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment text,
  moderation_status moderation_state NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (organization_id, reviewer_id)
);
CREATE TABLE audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid REFERENCES users,
  action varchar(100) NOT NULL,
  entity_type varchar(100) NOT NULL,
  entity_id uuid,
  metadata jsonb NOT NULL DEFAULT '{}',
  ip_address inet,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Triggers ----------------------------------------------------------------
CREATE FUNCTION touch_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at := now(); RETURN NEW; END $$;
DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['users','job_seeker_profiles','organizations','jobs','applications','conversations'] LOOP
    EXECUTE format('CREATE TRIGGER touch BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION touch_updated_at()', t);
  END LOOP;
END $$;

-- Application status history records the Supabase Auth actor.
CREATE FUNCTION public.log_application_status() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE prev public.application_status;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.status = OLD.status THEN RETURN NEW; END IF;
    prev := OLD.status;
  END IF;
  INSERT INTO public.application_status_history (application_id, previous_status, new_status, changed_by)
  VALUES (NEW.id, prev, NEW.status, auth.uid());
  RETURN NEW;
END $$;
CREATE TRIGGER status_history AFTER INSERT OR UPDATE OF status ON applications
  FOR EACH ROW EXECUTE FUNCTION log_application_status();

-- Indexes -----------------------------------------------------------------
CREATE INDEX jobs_search ON jobs USING gin (search_vector);
CREATE INDEX jobs_title_trgm ON jobs USING gin (title gin_trgm_ops);
CREATE INDEX jobs_filters ON jobs (specialty_id, location_city_id, employment_type) WHERE status = 'published';
CREATE INDEX jobs_recent ON jobs (published_at DESC) WHERE status = 'published';
CREATE INDEX jobs_org ON jobs (organization_id, status);
CREATE INDEX profiles_city ON job_seeker_profiles (city_id) WHERE profile_visibility <> 'private';
CREATE INDEX specialties_profiles ON professional_specialties (specialty_id);
CREATE INDEX applications_candidate ON applications (candidate_profile_id);
CREATE INDEX applications_job ON applications (job_id, status);
CREATE INDEX history_application ON application_status_history (application_id, created_at);
CREATE INDEX messages_conversation ON messages (conversation_id, created_at);
CREATE INDEX participants_user ON conversation_participants (user_id);
CREATE INDEX notifications_unread ON notifications (user_id, created_at DESC) WHERE NOT is_read;
CREATE INDEX members_user ON organization_members (user_id);
CREATE INDEX documents_profile ON professional_documents (profile_id);
CREATE INDEX education_profile ON education (profile_id);
CREATE INDEX experience_profile ON work_experiences (profile_id);
CREATE INDEX audit_entity ON audit_logs (entity_type, entity_id);

-- Seed data ----------------------------------------------------------------
INSERT INTO roles (name) VALUES ('job_seeker'),('employer'),('admin'),('moderator');
INSERT INTO organization_types (name) VALUES ('Hospital'),('Clinic'),('Pharmacy'),('Physiotherapy Center'),
  ('Pharmaceutical Company'),('Laboratory'),('Rehabilitation Center'),('Medical Center');
INSERT INTO specialties (name_en, name_ar) VALUES
  ('Medicine','الطب البشري'),('Dentistry','طب الأسنان'),('Pharmacy','الصيدلة'),('Physiotherapy','العلاج الطبيعي'),
  ('Nursing','التمريض'),('Medical Laboratory Sciences','علوم المختبرات الطبية'),
  ('Radiology and Medical Imaging','الأشعة والتصوير الطبي'),('Nutrition and Dietetics','التغذية العلاجية'),
  ('Medical Technology','التكنولوجيا الطبية'),('Occupational Therapy','العلاج الوظيفي'),
  ('Healthcare Administration','إدارة الرعاية الصحية'),('Veterinary Medicine','الطب البيطري'),('Other','أخرى');
INSERT INTO cities (name_en, name_ar) VALUES ('Cairo','القاهرة'),('Giza','الجيزة'),('Alexandria','الإسكندرية'),
  ('Aswan','أسوان'),('Luxor','الأقصر'),('Asyut','أسيوط'),('Mansoura','المنصورة'),('Tanta','طنطا');
