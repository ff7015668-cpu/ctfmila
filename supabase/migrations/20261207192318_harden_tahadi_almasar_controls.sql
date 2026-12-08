/*
# تعزيز التحكم والتحقق في منصة تحدي المسار

1. صلاحيات الإدارة
- السماح للمدير بحذف تسجيل محدد بعد تأكيد العملية من الواجهة.
- إضافة سياسة حذف منفصلة ومقيدة بفحص `is_admin()`.

2. تحقق الخادم
- تشديد وظيفة التسجيل العام للتحقق من الجنس، الولاية، البلدية، الدراسة، التخصص، الوضعية، مستوى الخبرة، المهارات، النبذة، ووثيقة الهوية.
- منع تمرير قيم غير صالحة عبر استدعاء RPC مباشر حتى لو تم تجاوز واجهة الموقع.

3. السلامة
- لا يتم توسيع صلاحيات الزوار أو المستخدمين المصادق عليهم.
- تبقى RLS مفعلة، ويظل حذف البيانات محصوراً في المدير المصادق عليه.
*/

CREATE OR REPLACE FUNCTION public.public_submit_registration(p_payload jsonb) RETURNS public.participants
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_settings public.site_settings; v_birth_date date; v_age integer; v_registration_number text; v_participant public.participants;
  v_first_name text := trim(coalesce(p_payload->>'first_name', '')); v_last_name text := trim(coalesce(p_payload->>'last_name', ''));
  v_gender text := trim(coalesce(p_payload->>'gender', '')); v_wilaya text := trim(coalesce(p_payload->>'wilaya', '')); v_municipality text := trim(coalesce(p_payload->>'municipality', ''));
  v_phone text := trim(coalesce(p_payload->>'phone', '')); v_email text := lower(trim(coalesce(p_payload->>'email', '')));
  v_education text := trim(coalesce(p_payload->>'education_level', '')); v_institution text := trim(coalesce(p_payload->>'institution', '')); v_specialty text := trim(coalesce(p_payload->>'specialty', '')); v_professional_status text := trim(coalesce(p_payload->>'professional_status', ''));
  v_skill_level text := trim(coalesce(p_payload->>'skill_level', '')); v_technical_skills text := trim(coalesce(p_payload->>'technical_skills', '')); v_personal_bio text := trim(coalesce(p_payload->>'personal_bio', '')); v_identity text := trim(coalesce(p_payload->>'identity_document_type', ''));
  v_guardian_name text := nullif(trim(coalesce(p_payload->>'guardian_name', '')), ''); v_guardian_phone text := nullif(trim(coalesce(p_payload->>'guardian_phone', '')), '');
BEGIN
  SELECT * INTO v_settings FROM public.site_settings ORDER BY updated_at DESC LIMIT 1;
  IF v_settings.registration_enabled IS NOT TRUE OR now() < v_settings.registration_open_at OR now() > v_settings.registration_close_at THEN RAISE EXCEPTION 'التسجيلات مغلقة حالياً'; END IF;
  IF v_first_name = '' OR v_last_name = '' OR v_gender NOT IN ('ذكر', 'أنثى') OR v_wilaya = '' OR v_municipality = '' OR v_phone !~ '^0[567][0-9]{8}$' OR v_email !~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' THEN RAISE EXCEPTION 'تحقق من المعلومات الشخصية'; END IF;
  IF v_education = '' OR v_institution = '' OR v_specialty = '' OR v_professional_status = '' THEN RAISE EXCEPTION 'تحقق من المعلومات الدراسية'; END IF;
  IF v_skill_level NOT IN ('مبتدئ', 'متوسط', 'متقدم') OR v_technical_skills = '' OR v_personal_bio = '' OR v_identity = '' THEN RAISE EXCEPTION 'تحقق من المعلومات التقنية'; END IF;
  v_birth_date := (p_payload->>'birth_date')::date; v_age := extract(year FROM age(current_date, v_birth_date))::integer;
  IF v_age < 15 OR v_age > 120 THEN RAISE EXCEPTION 'يشترط أن يكون العمر 15 سنة فأكثر'; END IF;
  IF v_age < 18 AND (v_guardian_name IS NULL OR v_guardian_phone !~ '^0[567][0-9]{8}$') THEN RAISE EXCEPTION 'بيانات الولي مطلوبة للقاصرين'; END IF;
  IF coalesce((p_payload->>'privacy_consent')::boolean, false) IS NOT TRUE THEN RAISE EXCEPTION 'الموافقة على الخصوصية مطلوبة'; END IF;
  IF EXISTS (SELECT 1 FROM public.participants WHERE lower(email) = v_email OR phone = v_phone) THEN RAISE EXCEPTION 'يوجد تسجيل سابق بهذه المعلومات'; END IF;
  v_registration_number := 'TM-2026-' || lpad(nextval('public.registration_number_seq')::text, 4, '0');
  INSERT INTO public.participants (registration_number, first_name, last_name, birth_date, age, gender, wilaya, municipality, phone, email, education_level, institution, specialty, professional_status, cybersecurity_experience, skill_level, previous_competitions, interests, technical_skills, personal_bio, identity_document_type, guardian_name, guardian_phone, photography_consent, privacy_consent)
  VALUES (v_registration_number, v_first_name, v_last_name, v_birth_date, v_age, v_gender, v_wilaya, v_municipality, v_phone, v_email, v_education, v_institution, v_specialty, v_professional_status, coalesce((p_payload->>'cybersecurity_experience')::boolean, false), v_skill_level, coalesce((p_payload->>'previous_competitions')::boolean, false), ARRAY(SELECT jsonb_array_elements_text(coalesce(p_payload->'interests', '[]'::jsonb))), v_technical_skills, v_personal_bio, v_identity, v_guardian_name, v_guardian_phone, coalesce((p_payload->>'photography_consent')::boolean, false), true)
  RETURNING * INTO v_participant;
  RETURN v_participant;
EXCEPTION WHEN unique_violation THEN RAISE EXCEPTION 'يوجد تسجيل سابق بهذه المعلومات';
END;
$$;

GRANT DELETE ON public.participants TO authenticated;
DROP POLICY IF EXISTS "admins can delete participants" ON public.participants;
CREATE POLICY "admins can delete participants" ON public.participants FOR DELETE TO authenticated USING (public.is_admin());
