import { createClientFromRequest } from 'npm:@base44/sdk@0.8.54';
import { Image } from 'npm:imagescript@1.3.0';

/* Selective text recognition for tote photos.
   Only photos staff explicitly flag become 'pending'. The OCR workflow calls `process` once per
   pending photo; a failed photo is never retried automatically. Results live on the photo record,
   so they follow it through grouping, separating and moves. Original text is never overwritten. */
const VERSION = 'ocr-v1';
const HEX = /^[a-f0-9]{24}$/i;
const STALE_MS = 10 * 60_000;
const KINDS = new Set(['part_number', 'manufacturer', 'serial', 'other']);
const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const reply = (b, s = 200) => Response.json(b, { status: s });

const PROMPT = `You are reading a photograph of a physical part or object in a Porsche restoration shop.
Transcribe ONLY text that is actually visible in the image: stamped, cast, printed or handwritten markings, labels, tags and packaging.
Rules:
- Copy characters exactly as shown, keeping their spacing, dots and dashes. Do not correct, complete or guess characters you cannot read.
- Never invent part numbers. If no text is legible, return an empty text and no identifiers.
- identifiers: each distinct marking that looks like a part number, manufacturer or brand name, serial number, or other code. kind is one of part_number, manufacturer, serial, other. These are candidates only.
- text: all legible text, one line per line of text in the image.`;

const SCHEMA = {
  type: 'object',
  properties: {
    text: { type: 'string' },
    identifiers: { type: 'array', items: { type: 'object', properties: { value: { type: 'string' }, kind: { type: 'string' } } } },
  },
};

const searchIndex = (p) => [norm(p.ocr_text), norm(p.ocr_corrected_text), ...(p.ocr_identifiers || []).map((i) => i.normalized)]
  .filter(Boolean).join(' ').slice(0, 20000) || null;

function cleanIdentifiers(list) {
  const seen = new Set();
  const out = [];
  for (const i of Array.isArray(list) ? list : []) {
    const value = String(i?.value || '').trim().slice(0, 120);
    const n = norm(value);
    if (n.length < 2 || seen.has(n)) continue;
    seen.add(n);
    out.push({ value, kind: KINDS.has(i?.kind) ? i.kind : 'other', normalized: n });
    if (out.length >= 40) break;
  }
  return out;
}

async function isStaff(db, user) {
  if (user.role === 'admin') return true;
  const members = await db.entities.TeamMember.filter({ user_id: user.id });
  return members.some((m) => m.is_achtung_kraft_member === true && m.active !== false);
}

const requestable = (p) => {
  if (!p || p.archived) return false;
  if (!p.ocr_status || p.ocr_status === 'not_requested' || p.ocr_status === 'failed') return true;
  // A run that crashed mid-way, or a request whose run never started (e.g. during a redeploy),
  // can be retried by hand after a while. Never retried automatically.
  if (p.ocr_status === 'processing') return Date.now() - Date.parse(p.ocr_started_at || 0) > STALE_MS;
  return p.ocr_status === 'pending' && Date.now() - Date.parse(p.ocr_requested_at || 0) > STALE_MS;
};

const OCR_EDGE = 3000;

/** Uploads to private storage with fetch (the SDK upload stalls later calls in the same request). */
async function uploadPrivateDirect(req, file) {
  const h = (n) => req.headers.get(n);
  const api = h('Base44-Api-Url') || 'https://base44.app', appId = h('Base44-App-Id');
  const headers = { 'X-App-Id': appId, Authorization: h('Base44-Service-Authorization') };
  if (h('Authorization')) headers['on-behalf-of'] = h('Authorization');
  if (h('Base44-State')) headers['Base44-State'] = h('Base44-State');
  if (['dev', 'prod'].includes(h('X-Data-Env'))) headers['X-Data-Env'] = h('X-Data-Env');
  const form = new FormData();
  form.append('file', file, file.name);
  const res = await fetch(`${api}/api/apps/${appId}/integration-endpoints/Core/UploadPrivateFile`, { method: 'POST', headers, body: form, signal: AbortSignal.timeout(60000) });
  const data = await res.json().catch(() => null);
  if (!res.ok || !data?.file_uri) throw new Error('Could not store the converted image');
  return data.file_uri;
}

/** HEIC original -> private JPEG up to 3000px on the long edge, made only for a requested photo. */
async function convertHeic(db, req, photo) {
  const { signed_url } = await db.integrations.Core.CreateFileSignedUrl({ file_uri: photo.file_uri, expires_in: 120 });
  const res = await fetch(signed_url, { signal: AbortSignal.timeout(60000) });
  if (!res.ok) throw new Error('Original photo unavailable');
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (bytes.length > 40 * 1024 * 1024) throw new Error('Photo too large to convert');
  const { default: decode } = await import('npm:heic-decode@2.0.0');
  const { width, height, data } = await decode({ buffer: bytes }); // libheif applies stored rotation
  let img = new Image(width, height);
  img.bitmap.set(data);
  const scale = Math.min(1, OCR_EDGE / Math.max(width, height));
  if (scale < 1) img = img.resize(Math.round(width * scale), Math.round(height * scale));
  const jpg = await img.encodeJPEG(90);
  const base = (photo.original_file_name || 'photo').replace(/\.[^.]+$/, '').slice(0, 80);
  return await uploadPrivateDirect(req, new File([jpg], `${base}-ocr.jpg`, { type: 'image/jpeg' }));
}

async function process(db, req, photoId) {
  const [photo] = await db.entities.StoredPropertyPhoto.filter({ id: photoId });
  if (!photo || photo.archived || photo.ocr_status !== 'pending') return { skipped: true };
  // Claim once: only one run moves pending -> processing, so duplicate triggers never pay twice.
  const claim = await db.entities.StoredPropertyPhoto.updateMany(
    { id: photo.id, ocr_status: 'pending' },
    { $set: { ocr_status: 'processing', ocr_started_at: new Date().toISOString(), ocr_attempts: (Number(photo.ocr_attempts) || 0) + 1 } },
  );
  if (!claim?.updated) return { skipped: true };

  const heic = /hei[cf]/i.test(photo.original_mime_type || '') || /\.(heic|heif)$/i.test(photo.original_file_name || '');
  try {
    // HEIC: read a high-resolution JPEG converted for this request only, never the 480px preview.
    let source = photo.file_uri;
    if (heic) {
      source = photo.ocr_image_uri || await convertHeic(db, req, photo);
      if (!photo.ocr_image_uri) await db.entities.StoredPropertyPhoto.update(photo.id, { ocr_image_uri: source });
    }
    const out = await db.integrations.Core.InvokeLLM({ prompt: PROMPT, file_urls: [source], response_json_schema: SCHEMA });
    const text = String(out?.text || '').trim().slice(0, 8000);
    const identifiers = cleanIdentifiers(out?.identifiers);
    const next = {
      ocr_status: text || identifiers.length ? 'complete' : 'no_text',
      ocr_text: text || null, ocr_identifiers: identifiers, ocr_error: null,
      ocr_processed_at: new Date().toISOString(), ocr_version: VERSION, ocr_source: heic ? 'converted' : 'original',
    };
    next.ocr_search = searchIndex({ ...photo, ...next });
    await db.entities.StoredPropertyPhoto.update(photo.id, next);
    return { status: next.ocr_status, identifiers: identifiers.length };
  } catch (e) {
    await db.entities.StoredPropertyPhoto.update(photo.id, {
      ocr_status: 'failed', ocr_error: String(e?.message || 'Text recognition failed').slice(0, 300),
      ocr_processed_at: new Date().toISOString(), ocr_version: VERSION,
    });
    return { failed: true };
  }
}

Deno.serve(async (req) => {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return reply({ error: 'Unauthorized' }, 401);
    const db = base44.asServiceRole;
    const body = await req.json().catch(() => ({}));
    const action = body?.action;

    if (action === 'process') {
      // Called by the OCR workflow (runs as an app admin).
      if (user.role !== 'admin') return reply({ error: 'Forbidden' }, 403);
      if (!HEX.test(String(body.photo_id || ''))) return reply({ error: 'photo_id required' }, 400);
      return reply({ success: true, ...(await process(db, req, body.photo_id)) });
    }

    if (!(await isStaff(db, user))) return reply({ error: 'AK staff only' }, 403);

    if (action === 'request') {
      // Explicitly selected photos only (also used for manual retry of failed photos).
      const ids = [...new Set((Array.isArray(body.photo_ids) ? body.photo_ids : []).filter((id) => HEX.test(String(id))))];
      if (!ids.length || ids.length > 50) return reply({ error: 'Select between 1 and 50 photos' }, 400);
      const photos = await db.entities.StoredPropertyPhoto.filter({ id: { $in: ids } });
      const todo = photos.filter(requestable);
      const now = new Date().toISOString();
      for (let i = 0; i < todo.length; i += 6) {
        await Promise.all(todo.slice(i, i + 6).map(async (p) => {
          // The workflow starts only on a change INTO pending, so a stuck pending is reset first.
          if (p.ocr_status === 'pending') await db.entities.StoredPropertyPhoto.update(p.id, { ocr_status: 'not_requested' });
          await db.entities.StoredPropertyPhoto.update(p.id, { ocr_status: 'pending', ocr_requested_at: now, ocr_requested_by: user.id, ocr_error: null });
        }));
      }
      return reply({ success: true, requested: todo.length, skipped: ids.length - todo.length });
    }

    if (action === 'correct') {
      if (!HEX.test(String(body.photo_id || ''))) return reply({ error: 'photo_id required' }, 400);
      const [photo] = await db.entities.StoredPropertyPhoto.filter({ id: body.photo_id });
      if (!photo || photo.archived) return reply({ error: 'Photo not found' }, 404);
      const text = typeof body.text === 'string' ? body.text.trim().slice(0, 8000) : '';
      const next = { ocr_corrected_text: text || null, ocr_corrected_by: user.id, ocr_corrected_at: new Date().toISOString() };
      next.ocr_search = searchIndex({ ...photo, ...next });
      await db.entities.StoredPropertyPhoto.update(photo.id, next);
      return reply({ success: true, ocr_corrected_text: next.ocr_corrected_text });
    }

    return reply({ error: 'Unknown action' }, 400);
  } catch (e) {
    return reply({ error: e?.message || 'Text recognition service error' }, 500);
  }
});