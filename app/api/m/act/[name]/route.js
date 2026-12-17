import * as A from '@/app/actions';
import { json } from '@/lib/mobile';

// Every form in the app posts here. It calls the same server action (and permission checks) as the website.
const ALLOWED = ['createEmployee', 'updateEmployee', 'createProject', 'addMember', 'removeMember', 'setProjectStatus', 'createTask', 'reassignTask', 'updateProgress', 'submitTask', 'reviewTask', 'raiseConcern', 'resolveConcern', 'requestExtension', 'decideExtension', 'submitDeliverable', 'reviewDeliverable', 'closeProject', 'sendMessage', 'createAppraisal', 'finalizeAppraisal', 'respondAppraisal', 'resolveAppeal', 'savePromotion', 'deletePromotion', 'promote', 'markAllRead', 'changePassword'];

export async function POST(req, { params }) {
  const { name } = await params;
  if (!ALLOWED.includes(name)) return json({ error: 'Unknown action.' }, 404);
  try {
    const type = req.headers.get('content-type') || '';
    let fd;
    if (type.includes('multipart/form-data')) fd = await req.formData();
    else { fd = new FormData(); Object.entries(await req.json().catch(() => ({}))).forEach(([k, v]) => { if (v !== null && v !== undefined && v !== false) fd.set(k, String(v)); }); }
    let r;
    try {
      r = await A[name](null, fd);
    } catch (e) {
      // createTask / createProject finish with redirect('/tasks/<id>') etc.; hand that path to the app
      const m = String(e?.digest || '').match(/^NEXT_REDIRECT;[^;]*;([^;]+);/);
      if (m) return json({ ok: 'Done', redirect: m[1] });
      throw e;
    }
    if (r?.warning) return json({ warning: r.warning });
    if (r?.error) return json({ error: r.error }, 400);
    return json({ ok: r?.ok || 'Done' });
  } catch (e) {
    return json({ error: e.message }, 500);
  }
}
