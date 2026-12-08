/*
# تضييق منح Data API لمنصة تحدي المسار

1. حماية الجداول
- إزالة أي منح افتراضية واسعة من anon وauthenticated على جداول المشاركين والإدارة والسجل.
- منح القراءة العامة فقط للإعدادات والمحتوى العام والأسئلة والبرنامج.
- إبقاء القراءة والتعديل والحذف للمشاركين محصورة بالمستخدم المصادق عليه الذي يمر عبر سياسة المدير.

2. حماية الوثائق
- إبقاء الرفع العام للوثائق المؤقتة فقط.
- منح قراءة وحذف الوثائق للمديرين المصادق عليهم فقط.

3. ملاحظة
- لا تُلغى وظائف RPC العامة اللازمة لإرسال التسجيل وإرفاق وثيقة الولي، وتبقى محمية بتحقق الخادم وقيود المسارات والبيانات.
*/

REVOKE ALL ON public.participants FROM anon;
REVOKE ALL ON public.participants FROM authenticated;
GRANT SELECT, UPDATE, DELETE ON public.participants TO authenticated;

REVOKE ALL ON public.admin_profiles FROM anon;
REVOKE ALL ON public.admin_profiles FROM authenticated;
GRANT SELECT ON public.admin_profiles TO authenticated;

REVOKE ALL ON public.admin_activity_logs FROM anon;
REVOKE ALL ON public.admin_activity_logs FROM authenticated;
GRANT SELECT, INSERT ON public.admin_activity_logs TO authenticated;

REVOKE ALL ON public.site_settings FROM anon;
REVOKE ALL ON public.site_settings FROM authenticated;
GRANT SELECT ON public.site_settings TO anon, authenticated;
GRANT UPDATE ON public.site_settings TO authenticated;

REVOKE ALL ON public.competition_faq FROM anon;
REVOKE ALL ON public.competition_faq FROM authenticated;
GRANT SELECT ON public.competition_faq TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.competition_faq TO authenticated;

REVOKE ALL ON public.competition_program FROM anon;
REVOKE ALL ON public.competition_program FROM authenticated;
GRANT SELECT ON public.competition_program TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.competition_program TO authenticated;

REVOKE ALL ON public.site_content FROM anon;
REVOKE ALL ON public.site_content FROM authenticated;
GRANT SELECT ON public.site_content TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.site_content TO authenticated;

REVOKE ALL ON storage.objects FROM anon;
REVOKE ALL ON storage.objects FROM authenticated;
GRANT INSERT ON storage.objects TO anon, authenticated;
GRANT SELECT, DELETE ON storage.objects TO authenticated;
