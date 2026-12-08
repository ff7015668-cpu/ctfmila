/*
# تهيئة دخول الإدارة واعتماد مدة ثلاثة أيام

1. الهدف
- إصلاح تجربة إنشاء أول حساب إداري بحيث يظهر خيار الإنشاء فقط قبل وجود أي مدير.
- توفير فحص آمن للواجهة لمعرفة ما إذا كانت المنصة ما زالت تحتاج إلى إنشاء المدير الأول.
- اعتماد مدة المسابقة من 26 إلى 28 ديسمبر 2026، أي ثلاثة أيام كاملة.

2. الوظائف
- `is_admin_setup_available()` يعيد قيمة منطقية فقط: هل لا يوجد أي ملف مدير حتى الآن؟
- لا يعيد بيانات المستخدمين ولا البريد الإلكتروني ولا أي معلومات خاصة.

3. الإعدادات والبرنامج
- تحديث تاريخ نهاية المسابقة في صف الإعدادات الموجود إلى 28 ديسمبر 2026.
- إضافة فعاليات اليوم الثالث فقط إذا لم يكن موجوداً، دون حذف أو تعديل أي فعالية سابقة.

4. الأمان
- الوظيفة تستخدم `SECURITY DEFINER` مع `search_path` ثابت.
- لا يمكن استدعاء الوظيفة إلا عبر أدوار الواجهة `anon` و`authenticated`، ولا تكشف إلا حالة التهيئة العامة.
- لا يتم تغيير صلاحيات أو بيانات المشاركين.
*/

CREATE OR REPLACE FUNCTION public.is_admin_setup_available()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT NOT EXISTS (SELECT 1 FROM public.admin_profiles);
$$;

REVOKE EXECUTE ON FUNCTION public.is_admin_setup_available() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_admin_setup_available() TO anon, authenticated;

UPDATE public.site_settings
SET competition_end_at = '2026-12-28 23:59:00+01'::timestamptz
WHERE competition_start_at = '2026-12-26 00:00:00+01'::timestamptz;

INSERT INTO public.competition_program (event_date, event_time, title, description, display_order)
SELECT * FROM (VALUES
  ('2026-12-28'::date, '09:00 – 12:00', 'المرحلة النهائية من التحدي', 'استكمال التحديات النهائية وإيداع الحلول.', 14),
  ('2026-12-28'::date, '12:00 – 13:00', 'استراحة الغداء', '', 15),
  ('2026-12-28'::date, '13:00 – 15:00', 'مراجعة النتائج النهائية', 'اعتماد الترتيب النهائي للمشاركين والفرق.', 16),
  ('2026-12-28'::date, '15:30', 'الاختتام والتكريم', 'إعلان النتائج وتوزيع الشهادات وبطاقات المشاركة.', 17)
) AS p(event_date, event_time, title, description, display_order)
WHERE NOT EXISTS (
  SELECT 1 FROM public.competition_program WHERE event_date = '2026-12-28'::date
);
