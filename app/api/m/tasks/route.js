import { db } from '@/lib/db';
import { Task } from '@/lib/models';
import { getUser } from '@/lib/auth';
import { json, unauth, taskFilter, taskCard } from '@/lib/mobile';
import { createTask } from '@/app/actions';

export async function GET(req) {
  try {
    const user = await getUser();
    if (!user) return unauth();
    await db();
    const view = new URL(req.url).searchParams.get('view') || 'open';
    const status = view === 'done' ? 'Approved' : view === 'review' ? 'Submitted' : { $ne: 'Approved' };
    const tasks = await Task.find({ ...(await taskFilter(user)), status }).populate('project', 'title').populate('assignee', 'name').sort({ deadline: 1 }).limit(100).lean();
    return json({ tasks: tasks.map(taskCard) });
  } catch (e) {
    return json({ error: e.message }, 500);
  }
}

// Leaders create and assign a task (same rules and workload warning as the website).
export async function POST(req) {
  try {
    const user = await getUser();
    if (!user) return unauth();
    const body = await req.json().catch(() => ({}));
    const fd = new FormData();
    Object.entries(body).forEach(([k, v]) => { if (v !== null && v !== undefined && v !== false) fd.set(k, String(v)); });
    let r;
    try {
      r = await createTask(null, fd);
    } catch (e) {
      // createTask ends with redirect('/tasks/<id>') on success; read the new id from it
      const m = String(e?.digest || '').match(/\/tasks\/([a-f0-9]{24})/);
      if (m) return json({ ok: 'Task created and assigned.', id: m[1] });
      throw e;
    }
    if (r?.warning) return json({ warning: r.warning });
    if (r?.error) return json({ error: r.error }, 400);
    return json({ ok: 'Done' });
  } catch (e) {
    return json({ error: e.message }, 500);
  }
}
