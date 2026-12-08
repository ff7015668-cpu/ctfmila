/*
# إضافة التسجيل الجماعي والوثائق والشهادات والبادجات

1. التوافق مع البيانات الحالية
- لا يتم حذف أو إعادة إنشاء جدول `participants` ولا أي سجل موجود.
- تصبح الحقول الدراسية والتقنية القديمة اختيارية حتى يعمل نموذج التسجيل المبسط.
- تبقى قيم التسجيلات السابقة كما هي، ويُضاف لها نوع المشاركة الفردية افتراضياً.

2. الجداول الجديدة
- `teams`: اسم الفريق، رقم تسجيل الفريق، القائد، الوصف، وحالة التسجيل.
- `participant_documents`: سجل مستقل لكل وثيقة ولي مرتبطة بمشارك محدد.
- `certificate_records`: رقم الشهادة وحالتها ومسار الملف وتاريخ التوليد لكل مشارك.
- `badge_records`: رقم البادج وحالته ومسار الملف وتاريخ التوليد لكل مشارك.
- `design_templates`: قوالب الشهادة والبادج وإعدادات مواضع النصوص.

3. تعديلات المشاركين والإعدادات
- إضافة `registration_type` بقيم INDIVIDUAL أو TEAM.
- إضافة `team_id` و`is_team_leader` وربطهما بالفرق.
- إضافة إعدادات الحد الأدنى والأقصى لأعضاء الفريق.
- إضافة التسلسل الخاص بأرقام الفرق والشهادات والبادجات.

4. الوظائف الآمنة
- `public_submit_individual_registration`: تسجيل فردي مبسط يتحقق من الخادم.
- `public_submit_team_registration`: إنشاء فريق وقائده وأعضائه في عملية ذرية واحدة، مع منع التكرار.
- `attach_participant_document`: إرفاق وثيقة عضو محدد بعد مطابقة بياناته.
- `record_generated_artifact`: تسجيل الشهادة أو البادج بعد تحقق المدير من قبول المشارك.

5. الأمن والتخزين
- RLS مفعلة على كل جدول جديد.
- بيانات الفرق والشهادات والبادجات والقوالب متاحة للمديرين فقط.
- Buckets خاصة للوثائق والشهادات والبادجات والقوالب.
- Signed URLs مطلوبة لقراءة الملفات الخاصة.
- كل توليد أو إعادة توليد يُسجل في سجل العمليات.

6. ملاحظات
- التسجيل العام لا يحصل على صلاحية INSERT مباشرة؛ يمر عبر وظائف تحقق خادمية.
- لا تُصدر الشهادة أو البادج إلا لمشارك حالته مقبول.
- القالبان المرفقان يُسجلان كقوالب رسمية قابلة لإدارة مواضع النصوص لاحقاً.
*/

ALTER TABLE public.participants ALTER COLUMN email DROP NOT NULL;
ALTER TABLE public.participants ALTER COLUMN education_level DROP NOT NULL;
ALTER TABLE public.participants ALTER COLUMN institution DROP NOT NULL;
ALTER TABLE public.participants ALTER COLUMN specialty DROP NOT NULL;
ALTER TABLE public.participants ALTER COLUMN professional_status DROP NOT NULL;
ALTER TABLE public.participants ALTER COLUMN technical_skills DROP NOT NULL;
ALTER TABLE public.participants ALTER COLUMN personal_bio DROP NOT NULL;
ALTER TABLE public.participants ALTER COLUMN identity_document_type DROP NOT NULL;

ALTER TABLE public.participants ADD COLUMN IF NOT EXISTS registration_type text NOT NULL DEFAULT 'INDIVIDUAL';
ALTER TABLE public.participants ADD COLUMN IF NOT EXISTS team_id uuid;
ALTER TABLE public.participants ADD COLUMN IF NOT EXISTS is_team_leader boolean NOT NULL DEFAULT false;
ALTER TABLE public.site_settings ADD COLUMN IF NOT EXISTS team_min_members integer NOT NULL DEFAULT 2;
ALTER TABLE public.site_settings ADD COLUMN IF NOT EXISTS team_max_members integer NOT NULL DEFAULT 6;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'participants_registration_type_check') THEN
    ALTER TABLE public.participants ADD CONSTRAINT participants_registration_type_check CHECK (registration_type IN ('INDIVIDUAL', 'TEAM'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'site_settings_team_size_check') THEN
    ALTER TABLE public.site_settings ADD CONSTRAINT site_settings_team_size_check CHECK (team_min_members >= 2 AND team_max_members >= team_min_members AND team_max_members <= 20);
  END IF;
END;
$$;

CREATE SEQUENCE IF NOT EXISTS public.team_registration_number_seq START WITH 1;
CREATE SEQUENCE IF NOT EXISTS public.certificate_number_seq START WITH 1;
CREATE SEQUENCE IF NOT EXISTS public.badge_number_seq START WITH 1;

CREATE TABLE IF NOT EXISTS public.teams (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  team_registration_number text NOT NULL UNIQUE,
  team_name text NOT NULL CHECK (char_length(trim(team_name)) BETWEEN 2 AND 100),
  team_description text,
  leader_id uuid,
  registration_status text NOT NULL DEFAULT 'قيد المراجعة' CHECK (registration_status IN ('قيد المراجعة', 'مقبول', 'مرفوض')),
  admin_notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.participants ADD CONSTRAINT participants_team_id_fkey FOREIGN KEY (team_id) REFERENCES public.teams(id) ON DELETE SET NULL;
ALTER TABLE public.teams ADD CONSTRAINT teams_leader_id_fkey FOREIGN KEY (leader_id) REFERENCES public.participants(id) ON DELETE SET NULL;

CREATE TABLE IF NOT EXISTS public.participant_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  participant_id uuid NOT NULL REFERENCES public.participants(id) ON DELETE CASCADE,
  document_type text NOT NULL DEFAULT 'guardian_authorization',
  storage_path text NOT NULL,
  status text NOT NULL DEFAULT 'RECEIVED' CHECK (status IN ('RECEIVED', 'VERIFIED', 'REJECTED')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (participant_id, document_type)
);

CREATE TABLE IF NOT EXISTS public.certificate_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  participant_id uuid NOT NULL UNIQUE REFERENCES public.participants(id) ON DELETE CASCADE,
  certificate_number text NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'NOT_GENERATED' CHECK (status IN ('NOT_GENERATED', 'GENERATED')),
  storage_path text,
  template_version text,
  generated_at timestamptz,
  generated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.badge_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  participant_id uuid NOT NULL UNIQUE REFERENCES public.participants(id) ON DELETE CASCADE,
  badge_number text NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'NOT_GENERATED' CHECK (status IN ('NOT_GENERATED', 'GENERATED')),
  storage_path text,
  template_version text,
  generated_at timestamptz,
  generated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.design_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  template_type text NOT NULL UNIQUE CHECK (template_type IN ('CERTIFICATE', 'BADGE')),
  template_name text NOT NULL,
  storage_path text NOT NULL,
  placement_config jsonb NOT NULL DEFAULT '{}',
  is_active boolean NOT NULL DEFAULT true,
  version text NOT NULL DEFAULT '2026.1',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS participants_team_id_idx ON public.participants (team_id);
CREATE INDEX IF NOT EXISTS participants_registration_type_idx ON public.participants (registration_type);
CREATE INDEX IF NOT EXISTS teams_status_idx ON public.teams (registration_status);
CREATE INDEX IF NOT EXISTS teams_created_at_idx ON public.teams (created_at DESC);
CREATE INDEX IF NOT EXISTS participant_documents_participant_idx ON public.participant_documents (participant_id);
CREATE INDEX IF NOT EXISTS certificate_records_status_idx ON public.certificate_records (status);
CREATE INDEX IF NOT EXISTS badge_records_status_idx ON public.badge_records (status);

DROP TRIGGER IF EXISTS teams_updated_at ON public.teams;
CREATE TRIGGER teams_updated_at BEFORE UPDATE ON public.teams FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
DROP TRIGGER IF EXISTS participant_documents_updated_at ON public.participant_documents;
CREATE TRIGGER participant_documents_updated_at BEFORE UPDATE ON public.participant_documents FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
DROP TRIGGER IF EXISTS certificate_records_updated_at ON public.certificate_records;
CREATE TRIGGER certificate_records_updated_at BEFORE UPDATE ON public.certificate_records FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
DROP TRIGGER IF EXISTS badge_records_updated_at ON public.badge_records;
CREATE TRIGGER badge_records_updated_at BEFORE UPDATE ON public.badge_records FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
DROP TRIGGER IF EXISTS design_templates_updated_at ON public.design_templates;
CREATE TRIGGER design_templates_updated_at BEFORE UPDATE ON public.design_templates FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

INSERT INTO public.design_templates (template_type, template_name, storage_path, placement_config, version)
VALUES
('CERTIFICATE', 'شهادة مشاركة تحدي المسار 2026', '/شهادة_مشاركة_–_تحدي_المسار_2026.pdf', '{"name":{"x":50,"y":44,"size":34},"certificate_number":{"x":25,"y":86,"size":16},"date":{"x":10,"y":86,"size":16}}'::jsonb, '2026.1'),
('BADGE', 'بطاقة تعريف المشارك 2026', '/بطاقة_تعريف_المشارك.pdf', '{"name":{"x":50,"y":61,"size":26},"registration_number":{"x":50,"y":68,"size":16},"team_name":{"x":50,"y":75,"size":16},"role":{"x":50,"y":82,"size":16}}'::jsonb, '2026.1')
ON CONFLICT (template_type) DO NOTHING;

CREATE OR REPLACE FUNCTION public.public_submit_individual_registration(p_payload jsonb)
RETURNS public.participants LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_settings public.site_settings; v_birth_date date; v_age integer; v_registration_number text; v_participant public.participants;
  v_first_name text := trim(coalesce(p_payload->>'first_name', '')); v_last_name text := trim(coalesce(p_payload->>'last_name', ''));
  v_gender text := trim(coalesce(p_payload->>'gender', '')); v_wilaya text := trim(coalesce(p_payload->>'wilaya', '')); v_municipality text := trim(coalesce(p_payload->>'municipality', ''));
  v_phone text := trim(coalesce(p_payload->>'phone', '')); v_email text := lower(trim(coalesce(p_payload->>'email', '')));
  v_guardian_name text := nullif(trim(coalesce(p_payload->>'guardian_name', '')), ''); v_guardian_phone text := nullif(trim(coalesce(p_payload->>'guardian_phone', '')), '');
BEGIN
  SELECT * INTO v_settings FROM public.site_settings ORDER BY updated_at DESC LIMIT 1;
  IF v_settings.registration_enabled IS NOT TRUE OR now() < v_settings.registration_open_at OR now() > v_settings.registration_close_at THEN RAISE EXCEPTION 'التسجيلات مغلقة حالياً'; END IF;
  IF v_first_name = '' OR v_last_name = '' OR v_gender NOT IN ('ذكر', 'أنثى') OR v_wilaya = '' OR v_municipality = '' OR v_phone !~ '^0[567][0-9]{8}$' OR v_email !~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' THEN RAISE EXCEPTION 'تحقق من المعلومات الشخصية'; END IF;
  v_birth_date := (p_payload->>'birth_date')::date; v_age := extract(year FROM age(current_date, v_birth_date))::integer;
  IF v_age < 15 OR v_age > 120 THEN RAISE EXCEPTION 'يشترط أن يكون العمر 15 سنة فأكثر'; END IF;
  IF v_age < 18 AND (v_guardian_name IS NULL OR v_guardian_phone !~ '^0[567][0-9]{8}$') THEN RAISE EXCEPTION 'بيانات الولي مطلوبة للقاصرين'; END IF;
  IF coalesce((p_payload->>'terms_consent')::boolean, false) IS NOT TRUE THEN RAISE EXCEPTION 'الموافقة على شروط المشاركة مطلوبة'; END IF;
  IF EXISTS (SELECT 1 FROM public.participants WHERE lower(email) = v_email OR phone = v_phone) THEN RAISE EXCEPTION 'يوجد تسجيل سابق بهذه المعلومات'; END IF;
  v_registration_number := 'TM-2026-' || lpad(nextval('public.registration_number_seq')::text, 4, '0');
  INSERT INTO public.participants (registration_number, first_name, last_name, birth_date, age, gender, wilaya, municipality, phone, email, education_level, institution, specialty, professional_status, cybersecurity_experience, skill_level, previous_competitions, interests, technical_skills, personal_bio, identity_document_type, guardian_name, guardian_phone, photography_consent, privacy_consent, registration_type, is_team_leader)
  VALUES (v_registration_number, v_first_name, v_last_name, v_birth_date, v_age, v_gender, v_wilaya, v_municipality, v_phone, v_email, 'غير محدد', 'غير محدد', 'غير محدد', 'غير محدد', false, 'مبتدئ', false, '{}', 'غير محدد', 'تم التسجيل عبر النموذج المبسط', 'تقدم عند الحضور', v_guardian_name, v_guardian_phone, false, true, 'INDIVIDUAL', false)
  RETURNING * INTO v_participant;
  RETURN v_participant;
EXCEPTION WHEN unique_violation THEN RAISE EXCEPTION 'يوجد تسجيل سابق بهذه المعلومات';
END;
$$;

CREATE OR REPLACE FUNCTION public.public_submit_team_registration(p_payload jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_settings public.site_settings; v_team public.teams; v_team_id uuid; v_leader_id uuid; v_member_id uuid;
  v_leader jsonb := p_payload->'leader'; v_members jsonb := coalesce(p_payload->'members', '[]'::jsonb); v_member jsonb;
  v_count integer; v_age integer; v_birth_date date; v_registration_number text; v_email text; v_phone text; v_first_name text; v_last_name text; v_guardian_name text; v_guardian_phone text; v_gender text;
BEGIN
  SELECT * INTO v_settings FROM public.site_settings ORDER BY updated_at DESC LIMIT 1;
  IF v_settings.registration_enabled IS NOT TRUE OR now() < v_settings.registration_open_at OR now() > v_settings.registration_close_at THEN RAISE EXCEPTION 'التسجيلات مغلقة حالياً'; END IF;
  IF jsonb_typeof(v_leader) <> 'object' OR jsonb_typeof(v_members) <> 'array' THEN RAISE EXCEPTION 'بيانات الفريق غير مكتملة'; END IF;
  v_count := jsonb_array_length(v_members) + 1;
  IF v_count < v_settings.team_min_members OR v_count > v_settings.team_max_members THEN RAISE EXCEPTION 'عدد أعضاء الفريق خارج النطاق المسموح'; END IF;
  IF trim(coalesce(p_payload->>'team_name', '')) = '' THEN RAISE EXCEPTION 'اسم الفريق مطلوب'; END IF;
  IF trim(coalesce(v_leader->>'first_name', '')) = '' OR trim(coalesce(v_leader->>'last_name', '')) = '' OR trim(coalesce(v_leader->>'gender', '')) NOT IN ('ذكر', 'أنثى') OR trim(coalesce(v_leader->>'wilaya', '')) = '' OR trim(coalesce(v_leader->>'municipality', '')) = '' OR trim(coalesce(v_leader->>'phone', '')) !~ '^0[567][0-9]{8}$' THEN RAISE EXCEPTION 'بيانات قائد الفريق غير مكتملة'; END IF;
  v_email := lower(trim(coalesce(v_leader->>'email', '')));
  IF v_email !~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' THEN RAISE EXCEPTION 'بريد قائد الفريق غير صالح'; END IF;
  v_birth_date := (v_leader->>'birth_date')::date; v_age := extract(year FROM age(current_date, v_birth_date))::integer;
  IF v_age < 15 OR v_age > 120 THEN RAISE EXCEPTION 'عمر قائد الفريق غير صالح'; END IF;
  v_guardian_name := nullif(trim(coalesce(v_leader->>'guardian_name', '')), ''); v_guardian_phone := nullif(trim(coalesce(v_leader->>'guardian_phone', '')), '');
  IF v_age < 18 AND (v_guardian_name IS NULL OR v_guardian_phone !~ '^0[567][0-9]{8}$') THEN RAISE EXCEPTION 'بيانات ولي قائد الفريق مطلوبة'; END IF;
  IF coalesce((p_payload->>'terms_consent')::boolean, false) IS NOT TRUE THEN RAISE EXCEPTION 'الموافقة على شروط المشاركة مطلوبة'; END IF;
  IF EXISTS (SELECT 1 FROM public.participants WHERE phone = trim(v_leader->>'phone') OR lower(email) = v_email) THEN RAISE EXCEPTION 'قائد الفريق مسجل مسبقاً'; END IF;
  INSERT INTO public.teams (team_registration_number, team_name, team_description) VALUES ('TEAM-2026-' || lpad(nextval('public.team_registration_number_seq')::text, 4, '0'), trim(p_payload->>'team_name'), nullif(trim(coalesce(p_payload->>'team_description', '')), '')) RETURNING * INTO v_team;
  v_team_id := v_team.id;
  v_registration_number := 'TM-2026-' || lpad(nextval('public.registration_number_seq')::text, 4, '0');
  INSERT INTO public.participants (registration_number, first_name, last_name, birth_date, age, gender, wilaya, municipality, phone, email, education_level, institution, specialty, professional_status, cybersecurity_experience, skill_level, previous_competitions, interests, technical_skills, personal_bio, identity_document_type, guardian_name, guardian_phone, privacy_consent, registration_type, team_id, is_team_leader)
  VALUES (v_registration_number, trim(v_leader->>'first_name'), trim(v_leader->>'last_name'), v_birth_date, v_age, trim(v_leader->>'gender'), trim(v_leader->>'wilaya'), trim(v_leader->>'municipality'), trim(v_leader->>'phone'), v_email, 'غير محدد', 'غير محدد', 'غير محدد', 'غير محدد', false, 'مبتدئ', false, '{}', 'غير محدد', 'تم التسجيل عبر نموذج الفريق', 'تقدم عند الحضور', v_guardian_name, v_guardian_phone, true, 'TEAM', v_team_id, true) RETURNING id INTO v_leader_id;
  UPDATE public.teams SET leader_id = v_leader_id WHERE id = v_team_id;
  FOR v_member IN SELECT * FROM jsonb_array_elements(v_members) LOOP
    v_first_name := trim(coalesce(v_member->>'first_name', '')); v_last_name := trim(coalesce(v_member->>'last_name', '')); v_gender := trim(coalesce(v_member->>'gender', '')); v_phone := trim(coalesce(v_member->>'phone', '')); v_email := nullif(lower(trim(coalesce(v_member->>'email', ''))), '');
    IF v_first_name = '' OR v_last_name = '' OR v_gender NOT IN ('ذكر', 'أنثى') OR v_phone !~ '^0[567][0-9]{8}$' THEN RAISE EXCEPTION 'بيانات أحد أعضاء الفريق غير مكتملة'; END IF;
    IF v_email IS NOT NULL AND v_email !~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' THEN RAISE EXCEPTION 'بريد أحد أعضاء الفريق غير صالح'; END IF;
    v_birth_date := (v_member->>'birth_date')::date; v_age := extract(year FROM age(current_date, v_birth_date))::integer;
    IF v_age < 15 OR v_age > 120 THEN RAISE EXCEPTION 'عمر أحد أعضاء الفريق غير صالح'; END IF;
    v_guardian_name := nullif(trim(coalesce(v_member->>'guardian_name', '')), ''); v_guardian_phone := nullif(trim(coalesce(v_member->>'guardian_phone', '')), '');
    IF v_age < 18 AND (v_guardian_name IS NULL OR v_guardian_phone !~ '^0[567][0-9]{8}$') THEN RAISE EXCEPTION 'بيانات ولي أحد أعضاء الفريق مطلوبة'; END IF;
    IF EXISTS (SELECT 1 FROM public.participants WHERE phone = v_phone OR (v_email IS NOT NULL AND lower(email) = v_email)) THEN RAISE EXCEPTION 'أحد أعضاء الفريق مسجل مسبقاً'; END IF;
    v_registration_number := 'TM-2026-' || lpad(nextval('public.registration_number_seq')::text, 4, '0');
    INSERT INTO public.participants (registration_number, first_name, last_name, birth_date, age, gender, wilaya, municipality, phone, email, education_level, institution, specialty, professional_status, cybersecurity_experience, skill_level, previous_competitions, interests, technical_skills, personal_bio, identity_document_type, guardian_name, guardian_phone, privacy_consent, registration_type, team_id, is_team_leader)
    VALUES (v_registration_number, v_first_name, v_last_name, v_birth_date, v_age, v_gender, trim(coalesce(v_member->>'wilaya', v_leader->>'wilaya')), trim(coalesce(v_member->>'municipality', v_leader->>'municipality')), v_phone, v_email, 'غير محدد', 'غير محدد', 'غير محدد', 'غير محدد', false, 'مبتدئ', false, '{}', 'غير محدد', 'تم التسجيل عبر نموذج الفريق', 'تقدم عند الحضور', v_guardian_name, v_guardian_phone, true, 'TEAM', v_team_id, false) RETURNING id INTO v_member_id;
  END LOOP;
  SELECT * INTO v_team FROM public.teams WHERE id = v_team_id;
  RETURN jsonb_build_object('team', to_jsonb(v_team), 'participants', coalesce((SELECT jsonb_agg(to_jsonb(p) ORDER BY p.is_team_leader DESC, p.created_at) FROM public.participants p WHERE p.team_id = v_team_id), '[]'::jsonb));
EXCEPTION WHEN unique_violation THEN RAISE EXCEPTION 'يوجد شخص مسجل مسبقاً ضمن هذا الفريق أو مسابقة أخرى';
END;
$$;

CREATE OR REPLACE FUNCTION public.attach_participant_document(p_participant_id uuid, p_email text, p_phone text, p_path text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_participant public.participants;
BEGIN
  SELECT * INTO v_participant FROM public.participants WHERE id = p_participant_id;
  IF v_participant.id IS NULL OR v_participant.age >= 18 OR lower(coalesce(v_participant.email, '')) <> lower(trim(coalesce(p_email, ''))) OR v_participant.phone <> trim(p_phone) THEN RAISE EXCEPTION 'تعذر إرفاق الوثيقة'; END IF;
  IF p_path !~ ('^pending/' || regexp_replace(v_participant.registration_number, '[^A-Za-z0-9-]', '', 'g') || '/[^/]+\.(pdf|jpg|jpeg|png)$') THEN RAISE EXCEPTION 'مسار الوثيقة غير صالح'; END IF;
  INSERT INTO public.participant_documents (participant_id, document_type, storage_path, status) VALUES (p_participant_id, 'guardian_authorization', p_path, 'RECEIVED') ON CONFLICT (participant_id, document_type) DO UPDATE SET storage_path = EXCLUDED.storage_path, status = 'RECEIVED', updated_at = now();
  UPDATE public.participants SET guardian_authorization_url = p_path WHERE id = p_participant_id;
  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION public.record_generated_artifact(p_artifact_type text, p_participant_id uuid, p_storage_path text, p_template_version text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_participant public.participants; v_admin_id uuid; v_number text; v_result jsonb;
BEGIN
  IF NOT public.is_admin() THEN RAISE EXCEPTION 'غير مصرح'; END IF;
  SELECT * INTO v_participant FROM public.participants WHERE id = p_participant_id;
  IF v_participant.id IS NULL OR v_participant.registration_status <> 'مقبول' THEN RAISE EXCEPTION 'لا يمكن إصدار ملف لمشارك غير مقبول'; END IF;
  IF p_artifact_type NOT IN ('CERTIFICATE', 'BADGE') THEN RAISE EXCEPTION 'نوع ملف غير صالح'; END IF;
  IF (p_artifact_type = 'CERTIFICATE' AND p_storage_path !~ ('^certificates/' || p_participant_id::text || '/')) OR (p_artifact_type = 'BADGE' AND p_storage_path !~ ('^badges/' || p_participant_id::text || '/')) THEN RAISE EXCEPTION 'مسار الملف غير صالح'; END IF;
  SELECT id INTO v_admin_id FROM public.admin_profiles WHERE user_id = auth.uid();
  IF p_artifact_type = 'CERTIFICATE' THEN
    SELECT certificate_number INTO v_number FROM public.certificate_records WHERE participant_id = p_participant_id;
    IF v_number IS NULL THEN v_number := 'CERT-2026-' || lpad(nextval('public.certificate_number_seq')::text, 5, '0'); END IF;
    INSERT INTO public.certificate_records (participant_id, certificate_number, status, storage_path, template_version, generated_at, generated_by) VALUES (p_participant_id, v_number, 'GENERATED', p_storage_path, p_template_version, now(), auth.uid()) ON CONFLICT (participant_id) DO UPDATE SET status = 'GENERATED', storage_path = EXCLUDED.storage_path, template_version = EXCLUDED.template_version, generated_at = now(), generated_by = auth.uid();
    v_result := jsonb_build_object('type', p_artifact_type, 'number', v_number, 'storage_path', p_storage_path);
  ELSE
    SELECT badge_number INTO v_number FROM public.badge_records WHERE participant_id = p_participant_id;
    IF v_number IS NULL THEN v_number := 'BADGE-2026-' || lpad(nextval('public.badge_number_seq')::text, 5, '0'); END IF;
    INSERT INTO public.badge_records (participant_id, badge_number, status, storage_path, template_version, generated_at, generated_by) VALUES (p_participant_id, v_number, 'GENERATED', p_storage_path, p_template_version, now(), auth.uid()) ON CONFLICT (participant_id) DO UPDATE SET status = 'GENERATED', storage_path = EXCLUDED.storage_path, template_version = EXCLUDED.template_version, generated_at = now(), generated_by = auth.uid();
    v_result := jsonb_build_object('type', p_artifact_type, 'number', v_number, 'storage_path', p_storage_path);
  END IF;
  IF v_admin_id IS NOT NULL THEN INSERT INTO public.admin_activity_logs (admin_id, action, target_type, target_id, details) VALUES (v_admin_id, 'GENERATE_' || p_artifact_type, 'participant', p_participant_id, v_result); END IF;
  RETURN v_result;
END;
$$;

REVOKE ALL ON FUNCTION public.public_submit_individual_registration(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.public_submit_individual_registration(jsonb) TO anon, authenticated;
REVOKE ALL ON FUNCTION public.public_submit_team_registration(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.public_submit_team_registration(jsonb) TO anon, authenticated;
REVOKE ALL ON FUNCTION public.attach_participant_document(uuid, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.attach_participant_document(uuid, text, text, text) TO anon, authenticated;
REVOKE ALL ON FUNCTION public.record_generated_artifact(text, uuid, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.record_generated_artifact(text, uuid, text, text) TO authenticated;

ALTER TABLE public.teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.participant_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.certificate_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.badge_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.design_templates ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.teams FROM anon, authenticated;
REVOKE ALL ON public.participant_documents FROM anon, authenticated;
REVOKE ALL ON public.certificate_records FROM anon, authenticated;
REVOKE ALL ON public.badge_records FROM anon, authenticated;
REVOKE ALL ON public.design_templates FROM anon, authenticated;
GRANT SELECT, UPDATE, DELETE ON public.teams TO authenticated;
GRANT SELECT ON public.participant_documents, public.certificate_records, public.badge_records, public.design_templates TO authenticated;
GRANT INSERT, UPDATE ON public.design_templates TO authenticated;

DROP POLICY IF EXISTS "admins can read teams" ON public.teams;
CREATE POLICY "admins can read teams" ON public.teams FOR SELECT TO authenticated USING (public.is_admin());
DROP POLICY IF EXISTS "admins can update teams" ON public.teams;
CREATE POLICY "admins can update teams" ON public.teams FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS "admins can delete teams" ON public.teams;
CREATE POLICY "admins can delete teams" ON public.teams FOR DELETE TO authenticated USING (public.is_admin());
DROP POLICY IF EXISTS "admins can read documents" ON public.participant_documents;
CREATE POLICY "admins can read documents" ON public.participant_documents FOR SELECT TO authenticated USING (public.is_admin());
DROP POLICY IF EXISTS "admins can read certificates" ON public.certificate_records;
CREATE POLICY "admins can read certificates" ON public.certificate_records FOR SELECT TO authenticated USING (public.is_admin());
DROP POLICY IF EXISTS "admins can read badges" ON public.badge_records;
CREATE POLICY "admins can read badges" ON public.badge_records FOR SELECT TO authenticated USING (public.is_admin());
DROP POLICY IF EXISTS "admins can read templates" ON public.design_templates;
CREATE POLICY "admins can read templates" ON public.design_templates FOR SELECT TO authenticated USING (public.is_admin());
DROP POLICY IF EXISTS "admins can insert templates" ON public.design_templates;
CREATE POLICY "admins can insert templates" ON public.design_templates FOR INSERT TO authenticated WITH CHECK (public.is_admin());
DROP POLICY IF EXISTS "admins can update templates" ON public.design_templates;
CREATE POLICY "admins can update templates" ON public.design_templates FOR UPDATE TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types) VALUES
('participant-certificates', 'participant-certificates', false, 10485760, ARRAY['application/pdf', 'image/png']),
('participant-badges', 'participant-badges', false, 10485760, ARRAY['application/pdf', 'image/png']),
('design-templates', 'design-templates', false, 20971520, ARRAY['application/pdf', 'image/png', 'image/jpeg'])
ON CONFLICT (id) DO UPDATE SET public = false;

DROP POLICY IF EXISTS "admins can manage certificates" ON storage.objects;
CREATE POLICY "admins can manage certificates" ON storage.objects FOR ALL TO authenticated USING (bucket_id = 'participant-certificates' AND public.is_admin()) WITH CHECK (bucket_id = 'participant-certificates' AND public.is_admin());
DROP POLICY IF EXISTS "admins can manage badges" ON storage.objects;
CREATE POLICY "admins can manage badges" ON storage.objects FOR ALL TO authenticated USING (bucket_id = 'participant-badges' AND public.is_admin()) WITH CHECK (bucket_id = 'participant-badges' AND public.is_admin());
DROP POLICY IF EXISTS "admins can manage design templates" ON storage.objects;
CREATE POLICY "admins can manage design templates" ON storage.objects FOR ALL TO authenticated USING (bucket_id = 'design-templates' AND public.is_admin()) WITH CHECK (bucket_id = 'design-templates' AND public.is_admin());
