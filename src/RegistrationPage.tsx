import { ChangeEvent, FormEvent, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft, ArrowUpLeft, CheckCircle2, ClipboardCheck, FileCheck2, Printer,
  ShieldAlert, Trash2, UploadCloud, UserPlus, UserRound, UsersRound,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import type { MemberForm, Participant, SiteSettings } from '@/types';

const wilayas = ['أدرار', 'الشلف', 'الأغواط', 'أم البواقي', 'باتنة', 'بجاية', 'بسكرة', 'بشار', 'البليدة', 'البويرة', 'تمنراست', 'تبسة', 'تلمسان', 'تيارت', 'تيزي وزو', 'الجزائر', 'الجلفة', 'جيجل', 'سطيف', 'سعيدة', 'سكيكدة', 'سيدي بلعباس', 'عنابة', 'قالمة', 'قسنطينة', 'المدية', 'مستغانم', 'المسيلة', 'معسكر', 'ورقلة', 'وهران', 'البيض', 'إليزي', 'برج بوعريريج', 'بومرداس', 'الطارف', 'تندوف', 'تيسمسيلت', 'الوادي', 'خنشلة', 'سوق أهراس', 'تيبازة', 'ميلة', 'عين الدفلى', 'النعامة', 'عين تموشنت', 'غرداية', 'غليزان', 'تيميمون', 'برج باجي مختار', 'أولاد جلال', 'بني عباس', 'عين صالح', 'عين قزام', 'تقرت', 'جانت', 'المغير', 'المنيعة'];

interface LeaderForm extends MemberForm {
  email: string;
  wilaya: string;
  municipality: string;
}

const emptyMember: MemberForm = { first_name: '', last_name: '', birth_date: '', gender: '', phone: '', guardian_name: '', guardian_phone: '' };
const emptyLeader: LeaderForm = { ...emptyMember, email: '', wilaya: '', municipality: '' };

interface UploadSlot {
  participantKey: string;
  file: File | null;
}

interface SubmittedState {
  mode: 'INDIVIDUAL' | 'TEAM';
  participant?: Participant;
  team?: { id: string; team_registration_number: string; team_name: string; team_description: string | null; leader_id: string | null; registration_status: 'قيد المراجعة' | 'مقبول' | 'مرفوض'; admin_notes: string | null; created_at: string; updated_at: string };
  members: Participant[];
  uploadWarning: boolean;
}

function calculateAge(date: string): number {
  if (!date) return 0;
  const now = new Date();
  const birth = new Date(date);
  let age = now.getFullYear() - birth.getFullYear();
  const monthDiff = now.getMonth() - birth.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && now.getDate() < birth.getDate())) age -= 1;
  return Math.max(0, age);
}

function navigate(path: string): void { window.history.pushState({}, '', path); window.dispatchEvent(new PopStateEvent('popstate')); window.scrollTo(0, 0); }

function friendlyError(message?: string): string {
  if (message?.includes('مغلقة')) return 'التسجيلات مغلقة حالياً حسب التوقيت الرسمي.';
  if (message?.includes('سابق')) return 'يوجد تسجيل سابق بنفس البريد الإلكتروني أو رقم الهاتف.';
  if (message?.includes('النطاق')) return `عدد أعضاء الفريق خارج النطاق المسموح.`;
  if (message?.includes('قائد') && message?.includes('مسجل')) return 'قائد الفريق مسجل مسبقاً بنفس البريد أو الهاتف.';
  if (message?.includes('أعضاء') && message?.includes('مسجل')) return 'أحد الأعضاء مسجل مسبقاً بنفس البريد أو الهاتف.';
  if (message?.includes('ولي')) return 'بيانات الولي مطلوبة وكاملة لكل مشارك أقل من 18 سنة.';
  if (message?.includes('شروط')) return 'الموافقة على شروط المشاركة مطلوبة.';
  if (message?.includes('مكتملة')) return 'بيانات أحد أعضاء الفريق أو القائد غير مكتملة.';
  if (message?.includes('صالح') || message?.includes('صيغة')) return 'تحقق من صحة البريد الإلكتروني ورقم الهاتف.';
  return 'تعذر إتمام العملية حالياً. يرجى المحاولة مرة أخرى.';
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat('ar-DZ', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Algiers' }).format(new Date(value));
}

function Field({ label, type = 'text', value, onChange, required = false, placeholder = '', ltr = false }: { label: string; type?: string; value: string; onChange: (event: ChangeEvent<HTMLInputElement>) => void; required?: boolean; placeholder?: string; ltr?: boolean }) {
  return <div><label className="field-label">{label} {required && <span className="text-red-300">*</span>}</label><input className="field-input" style={ltr ? { direction: 'ltr', textAlign: 'right' } : undefined} type={type} value={value} onChange={onChange} placeholder={placeholder} /></div>;
}

function SelectField({ label, value, onChange, options, required = false }: { label: string; value: string; onChange: (event: ChangeEvent<HTMLSelectElement>) => void; options: string[]; required?: boolean }) {
  return <div><label className="field-label">{label} {required && <span className="text-red-300">*</span>}</label><select className="field-input" value={value} onChange={onChange}><option value="">اختر من القائمة</option>{options.map((option) => <option key={option} value={option}>{option}</option>)}</select></div>;
}

function FilePicker({ label, file, onFile, error }: { label: string; file: File | null; onFile: (file: File | null) => void; error?: string }) {
  return <div>
    <label className="field-label">{label} <span className="text-red-300">*</span></label>
    <label className="flex cursor-pointer items-center justify-center gap-3 rounded-xl border border-dashed border-gold-400/40 bg-black/10 p-5 text-center text-sm font-bold text-gold-100 transition hover:border-gold-400/70">
      <UploadCloud size={20} />{file ? `${file.name} (${Math.round(file.size / 1024)} KB)` : 'اضغط لاختيار الترخيص'}
      <input type="file" accept="application/pdf,image/jpeg,image/png" className="hidden" onChange={(event: ChangeEvent<HTMLInputElement>) => {
        const selected = event.target.files?.[0] ?? null;
        if (selected && selected.size <= 5242880 && ['application/pdf', 'image/jpeg', 'image/png'].includes(selected.type)) { onFile(selected); return; }
        onFile(null);
      }} />
    </label>
    {error && <p className="mt-2 text-xs font-bold text-red-300">{error}</p>}
  </div>;
}

export default function RegistrationPage({ settings }: { settings: SiteSettings }) {
  const [mode, setMode] = useState<'INDIVIDUAL' | 'TEAM'>('INDIVIDUAL');
  const [leader, setLeader] = useState<LeaderForm>(emptyLeader);
  const [members, setMembers] = useState<MemberForm[]>([]);
  const [teamName, setTeamName] = useState('');
  const [teamDescription, setTeamDescription] = useState('');
  const [termsConsent, setTermsConsent] = useState(false);
  const [files, setFiles] = useState<Record<string, File | null>>({});
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState<SubmittedState | null>(null);
  const age = calculateAge(leader.birth_date);
  const minMembers = Math.max(1, settings.team_min_members - 1);
  const maxMembers = Math.max(minMembers, settings.team_max_members - 1);
  const memberAges = useMemo(() => members.map((member) => calculateAge(member.birth_date)), [members]);

  useEffect(() => { setMembers((current) => current.slice(0, maxMembers)); }, [maxMembers]);

  const updateLeader = (key: keyof LeaderForm, value: string) => setLeader((previous) => ({ ...previous, [key]: value }));
  const updateMember = (index: number, key: keyof MemberForm, value: string) => setMembers((current) => current.map((member, memberIndex) => (memberIndex === index ? { ...member, [key]: value } : member)));

  const validate = (): boolean => {
    if (!leader.first_name.trim() || !leader.last_name.trim() || !leader.birth_date || !leader.gender || !leader.phone.trim() || !leader.email.trim()) { setError('يرجى إكمال بيانات قائد التسجيل.'); return false; }
    if (!/^0[567]\d{8}$/.test(leader.phone.trim())) { setError('رقم الهاتف يجب أن يبدأ بـ 05 أو 06 أو 07 ويتكون من 10 أرقام.'); return false; }
    if (!/^\S+@\S+\.\S+$/.test(leader.email.trim())) { setError('صيغة البريد الإلكتروني غير صحيحة.'); return false; }
    if (age < 15) { setError('يشترط أن يكون عمر المشارك 15 سنة فأكثر.'); return false; }
    if (age < 18 && (!leader.guardian_name.trim() || !/^0[567]\d{8}$/.test(leader.guardian_phone.trim()))) { setError('اسم ورقم هاتف الولي مطلوبان للقاصر.'); return false; }
    if (mode === 'INDIVIDUAL') {
      if (age < 18 && !files['leader']) { setError('ترخيص الولي إلزامي للمشاركين أقل من 18 سنة.'); return false; }
    } else {
      if (!teamName.trim()) { setError('اسم الفريق مطلوب.'); return false; }
      if (members.length + 1 < settings.team_min_members || members.length + 1 > settings.team_max_members) { setError(`عدد أعضاء الفريق يجب أن يكون بين ${settings.team_min_members} و${settings.team_max_members} أعضاء (بما في ذلك القائد).`); return false; }
      for (let index = 0; index < members.length; index += 1) {
        const member = members[index];
        const memberAge = memberAges[index];
        if (!member.first_name.trim() || !member.last_name.trim() || !member.birth_date || !member.gender || !member.phone.trim()) { setError(`يرجى إكمال بيانات العضو رقم ${index + 2}.`); return false; }
        if (!/^0[567]\d{8}$/.test(member.phone.trim())) { setError(`رقم هاتف العضو رقم ${index + 2} غير صحيح.`); return false; }
        if (memberAge < 15) { setError(`العمر أقل من 15 سنة عند العضو رقم ${index + 2}.`); return false; }
        if (memberAge < 18 && (!member.guardian_name.trim() || !/^0[567]\d{8}$/.test(member.guardian_phone.trim()))) { setError(`بيانات ولي العضو رقم ${index + 2} مطلوبة.`); return false; }
        if (memberAge < 18 && !files[`member-${index}`]) { setError(`ترخيص ولي العضو رقم ${index + 2} إلزامي.`); return false; }
        const leaderPhone = leader.phone.trim();
        const duplicatePhone = members.some((other, otherIndex) => otherIndex !== index && other.phone.trim() === member.phone.trim());
        if (member.phone.trim() === leaderPhone || duplicatePhone) { setError('لا يمكن تكرار رقم الهاتف بين أعضاء الفريق.'); return false; }
      }
      if (leader.phone.trim() === leader.email.trim()) { setError('تحقق من صحة البيانات.'); return false; }
    }
    if (!termsConsent) { setError('الموافقة على شروط المشاركة مطلوبة.'); return false; }
    setError('');
    return true;
  };

  const uploadGuardianFile = async (registrationNumber: string, email: string, phone: string, participantId: string, file: File): Promise<boolean> => {
    const extension = file.name.split('.').pop()?.toLowerCase() ?? 'pdf';
    const path = `pending/${registrationNumber}/${crypto.randomUUID()}.${extension}`;
    const upload = await supabase.storage.from('guardian-documents').upload(path, file, { contentType: file.type, upsert: false });
    if (upload.error) return false;
    const attach = await supabase.rpc('attach_participant_document', { p_participant_id: participantId, p_email: email, p_phone: phone, p_path: path });
    return !attach.error;
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (loading || !validate()) return;
    setLoading(true);
    setError('');
    if (mode === 'INDIVIDUAL') {
      const { data, error: submitError } = await supabase.rpc('public_submit_individual_registration', { p_payload: { ...leader, terms_consent: true } });
      const participant = (Array.isArray(data) ? data[0] : data) as Participant | null;
      if (submitError || !participant) { setError(friendlyError(submitError?.message)); setLoading(false); return; }
      let uploadWarning = false;
      const file = files['leader'];
      if (participant.age < 18 && file) {
        const ok = await uploadGuardianFile(participant.registration_number, participant.email ?? '', participant.phone, participant.id, file);
        uploadWarning = !ok;
      }
      setSubmitted({ mode: 'INDIVIDUAL', participant, members: [], uploadWarning });
      setLoading(false);
      window.scrollTo(0, 0);
      return;
    }
    const payload = {
      team_name: teamName.trim(),
      team_description: teamDescription.trim(),
      terms_consent: true,
      leader,
      members,
    };
    const { data, error: submitError } = await supabase.rpc('public_submit_team_registration', { p_payload: payload });
    if (submitError || !data) { setError(friendlyError(submitError?.message)); setLoading(false); return; }
    const result = data as { team: SubmittedState['team']; participants: Participant[] };
    const participants = result.participants ?? [];
    const leaderParticipant = participants.find((item) => item.is_team_leader);
    let uploadWarning = false;
    const leaderFile = files['leader'];
    if (leaderParticipant?.id && leaderParticipant.age < 18 && leaderFile) {
      const ok = await uploadGuardianFile(leaderParticipant.registration_number, leaderParticipant.email ?? '', leaderParticipant.phone, leaderParticipant.id, leaderFile);
      uploadWarning = uploadWarning || !ok;
    }
    for (let index = 0; index < members.length; index += 1) {
      const participant = participants.find((item) => !item.is_team_leader && item.registration_number === participants.filter((p) => !p.is_team_leader)[index]?.registration_number);
      const file = files[`member-${index}`];
      if (!participant?.id || participant.age >= 18 || !file) continue;
      const ok = await uploadGuardianFile(participant.registration_number, participant.email ?? '', participant.phone, participant.id, file);
      uploadWarning = uploadWarning || !ok;
    }
    setSubmitted({ mode: 'TEAM', team: result.team, members: participants, uploadWarning });
    setLoading(false);
    window.scrollTo(0, 0);
  };

  if (submitted) {
    const isTeam = submitted.mode === 'TEAM';
    const leaderParticipant = submitted.participant ?? submitted.members.find((item) => item.is_team_leader);
    return <div dir="rtl" className="min-h-screen bg-[#030b1b] px-5 py-12"><div className="mx-auto max-w-2xl">
      <div className="mb-8 flex items-center justify-between"><button onClick={() => navigate('/')} className="btn-ghost"><ArrowUpLeft size={17} /> الرئيسية</button><span className="text-sm font-black text-sky-300">تحدي المسار</span></div>
      <div className="receipt-print glass rounded-3xl border-emerald-400/20 p-6 text-center sm:p-12">
        <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-emerald-400/10 text-emerald-300"><CheckCircle2 size={45} /></div>
        <h1 className="mt-6 text-3xl font-black">{isTeam ? 'تم تسجيل فريقكم بنجاح، وتم استلام بيانات جميع الأعضاء' : 'تهانينا! تم استلام تسجيلك بنجاح'}</h1>
        <p className="mt-3 text-slate-400">الطلب الآن قيد المراجعة من طرف اللجنة المنظمة.</p>
        {isTeam && submitted.team && <div className="my-6 rounded-2xl border border-gold-400/25 bg-gold-400/5 p-5"><div className="text-xs font-bold text-slate-500">اسم الفريق</div><div className="mt-1 text-xl font-black text-gold-300">{submitted.team.team_name}</div><div className="mt-3 text-xs font-bold text-slate-500">رقم تسجيل الفريق</div><div className="mt-1 text-2xl font-black tracking-wider text-sky-300">{submitted.team.team_registration_number}</div></div>}
        <div className="my-6 rounded-2xl border border-sky-400/20 bg-sky-400/5 p-6"><div className="text-xs font-bold text-slate-500">{isTeam ? 'رقم تسجيل قائد الفريق' : 'رقم التسجيل الفريد'}</div><div className="mt-2 text-2xl font-black tracking-wider text-sky-300">{leaderParticipant?.registration_number}</div></div>
        {isTeam && <div className="my-6 text-right"><h2 className="mb-3 font-black text-white">أعضاء الفريق ({submitted.members.length})</h2><div className="space-y-2">{submitted.members.map((member) => <div key={member.id} className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 text-sm"><span className="font-black text-white">{member.first_name} {member.last_name}{member.is_team_leader && <span className="mr-2 rounded-full border border-gold-400/30 bg-gold-400/10 px-2 py-0.5 text-[10px] font-black text-gold-300">قائد الفريق</span>}</span><span className="font-bold text-sky-300">{member.registration_number}</span></div>)}</div></div>}
        {!isTeam && leaderParticipant && <div className="grid gap-4 text-right text-sm sm:grid-cols-2"><div><span className="text-slate-500">المشارك</span><p className="font-black text-white">{leaderParticipant.first_name} {leaderParticipant.last_name}</p></div><div><span className="text-slate-500">البريد الإلكتروني</span><p className="font-black text-white">{leaderParticipant.email}</p></div><div><span className="text-slate-500">تاريخ التسجيل</span><p className="font-black text-white">{formatDate(leaderParticipant.created_at)}</p></div><div><span className="text-slate-500">حالة الطلب</span><p className="mt-1 inline-flex rounded-full border border-amber-400/20 bg-amber-400/10 px-3 py-1 text-xs font-black text-amber-200">قيد المراجعة</p></div></div>}
        {submitted.uploadWarning && <div className="mt-6 rounded-xl border border-amber-400/20 bg-amber-400/10 p-3 text-sm font-bold text-amber-100">تم حفظ التسجيل، لكن تعذر رفع أحد تراخيص الولي. يرجى التواصل مع الإدارة.</div>}
        <div className="print-hidden mt-9 flex flex-col gap-3 sm:flex-row">
          <button onClick={() => window.print()} className="btn-primary flex-1"><Printer size={18} /> طباعة / حفظ الوصل PDF</button>
          <button onClick={() => navigate('/')} className="btn-ghost flex-1">العودة إلى الرئيسية</button>
        </div>
      </div>
    </div></div>;
  }

  return <div dir="rtl" className="min-h-screen bg-[#030b1b] py-8 sm:py-12"><div className="container-page">
    <div className="mb-8 flex items-center justify-between"><button onClick={() => navigate('/')} className="btn-ghost"><ArrowUpLeft size={17} /> العودة</button><span className="text-sm font-black text-sky-300">تحدي المسار — الطبعة الأولى</span></div>
    <div className="mx-auto max-w-4xl">
      <div className="mb-8 text-center"><span className="section-label"><ClipboardCheck size={15} /> التسجيل الإلكتروني</span><h1 className="text-3xl font-black sm:text-4xl">استمارة المشاركة في المسابقة الولائية للأمن السيبراني</h1><p className="mt-3 text-sky-300">اختر نوع التسجيل، ثم أكمل البيانات المطلوبة فقط.</p></div>
      <form onSubmit={submit} className="glass rounded-3xl p-5 sm:p-9">
        {error && <div className="mb-6 flex items-center gap-3 rounded-xl border border-red-400/20 bg-red-400/10 p-4 text-sm font-bold text-red-100"><ShieldAlert size={19} /> {error}</div>}
        <div className="mb-8 grid gap-3 sm:grid-cols-2">
          {([['INDIVIDUAL', 'تسجيل فردي', 'المشاركة باسمك كمشارك مستقل.', UserRound], ['TEAM', 'تسجيل فريق', 'أنت قائد الفريق، وتضيف بيانات أعضائه.', UsersRound]] as Array<['INDIVIDUAL' | 'TEAM', string, string, typeof UserRound]>).map(([value, title, description, Icon]) => <button type="button" key={value} onClick={() => { setMode(value); setError(''); }} className={`rounded-2xl border p-5 text-right transition ${mode === value ? 'border-sky-400/60 bg-sky-400/10' : 'border-white/10 bg-white/[0.02] hover:border-sky-400/30'}`}><Icon size={24} className={`mb-3 ${mode === value ? 'text-sky-300' : 'text-slate-400'}`} /><div className="font-black text-white">{title}</div><p className="mt-1 text-xs leading-5 text-slate-400">{description}</p></button>)}
        </div>

        <FormSection title={mode === 'TEAM' ? 'بيانات قائد الفريق' : 'المعلومات الشخصية'} icon={<UserRound size={19} />}>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="الاسم" value={leader.first_name} onChange={(e) => updateLeader('first_name', e.target.value)} required />
            <Field label="اللقب" value={leader.last_name} onChange={(e) => updateLeader('last_name', e.target.value)} required />
            <Field label="تاريخ الميلاد" type="date" value={leader.birth_date} onChange={(e) => updateLeader('birth_date', e.target.value)} required />
            <div><label className="field-label">العمر</label><div className="field-input flex items-center text-sky-300">{age ? `${age} سنة` : 'يُحسب تلقائياً'}</div></div>
            <SelectField label="الجنس" value={leader.gender} onChange={(e) => updateLeader('gender', e.target.value)} options={['ذكر', 'أنثى']} required />
            <SelectField label="الولاية" value={leader.wilaya} onChange={(e) => updateLeader('wilaya', e.target.value)} options={wilayas} required />
            <Field label="البلدية" value={leader.municipality} onChange={(e) => updateLeader('municipality', e.target.value)} required />
            <Field label="رقم الهاتف" type="tel" placeholder="05 أو 06 أو 07xxxxxxxx" value={leader.phone} onChange={(e) => updateLeader('phone', e.target.value)} required ltr />
            <Field label="البريد الإلكتروني" type="email" value={leader.email} onChange={(e) => updateLeader('email', e.target.value)} required />
          </div>
          {age > 0 && age < 18 && <div className="mt-5 rounded-2xl border border-gold-400/25 bg-gold-400/10 p-5"><div className="mb-4 flex gap-3"><ShieldAlert className="shrink-0 text-gold-300" /><div><h3 className="font-black text-gold-100">ترخيص الولي إلزامي</h3><p className="mt-1 text-xs leading-6 text-gold-100/70">يشمل الموافقة على المشاركة والإقامة والنقل. PDF أو JPG أو PNG، بحد أقصى 5MB.</p></div></div><div className="grid gap-5 sm:grid-cols-2"><Field label="اسم الولي" value={leader.guardian_name} onChange={(e) => updateLeader('guardian_name', e.target.value)} required /><Field label="رقم هاتف الولي" type="tel" value={leader.guardian_phone} onChange={(e) => updateLeader('guardian_phone', e.target.value)} required ltr /></div><div className="mt-5"><FilePicker label="ترخيص ولي أمر القائد" file={files['leader'] ?? null} onFile={(file) => setFiles((current) => ({ ...current, leader: file }))} /></div></div>}
        </FormSection>

        {mode === 'TEAM' && <FormSection title="بيانات الفريق" icon={<UsersRound size={19} />}>
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="اسم الفريق" value={teamName} onChange={(e) => setTeamName(e.target.value)} required placeholder="مثال: فريق درع المسار" />
            <Field label="وصف الفريق (اختياري)" value={teamDescription} onChange={(e) => setTeamDescription(e.target.value)} placeholder="سطر قصير عن فريقكم" />
          </div>
          <p className="mt-4 rounded-xl border border-sky-400/15 bg-sky-400/5 p-4 text-sm leading-7 text-slate-300">يُسجَّل القائد تلقائياً كعضو أول. يمكن إضافة ما بين <b className="text-sky-300">{minMembers}</b> و<b className="text-sky-300">{maxMembers}</b> أعضاء إضافيين حسب قواعد المسابقة.</p>
          <div className="mt-5 space-y-4">
            {members.map((member, index) => {
              const memberAge = memberAges[index];
              return <div key={index} className="rounded-2xl border border-white/10 bg-white/[0.02] p-5">
                <div className="mb-4 flex items-center justify-between"><h3 className="font-black text-white">العضو {index + 2}</h3>{members.length > minMembers && <button type="button" onClick={() => setMembers((current) => current.filter((_, i) => i !== index))} className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-black text-red-300 transition hover:bg-red-400/10"><Trash2 size={14} /> إزالة</button>}</div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="الاسم" value={member.first_name} onChange={(e) => updateMember(index, 'first_name', e.target.value)} required />
                  <Field label="اللقب" value={member.last_name} onChange={(e) => updateMember(index, 'last_name', e.target.value)} required />
                  <Field label="تاريخ الميلاد" type="date" value={member.birth_date} onChange={(e) => updateMember(index, 'birth_date', e.target.value)} required />
                  <div><label className="field-label">العمر</label><div className="field-input flex items-center text-sky-300">{memberAge ? `${memberAge} سنة` : 'يُحسب تلقائياً'}</div></div>
                  <SelectField label="الجنس" value={member.gender} onChange={(e) => updateMember(index, 'gender', e.target.value)} options={['ذكر', 'أنثى']} required />
                  <Field label="رقم الهاتف" type="tel" value={member.phone} onChange={(e) => updateMember(index, 'phone', e.target.value)} required ltr />
                </div>
                {memberAge > 0 && memberAge < 18 && <div className="mt-4 rounded-xl border border-gold-400/25 bg-gold-400/10 p-4"><div className="grid gap-4 sm:grid-cols-2"><Field label="اسم الولي" value={member.guardian_name} onChange={(e) => updateMember(index, 'guardian_name', e.target.value)} required /><Field label="رقم هاتف الولي" type="tel" value={member.guardian_phone} onChange={(e) => updateMember(index, 'guardian_phone', e.target.value)} required ltr /></div><div className="mt-4"><FilePicker label={`ترخيص ولي أمر العضو ${index + 2}`} file={files[`member-${index}`] ?? null} onFile={(file) => setFiles((current) => ({ ...current, [`member-${index}`]: file }))} /></div></div>}
              </div>;
            })}
          </div>
          {members.length < maxMembers && <button type="button" onClick={() => setMembers((current) => [...current, { ...emptyMember }])} className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-sky-400/40 bg-sky-400/5 p-4 font-black text-sky-300 transition hover:bg-sky-400/10"><UserPlus size={19} /> إضافة عضو جديد</button>}
        </FormSection>}

        <div className="mt-8 border-t border-white/10 pt-6">
          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-white/10 bg-white/[0.02] p-4 text-sm font-bold leading-6 text-slate-200"><input type="checkbox" checked={termsConsent} onChange={(event) => setTermsConsent(event.target.checked)} className="mt-1 accent-sky-400" /><span>أوافق على شروط المشاركة والنظام الداخلي وميثاق المسابقة وسياسة الخصوصية. <b className="text-red-300">*</b></span></label>
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-sky-400/15 bg-sky-400/5 p-4 text-sm leading-7 text-slate-300"><FileCheck2 size={18} className="shrink-0 text-sky-300" /> بعد الإرسال سيظهر رقم تسجيل فريد، وتكون حالة الطلب قيد المراجعة إلى حين دراسة الملف من اللجنة.</div>
          <button type="submit" disabled={loading} className="btn-primary mt-6 w-full sm:w-auto">{loading ? 'جارٍ إرسال الطلب...' : mode === 'TEAM' ? 'إرسال تسجيل الفريق' : 'إرسال التسجيل'} <CheckCircle2 size={18} /></button>
        </div>
      </form>
    </div>
  </div></div>;
}

function FormSection({ title, icon, children }: { title: string; icon: React.ReactNode; children: React.ReactNode }) {
  return <section className="mb-8"><div className="mb-5 flex items-center gap-3 border-b border-white/10 pb-4"><span className="text-sky-300">{icon}</span><h2 className="text-xl font-black">{title}</h2></div>{children}</section>;
}
