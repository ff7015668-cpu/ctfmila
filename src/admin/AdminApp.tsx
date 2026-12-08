import { ChangeEvent, useEffect, useMemo, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import type { LucideIcon } from 'lucide-react';
import {
  Award, BarChart3, BadgeCheck, Clock3, Download, Eye, FileText, Image as ImageIcon,
  LayoutDashboard, LogOut, Palette, Printer, Search, Settings2, ShieldAlert,
  Trophy, UserRound, UsersRound, X, CheckCircle2, LockKeyhole, ClipboardList,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type {
  ArtifactStatus, BadgeRecord, CertificateRecord, DesignTemplate, Participant,
  RegistrationStatus, SiteSettings, Team,
} from '@/types';
import {
  badgeValues, certificateValues, downloadBlob, downloadZip, ensureArtifactRecords,
  generateForParticipants, getSignedUrl, loadTemplates,
} from '@/lib/artifacts';

function formatDate(value: string): string {
  return new Intl.DateTimeFormat('ar-DZ', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Algiers' }).format(new Date(value));
}

function statusClass(status: RegistrationStatus): string {
  return status === 'مقبول' ? 'border-emerald-400/20 bg-emerald-400/10 text-emerald-200' : status === 'مرفوض' ? 'border-red-400/20 bg-red-400/10 text-red-200' : 'border-amber-400/20 bg-amber-400/10 text-amber-200';
}

export function AdminLogin({ onSuccess, allowSignup }: { onSuccess: (session: Session) => void; allowSignup: boolean }) {
  const [mode, setMode] = useState<'login' | 'signup'>(allowSignup ? 'signup' : 'login');
  const [email, setEmail] = useState('ahraouziad6@gmail.com');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('مدير المنصة');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const submit = async (event: ChangeEvent<HTMLFormElement> | React.FormEvent) => {
    event.preventDefault();
    setLoading(true);
    setError('');
    const result = mode === 'login' ? await supabase.auth.signInWithPassword({ email, password }) : await supabase.auth.signUp({ email, password, options: { data: { full_name: name } } });
    if (result.error) {
      const details = `${result.error.code ?? ''} ${result.error.message ?? ''}`.toLowerCase();
      if (mode === 'signup' && (details.includes('weak_password') || details.includes('pwned'))) setError('كلمة المرور مرفوضة لأنها شائعة أو ظهرت في تسريبات سابقة. اختر كلمة مرور جديدة وفريدة تحتوي على 10 أحرف على الأقل.');
      else if (mode === 'signup' && details.includes('already registered')) setError('هذا البريد مسجل مسبقاً. استخدم تسجيل الدخول بدلاً من إنشاء حساب جديد.');
      else setError(mode === 'login' ? 'تعذر تسجيل الدخول. تحقق من البريد وكلمة المرور.' : 'تعذر إنشاء الحساب الإداري.');
      setLoading(false);
      return;
    }
    const nextSession = result.data.session;
    if (!nextSession) { setError('تم إنشاء الحساب، لكن يلزم تأكيد البريد الإلكتروني قبل تسجيل الدخول.'); setLoading(false); return; }
    const bootstrap = await supabase.rpc('bootstrap_admin_profile', { p_full_name: name });
    if (bootstrap.error) { await supabase.auth.signOut(); setError('هذا البريد غير مصرح له بإدارة المنصة.'); setLoading(false); return; }
    onSuccess(nextSession);
    setLoading(false);
  };
  return <div dir="rtl" className="min-h-screen bg-[#030b1b] px-5 py-12"><div className="mx-auto max-w-md">
    <div className="mb-8 text-center text-3xl font-black text-white">تحدي المسار</div>
    <div className="glass rounded-3xl p-7 sm:p-9">
      <div className="mb-8 text-center"><div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-sky-400/10 text-sky-300"><LockKeyhole size={28} /></div><h1 className="text-2xl font-black">بوابة الإدارة</h1><p className="mt-2 text-sm text-slate-400">منصة تحدي المسار — وصول محمي</p></div>
      {error && <div className="mb-5 rounded-xl border border-red-400/20 bg-red-400/10 p-3 text-sm font-bold leading-6 text-red-100">{error}</div>}
      <form onSubmit={submit} className="space-y-5">
        {mode === 'signup' && <AdminTextField label="الاسم الكامل" value={name} onChange={setName} required />}
        <AdminTextField label="البريد الإلكتروني" type="email" value={email} onChange={setEmail} required />
        <AdminTextField label="كلمة المرور" type="password" value={password} onChange={setPassword} required />
        {mode === 'signup' && <p className="-mt-2 text-xs leading-6 text-slate-400">استخدم كلمة مرور فريدة لا تقل عن 10 أحرف ولم تُستخدم في مواقع أخرى.</p>}
        <button disabled={loading} className="btn-primary w-full">{loading ? 'جارٍ التحقق...' : mode === 'login' ? 'تسجيل الدخول' : 'إنشاء الحساب الأول'} <LogOut size={16} /></button>
      </form>
      {allowSignup && <button onClick={() => { setMode(mode === 'login' ? 'signup' : 'login'); setError(''); }} className="mt-6 w-full text-center text-sm font-bold text-sky-300 hover:text-sky-200">{mode === 'login' ? 'إنشاء حساب المدير الأول' : 'العودة إلى تسجيل الدخول'}</button>}
    </div>
  </div></div>;
}

function AdminTextField({ label, value, onChange, type = 'text', required = false }: { label: string; value: string; onChange: (value: string) => void; type?: string; required?: boolean }) {
  return <div><label className="field-label">{label} {required && <span className="text-red-300">*</span>}</label><input className="field-input" type={type} value={value} onChange={(event) => onChange(event.target.value)} /></div>;
}

type AdminTab = 'overview' | 'participants' | 'teams' | 'certificates' | 'badges' | 'templates' | 'settings';

export function AdminDashboard({ onLogout }: { onLogout: () => void }) {
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [certificates, setCertificates] = useState<CertificateRecord[]>([]);
  const [badges, setBadges] = useState<BadgeRecord[]>([]);
  const [templates, setTemplates] = useState<DesignTemplate[]>([]);
  const [settings, setSettings] = useState<SiteSettings | null>(null);
  const [tab, setTab] = useState<AdminTab>('overview');
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');

  useEffect(() => {
    let active = true;
    Promise.all([
      supabase.from('participants').select('*').order('created_at', { ascending: false }),
      supabase.from('teams').select('*').order('created_at', { ascending: false }),
      supabase.from('certificate_records').select('*'),
      supabase.from('badge_records').select('*'),
      supabase.from('design_templates').select('*'),
      supabase.from('site_settings').select('*').order('updated_at', { ascending: false }).limit(1).maybeSingle(),
    ]).then(([p, t, c, b, tpl, s]) => {
      if (!active) return;
      if (p.data) setParticipants(p.data as Participant[]);
      if (t.data) setTeams(t.data as Team[]);
      if (c.data) setCertificates(c.data as CertificateRecord[]);
      if (b.data) setBadges(b.data as BadgeRecord[]);
      if (tpl.data) setTemplates(tpl.data as DesignTemplate[]);
      if (s.data) setSettings(s.data as SiteSettings);
      setLoading(false);
    });
    return () => { active = false; };
  }, []);

  if (loading) return <div dir="rtl" className="flex min-h-screen items-center justify-center bg-[#030b1b] text-sky-300">جارٍ تحميل لوحة الإدارة...</div>;

  const counts = {
    total: participants.length,
    pending: participants.filter((item) => item.registration_status === 'قيد المراجعة').length,
    accepted: participants.filter((item) => item.registration_status === 'مقبول').length,
    rejected: participants.filter((item) => item.registration_status === 'مرفوض').length,
    minors: participants.filter((item) => item.age < 18).length,
    individual: participants.filter((item) => item.registration_type === 'INDIVIDUAL').length,
    team: participants.filter((item) => item.registration_type === 'TEAM').length,
    teams: teams.length,
    certs: certificates.filter((item) => item.status === 'GENERATED').length,
    badges: badges.filter((item) => item.status === 'GENERATED').length,
  };

  return <div dir="rtl" className="min-h-screen bg-[#f4f8fc] text-[#07152d]">
    <aside className="fixed inset-y-0 right-0 z-30 hidden w-72 overflow-y-auto border-l border-slate-200 bg-[#07152d] p-6 text-white lg:block">
      <div className="mb-10 flex items-center gap-3"><div className="flex h-12 w-12 items-center justify-center rounded-xl bg-sky-400/15 font-black text-sky-300">TM</div><div><div className="font-black">تحدي المسار</div><div className="text-xs text-slate-400">لوحة الإدارة</div></div></div>
      <nav className="space-y-2">
        {([['overview', 'الرئيسية', LayoutDashboard], ['participants', 'المشاركون الأفراد', UserRound], ['teams', 'إدارة الفرق والمشاركين', UsersRound], ['certificates', 'إدارة الشهادات', Award], ['badges', 'بطاقات المشاركين', BadgeCheck], ['templates', 'قوالب التصاميم', Palette], ['settings', 'إعدادات التسجيل', Settings2]] as Array<[AdminTab, string, LucideIcon]>).map(([key, label, Icon]) => (
          <button key={key} onClick={() => setTab(key)} className={`flex w-full items-center gap-3 rounded-xl px-4 py-3 text-sm font-bold transition ${tab === key ? 'bg-sky-400/15 text-sky-300' : 'text-slate-400 hover:bg-white/5 hover:text-white'}`}><Icon size={18} />{label}</button>
        ))}
      </nav>
      <button onClick={onLogout} className="absolute bottom-6 right-6 left-6 flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-bold text-slate-400 transition hover:bg-red-400/10 hover:text-red-200"><LogOut size={18} /> تسجيل الخروج</button>
    </aside>
    <main className="lg:mr-72">
      <header className="sticky top-0 z-20 flex h-20 items-center justify-between border-b border-slate-200 bg-white/90 px-5 backdrop-blur-xl sm:px-8">
        <h1 className="text-xl font-black">{({ overview: 'نظرة عامة', participants: 'المشاركون الأفراد', teams: 'إدارة الفرق والمشاركين', certificates: 'إدارة الشهادات', badges: 'بطاقات المشاركين', templates: 'قوالب التصاميم', settings: 'إعدادات التسجيل' } as Record<AdminTab, string>)[tab]}</h1>
        <button onClick={onLogout} className="rounded-xl border border-slate-200 p-2 text-slate-500 hover:text-red-500 lg:hidden"><LogOut size={18} /></button>
      </header>
      <div className="p-5 sm:p-8">
        {message && <div className="mb-5 flex items-center justify-between rounded-xl bg-emerald-50 p-4 text-sm font-bold text-emerald-800"><span className="flex items-center gap-2"><CheckCircle2 size={18} />{message}</span><button onClick={() => setMessage('')}><X size={16} /></button></div>}
        {tab === 'overview' && <OverviewTab counts={counts} participants={participants} goTab={setTab} />}
        {tab === 'participants' && <ParticipantsTab participants={participants} setMessage={setMessage} reloadParticipants={() => supabase.from('participants').select('*').order('created_at', { ascending: false }).then((r) => { if (r.data) setParticipants(r.data as Participant[]); })} />}
        {tab === 'teams' && <TeamsTab teams={teams} participants={participants} setMessage={setMessage} setTeams={setTeams} setParticipants={setParticipants} />}
        {tab === 'certificates' && <CertificatesTab kind="CERTIFICATE" participants={participants} teams={teams} records={certificates} templates={templates} setMessage={setMessage} setRecords={setCertificates} />}
        {tab === 'badges' && <CertificatesTab kind="BADGE" participants={participants} teams={teams} records={badges} templates={templates} setMessage={setMessage} setRecords={setBadges} />}
        {tab === 'templates' && <TemplatesTab templates={templates} setTemplates={setTemplates} setMessage={setMessage} />}
        {tab === 'settings' && settings && <SettingsTab settings={settings} setSettings={setSettings} setMessage={setMessage} />}
      </div>
    </main>
  </div>;
}

function OverviewTab({ counts, participants, goTab }: { counts: Record<string, number>; participants: Participant[]; goTab: (tab: AdminTab) => void }) {
  const stats: Array<[string, number, LucideIcon, string]> = [
    ['إجمالي المشاركين', counts.total, UsersRound, 'bg-sky-50 text-sky-700'],
    ['مشاركون أفراد', counts.individual, UserRound, 'bg-indigo-50 text-indigo-700'],
    ['مشاركون جماعيون', counts.team, UsersRound, 'bg-violet-50 text-violet-700'],
    ['عدد الفرق', counts.teams, Trophy, 'bg-amber-50 text-amber-700'],
    ['قيد المراجعة', counts.pending, Clock3, 'bg-yellow-50 text-yellow-700'],
    ['المقبولون', counts.accepted, BadgeCheck, 'bg-emerald-50 text-emerald-700'],
    ['شهادات صادرة', counts.certs, Award, 'bg-blue-50 text-blue-700'],
    ['بادجات صادرة', counts.badges, BadgeCheck, 'bg-pink-50 text-pink-700'],
  ];
  return <>
    <div className="mb-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{stats.map(([label, value, Icon, color]) => <div key={label} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="flex items-center justify-between"><span className={`flex h-11 w-11 items-center justify-center rounded-xl ${color}`}><Icon size={21} /></span><BarChart3 size={18} className="text-slate-300" /></div><div className="mt-5 text-3xl font-black">{value}</div><div className="mt-1 text-sm font-bold text-slate-500">{label}</div></div>)}</div>
    <div className="grid gap-6 xl:grid-cols-[1.25fr_.75fr]">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="mb-5 flex items-center justify-between"><h2 className="font-black">أحدث التسجيلات</h2><button onClick={() => goTab('participants')} className="text-xs font-black text-sky-700">عرض الكل</button></div>
        {participants.slice(0, 6).map((item) => <div key={item.id} className="flex items-center justify-between border-b border-slate-100 py-4 last:border-0"><div><div className="font-black">{item.first_name} {item.last_name}{item.is_team_leader && <span className="mr-2 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-black text-amber-700">قائد</span>}</div><div className="mt-1 text-xs text-slate-500">{item.registration_number} · {item.registration_type === 'TEAM' ? 'فريق' : 'فردي'}</div></div><span className={`rounded-full border px-3 py-1 text-[11px] font-black ${statusClass(item.registration_status)}`}>{item.registration_status}</span></div>)}
        {participants.length === 0 && <div className="py-10 text-center text-sm text-slate-500">لا توجد تسجيلات بعد.</div>}
      </div>
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="mb-5 font-black">توزيع الحالات</h2>
        <div className="space-y-5">{[['قيد المراجعة', counts.pending, 'bg-amber-400'], ['مقبول', counts.accepted, 'bg-emerald-400'], ['مرفوض', counts.rejected, 'bg-red-400']].map(([label, value, color]) => <div key={String(label)}><div className="mb-2 flex justify-between text-sm font-bold"><span>{label}</span><span className="text-slate-500">{value}</span></div><div className="h-3 overflow-hidden rounded-full bg-slate-100"><div className={`h-full rounded-full ${color}`} style={{ width: `${counts.total ? (Number(value) / counts.total) * 100 : 0}%` }} /></div></div>)}</div>
      </div>
    </div>
  </>;
}

function ParticipantsTab({ participants, setMessage, reloadParticipants }: { participants: Participant[]; setMessage: (message: string) => void; reloadParticipants: () => void }) {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('الكل');
  const [selected, setSelected] = useState<Participant | null>(null);
  const [docUrl, setDocUrl] = useState('');
  const filtered = useMemo(() => participants.filter((item) => {
    const text = `${item.first_name} ${item.last_name} ${item.registration_number} ${item.email ?? ''} ${item.phone}`.toLowerCase();
    return (statusFilter === 'الكل' || item.registration_status === statusFilter) && text.includes(query.toLowerCase());
  }), [participants, query, statusFilter]);
  const updateStatus = async (status: RegistrationStatus, notes: string) => {
    if (!selected) return;
    const { error } = await supabase.from('participants').update({ registration_status: status, admin_notes: notes }).eq('id', selected.id);
    if (error) { setMessage('تعذر حفظ التعديل.'); return; }
    setMessage('تم حفظ التعديل بنجاح.');
    reloadParticipants();
    setSelected(null);
  };
  const deleteParticipant = async () => {
    if (!selected || !window.confirm('هل أنت متأكد من حذف هذا التسجيل؟ لا يمكن التراجع عن العملية.')) return;
    const { error } = await supabase.from('participants').delete().eq('id', selected.id);
    if (error) { setMessage('تعذر حذف التسجيل.'); return; }
    setMessage('تم حذف التسجيل.');
    setSelected(null);
    reloadParticipants();
  };
  const openDocument = async () => {
    if (!selected?.guardian_authorization_url) return;
    const url = await getSignedUrl('guardian-documents', selected.guardian_authorization_url);
    if (url) setDocUrl(url); else setMessage('تعذر فتح الوثيقة.');
  };
  return <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
    <div className="flex flex-col gap-4 border-b border-slate-200 p-5 xl:flex-row xl:items-center xl:justify-between">
      <div className="flex flex-1 flex-col gap-3 sm:flex-row">
        <div className="relative flex-1"><Search className="absolute right-3 top-3 text-slate-400" size={18} /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="بحث بالاسم أو الرقم أو البريد..." className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pr-10 pl-4 text-sm outline-none focus:border-sky-400" /></div>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-bold outline-none"><option>الكل</option><option>قيد المراجعة</option><option>مقبول</option><option>مرفوض</option></select>
      </div>
      <button onClick={() => exportCsv(filtered, 'tahadi-almasar-participants.csv', true)} className="btn-primary bg-[#07152d] px-4 py-2.5 text-sm"><Download size={17} /> تصدير CSV</button>
    </div>
    <div className="overflow-x-auto"><table className="w-full min-w-[900px] text-right text-sm">
      <thead className="bg-slate-50 text-xs text-slate-500"><tr>{['رقم التسجيل', 'الاسم واللقب', 'العمر', 'الولاية', 'الهاتف', 'النوع', 'الحالة', 'التاريخ', ''].map((head) => <th key={head} className="px-5 py-4 font-black">{head}</th>)}</tr></thead>
      <tbody>{filtered.map((item) => <tr key={item.id} className="border-t border-slate-100 hover:bg-slate-50">
        <td className="px-5 py-4 font-black text-sky-700">{item.registration_number}</td>
        <td className="px-5 py-4 font-bold">{item.first_name} {item.last_name}</td>
        <td className="px-5 py-4">{item.age}</td>
        <td className="px-5 py-4">{item.wilaya}</td>
        <td className="px-5 py-4" dir="ltr">{item.phone}</td>
        <td className="px-5 py-4">{item.registration_type === 'TEAM' ? 'فريق' : 'فردي'}</td>
        <td className="px-5 py-4"><span className={`rounded-full border px-3 py-1 text-[11px] font-black ${statusClass(item.registration_status)}`}>{item.registration_status}</span></td>
        <td className="px-5 py-4 text-xs text-slate-500">{formatDate(item.created_at)}</td>
        <td className="px-5 py-4"><button onClick={() => setSelected(item)} className="rounded-lg p-2 text-slate-400 hover:bg-sky-50 hover:text-sky-700"><Eye size={18} /></button></td>
      </tr>)}</tbody>
    </table>{filtered.length === 0 && <div className="py-16 text-center text-sm text-slate-500">لا توجد نتائج مطابقة.</div>}</div>
    {selected && <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#020817]/70 p-4 backdrop-blur-sm"><div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-3xl bg-white p-6 shadow-2xl sm:p-8">
      <div className="mb-6 flex items-start justify-between"><div><div className="text-xs font-black text-sky-700">{selected.registration_number}</div><h2 className="mt-1 text-2xl font-black">{selected.first_name} {selected.last_name}</h2><p className="mt-1 text-sm text-slate-500">سجل في {formatDate(selected.created_at)}</p></div><button onClick={() => { setSelected(null); setDocUrl(''); }} className="rounded-xl p-2 text-slate-400 hover:bg-slate-100"><X /></button></div>
      <div className="grid gap-3 text-sm sm:grid-cols-3">
        {[['العمر', `${selected.age} سنة`], ['الجنس', selected.gender], ['الولاية', `${selected.wilaya} — ${selected.municipality}`], ['الهاتف', selected.phone], ['البريد', selected.email ?? 'غير محدد'], ['نوع التسجيل', selected.registration_type === 'TEAM' ? 'فريق' : 'فردي']].map(([label, value]) => <div key={String(label)} className="rounded-xl bg-slate-50 p-3"><div className="text-[11px] font-bold text-slate-400">{label}</div><div className="mt-1 font-bold text-slate-800">{value}</div></div>)}
      </div>
      {selected.age < 18 && <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm"><b>الولي:</b> {selected.guardian_name} · {selected.guardian_phone}<div className="mt-3">{selected.guardian_authorization_url ? <button onClick={openDocument} className="btn-ghost border-amber-300 px-3 py-2 text-xs text-amber-800"><Eye size={15} /> مشاهدة ترخيص الولي</button> : <span className="text-amber-800">لم يتم إرفاق الوثيقة.</span>}</div>{docUrl && <a href={docUrl} target="_blank" rel="noreferrer" className="mt-3 block text-xs font-bold text-sky-700">فتح الوثيقة في نافذة جديدة</a>}</div>}
      <div className="mt-6 border-t border-slate-200 pt-5">
        <label className="mb-2 block text-sm font-black">ملاحظات الإدارة</label>
        <textarea id="admin-notes" defaultValue={selected.admin_notes ?? ''} rows={3} className="w-full rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm outline-none focus:border-sky-400" />
        <div className="mt-4 flex flex-wrap gap-2">
          <button onClick={() => updateStatus('مقبول', (document.getElementById('admin-notes') as HTMLTextAreaElement).value)} className="rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-black text-white">قبول التسجيل</button>
          <button onClick={() => updateStatus('قيد المراجعة', (document.getElementById('admin-notes') as HTMLTextAreaElement).value)} className="rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-black text-white">إرجاع للمراجعة</button>
          <button onClick={() => updateStatus('مرفوض', (document.getElementById('admin-notes') as HTMLTextAreaElement).value)} className="rounded-xl bg-red-600 px-4 py-2.5 text-sm font-black text-white">رفض التسجيل</button>
          <button onClick={deleteParticipant} className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-black text-red-700">حذف التسجيل</button>
        </div>
      </div>
    </div></div>}
  </div>;
}

function TeamsTab({ teams, participants, setMessage, setTeams, setParticipants }: { teams: Team[]; participants: Participant[]; setMessage: (message: string) => void; setTeams: (teams: Team[]) => void; setParticipants: (participants: Participant[]) => void }) {
  const [openTeamId, setOpenTeamId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const reload = async () => {
    const [t, p] = await Promise.all([supabase.from('teams').select('*').order('created_at', { ascending: false }), supabase.from('participants').select('*').order('created_at', { ascending: false })]);
    if (t.data) setTeams(t.data as Team[]);
    if (p.data) setParticipants(p.data as Participant[]);
  };
  const updateTeamStatus = async (team: Team, status: RegistrationStatus) => {
    const { error } = await supabase.from('teams').update({ registration_status: status }).eq('id', team.id);
    if (error) { setMessage('تعذر تحديث حالة الفريق.'); return; }
    const teamParticipants = participants.filter((item) => item.team_id === team.id);
    for (const item of teamParticipants) {
      if (item.registration_status !== status) {
        await supabase.from('participants').update({ registration_status: status }).eq('id', item.id);
      }
    }
    setMessage(`تم تحديث حالة الفريق و${teamParticipants.length} أعضائه.`);
    await reload();
  };
  const deleteTeam = async (team: Team) => {
    if (!window.confirm(`حذف الفريق "${team.team_name}" سيحذف جميع أعضائه. هل أنت متأكد؟`)) return;
    const teamParticipants = participants.filter((item) => item.team_id === team.id);
    for (const item of teamParticipants) {
      await supabase.from('participants').delete().eq('id', item.id);
    }
    const { error } = await supabase.from('teams').delete().eq('id', team.id);
    if (error) { setMessage('تعذر حذف الفريق.'); return; }
    setMessage('تم حذف الفريق وجميع أعضائه.');
    await reload();
  };
  const filtered = teams.filter((team) => !query.trim() || `${team.team_name} ${team.team_registration_number}`.toLowerCase().includes(query.toLowerCase()));
  return <div className="space-y-4">
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="relative flex-1 sm:max-w-sm"><Search className="absolute right-3 top-3 text-slate-400" size={18} /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="بحث باسم الفريق أو رقمه..." className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pr-10 pl-4 text-sm outline-none focus:border-sky-400" /></div>
      <button onClick={() => exportCsv(participants.filter((item) => item.registration_type === 'TEAM'), 'tahadi-almasar-teams-members.csv', true, true)} className="btn-primary bg-[#07152d] px-4 py-2.5 text-sm"><Download size={17} /> تصدير أعضاء الفرق CSV</button>
    </div>
    {filtered.map((team) => {
      const teamParticipants = participants.filter((item) => item.team_id === team.id);
      const isOpen = openTeamId === team.id;
      const leader = teamParticipants.find((item) => item.is_team_leader);
      return <div key={team.id} className="rounded-2xl border border-slate-200 bg-white shadow-sm">
        <button onClick={() => setOpenTeamId(isOpen ? null : team.id)} className="flex w-full flex-col gap-3 p-5 text-right sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="font-black text-slate-900">{team.team_name} <span className="mr-2 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-black text-amber-700">{teamParticipants.length} أعضاء</span></div>
            <div className="mt-1 text-xs text-slate-500">{team.team_registration_number} · قائد الفريق: {leader ? `${leader.first_name} ${leader.last_name}` : 'غير محدد'}</div>
          </div>
          <span className={`rounded-full border px-3 py-1 text-[11px] font-black ${statusClass(team.registration_status)}`}>{team.registration_status}</span>
        </button>
        {isOpen && <div className="border-t border-slate-200 p-5">
          {team.team_description && <p className="mb-4 text-sm text-slate-600">{team.team_description}</p>}
          <div className="mb-4 overflow-x-auto"><table className="w-full min-w-[700px] text-right text-sm">
            <thead className="bg-slate-50 text-xs text-slate-500"><tr>{['رقم التسجيل', 'الاسم واللقب', 'العمر', 'الهاتف', 'الدور', 'الحالة'].map((head) => <th key={head} className="px-4 py-3 font-black">{head}</th>)}</tr></thead>
            <tbody>{teamParticipants.map((item) => <tr key={item.id} className="border-t border-slate-100">
              <td className="px-4 py-3 font-black text-sky-700">{item.registration_number}</td>
              <td className="px-4 py-3 font-bold">{item.first_name} {item.last_name}</td>
              <td className="px-4 py-3">{item.age}</td>
              <td className="px-4 py-3" dir="ltr">{item.phone}</td>
              <td className="px-4 py-3">{item.is_team_leader ? 'قائد' : 'عضو'}</td>
              <td className="px-4 py-3"><span className={`rounded-full border px-3 py-1 text-[11px] font-black ${statusClass(item.registration_status)}`}>{item.registration_status}</span></td>
            </tr>)}</tbody>
          </table></div>
          <div className="flex flex-wrap gap-2">
            <button onClick={() => updateTeamStatus(team, 'مقبول')} className="rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-black text-white">قبول الفريق كاملاً</button>
            <button onClick={() => updateTeamStatus(team, 'قيد المراجعة')} className="rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-black text-white">إرجاع للمراجعة</button>
            <button onClick={() => updateTeamStatus(team, 'مرفوض')} className="rounded-xl bg-red-600 px-4 py-2.5 text-sm font-black text-white">رفض الفريق</button>
            <button onClick={() => deleteTeam(team)} className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-black text-red-700">حذف الفريق</button>
          </div>
        </div>}
      </div>;
    })}
    {filtered.length === 0 && <div className="rounded-2xl border border-slate-200 bg-white py-16 text-center text-sm text-slate-500 shadow-sm">لا توجد فرق مسجلة بعد.</div>}
  </div>;
}

function CertificatesTab({ kind, participants, teams, records, templates, setMessage, setRecords }: { kind: 'CERTIFICATE' | 'BADGE'; participants: Participant[]; teams: Team[]; records: Array<CertificateRecord | BadgeRecord>; templates: DesignTemplate[]; setMessage: (message: string) => void; setRecords: (records: never[]) => void }) {
  const [scope, setScope] = useState<'accepted' | 'all' | 'single'>('accepted');
  const [singleId, setSingleId] = useState('');
  const [format, setFormat] = useState<'pdf' | 'png'>('pdf');
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number; current: string } | null>(null);
  const numberColumn = kind === 'CERTIFICATE' ? 'certificate_number' : 'badge_number';
  const table = kind === 'CERTIFICATE' ? 'certificate_records' : 'badge_records';
  const title = kind === 'CERTIFICATE' ? 'الشهادات' : 'البادجات';
  const activeTemplate = templates.find((item) => item.template_type === kind) ?? null;
  const eligible = participants.filter((item) => item.registration_status === 'مقبول');
  const recordByParticipant = new Map(records.map((record) => [record.participant_id, record]));
  const targets = scope === 'accepted' ? eligible : scope === 'single' ? eligible.filter((item) => item.id === singleId) : participants;
  const run = async () => {
    if (targets.length === 0) { setMessage('لا توجد ملفات مطابقة للنطاق المحدد.'); return; }
    if (scope === 'single' && !singleId) { setMessage('اختر مشاركاً أولاً.'); return; }
    setRunning(true);
    setMessage('');
    try {
      const existing = await ensureArtifactRecords(targets.map((item) => item.id), kind);
      const prepared = targets.map((participant) => {
        const team = teams.find((item) => item.id === participant.team_id) ?? null;
        const record = existing.get(participant.id);
        return kind === 'CERTIFICATE' ? { participant, team, certificateNumber: record?.number ?? null } : { participant, team, badgeNumber: record?.number ?? null };
      });
      const results = await generateForTargets({ targets: prepared, kind, template: activeTemplate, format, onProgress: (done, total, current) => setProgress({ done, total, current }) });
      setMessage(`تم توليد ${results.length} ${title} بنجاح وحفظها في المخزن الخاص.`);
      const { data } = await supabase.from(table).select('*');
      setRecords((data ?? []) as never[]);
      const zipName = `${kind.toLowerCase()}-batch-${new Date().toISOString().slice(0, 10)}.zip`;
      await downloadZip(results.map((result) => ({ name: result.filename, blob: result.blob })), zipName);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'تعذر توليد الملفات.');
    } finally {
      setRunning(false);
      setProgress(null);
    }
  };
  return <div className="space-y-6">
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div><h2 className="font-black">القالب الرسمي</h2><p className="mt-1 text-sm text-slate-500">{activeTemplate ? `${activeTemplate.template_name} — الإصدار ${activeTemplate.version}` : 'لم يتم إعداد قالب بعد. أضفه من صفحة قوالب التصاميم.'}</p></div>
        <span className={`rounded-full border px-3 py-1 text-xs font-black ${activeTemplate ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-amber-200 bg-amber-50 text-amber-700'}`}>{activeTemplate ? 'جاهز' : 'غير جاهز'}</span>
      </div>
    </div>
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <h2 className="mb-5 font-black">توليد {title}</h2>
      <div className="grid gap-4 sm:grid-cols-3">
        <label className="block text-sm font-bold text-slate-700">نطاق التوليد
          <select value={scope} onChange={(e) => setScope(e.target.value as typeof scope)} className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-sky-400">
            <option value="accepted">المقبولون فقط ({eligible.length})</option>
            <option value="all">جميع المشاركين ({participants.length})</option>
            <option value="single">مشارك محدد</option>
          </select>
        </label>
        {scope === 'single' && <label className="block text-sm font-bold text-slate-700">المشارك
          <select value={singleId} onChange={(e) => setSingleId(e.target.value)} className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-sky-400">
            <option value="">اختر مشاركاً مقبولاً</option>
            {eligible.map((item) => <option key={item.id} value={item.id}>{item.registration_number} — {item.first_name} {item.last_name}</option>)}
          </select>
        </label>}
        <label className="block text-sm font-bold text-slate-700">صيغة الملف
          <select value={format} onChange={(e) => setFormat(e.target.value as 'pdf' | 'png')} className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-sky-400">
            <option value="pdf">PDF جاهز للطباعة</option>
            <option value="png">صورة PNG عالية الدقة</option>
          </select>
        </label>
      </div>
      <button onClick={run} disabled={running || !activeTemplate} className="btn-primary mt-6 bg-[#07152d]">{running ? `جارٍ التوليد (${progress?.done ?? 0}/${progress?.total ?? targets.length})...` : `توليد ${title} (${targets.length})`} <Award size={17} /></button>
      {progress && <p className="mt-3 text-xs font-bold text-slate-500">الملف الحالي: {progress.current}</p>}
      <p className="mt-3 text-xs leading-6 text-slate-500">لا يمكن توليد شهادة أو بادج لمشارك غير مقبول. تُحفظ الملفات في مخزن خاص وتُسجَّل الأرقام الفريدة تلقائياً مع سجل العملية.</p>
    </div>
    <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-200 p-5"><h2 className="font-black">سجل {title} ({records.length})</h2></div>
      <div className="overflow-x-auto"><table className="w-full min-w-[800px] text-right text-sm">
        <thead className="bg-slate-50 text-xs text-slate-500"><tr>{['الرقم', 'المشارك', 'الحالة', 'تاريخ التوليد', ''].map((head) => <th key={head} className="px-5 py-4 font-black">{head}</th>)}</tr></thead>
        <tbody>{records.map((record) => {
          const participant = participants.find((item) => item.id === record.participant_id);
          const generated = record.status === 'GENERATED';
          return <tr key={record.id} className="border-t border-slate-100">
            <td className="px-5 py-4 font-black text-sky-700">{record[numberColumn as keyof typeof record] as string}</td>
            <td className="px-5 py-4 font-bold">{participant ? `${participant.first_name} ${participant.last_name}` : 'محذوف'}</td>
            <td className="px-5 py-4"><span className={`rounded-full border px-3 py-1 text-[11px] font-black ${generated ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-slate-200 bg-slate-50 text-slate-500'}`}>{generated ? 'صادرة' : 'لم تُنشأ'}</span></td>
            <td className="px-5 py-4 text-xs text-slate-500">{record.generated_at ? formatDate(record.generated_at) : '—'}</td>
            <td className="px-5 py-4">{generated && record.storage_path && <button onClick={async () => {
              const url = await getSignedUrl(kind === 'CERTIFICATE' ? 'participant-certificates' : 'participant-badges', record.storage_path!);
              if (url) window.open(url, '_blank'); else setMessage('تعذر فتح الملف.');
            }} className="rounded-lg p-2 text-slate-400 hover:bg-sky-50 hover:text-sky-700"><Download size={18} /></button>}</td>
          </tr>;
        })}</tbody>
      </table>{records.length === 0 && <div className="py-16 text-center text-sm text-slate-500">لا توجد سجلات بعد.</div>}</div>
    </div>
  </div>;
}

async function generateForTargets(options: {
  targets: Array<{ participant: Participant; team: Team | null; certificateNumber?: string | null; badgeNumber?: string | null }>;
  kind: 'CERTIFICATE' | 'BADGE';
  template: DesignTemplate | null;
  format: 'pdf' | 'png';
  onProgress: (done: number, total: number, current: string) => void;
}) {
  return generateForParticipants(options);
}

function TemplatesTab({ templates, setTemplates, setMessage }: { templates: DesignTemplate[]; setTemplates: (templates: DesignTemplate[]) => void; setMessage: (message: string) => void }) {
  const [editing, setEditing] = useState<DesignTemplate | null>(null);
  const savePlacement = async (template: DesignTemplate) => {
    const { error } = await supabase.from('design_templates').update({ placement_config: template.placement_config, template_name: template.template_name }).eq('id', template.id);
    if (error) { setMessage('تعذر حفظ القالب.'); return; }
    setMessage('تم حفظ مواضع النصوص في القالب.');
    const { data } = await supabase.from('design_templates').select('*');
    setTemplates((data ?? []) as DesignTemplate[]);
    setEditing(null);
  };
  return <div className="space-y-4">
    {templates.map((template) => {
      const fields = Object.entries(template.placement_config ?? {});
      return <div key={template.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div><div className="font-black">{template.template_name}</div><div className="mt-1 text-xs text-slate-500">{template.template_type === 'CERTIFICATE' ? 'قالب الشهادة' : 'قالب البادج'} · الإصدار {template.version}</div></div>
          <div className="flex gap-2">
            <button onClick={() => setEditing(editing?.id === template.id ? null : template)} className="btn-ghost px-4 py-2 text-sm"><Palette size={16} /> تعديل المواضع</button>
            <button onClick={async () => {
              const url = await getSignedUrl('design-templates', template.storage_path);
              if (url) window.open(url, '_blank'); else setMessage('تعذر فتح القالب من المخزن.');
            }} className="btn-ghost px-4 py-2 text-sm"><Eye size={16} /> معاينة</button>
          </div>
        </div>
        {editing?.id === template.id && <div className="mt-5 border-t border-slate-200 pt-5">
          <p className="mb-4 text-xs leading-6 text-slate-500">حدّد موضع كل نص كنسبة مئوية (0-100) من عرض وارتفاع الصفحة، وحجم الخط بالنقاط. النصوص تُرسم من اليمين إلى اليسار.</p>
          <div className="grid gap-4 sm:grid-cols-3">
            {fields.map(([key, field]) => <div key={key} className="rounded-xl bg-slate-50 p-3">
              <div className="mb-2 text-xs font-black text-slate-700">{placementLabel(key)}</div>
              {(['x', 'y', 'size'] as const).map((axis) => <label key={axis} className="mb-2 block text-xs font-bold text-slate-500">{axis === 'x' ? 'الموضع الأفقي' : axis === 'y' ? 'الموضع الرأسي' : 'حجم الخط'}
                <input type="number" min={0} max={axis === 'size' ? 200 : 100} value={field[axis]} onChange={(event) => setEditing({ ...editing, placement_config: { ...editing.placement_config, [key]: { ...field, [axis]: Number(event.target.value) } } })} className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-1.5 text-sm outline-none focus:border-sky-400" />
              </label>)}
            </div>)}
          </div>
          <div className="mt-4 flex gap-2"><button onClick={() => savePlacement(editing)} className="btn-primary bg-[#07152d] px-5 py-2.5 text-sm">حفظ التعديلات</button><button onClick={() => setEditing(null)} className="btn-ghost px-5 py-2.5 text-sm">إلغاء</button></div>
        </div>}
      </div>;
    })}
    {templates.length === 0 && <div className="rounded-2xl border border-slate-200 bg-white py-16 text-center text-sm text-slate-500 shadow-sm">لا توجد قوالب. أضف القوالب الرسمية إلى مخزن design-templates ثم سجّلها في جدول design_templates.</div>}
  </div>;
}

function placementLabel(key: string): string {
  const map: Record<string, string> = {
    name: 'الاسم الكامل', certificate_number: 'رقم الشهادة', date: 'التاريخ', registration_number: 'رقم التسجيل', team_name: 'اسم الفريق', role: 'الصفة',
  };
  return map[key] ?? key;
}

function SettingsTab({ settings, setSettings, setMessage }: { settings: SiteSettings; setSettings: (settings: SiteSettings) => void; setMessage: (message: string) => void }) {
  const [saving, setSaving] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const save = async () => {
    setSaving(true);
    const { error } = await supabase.from('site_settings').update({
      registration_open_at: settings.registration_open_at, registration_close_at: settings.registration_close_at,
      registration_enabled: settings.registration_enabled, competition_start_at: settings.competition_start_at,
      competition_end_at: settings.competition_end_at, countdown_enabled: settings.countdown_enabled,
      team_min_members: settings.team_min_members, team_max_members: settings.team_max_members,
    }).eq('id', settings.id);
    setMessage(error ? 'تعذر حفظ الإعدادات.' : 'تم تحديث الإعدادات بنجاح.');
    setSaving(false);
  };
  const changePassword = async () => {
    if (newPassword.length < 8) { setMessage('كلمة المرور يجب أن تحتوي على 8 أحرف على الأقل.'); return; }
    setSavingPassword(true);
    const result = await supabase.auth.updateUser({ password: newPassword });
    setMessage(result.error ? 'تعذر تغيير كلمة المرور.' : 'تم تغيير كلمة المرور بنجاح.');
    if (!result.error) setNewPassword('');
    setSavingPassword(false);
  };
  return <div className="max-w-3xl rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
    <h2 className="text-xl font-black">إعدادات التسجيل والمسابقة</h2>
    <p className="mt-2 text-sm text-slate-500">أي تعديل ينعكس على الموقع العام وعلى التحقق من الخادم.</p>
    <div className="mt-6 grid gap-5 sm:grid-cols-2">
      <AdminDate label="فتح التسجيل" value={settings.registration_open_at} onChange={(value) => setSettings({ ...settings, registration_open_at: value })} />
      <AdminDate label="إغلاق التسجيل" value={settings.registration_close_at} onChange={(value) => setSettings({ ...settings, registration_close_at: value })} />
      <AdminDate label="انطلاق المسابقة" value={settings.competition_start_at} onChange={(value) => setSettings({ ...settings, competition_start_at: value })} />
      <AdminDate label="اختتام المسابقة" value={settings.competition_end_at} onChange={(value) => setSettings({ ...settings, competition_end_at: value })} />
      <label className="block text-sm font-bold text-slate-700">الحد الأدنى لأعضاء الفريق (بالقائد)
        <input type="number" min={2} max={20} value={settings.team_min_members} onChange={(e) => setSettings({ ...settings, team_min_members: Number(e.target.value) })} className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-sky-400" />
      </label>
      <label className="block text-sm font-bold text-slate-700">الحد الأقصى لأعضاء الفريق (بالقائد)
        <input type="number" min={2} max={20} value={settings.team_max_members} onChange={(e) => setSettings({ ...settings, team_max_members: Number(e.target.value) })} className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-sky-400" />
      </label>
    </div>
    <div className="mt-6 space-y-3">
      <label className="flex items-center justify-between rounded-xl border border-slate-200 p-4"><span><b className="block text-sm">التسجيلات مفتوحة</b><small className="text-xs text-slate-500">يتحقق الخادم أيضاً من التاريخ المحدد أعلاه.</small></span><input type="checkbox" checked={settings.registration_enabled} onChange={(e) => setSettings({ ...settings, registration_enabled: e.target.checked })} className="h-5 w-5 accent-sky-600" /></label>
      <label className="flex items-center justify-between rounded-xl border border-slate-200 p-4"><span><b className="block text-sm">عرض العداد التنازلي</b><small className="text-xs text-slate-500">عداد حقيقي حتى موعد انطلاق المنافسة.</small></span><input type="checkbox" checked={settings.countdown_enabled} onChange={(e) => setSettings({ ...settings, countdown_enabled: e.target.checked })} className="h-5 w-5 accent-sky-600" /></label>
    </div>
    <button onClick={save} disabled={saving} className="btn-primary mt-7 bg-[#07152d]">{saving ? 'جارٍ الحفظ...' : 'حفظ الإعدادات'} <Settings2 size={17} /></button>
    <div className="mt-8 border-t border-slate-200 pt-7">
      <h3 className="font-black">إعدادات الحساب</h3>
      <div className="mt-4 flex flex-col gap-3 sm:flex-row">
        <input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="كلمة المرور الجديدة" className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm outline-none focus:border-sky-400" />
        <button onClick={changePassword} disabled={savingPassword} className="btn-primary bg-[#07152d]">{savingPassword ? 'جارٍ التحديث...' : 'تغيير كلمة المرور'} <LockKeyhole size={17} /></button>
      </div>
    </div>
  </div>;
}

function AdminDate({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const localValue = value ? new Date(value).toISOString().slice(0, 16) : '';
  return <div><label className="mb-2 block text-sm font-black">{label}</label><input type="datetime-local" value={localValue} onChange={(e) => onChange(new Date(e.target.value).toISOString())} className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm outline-none focus:border-sky-400" /></div>;
}

function exportCsv(rows: Participant[], filename: string, includeHeader = true, includeTeamColumns = false): void {
  const headers = ['رقم التسجيل', 'الاسم', 'اللقب', 'العمر', 'الجنس', 'الولاية', 'البلدية', 'الهاتف', 'البريد', 'نوع التسجيل', 'الفريق', 'الدور', 'الحالة', 'تاريخ التسجيل'];
  const body = rows.map((item) => {
    const team = item.team_id ? 'فريق' : 'فردي';
    return [item.registration_number, item.first_name, item.last_name, item.age, item.gender, item.wilaya, item.municipality, item.phone, item.email ?? '', item.registration_type === 'TEAM' ? 'جماعي' : 'فردي', team, item.is_team_leader ? 'قائد' : 'عضو', item.registration_status, item.created_at];
  });
  const allRows = includeHeader ? [headers, ...body] : body;
  const csv = '\ufeff' + allRows.map((row) => row.map((value) => `"${String(value ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
  void includeTeamColumns;
}

export function AdminApp() {
  const [session, setSession] = useState<Session | null>(null);
  const [setupAvailable, setSetupAvailable] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let active = true;
    Promise.all([supabase.auth.getSession(), supabase.rpc('is_admin_setup_available')]).then(([sessionResult, setupResult]) => {
      if (!active) return;
      const nextSession = sessionResult.data.session;
      setSession(nextSession);
      setSetupAvailable(!nextSession && !setupResult.error && setupResult.data === true);
      setReady(true);
    });
    const { data: subscription } = supabase.auth.onAuthStateChange((_event, nextSession) => setSession(nextSession));
    return () => { active = false; subscription.subscription.unsubscribe(); };
  }, []);
  if (!ready) return <div dir="rtl" className="flex min-h-screen items-center justify-center bg-[#030b1b] text-sm font-bold text-sky-300">جارٍ التحقق من الجلسة...</div>;
  if (!session) return <AdminLogin allowSignup={setupAvailable} onSuccess={(nextSession) => { setSession(nextSession); setSetupAvailable(false); }} />;
  return <AdminDashboard onLogout={() => { void supabase.auth.signOut(); setSession(null); }} />;
}
