import { updateProgress, submitTask, reviewTask, raiseConcern, updateTask } from '@/app/actions';
import { json } from '@/lib/mobile';

// Re-uses the same server actions (and permission checks) as the website.
const ACTIONS = { progress: updateProgress, submit: submitTask, review: reviewTask, concern: raiseConcern, update: updateTask };

export async function POST(req, { params }) {
  const { id, action } = await params;
  const run = ACTIONS[action];
  if (!run) return json({ error: 'Unknown action.' }, 404);
  const body = await req.json().catch(() => ({}));
  const fd = new FormData();
  fd.set('task', id);
  Object.entries(body).forEach(([k, v]) => fd.set(k, String(v)));
  const r = await run(null, fd);
  return r?.error ? json({ error: r.error }, 400) : json({ ok: r?.ok || 'Done' });
}
