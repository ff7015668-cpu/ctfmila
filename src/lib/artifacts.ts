import { jsPDF } from 'jspdf';
import { zipSync, type Zippable } from 'fflate';
import { supabase } from '@/lib/supabase';
import type { DesignTemplate, Participant, PlacementField, Team } from '@/types';

export interface ArtifactTarget {
  participant: Participant;
  team?: Team | null;
  certificateNumber?: string | null;
  badgeNumber?: string | null;
}

export interface ArtifactResult {
  participantId: string;
  name: string;
  number: string;
  path: string;
  blob: Blob;
  filename: string;
}

const CERT_BUCKET = 'participant-certificates';
const BADGE_BUCKET = 'participant-badges';
const TEMPLATE_BUCKET = 'design-templates';
const CERT_PUBLIC_PATH = '/شهادة_مشاركة_–_تحدي_المسار_2026.pdf';
const BADGE_PUBLIC_PATH = '/بطاقة_تعريف_المشارك.pdf';

let pdfjsModule: typeof import('pdfjs-dist') | null = null;
async function loadPdfjs() {
  if (!pdfjsModule) {
    pdfjsModule = await import('pdfjs-dist');
    pdfjsModule.GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();
  }
  return pdfjsModule;
}

async function loadPdfBytes(source: string): Promise<Uint8Array> {
  if (source.startsWith('/')) {
    const response = await fetch(source);
    if (!response.ok) throw new Error('تعذر تحميل القالب');
    return new Uint8Array(await response.arrayBuffer());
  }
  const signed = await supabase.storage.from(TEMPLATE_BUCKET).createSignedUrl(source, 600);
  if (signed.error || !signed.data?.signedUrl) throw new Error('تعذر قراءة القالب من المخزن');
  const response = await fetch(signed.data.signedUrl);
  if (!response.ok) throw new Error('تعذر تحميل القالب');
  return new Uint8Array(await response.arrayBuffer());
}

async function renderTemplateToCanvas(bytes: Uint8Array, page: number): Promise<HTMLCanvasElement> {
  const pdfjs = await loadPdfjs();
  const doc = await pdfjs.getDocument({ data: bytes.slice() }).promise;
  const pdfPage = await doc.getPage(page);
  const scale = 3;
  const viewport = pdfPage.getViewport({ scale });
  const canvas = document.createElement('canvas');
  canvas.width = Math.floor(viewport.width);
  canvas.height = Math.floor(viewport.height);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('تعذر تهيئة الرسم');
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  await pdfPage.render({ canvas, canvasContext: context, viewport }).promise;
  pdfjs.getDocument({ data: bytes.slice() }).destroy();
  return canvas;
}

function drawFields(canvas: HTMLCanvasElement, config: Record<string, PlacementField>, values: Record<string, string>): void {
  const context = canvas.getContext('2d');
  if (!context) return;
  context.direction = 'rtl';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  for (const [key, field] of Object.entries(config)) {
    const text = values[key];
    if (!text || !field) continue;
    context.font = `700 ${field.size}px Tahoma, Arial, sans-serif`;
    context.fillStyle = '#0d2344';
    context.fillText(text, (field.x / 100) * canvas.width, (field.y / 100) * canvas.height);
  }
}

function canvasToBlob(canvas: HTMLCanvasElement, type: 'image/png' | 'application/pdf'): Promise<Blob> {
  return new Promise((resolve, reject) => {
    if (type === 'image/png') {
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('تعذر توليد الصورة'))), 'image/png');
      return;
    }
    const pdf = new jsPDF({ orientation: canvas.width >= canvas.height ? 'landscape' : 'portrait', unit: 'px', format: [canvas.width, canvas.height] });
    pdf.addImage(canvas.toDataURL('image/png'), 'PNG', 0, 0, canvas.width, canvas.height);
    resolve(pdf.output('blob'));
  });
}

async function buildArtifact(
  template: DesignTemplate | null,
  fallbackPath: string,
  values: Record<string, string>,
  filenameBase: string,
  kind: 'CERTIFICATE' | 'BADGE'
): Promise<{ pdf: Blob; png: Blob; canvas: HTMLCanvasElement }> {
  const bytes = await loadPdfBytes(template?.storage_path ?? fallbackPath);
  const canvas = await renderTemplateToCanvas(bytes, 1);
  drawFields(canvas, template?.placement_config ?? {}, values);
  const pdf = await canvasToBlob(canvas, 'application/pdf');
  const png = await canvasToBlob(canvas, 'image/png');
  void kind;
  return { pdf, png, canvas };
}

export function certificateValues(target: ArtifactTarget): Record<string, string> {
  const { participant, team, certificateNumber } = target;
  return {
    name: `${participant.first_name} ${participant.last_name}`,
    certificate_number: certificateNumber ?? '',
    date: new Intl.DateTimeFormat('ar-DZ', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Algiers' }).format(new Date()),
    team_name: team?.team_name ?? '',
    registration_number: participant.registration_number
  };
}

export function badgeValues(target: ArtifactTarget): Record<string, string> {
  const { participant, team, badgeNumber } = target;
  return {
    name: `${participant.first_name} ${participant.last_name}`,
    registration_number: participant.registration_number,
    team_name: team?.team_name ?? 'مشاركة فردية',
    role: participant.is_team_leader ? 'قائد الفريق' : team ? 'عضو فريق' : 'مشارك فردي',
    badge_number: badgeNumber ?? ''
  };
}

export async function ensureArtifactRecords(participantIds: string[], kind: 'CERTIFICATE' | 'BADGE'): Promise<Map<string, { number: string }>> {
  const table = kind === 'CERTIFICATE' ? 'certificate_records' : 'badge_records';
  const numberColumn = kind === 'CERTIFICATE' ? 'certificate_number' : 'badge_number';
  const existing = await supabase.from(table).select(`participant_id, ${numberColumn}`).in('participant_id', participantIds);
  const map = new Map<string, { number: string }>();
  for (const row of (existing.data ?? []) as Array<{ participant_id: string } & Record<string, string>>) {
    map.set(row.participant_id, { number: row[numberColumn] });
  }
  return map;
}

export async function generateForParticipants(options: {
  targets: ArtifactTarget[];
  kind: 'CERTIFICATE' | 'BADGE';
  template: DesignTemplate | null;
  format: 'pdf' | 'png';
  onProgress?: (done: number, total: number, current: string) => void;
}): Promise<ArtifactResult[]> {
  const { targets, kind, template, format, onProgress } = options;
  const bucket = kind === 'CERTIFICATE' ? CERT_BUCKET : BADGE_BUCKET;
  const folder = kind === 'CERTIFICATE' ? 'certificates' : 'badges';
  const results: ArtifactResult[] = [];
  let done = 0;
  for (const target of targets) {
    const { participant } = target;
    const values = kind === 'CERTIFICATE' ? certificateValues(target) : badgeValues(target);
    const { pdf, png } = await buildArtifact(template, kind === 'CERTIFICATE' ? CERT_PUBLIC_PATH : BADGE_PUBLIC_PATH, values, participant.registration_number, kind);
    const blob = format === 'pdf' ? pdf : png;
    const filename = `${participant.registration_number}-${kind.toLowerCase()}.${format}`;
    const path = `${folder}/${participant.id}/${crypto.randomUUID()}.${format}`;
    const upload = await supabase.storage.from(bucket).upload(path, blob, { contentType: format === 'pdf' ? 'application/pdf' : 'image/png', upsert: false });
    if (upload.error) throw new Error(`تعذر حفظ ملف ${participant.first_name} ${participant.last_name}`);
    const record = await supabase.rpc('record_generated_artifact', { p_artifact_type: kind, p_participant_id: participant.id, p_storage_path: path, p_template_version: template?.version ?? '2026.1' });
    if (record.error) throw new Error(`تعذر تسجيل الملف لـ ${participant.registration_number}`);
    const number = (record.data as { number?: string } | null)?.number ?? '';
    results.push({ participantId: participant.id, name: `${participant.first_name} ${participant.last_name}`, number, path, blob, filename });
    done += 1;
    onProgress?.(done, targets.length, participant.registration_number);
  }
  return results;
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export async function downloadZip(files: Array<{ name: string; blob: Blob }>, zipName: string): Promise<void> {
  const entries: Zippable = {};
  for (const file of files) {
    entries[file.name] = new Uint8Array(await file.blob.arrayBuffer());
  }
  const zipped = zipSync(entries);
  downloadBlob(new Blob([zipped], { type: 'application/zip' }), zipName);
}

export async function getSignedUrl(bucket: string, path: string, expires = 3600): Promise<string | null> {
  const result = await supabase.storage.from(bucket).createSignedUrl(path, expires);
  return result.data?.signedUrl ?? null;
}

export async function loadTemplates(): Promise<DesignTemplate[]> {
  const result = await supabase.from('design_templates').select('*').order('template_type');
  return (result.data ?? []) as DesignTemplate[];
}
