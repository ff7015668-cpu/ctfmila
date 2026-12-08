/*
# إنشاء النواة الآمنة لمنصة تحدي المسار

1. الجداول
- `participants`: بيانات المشاركين والتسجيلات وحالة المراجعة والوثائق.
- `admin_profiles`: أدوار مديري المنصة المرتبطة بـ Supabase Auth.
- `admin_activity_logs`: سجل العمليات الإدارية.
- `site_settings`: فترة التسجيل وموعد المسابقة وحالة العداد.
- `competition_faq`: الأسئلة الشائعة القابلة للإدارة.
- `competition_program`: البرنامج القابل للإدارة.
- `site_content`: النصوص الرسمية القابلة للإدارة.

2. الوظائف
- تسجيل عام يتحقق من فترة التسجيل والعمر والموافقات والتكرار ويولّد رقم التسجيل.
- إرفاق ترخيص الولي بعد مطابقة بيانات التسجيل.
- تهيئة المدير الرسمي بعد تسجيل الدخول عبر Auth.
- فحص صلاحية المدير داخل RLS.

3. الأمن
- RLS مفعل على كل الجداول.
- لا يوجد إدخال مباشر عام للمشاركين؛ الإدخال يتم عبر وظيفة تتحقق من الخادم.
- بيانات المشاركين ووثائقهم متاحة للمديرين فقط.
- Bucket وثائق الولي خاص، والرفع العام محصور بمسارات pending والقراءة للمديرين.
- كلمة المرور لا تُخزّن في قاعدة البيانات أو الواجهة.
*/

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE SEQUENCE IF NOT EXISTS public.registration_number_seq START WITH 1;

CREATE TABLE IF NOT EXISTS public.site_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), registration_open_at timestamptz NOT NULL,
  registration_close_at timestamptz NOT NULL, registration_enabled boolean NOT NULL DEFAULT true,
  competition_start_at timestamptz NOT NULL, competition_end_at timestamptz NOT NULL,
  countdown_enabled boolean NOT NULL DEFAULT true, updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT site_settings_dates_valid CHECK (registration_close_at > registration_open_at AND competition_end_at > competition_start_at)
);

CREATE TABLE IF NOT EXISTS public.participants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), registration_number text NOT NULL UNIQUE,
  first_name text NOT NULL CHECK (char_length(trim(first_name)) BETWEEN 2 AND 80), last_name text NOT NULL CHECK (char_length(trim(last_name)) BETWEEN 2 AND 80),
  birth_date date NOT NULL, age integer NOT NULL CHECK (age BETWEEN 15 AND 120), gender text NOT NULL CHECK (gender IN ('ذكر', 'أنثى')),
  wilaya text NOT NULL, municipality text NOT NULL, phone text NOT NULL CHECK (phone ~ '^0[567][0-9]{8}$'),
  email text NOT NULL CHECK (email ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'), education_level text NOT NULL,
  institution text NOT NULL, specialty text NOT NULL, professional_status text NOT NULL, cybersecurity_experience boolean NOT NULL DEFAULT false,
  skill_level text NOT NULL CHECK (skill_level IN ('مبتدئ', 'متوسط', 'متقدم')), previous_competitions boolean NOT NULL DEFAULT false,
  interests text[] NOT NULL DEFAULT '{}', technical_skills text NOT NULL, personal_bio text NOT NULL, identity_document_type text NOT NULL,
  guardian_name text, guardian_phone text, guardian_authorization_url text, photography_consent boolean NOT NULL DEFAULT false,
  privacy_consent boolean NOT NULL DEFAULT false, registration_status text NOT NULL DEFAULT 'قيد المراجعة' CHECK (registration_status IN ('قيد المراجعة', 'مقبول', 'مرفوض')),
  admin_notes text, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT participants_guardian_fields_valid CHECK ((age < 18 AND guardian_name IS NOT NULL AND guardian_phone IS NOT NULL) OR age >= 18),
  CONSTRAINT participants_privacy_required CHECK (privacy_consent = true)
);

CREATE TABLE IF NOT EXISTS public.admin_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name text NOT NULL DEFAULT 'مدير المنصة', email text NOT NULL, role text NOT NULL DEFAULT 'admin' CHECK (role IN ('admin', 'super_admin')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.admin_activity_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), admin_id uuid NOT NULL REFERENCES public.admin_profiles(id) ON DELETE CASCADE,
  action text NOT NULL, target_type text, target_id uuid, details jsonb NOT NULL DEFAULT '{}', created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.competition_faq (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), question text NOT NULL, answer text NOT NULL, display_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true, updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.competition_program (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), event_date date NOT NULL, event_time text NOT NULL, title text NOT NULL,
  description text NOT NULL DEFAULT '', display_order integer NOT NULL DEFAULT 0, is_active boolean NOT NULL DEFAULT true, updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.site_content (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), content_key text NOT NULL UNIQUE, content_value jsonb NOT NULL DEFAULT '{}', updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS participants_email_lower_key ON public.participants (lower(email));
CREATE UNIQUE INDEX IF NOT EXISTS participants_phone_key ON public.participants (phone);
CREATE INDEX IF NOT EXISTS participants_status_idx ON public.participants (registration_status);
CREATE INDEX IF NOT EXISTS participants_created_at_idx ON public.participants (created_at DESC);
CREATE INDEX IF NOT EXISTS participants_wilaya_idx ON public.participants (wilaya);
CREATE INDEX IF NOT EXISTS admin_activity_logs_created_at_idx ON public.admin_activity_logs (created_at DESC);

CREATE OR REPLACE FUNCTION public.set_updated_at() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$$;
DROP TRIGGER IF EXISTS participants_updated_at ON public.participants;
CREATE TRIGGER participants_updated_at BEFORE UPDATE ON public.participants FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
DROP TRIGGER IF EXISTS site_settings_updated_at ON public.site_settings;
CREATE TRIGGER site_settings_updated_at BEFORE UPDATE ON public.site_settings FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.is_admin() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.admin_profiles WHERE user_id = auth.uid() AND role IN ('admin', 'super_admin'));
$$;

CREATE OR REPLACE FUNCTION public.bootstrap_admin_profile(p_full_name text DEFAULT 'مدير المنصة') RETURNS public.admin_profiles
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_user_id uuid := auth.uid(); v_email text := lower(coalesce(auth.jwt() ->> 'email', '')); v_profile public.admin_profiles;
BEGIN
  IF v_user_id IS NULL OR v_email <> 'ahraouziad6@gmail.com' THEN RAISE EXCEPTION 'غير مصرح'; END IF;
  INSERT INTO public.admin_profiles (user_id, full_name, email) VALUES (v_user_id, nullif(trim(p_full_name), ''), v_email)
  ON CONFLICT (user_id) DO UPDATE SET full_name = EXCLUDED.full_name, email = EXCLUDED.email RETURNING * INTO v_profile;
  RETURN v_profile;
END;
$$;

CREATE OR REPLACE FUNCTION public.public_submit_registration(p_payload jsonb) RETURNS public.participants
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_settings public.site_settings; v_birth_date date; v_age integer; v_registration_number text; v_participant public.participants;
  v_first_name text := trim(coalesce(p_payload->>'first_name', '')); v_last_name text := trim(coalesce(p_payload->>'last_name', ''));
  v_phone text := trim(coalesce(p_payload->>'phone', '')); v_email text := lower(trim(coalesce(p_payload->>'email', '')));
  v_guardian_name text := nullif(trim(coalesce(p_payload->>'guardian_name', '')), ''); v_guardian_phone text := nullif(trim(coalesce(p_payload->>'guardian_phone', '')), '');
BEGIN
  SELECT * INTO v_settings FROM public.site_settings ORDER BY updated_at DESC LIMIT 1;
  IF v_settings.registration_enabled IS NOT TRUE OR now() < v_settings.registration_open_at OR now() > v_settings.registration_close_at THEN RAISE EXCEPTION 'التسجيلات مغلقة حالياً'; END IF;
  IF v_first_name = '' OR v_last_name = '' OR v_phone !~ '^0[567][0-9]{8}$' OR v_email !~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' THEN RAISE EXCEPTION 'تحقق من المعلومات الشخصية'; END IF;
  v_birth_date := (p_payload->>'birth_date')::date; v_age := extract(year FROM age(current_date, v_birth_date))::integer;
  IF v_age < 15 OR v_age > 120 THEN RAISE EXCEPTION 'يشترط أن يكون العمر 15 سنة فأكثر'; END IF;
  IF v_age < 18 AND (v_guardian_name IS NULL OR v_guardian_phone !~ '^0[567][0-9]{8}$') THEN RAISE EXCEPTION 'بيانات الولي مطلوبة للقاصرين'; END IF;
  IF coalesce((p_payload->>'privacy_consent')::boolean, false) IS NOT TRUE THEN RAISE EXCEPTION 'الموافقة على الخصوصية مطلوبة'; END IF;
  IF EXISTS (SELECT 1 FROM public.participants WHERE lower(email) = v_email OR phone = v_phone) THEN RAISE EXCEPTION 'يوجد تسجيل سابق بهذه المعلومات'; END IF;
  v_registration_number := 'TM-2026-' || lpad(nextval('public.registration_number_seq')::text, 4, '0');
  INSERT INTO public.participants (registration_number, first_name, last_name, birth_date, age, gender, wilaya, municipality, phone, email, education_level, institution, specialty, professional_status, cybersecurity_experience, skill_level, previous_competitions, interests, technical_skills, personal_bio, identity_document_type, guardian_name, guardian_phone, photography_consent, privacy_consent)
  VALUES (v_registration_number, v_first_name, v_last_name, v_birth_date, v_age, trim(coalesce(p_payload->>'gender', '')), trim(coalesce(p_payload->>'wilaya', '')), trim(coalesce(p_payload->>'municipality', '')), v_phone, v_email, trim(coalesce(p_payload->>'education_level', '')), trim(coalesce(p_payload->>'institution', '')), trim(coalesce(p_payload->>'specialty', '')), trim(coalesce(p_payload->>'professional_status', '')), coalesce((p_payload->>'cybersecurity_experience')::boolean, false), trim(coalesce(p_payload->>'skill_level', 'مبتدئ')), coalesce((p_payload->>'previous_competitions')::boolean, false), ARRAY(SELECT jsonb_array_elements_text(coalesce(p_payload->'interests', '[]'::jsonb))), trim(coalesce(p_payload->>'technical_skills', '')), trim(coalesce(p_payload->>'personal_bio', '')), trim(coalesce(p_payload->>'identity_document_type', '')), v_guardian_name, v_guardian_phone, coalesce((p_payload->>'photography_consent')::boolean, false), true)
  RETURNING * INTO v_participant;
  RETURN v_participant;
EXCEPTION WHEN unique_violation THEN RAISE EXCEPTION 'يوجد تسجيل سابق بهذه المعلومات';
END;
$$;

CREATE OR REPLACE FUNCTION public.attach_guardian_document(p_registration_number text, p_email text, p_phone text, p_path text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF p_path !~ ('^pending/' || regexp_replace(p_registration_number, '[^A-Za-z0-9-]', '', 'g') || '/[^/]+\.(pdf|jpg|jpeg|png)$') THEN RAISE EXCEPTION 'مسار الوثيقة غير صالح'; END IF;
  UPDATE public.participants SET guardian_authorization_url = p_path, updated_at = now()
  WHERE registration_number = p_registration_number AND lower(email) = lower(trim(p_email)) AND phone = trim(p_phone) AND age < 18 AND guardian_authorization_url IS NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'تعذر إرفاق الوثيقة'; END IF; RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC, anon; GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;
REVOKE ALL ON FUNCTION public.bootstrap_admin_profile(text) FROM PUBLIC, anon; GRANT EXECUTE ON FUNCTION public.bootstrap_admin_profile(text) TO authenticated;
REVOKE ALL ON FUNCTION public.public_submit_registration(jsonb) FROM PUBLIC; GRANT EXECUTE ON FUNCTION public.public_submit_registration(jsonb) TO anon, authenticated;
REVOKE ALL ON FUNCTION public.attach_guardian_document(text, text, text, text) FROM PUBLIC; GRANT EXECUTE ON FUNCTION public.attach_guardian_document(text, text, text, text) TO anon, authenticated;

ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY; ALTER TABLE public.participants ENABLE ROW LEVEL SECURITY; ALTER TABLE public.admin_profiles ENABLE ROW LEVEL SECURITY; ALTER TABLE public.admin_activity_logs ENABLE ROW LEVEL SECURITY; ALTER TABLE public.competition_faq ENABLE ROW LEVEL SECURITY; ALTER TABLE public.competition_program ENABLE ROW LEVEL SECURITY; ALTER TABLE public.site_content ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON public.site_settings TO anon, authenticated; GRANT SELECT ON public.competition_faq, public.competition_program, public.site_content TO anon, authenticated;
GRANT SELECT, UPDATE ON public.participants TO authenticated; GRANT SELECT ON public.admin_profiles, public.admin_activity_logs TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.competition_faq, public.competition_program, public.site_content, public.site_settings TO authenticated; GRANT INSERT ON public.admin_activity_logs TO authenticated;

DROP POLICY IF EXISTS "public can read site settings" ON public.site_settings; CREATE POLICY "public can read site settings" ON public.site_settings FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "admins can update site settings" ON public.site_settings; CREATE POLICY "admins can update site settings" ON public.site_settings FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS "admins can read participants" ON public.participants; CREATE POLICY "admins can read participants" ON public.participants FOR SELECT TO authenticated USING (public.is_admin());
DROP POLICY IF EXISTS "admins can update participants" ON public.participants; CREATE POLICY "admins can update participants" ON public.participants FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS "public can read faq" ON public.competition_faq; CREATE POLICY "public can read faq" ON public.competition_faq FOR SELECT TO anon, authenticated USING (is_active = true OR public.is_admin());
DROP POLICY IF EXISTS "admins can insert faq" ON public.competition_faq; CREATE POLICY "admins can insert faq" ON public.competition_faq FOR INSERT TO authenticated WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS "admins can update faq" ON public.competition_faq; CREATE POLICY "admins can update faq" ON public.competition_faq FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS "admins can delete faq" ON public.competition_faq; CREATE POLICY "admins can delete faq" ON public.competition_faq FOR DELETE TO authenticated USING (public.is_admin());
DROP POLICY IF EXISTS "public can read program" ON public.competition_program; CREATE POLICY "public can read program" ON public.competition_program FOR SELECT TO anon, authenticated USING (is_active = true OR public.is_admin());
DROP POLICY IF EXISTS "admins can insert program" ON public.competition_program; CREATE POLICY "admins can insert program" ON public.competition_program FOR INSERT TO authenticated WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS "admins can update program" ON public.competition_program; CREATE POLICY "admins can update program" ON public.competition_program FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS "admins can delete program" ON public.competition_program; CREATE POLICY "admins can delete program" ON public.competition_program FOR DELETE TO authenticated USING (public.is_admin());
DROP POLICY IF EXISTS "public can read site content" ON public.site_content; CREATE POLICY "public can read site content" ON public.site_content FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "admins can insert site content" ON public.site_content; CREATE POLICY "admins can insert site content" ON public.site_content FOR INSERT TO authenticated WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS "admins can update site content" ON public.site_content; CREATE POLICY "admins can update site content" ON public.site_content FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS "admins can delete site content" ON public.site_content; CREATE POLICY "admins can delete site content" ON public.site_content FOR DELETE TO authenticated USING (public.is_admin());
DROP POLICY IF EXISTS "admins can read profiles" ON public.admin_profiles; CREATE POLICY "admins can read profiles" ON public.admin_profiles FOR SELECT TO authenticated USING (public.is_admin() OR user_id = auth.uid());
DROP POLICY IF EXISTS "admins can read logs" ON public.admin_activity_logs; CREATE POLICY "admins can read logs" ON public.admin_activity_logs FOR SELECT TO authenticated USING (public.is_admin());
DROP POLICY IF EXISTS "admins can insert logs" ON public.admin_activity_logs; CREATE POLICY "admins can insert logs" ON public.admin_activity_logs FOR INSERT TO authenticated WITH CHECK (public.is_admin() AND admin_id IN (SELECT id FROM public.admin_profiles WHERE user_id = auth.uid()));

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types) VALUES ('guardian-documents', 'guardian-documents', false, 5242880, ARRAY['application/pdf', 'image/jpeg', 'image/png']) ON CONFLICT (id) DO UPDATE SET public = false, file_size_limit = 5242880, allowed_mime_types = ARRAY['application/pdf', 'image/jpeg', 'image/png'];
DROP POLICY IF EXISTS "public can upload pending guardian documents" ON storage.objects; CREATE POLICY "public can upload pending guardian documents" ON storage.objects FOR INSERT TO anon, authenticated WITH CHECK (bucket_id = 'guardian-documents' AND (storage.foldername(name))[1] = 'pending');
DROP POLICY IF EXISTS "admins can read guardian documents" ON storage.objects; CREATE POLICY "admins can read guardian documents" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'guardian-documents' AND public.is_admin());
DROP POLICY IF EXISTS "admins can delete guardian documents" ON storage.objects; CREATE POLICY "admins can delete guardian documents" ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'guardian-documents' AND public.is_admin());
